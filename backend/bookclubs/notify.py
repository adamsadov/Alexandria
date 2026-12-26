"""Telling a whole club about something new (an announcement, an event)."""
from library.models import ClubMember, Notification

from .mute import hears_club


def notify_club(club_id, actor_id, kind, **about):
    """
    One notification for every active member but whoever did it and those who
    muted the club; one insert. ``about`` is what it points at, e.g.
    ``announcement=announcement``.
    """
    readers = (ClubMember.objects.filter(hears_club(), club_id=club_id, user__is_active=True)
               .exclude(user_id=actor_id)
               .values_list("user_id", flat=True))
    Notification.objects.bulk_create(
        Notification(recipient_id=reader, actor_id=actor_id, kind=kind, **about) for reader in readers
    )
