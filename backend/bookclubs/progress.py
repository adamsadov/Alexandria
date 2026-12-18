"""
Where a reader is in a book.

A reader's page is kept in two places:

- UserBook.page_num: their own copy of the book, whatever shelf it's on.
- ClubMember.current_page: their page in each club reading the book.
  Discussions use it to veil spoilers: a post or comment tagged with a later
  page shows blurred until the reader says they don't mind.

A page can be set from the club page, the book page, the profile's reading
stand and the shelves. All of them go through ``set_reading_page``, so the
page is the same everywhere: your page in Dune is your page in Dune, on your
shelf and in every club reading it.

Setting a page never moves the book between the Want to read / Reading /
Read shelves: the shelves own the reading status.
"""
from datetime import date

from library.models import ClubMember, UserBook
from library.selectors import book_page_count

#: The highest page anyone can set (books past this are rare enough)
MAX_PAGE = 20000


def clamp_page(page):
    """A page as a whole number from 0 to MAX_PAGE; raises ValueError if it isn't a number."""
    if isinstance(page, bool):
        raise ValueError("not a page")
    return min(max(int(page), 0), MAX_PAGE)


def club_status_for(page, total_pages):
    """The club reading status a page implies: not started, reading, or completed."""
    if page <= 0:
        return "Not Started"
    if total_pages and page >= total_pages:
        return "Completed"
    return "Reading"


def set_reading_page(user, book, page, reading_status=None):
    """
    Set ``user``'s page in ``book`` everywhere: their own copy (tracking the
    book if they weren't) and every club of theirs reading it. The clubs'
    reading status follows the page unless ``reading_status`` is given.
    Returns the UserBook.
    """
    page = clamp_page(page)
    user_book, _ = UserBook.objects.get_or_create(user=user, book=book)
    user_book.page_num = page
    if page > 0 and not user_book.date_started:
        user_book.date_started = date.today()
    user_book.save(update_fields=["page_num", "date_started"])
    sync_reading_page(user, book, page, reading_status or club_status_for(page, book_page_count(book)))
    return user_book


def sync_reading_page(user, book, page, reading_status=None):
    """
    Set ``user``'s page (and optionally status) in ``book`` for every club of
    theirs currently reading it. Returns how many memberships changed.
    """
    if book is None:
        return 0
    changes = {"current_page": max(int(page), 0)}
    if reading_status in dict(ClubMember.READING_STATUS_CHOICES):
        changes["reading_status"] = reading_status
    return ClubMember.objects.filter(user=user, club__book=book).update(**changes)


def is_spoiler(page_num, viewer_page):
    """A page-tagged post or comment is a spoiler for anyone who hasn't reached that page."""
    return bool(page_num) and (viewer_page or 0) < page_num
