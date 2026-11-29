"""
The book, author and edition pages. Each is its own resource, so config/urls.py
mounts each list under its own prefix:

    /api/books/<book_id>/      BookDetailView
    /api/authors/<author_id>/  AuthorDetailView
    /api/editions/<isbn>/      EditionDetailView
"""
from django.urls import path

from .views import AuthorDetailView, BookDetailView, EditionDetailView

book_urls = [
    path("<str:book_id>/", BookDetailView.as_view(), name="book-detail"),
]
author_urls = [
    path("<str:author_id>/", AuthorDetailView.as_view(), name="author-detail"),
]
edition_urls = [
    path("<str:isbn>/", EditionDetailView.as_view(), name="edition-detail"),
]
