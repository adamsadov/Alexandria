"""Clubs: list, detail, create, edit, delete, image, current book and reading history."""
from datetime import date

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

from library.images import CLUB_PICTURE, Crop, PictureProblem, save_picture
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
    """
    POST /clubs/<pk>/update-image/ with a ``club_image`` file (admins only), up
    to 5 MB, with an optional crop box (``crop_x``, ``crop_y``, ``crop_width``,
    ``crop_height``). It's checked, turned upright, cropped to 16:9, shrunk to
    1600 px wide, stripped of its metadata and stored as WebP; the old one is
    deleted.
    """
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    @extend_schema(
        request={"multipart/form-data": inline_serializer("ClubImageUpload", {
            "club_image": serializers.ImageField(),
            "crop_x": serializers.FloatField(required=False, help_text="Crop box, in source pixels of the upright image"),
            "crop_y": serializers.FloatField(required=False),
            "crop_width": serializers.FloatField(required=False),
            "crop_height": serializers.FloatField(required=False),
        })},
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

        try:
            club.club_image = save_picture(
                request.FILES["club_image"], CLUB_PICTURE, owner_id=club.id,
                crop=Crop.from_data(request.data), replacing=club.club_image,
            )
        except PictureProblem as problem:
            return Response({"error": str(problem)}, status=status.HTTP_400_BAD_REQUEST)
        club.save(update_fields=["club_image"])
        return Response({"message": "Club image updated successfully", "club_image_url": club.club_image})


SCHEDULE_CHOICES = ("keep", "delete")


def record_finished_book(club, book, *, start=None, early=False):
    """Add ``book`` to the club's reading history (once), ending today."""
    if book is None or BookClubHistory.objects.filter(club=club, book=book).exists():
        return
    last = BookClubHistory.objects.filter(club=club).aggregate(Max("order"))["order__max"] or 0
    BookClubHistory.objects.create(
        club=club, book=book, start_date=start, end_date=date.today(), order=last + 1, ended_early=early,
    )


def _owner_check(request, club):
    if not is_member(club, request.user):
        return Response({"error": "You are not a member of this club"}, status=status.HTTP_403_FORBIDDEN)
    if not is_admin(club, request.user):
        return Response({"error": "Only the club's owners can change its book"}, status=status.HTTP_403_FORBIDDEN)
    return None


def _schedule_choice(request):
    choice = request.data.get("schedule", "keep")
    if choice not in SCHEDULE_CHOICES:
        raise ValidationError({"schedule": f"Use one of: {', '.join(SCHEDULE_CHOICES)}."})
    return choice


def set_down_book(club, *, next_book, schedule, early):
    """
    Move the club off its current book: record it in the history, put every
    member back to page 0 ("Not Started"), and deal with the active schedule.

    ``schedule`` is "delete" (remove it and its stops) or "keep": with a next
    book the schedule's dates and stops carry over to it; without one (ended
    early) it stays as a record, closed off today.
    """
    previous = club.book
    active = club.reading_schedules.filter(is_active=True)
    current = active.first()
    if early is None:
        # Swapping before the schedule's finish line counts as setting it down early
        early = bool(current and current.end_date and current.end_date > date.today())
    if previous and (next_book is None or previous.pk != next_book.pk):
        record_finished_book(club, previous, start=current.start_date if current else None, early=early)

    if schedule == "delete":
        active.delete()
    elif next_book is not None:
        active.update(book=next_book)
    else:
        today = date.today()
        for s in active:
            s.is_active = False
            if s.end_date and s.end_date > today:
                s.end_date = max(today, s.start_date) if s.start_date else today
            s.save(update_fields=["is_active", "end_date"])

    club.book = next_book
    club.save(update_fields=["book"])
    ClubMember.objects.filter(club=club).update(current_page=0, reading_status="Not Started")


class BookClubUpdateBookView(APIView):
    """
    POST /clubs/<club_id>/update-book/ {"book_id": "OL123W", "schedule": "keep"|"delete"} (owners only).

    Sets the club's current book. The previous one moves to the reading
    history, everyone's page goes back to 0, and the active schedule is either
    deleted or carried over to the new book (the default).
    """
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(
        request=inline_serializer("ClubBookUpdate", {
            "book_id": serializers.CharField(help_text="e.g. OL123W"),
            "schedule": serializers.ChoiceField(choices=SCHEDULE_CHOICES, required=False, default="keep"),
        }),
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
        denied = _owner_check(request, club)
        if denied:
            return denied

        book_id = request.data.get("book_id")
        if not book_id:
            return Response({"error": "book_id is required"}, status=status.HTTP_400_BAD_REQUEST)
        book = books_with_details(Book.objects.filter(book_id=str(book_id))).first()
        if book is None:
            return Response({"error": f"Book with ID {book_id} does not exist."},
                            status=status.HTTP_400_BAD_REQUEST)
        choice = _schedule_choice(request)

        with transaction.atomic():
            if club.book_id != book.pk:
                set_down_book(club, next_book=book, schedule=choice, early=None)

        return Response({
            "success": True,
            "message": f"Book updated to {book.title}",
            "book_id": book.book_id,
            "numeric_id": book.id,
            "book_details": ClubBookSerializer(book).data,
        })


class BookClubEndBookView(APIView):
    """
    POST /clubs/<club_id>/end-book/ {"schedule": "keep"|"delete"} (owners only).

    Ends the current book early: it goes on the finished shelf marked as ended
    early, the club goes back to choosing, and everyone's page resets. A kept
    schedule is closed off today and stays as a record.
    """
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(
        request=inline_serializer("ClubBookEnd", {
            "schedule": serializers.ChoiceField(choices=SCHEDULE_CHOICES, required=False, default="keep"),
        }),
        responses={204: None},
    )
    def post(self, request, club_id):
        club = get_object_or_404(BookClub, id=club_id)
        denied = _owner_check(request, club)
        if denied:
            return denied
        if club.book_id is None:
            return Response({"error": "The club isn't reading anything right now."}, status=status.HTTP_400_BAD_REQUEST)
        choice = _schedule_choice(request)
        with transaction.atomic():
            set_down_book(club, next_book=None, schedule=choice, early=True)
        return Response(status=status.HTTP_204_NO_CONTENT)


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
