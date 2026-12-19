"""
A reader's notifications (#75): friend requests for them, and theirs that
were accepted. Club invites and announcements will join them later.

    GET  /api/notifications/                  newest first, with the unread count
    GET  /api/notifications/unread/           just the count (the header asks often)
    POST /api/notifications/read/             mark them all read, or {"ids": [...]}

A friend request notification carries its request, so the bell can offer
Accept and Decline while it's waiting and say how it ended once it isn't.
"""
from django.utils import timezone

from library.models import Notification

#: How many the list sends; older ones are still kept
PAGE_SIZE = 30


def notifications_for(user):
    return (Notification.objects.filter(recipient=user)
            .exclude(actor__is_active=False)
            .select_related("actor", "request"))


def unread_count(user):
    return notifications_for(user).filter(read_on__isnull=True).count()


def mark_read(user, ids=None):
    notes = notifications_for(user).filter(read_on__isnull=True)
    if ids is not None:
        notes = notes.filter(id__in=ids)
    return Notification.objects.filter(id__in=notes.values("id")).update(read_on=timezone.now())
