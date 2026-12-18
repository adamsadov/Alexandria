"""
Everything the profile page shows about a reader, in one response.

    GET /api/auth/users/<id>/

What the viewer sees depends on who they are: a reader sees all of their own
shelves and journals, everyone else sees only the public ones (and only the
clubs they're allowed to see, as ``memberships_for`` decides). The counts are
counted from what the viewer can see, so a private shelf never leaks a number.

Currently reading is the reader's Reading shelf, then any club book they're
reading that isn't on the shelf yet, each with the page they're on (their own
page, which every club of theirs reading the book shares).
"""
from django.db.models import Count, OuterRef, Prefetch, Subquery

from bookclubs.permissions import visible_clubs
from bookclubs.queries import with_counts
from library.models import (BannerColor, BannerEngraving, BookClub, ClubMember, CoverImage, Journal, Review, Shelf,
                            ShelfEdition, UserBook)
from library.selectors import author_names, book_cover, book_page_count, books_with_details

#: How many covers a shelf shows on the profile (as a little fanned stack)
SHELF_COVERS = 4
#: How many books "currently reading" shows
READING_LIMIT = 3  # the main book and two beneath it
#: The longest bio we keep (the profile shows it whole under the name)
BIO_MAX_LENGTH = 300
#: The word a reader types to close their account
FAREWELL_WORD = "farewell"


def memberships_for(user, viewer):
    """
    ``user``'s club memberships that ``viewer`` may see (private clubs only if
    it's their own profile or they're in the club), with each club's member
    count and book details loaded up front.
    """
    memberships = ClubMember.objects.filter(user=user)
    if user != viewer:
        clubs = visible_clubs(viewer) if viewer.is_authenticated else BookClub.objects.filter(is_private=False)
        memberships = memberships.filter(club__in=clubs)
    return memberships.order_by("id").prefetch_related(
        Prefetch("club", queryset=with_counts(BookClub.objects.all(), viewer)),
        Prefetch("club__book", queryset=books_with_details()),
    )


def visible_shelves(user, viewer):
    shelves = Shelf.objects.filter(user=user)
    if viewer != user:
        shelves = shelves.filter(is_private=False)
    return shelves


def visible_journals(user, viewer):
    journals = Journal.objects.filter(user_book__user=user)
    if viewer != user:
        journals = journals.filter(is_private=False)
    return journals


def _edition_cover():
    return Subquery(
        CoverImage.objects.filter(edition=OuterRef("edition")).order_by("-is_primary", "id").values("image_url")[:1]
    )


def shelf_summaries(shelves):
    """Each shelf with its book count and the covers of its newest few books."""
    shelves = list(shelves.annotate(book_count=Count("shelf_books")))
    covers = {shelf.id: [] for shelf in shelves}
    rows = (ShelfEdition.objects.filter(shelf__in=[s.id for s in shelves])
            .annotate(cover=_edition_cover()).order_by("-id").values("shelf_id", "cover"))
    for row in rows:
        picked = covers[row["shelf_id"]]
        if row["cover"] and len(picked) < SHELF_COVERS:
            picked.append(row["cover"])
    return [{
        "id": shelf.id,
        "name": shelf.name,
        "shelf_type": shelf.shelf_type,
        "is_private": shelf.is_private,
        "book_count": shelf.book_count,
        "covers": covers[shelf.id],
    } for shelf in shelves]


def _reading_entry(book, membership=None, own_page=None):
    """
    One book on the stand. The page is the reader's own (UserBook), falling
    back to their club page for one set before the two were kept together;
    None when they aren't tracking the book at all.
    """
    if own_page:
        page = own_page
    elif membership:
        page = membership.current_page or 0
    else:
        page = own_page
    return {
        "book_id": book.book_id,
        "title": book.title,
        "authors": author_names(book),
        "cover_url": book_cover(book),
        "total_pages": book_page_count(book),
        "current_page": page,
        "club": {"id": membership.club.id, "name": membership.club.name} if membership else None,
    }


def currently_reading(user, viewer, shelves):
    """The Reading shelf (if the viewer can see it), then club books in progress."""
    memberships = list(
        memberships_for(user, viewer).filter(club__book__isnull=False)
    )
    by_book = {}
    for membership in memberships:
        by_book.setdefault(membership.club.book_id, membership)

    reading_shelf_books = (
        ShelfEdition.objects.filter(shelf__in=shelves.filter(shelf_type="Reading"))
        .order_by("-id").values_list("edition__book_id", flat=True)
    )
    order = list(dict.fromkeys(reading_shelf_books))
    books = {book.pk: book for book in books_with_details().filter(pk__in=order)}

    club_books = [m.club.book.pk for m in memberships]
    own_pages = dict(
        UserBook.objects.filter(user=user, book__in=order + club_books).values_list("book_id", "page_num")
    )

    entries = [_reading_entry(books[pk], by_book.get(pk), own_pages.get(pk)) for pk in order if pk in books]
    seen = set(order)
    for membership in memberships:
        book = membership.club.book
        if book.pk in seen or membership.reading_status not in ("Reading", "started"):
            continue
        seen.add(book.pk)
        entries.append(_reading_entry(book, membership, own_pages.get(book.pk)))
    return entries[:READING_LIMIT]


def favorite_book(profile):
    """The book pinned to the profile, as a small card (or None)"""
    if not profile or not profile.favorite_book_id:
        return None
    book = books_with_details().filter(pk=profile.favorite_book_id).first()
    if book is None:
        return None
    return {
        "book_id": book.book_id,
        "title": book.title,
        "authors": author_names(book),
        "cover_url": book_cover(book),
    }


def profile_page(user, viewer):
    """The profile page's data for ``user``, as ``viewer`` may see it."""
    profile = getattr(user, "related_user_profile", None)
    shelves = visible_shelves(user, viewer)
    summaries = shelf_summaries(shelves)
    is_you = viewer == user
    books_read = (ShelfEdition.objects.filter(shelf__in=shelves.filter(shelf_type="Read"))
                  .values("edition__book_id").distinct().count())
    return {
        "id": user.id,
        "username": user.username,
        "profile_pic": user.profile_pic or None,
        "bio": (profile.bio or "") if profile else "",
        "date_joined": user.date_joined,
        "banner": {
            "color": profile.banner_color if profile else BannerColor.FOREST,
            "engraving": profile.banner_engraving if profile else BannerEngraving.LIBRARY,
        },
        "favorite_book": favorite_book(profile),
        "is_you": is_you,
        # Sign-up sets the username to the email; the page then asks for a real one.
        "need_setup": is_you and user.username == user.email,
        "counts": {
            "books_read": books_read,
            "shelves": len(summaries),
            "journals": visible_journals(user, viewer).count(),
            "reviews": Review.objects.filter(user=user).count(),
            "clubs": memberships_for(user, viewer).count(),
        },
        "shelves": summaries,
        "currently_reading": currently_reading(user, viewer, shelves),
    }
