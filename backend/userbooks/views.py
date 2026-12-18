"""
Your page in a book: one endpoint for every place you can set it (the club
page, the book page, your profile's reading stand and your shelves).

    GET   /api/progress/<book_id>/   {"page", "total_pages", "percent", "status", "clubs", ...}
    PATCH /api/progress/<book_id>/   {"page": 120}

Saving sets your own page (tracking the book if you weren't) and your page in
every club of yours reading it, through bookclubs.progress.set_reading_page.
"""
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from bookclubs.progress import clamp_page, set_reading_page
from library.models import Book, ClubMember, UserBook
from library.selectors import book_page_count

from .serializers import ReadingPageSerializer, ReadingPageUpdateSerializer


def reading_page(user, book, user_book=None):
    """Where ``user`` is in ``book``, with the clubs of theirs reading it."""
    if user_book is None:
        user_book = UserBook.objects.filter(user=user, book=book).first()
    memberships = list(
        ClubMember.objects.filter(user=user, club__book=book).select_related("club").order_by("-id")
    )
    page = user_book.page_num if user_book else 0
    if not page and memberships:
        # A page set in a club before the pages were kept together
        page = max(m.current_page or 0 for m in memberships)
    total = book_page_count(book)
    return {
        "book_id": book.book_id,
        "tracking": user_book is not None,
        "page": page,
        "total_pages": total,
        "percent": min(100, round(page / total * 100)) if total else None,
        "status": user_book.read_status if user_book else None,
        "clubs": [{"id": m.club.id, "name": m.club.name} for m in memberships],
    }


class BookProgressView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(responses=ReadingPageSerializer)
    def get(self, request, book_id):
        book = get_object_or_404(Book, book_id=book_id)
        return Response(reading_page(request.user, book))

    @extend_schema(request=ReadingPageUpdateSerializer, responses=ReadingPageSerializer)
    def patch(self, request, book_id):
        book = get_object_or_404(Book, book_id=book_id)
        try:
            page = clamp_page(request.data.get("page"))
        except (TypeError, ValueError):
            return Response({"error": "Say which page you're on, as a number."}, status=status.HTTP_400_BAD_REQUEST)
        user_book = set_reading_page(request.user, book, page)
        return Response(reading_page(request.user, book, user_book))
