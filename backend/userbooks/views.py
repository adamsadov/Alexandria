"""
Your reading progress in a book (UserBook.page_num).

    GET /api/progress/<book_id>/   {"book_id", "page_num", "total_pages", "progress_percentage", ...}
    PUT /api/progress/<book_id>/   {"page_num": 120}

Reading progress inside a book club is separate: /api/bookclubs/clubs/<id>/progress/.
"""
from datetime import date

from django.shortcuts import get_object_or_404
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from library.models import Book, UserBook

from .serializers import UserBookProgressSerializer


def total_pages(book):
    """Page count of the primary edition, else of any edition that has one."""
    editions = book.editions.exclude(page_count__isnull=True).exclude(page_count=0)
    edition = editions.filter(is_primary=True).first() or editions.first()
    return edition.page_count if edition else None


def progress_response(book, user_book):
    pages = total_pages(book)
    page_num = user_book.page_num if user_book else 0
    return {
        "book_id": book.book_id,
        "tracking": user_book is not None,
        "page_num": page_num,
        "read_status": user_book.read_status if user_book else None,
        "total_pages": pages,
        "progress_percentage": round(min(page_num / pages, 1) * 100, 1) if pages else 0,
    }


class BookProgressView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, book_id):
        book = get_object_or_404(Book, book_id=book_id)
        user_book = UserBook.objects.filter(user=request.user, book=book).first()
        return Response(progress_response(book, user_book))

    def put(self, request, book_id):
        book = get_object_or_404(Book, book_id=book_id)
        serializer = UserBookProgressSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        # Saving progress starts tracking the book if you weren't already.
        user_book, _ = UserBook.objects.get_or_create(user=request.user, book=book)
        user_book.page_num = serializer.validated_data["page_num"]
        if user_book.page_num > 0 and not user_book.date_started:
            user_book.date_started = date.today()
        if user_book.read_status in (None, "", "Want to Read") and user_book.page_num > 0:
            user_book.read_status = "Reading"
        user_book.save()
        return Response(progress_response(book, user_book), status=status.HTTP_200_OK)
