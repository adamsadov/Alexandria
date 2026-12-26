"""
A reader's notifications (#75): friend requests and club invites for
them, theirs that were accepted, and new announcements and events in their
clubs.

    GET  /api/notifications/                  newest first, with the unread count
    GET  /api/notifications/unread/           just the count (the header asks often)
    POST /api/notifications/read/             mark them all read, or {"ids": [...]}

A request notification carries its request (and, for a club invite, the
club), so the bell can offer Accept and Decline while it's waiting and say
how it ended once it isn't. An announcement notification carries its club
and title, and goes quiet once you've left the club or it has come down (#76);
an event's (#61) does the same, until the event is deleted.
Members who muted the club (bookclubs/mute.py) don't get new ones; those
already here stay, and say the club is muted.
"""
from django.db.models import Exists, OuterRef, Q
from django.db.models.functions import Coalesce
from django.utils import timezone

from bookclubs.mute import is_muted
from library.models import ClubMember, Notification, live_announcement

#: How many the list sends; older ones are still kept
PAGE_SIZE = 30


def notifications_for(user):
    still_member = ClubMember.objects.filter(
        club_id=Coalesce(OuterRef("announcement__club_id"), OuterRef("event__club_id")), user=user)
    return (Notification.objects.filter(recipient=user)
            .exclude(actor__is_active=False)
            .filter(Q(announcement__isnull=True) | live_announcement("announcement__"))
            .filter(Q(announcement__isnull=True, event__isnull=True) | Exists(still_member))
            .annotate(club_muted=Exists(still_member.filter(is_muted())))
            .select_related("actor", "request", "request__club", "announcement", "announcement__club",
                            "event", "event__club"))


def unread_count(user):
    return notifications_for(user).filter(read_on__isnull=True).count()


def mark_read(user, ids=None):
    notes = notifications_for(user).filter(read_on__isnull=True)
    if ids is not None:
        notes = notes.filter(id__in=ids)
    return Notification.objects.filter(id__in=notes.values("id")).update(read_on=timezone.now())
