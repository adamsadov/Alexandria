"""
Muting a club (#81): its notifications stop, and you stay a member.

    POST   /api/bookclubs/clubs/<id>/mute/  {"until": "week" | "forever"}
    DELETE /api/bookclubs/clubs/<id>/mute/

Both change your own membership only. ``ClubMember.muted_until`` holds it:
null or past is not muted, and "until I unmute" is FOREVER, so a week runs
out by itself. Whatever notifies a whole club goes through notify.notify_club,
which picks its readers with ``.filter(hears_club())``. Notifications about you (an invite, a friend
request) don't look at it. Leaving the club deletes the membership, and the
mute with it.
"""
from datetime import datetime, timedelta, timezone as tz

from django.db.models import Q
from django.utils import timezone

WEEK = timedelta(days=7)
#: "Until I unmute"
FOREVER = datetime(2999, 1, 1, tzinfo=tz.utc)


def hears_club():
    """Memberships (ClubMember) that aren't muted right now"""
    return ~is_muted()


def is_muted():
    return Q(muted_until__isnull=False, muted_until__gt=timezone.now())


def mute_until(choice):
    return timezone.now() + WEEK if choice == "week" else FOREVER


def mute_data(muted_until):
    """What the app is told: null when it isn't muted, else when it ends (null: when you unmute)"""
    if muted_until is None or muted_until <= timezone.now():
        return None
    return {"until": None if muted_until >= FOREVER else muted_until}
