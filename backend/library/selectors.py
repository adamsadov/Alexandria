"""
Shared lookups for books and editions: covers, page counts, author names, and
querysets that load them without a query per row.

A book's cover and page count are computed in SQL (a subquery per row), not by
prefetching editions: a book can have thousands of editions (The Scarlet Letter
has over 2,000), and a list of 20 books shouldn't load all of them.

    books = books_with_details(Book.objects.filter(...))   # 2 queries for any number of books
    book_cover(books[0]); book_page_count(books[0]); author_names(books[0])   # no more queries

Related books load the same way through a Prefetch:

    ClubMember.objects.prefetch_related(Prefetch("club__book", queryset=books_with_details()))

The helpers also work on a plain Book or Edition (one query each), so code
that handles a single object doesn't need to care how it was loaded.
"""
from django.db.models import Exists, OuterRef, Prefetch, Subquery

from .models import Book, CoverImage, Edition, ShelfEdition


# ---------------------------------------------------------------------------
# Books

def default_edition(book_id):
    """The edition that stands for a book when someone shelves the book itself
    (not a particular edition): the one marked primary, else one with a cover,
    else the oldest. None if the book has no editions."""
    has_cover = CoverImage.objects.filter(edition=OuterRef("pk"))
    return (
        Edition.objects.filter(book_id=book_id)
        .annotate(has_cover=Exists(has_cover))
        .order_by("-is_primary", "-has_cover", "id")
        .first()
    )


def _book_covers():
    # A book's cover: its primary edition's primary image, then any image of
    # the primary edition, then another edition's primary image, then any image.
    return CoverImage.objects.order_by("-edition__is_primary", "-is_primary", "id")


def _book_page_counts():
    # The primary edition's page count, else the first edition that has one.
    return (Edition.objects.filter(page_count__gt=0)
            .order_by("-is_primary", "id"))


def book_cover_subquery(book="pk"):
    """Subquery for the cover URL of the book at ``book`` (an OuterRef path)."""
    return Subquery(_book_covers().filter(edition__book=OuterRef(book)).values("image_url")[:1])


def book_page_count_subquery(book="pk"):
    return Subquery(_book_page_counts().filter(book=OuterRef(book)).values("page_count")[:1])


def books_with_details(queryset=None):
    """Books annotated with ``cover_url`` and ``total_pages``, with their authors prefetched."""
    queryset = Book.objects.all() if queryset is None else queryset
    return queryset.annotate(
        cover_url=book_cover_subquery(),
        total_pages=book_page_count_subquery(),
    ).prefetch_related("authors")


def book_cover(book):
    """The book's cover URL, or None. Free if ``book`` came from books_with_details()."""
    if book is None:
        return None
    if hasattr(book, "cover_url"):
        return book.cover_url
    return _book_covers().filter(edition__book=book).values_list("image_url", flat=True).first()


def book_page_count(book):
    """Pages in the book's primary edition (else any edition with a count), or None."""
    if book is None:
        return None
    if hasattr(book, "total_pages"):
        return book.total_pages
    return _book_page_counts().filter(book=book).values_list("page_count", flat=True).first()


def author_names(book):
    """The book's author names. Uses prefetched authors when there are any."""
    return [author.name for author in book.authors.all()] if book else []


# ---------------------------------------------------------------------------
# Editions

def _edition_covers():
    # An edition's own cover: its primary image, else its first one.
    return CoverImage.objects.order_by("-is_primary", "id")


def edition_cover_subquery(edition="pk"):
    return Subquery(_edition_covers().filter(edition=OuterRef(edition)).values("image_url")[:1])


def editions_with_details(queryset=None):
    """Editions annotated with ``cover_url``, with their book and its authors loaded."""
    queryset = Edition.objects.all() if queryset is None else queryset
    return (queryset.annotate(cover_url=edition_cover_subquery())
            .select_related("book").prefetch_related("book__authors"))


def edition_cover(edition):
    """The edition's own cover URL, or None. Free if it came from editions_with_details()."""
    if edition is None:
        return None
    if hasattr(edition, "cover_url"):
        return edition.cover_url
    return _edition_covers().filter(edition=edition).values_list("image_url", flat=True).first()


def shelf_editions_with_details(queryset=None):
    """Shelf entries in the order they were added, each edition with its cover,
    authors and genres (the shelves page's hover cards show genres)."""
    queryset = ShelfEdition.objects.all() if queryset is None else queryset
    editions = editions_with_details().prefetch_related("book__genres")
    return queryset.order_by("id").prefetch_related(Prefetch("edition", queryset=editions))
