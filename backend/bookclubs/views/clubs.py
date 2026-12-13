"""Clubs: list, detail, create, edit, delete, image, current book and reading history."""
import os
from datetime import date

from django.conf import settings
from django.core.files.storage import FileSystemStorage
from django.db import transaction
from django.db.models import Max
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework import generics, permissions, status
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from library.models import Book, BookClub, BookClubHistory, ClubMember
from library.selectors import books_with_details

from ..permissions import IsClubAdmin, get_visible_club, is_admin, is_member, visible_clubs
from ..search import DEFAULT_LIMIT, search_clubs
from ..queries import club_detail_queryset, club_list_queryset, history_queryset, with_counts
from ..serializers import (
    BookClubDetailSerializer, BookClubHistorySerializer, BookClubSerializer, ClubBookSerializer,
    ClubSummarySerializer,
    BookClubListSerializer,
)


class BookClubListView(generics.ListAPIView):
    """Public clubs and the private clubs you belong to."""
    serializer_class = BookClubListSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return club_list_queryset(visible_clubs(self.request.user), self.request.user)


class BookClubSearchView(generics.ListAPIView):
    """
    GET /clubs/search/?q=dune: clubs you can see (public ones, and private
    ones you're in) by name, description, or the book they're reading (title
    or author). Best match first; see bookclubs/search.py.
    """
    serializer_class = BookClubListSerializer
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = None

    @extend_schema(parameters=[OpenApiParameter("q", str, required=True),
                               OpenApiParameter("limit", int, description="At most 50 (default 24)")])
    def get(self, request, *args, **kwargs):
        return super().get(request, *args, **kwargs)

    def get_queryset(self):
        params = self.request.query_params
        try:
            limit = int(params.get("limit", DEFAULT_LIMIT))
        except (TypeError, ValueError):
            limit = DEFAULT_LIMIT
        ids = search_clubs(self.request.user, params.get("q", ""), limit)
        if not ids:
            return BookClub.objects.none()
        clubs = {c.id: c for c in club_list_queryset(BookClub.objects.filter(id__in=ids), self.request.user)}
        return [clubs[i] for i in ids if i in clubs]


class BookClubDetailView(generics.RetrieveAPIView):
    serializer_class = BookClubDetailSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return club_detail_queryset(visible_clubs(self.request.user), self.request.user)


class BookClubCreateView(generics.CreateAPIView):
    """Create a club; its creator becomes its first admin."""
    serializer_class = BookClubSerializer
    permission_classes = [permissions.IsAuthenticated]

    def perform_create(self, serializer):
        club = serializer.save()
        ClubMember.objects.create(club=club, user=self.request.user, is_admin=True)


class BookClubUpdateView(generics.UpdateAPIView):
    """
    PUT or PATCH /clubs/<pk>/update/ (admins only): name, description, about
    page, privacy and book. Fields left out keep their value.
    """
    serializer_class = BookClubSerializer
    permission_classes = [permissions.IsAuthenticated, IsClubAdmin]
    queryset = BookClub.objects.all()

    def put(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)


@extend_schema(request=None, responses={204: None})
class BookClubDeleteView(generics.DestroyAPIView):
    permission_classes = [permissions.IsAuthenticated, IsClubAdmin]
    queryset = BookClub.objects.all()


class BookClubImageUpdateView(APIView):
    """POST /clubs/<pk>/update-image/ with a ``club_image`` file (admins only)."""
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    @extend_schema(
        request={"multipart/form-data": inline_serializer("ClubImageUpload", {"club_image": serializers.ImageField()})},
        responses=inline_serializer("ClubImageUpdated", {"message": serializers.CharField(),
                                                         "club_image_url": serializers.CharField()}),
    )
    def post(self, request, pk):
        club = get_object_or_404(BookClub, pk=pk)
        if not is_member(club, request.user):
            return Response({"error": "You are not a member of this club"}, status=status.HTTP_403_FORBIDDEN)
        if not is_admin(club, request.user):
            return Response({"error": "Only club admins can update club images"},
                            status=status.HTTP_403_FORBIDDEN)
        if "club_image" not in request.FILES:
            return Response({"error": "No image provided"}, status=status.HTTP_400_BAD_REQUEST)

        club_image = request.FILES["club_image"]
        os.makedirs(os.path.join(settings.MEDIA_ROOT, "club_images"), exist_ok=True)
        storage = FileSystemStorage()
        filename = storage.save(f"club_images/{club.id}_{club_image.name}", club_image)
        club.club_image = storage.url(filename)
        club.save(update_fields=["club_image"])
        return Response({"message": "Club image updated successfully", "club_image_url": club.club_image})


def record_finished_book(club, book):
    """Add ``book`` to the club's reading history (once), ending today."""
    if book is None or BookClubHistory.objects.filter(club=club, book=book).exists():
        return
    last = BookClubHistory.objects.filter(club=club).aggregate(Max("order"))["order__max"] or 0
    BookClubHistory.objects.create(club=club, book=book, end_date=date.today(), order=last + 1)


class BookClubUpdateBookView(APIView):
    """
    POST /clubs/<club_id>/update-book/ {"book_id": "OL123W"} (admins only).

    Sets the club's current book; the previous one moves to the reading history.
    """
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(
        request=inline_serializer("ClubBookUpdate", {"book_id": serializers.CharField(help_text="e.g. OL123W")}),
        responses=inline_serializer("ClubBookUpdated", {
            "success": serializers.BooleanField(),
            "message": serializers.CharField(),
            "book_id": serializers.CharField(),
            "numeric_id": serializers.IntegerField(),
            "book_details": ClubBookSerializer(),
        }),
    )
    def post(self, request, club_id):
        club = get_object_or_404(BookClub, id=club_id)
        if not is_member(club, request.user):
            return Response({"error": "You are not a member of this club"}, status=status.HTTP_403_FORBIDDEN)
        if not is_admin(club, request.user):
            return Response({"error": "Only club admins can update the book"}, status=status.HTTP_403_FORBIDDEN)

        book_id = request.data.get("book_id")
        if not book_id:
            return Response({"error": "book_id is required"}, status=status.HTTP_400_BAD_REQUEST)
        book = books_with_details(Book.objects.filter(book_id=str(book_id))).first()
        if book is None:
            return Response({"error": f"Book with ID {book_id} does not exist."},
                            status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            previous = club.book
            club.book = book
            club.save(update_fields=["book"])
            if previous and previous.pk != book.pk:
                record_finished_book(club, previous)

        return Response({
            "success": True,
            "message": f"Book updated to {book.title}",
            "book_id": book.book_id,
            "numeric_id": book.id,
            "book_details": ClubBookSerializer(book).data,
        })


class BookClubsReadingBookView(generics.ListAPIView):
    """GET /books/<book_id>/book-clubs/: the clubs (that you can see) reading a book."""
    serializer_class = ClubSummarySerializer
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = None

    def get_queryset(self):
        clubs = visible_clubs(self.request.user).filter(book__book_id=self.kwargs["book_id"])
        return with_counts(clubs, self.request.user)


class BookClubHistoryView(generics.ListAPIView):
    serializer_class = BookClubHistorySerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        club = get_visible_club(self.request.user, self.kwargs["club_id"])
        return history_queryset().filter(club=club)


class BookClubHistoryCreateView(generics.CreateAPIView):
    """Add a past book to the club's reading history (admins only)."""
    serializer_class = BookClubHistorySerializer
    permission_classes = [permissions.IsAuthenticated, IsClubAdmin]

    def perform_create(self, serializer):
        club = get_object_or_404(BookClub, id=self.kwargs["club_id"])
        if BookClubHistory.objects.filter(club=club, book=serializer.validated_data.get("book")).exists():
            raise ValidationError({"detail": "A history entry for this book already exists"})
        last = BookClubHistory.objects.filter(club=club).aggregate(Max("order"))["order__max"] or 0
        serializer.save(club=club, order=last + 1)
