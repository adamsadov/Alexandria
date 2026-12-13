"""
Where a reader is in a book, as the clubs see it.

ClubMember.current_page is the page a member has reached in their club's
current book. Discussions use it to veil spoilers: a post or comment tagged
with a later page shows blurred until the reader says they don't mind.

The club page is the first place a reader can set their page, but not the
last: shelves (and later the reader's own book page) will let them set it
too. Every one of those should go through ``sync_reading_page`` so the page
is the same everywhere: your page in Dune is your page in Dune, in every
club reading it.
"""
from library.models import ClubMember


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
