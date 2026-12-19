"""
Club invites: a member asks a reader to join their club.

    invite    Any member can invite, unless the owners turned that off
              (BookClub.members_can_invite), then only owners can. Public
              clubs too, as a nudge. The reader gets a notification.
    accept    They join the club, and whoever invited them hears about it.
    decline   Quietly. The club can't invite them again for REINVITE_AFTER.
    cancel    The inviter, or an owner, takes it back; the notification goes.
    expiry    An invite lapses after INVITE_LIFETIME unanswered.

One pending invite per club and reader, whoever sent it (a database
constraint). Invites are UserRequest rows of kind club_invite, the same
table friend requests use (social/friends.py).

Joining a private club takes an invite: JoinClubView accepts yours if you
have one. Joining a public club you were invited to accepts the invite too.
"""
from datetime import timedelta

from django.db import IntegrityError, transaction
from django.db.models import Count, IntegerField, OuterRef, Subquery, Value
from django.db.models.functions import Coalesce
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied

from library.models import ClubMember, Notification, NotificationKind, RequestKind, RequestStatus, UserRequest

INVITE_LIFETIME = timedelta(days=30)
REINVITE_AFTER = timedelta(days=7)


class InviteProblem(Exception):
    """Something the reader can't do, in words they can read."""


def club_invites():
    return UserRequest.objects.filter(kind=RequestKind.CLUB_INVITE)


def expire_stale():
    """Invites past their date are expired (done lazily, whenever invites are read or changed)."""
    club_invites().filter(status=RequestStatus.PENDING, expires_on__lte=timezone.now()).update(
        status=RequestStatus.EXPIRED)


def pending_invites():
    return club_invites().filter(status=RequestStatus.PENDING, expires_on__gt=timezone.now())


def membership(club, user):
    return ClubMember.objects.filter(club=club, user=user).first()


def can_invite(club, user):
    member = membership(club, user)
    return bool(member and (member.is_admin or club.members_can_invite))


def require_inviter(club, user):
    member = membership(club, user)
    if member is None:
        raise PermissionDenied("Only members can invite readers to this club.")
    if not (member.is_admin or club.members_can_invite):
        raise PermissionDenied("Only the club's owners can invite readers.")


def invite(sender, club, recipient):
    """``sender`` invites ``recipient`` to ``club``."""
    require_inviter(club, sender)
    if recipient.pk == sender.pk:
        raise InviteProblem("You're already in this club.")
    if not recipient.is_active or "@" in recipient.username:
        raise InviteProblem("That reader can't be found.")
    with transaction.atomic():
        expire_stale()
        if ClubMember.objects.filter(club=club, user=recipient).exists():
            raise InviteProblem(f"{recipient.username} is already a member.")
        if pending_invites().filter(club=club, recipient=recipient).exists():
            raise InviteProblem(f"{recipient.username} has already been invited.")
        turned_down = club_invites().filter(
            club=club, recipient=recipient, status=RequestStatus.DECLINED,
            responded_on__gt=timezone.now() - REINVITE_AFTER,
        ).exists()
        if turned_down:
            raise InviteProblem(f"{recipient.username} was invited recently. Give it a few days.")
        try:
            with transaction.atomic():
                request = UserRequest.objects.create(kind=RequestKind.CLUB_INVITE, sender=sender, recipient=recipient,
                                                     club=club, expires_on=timezone.now() + INVITE_LIFETIME)
        except IntegrityError:  # two invites at once: the first one won
            raise InviteProblem(f"{recipient.username} has already been invited.")
        Notification.objects.create(recipient=recipient, actor=sender, request=request,
                                    kind=NotificationKind.CLUB_INVITE)
    return request


def _clear_news(request):
    request.notifications.filter(read_on__isnull=True).update(read_on=timezone.now())


def _join(request):
    """Accept ``request`` (pending): the member, and a notification for whoever invited them."""
    request.status = RequestStatus.ACCEPTED
    request.responded_on = timezone.now()
    request.save(update_fields=["status", "responded_on"])
    ClubMember.objects.get_or_create(club=request.club, user=request.recipient)
    _clear_news(request)
    if request.sender.is_active:
        Notification.objects.create(recipient=request.sender, actor=request.recipient, request=request,
                                    kind=NotificationKind.CLUB_INVITE_ACCEPTED)


def _invite_for(user, invite_id):
    request = (club_invites().select_for_update(of=("self",)).select_related("club", "sender", "recipient")
               .filter(id=invite_id, recipient=user).first())
    if request is None:
        raise UserRequest.DoesNotExist
    if request.status == RequestStatus.EXPIRED:
        raise InviteProblem("That invite has expired. Ask for a new one.")
    if request.status != RequestStatus.PENDING:
        raise InviteProblem("That invite has already been answered.")
    return request


def accept(user, invite_id):
    """``user`` accepts an invite: they're in the club."""
    expire_stale()  # outside the transaction, so it sticks even when answering fails
    with transaction.atomic():
        request = _invite_for(user, invite_id)
        _join(request)
    return request


def decline(user, invite_id):
    """``user`` turns an invite down (nobody is told)."""
    expire_stale()
    with transaction.atomic():
        request = _invite_for(user, invite_id)
        request.status = RequestStatus.DECLINED
        request.responded_on = timezone.now()
        request.save(update_fields=["status", "responded_on"])
        _clear_news(request)
    return request


def cancel(user, club, invite_id):
    """Take back an invite: whoever sent it, or one of the club's owners."""
    with transaction.atomic():
        request = pending_invites().select_for_update().filter(id=invite_id, club=club).first()
        if request is None:
            raise UserRequest.DoesNotExist
        member = membership(club, user)
        if request.sender_id != user.pk and not (member and member.is_admin):
            raise PermissionDenied("Only whoever sent the invite, or an owner, can take it back.")
        request.status = RequestStatus.CANCELLED
        request.save(update_fields=["status"])
        request.notifications.all().delete()


def accept_on_join(club, user):
    """``user`` is joining ``club``: their pending invite, if any, is accepted (True if there was one)."""
    expire_stale()
    request = pending_invites().select_related("club", "sender", "recipient").filter(club=club, recipient=user).first()
    if request is None:
        return False
    _join(request)
    return True


def sent_invites(club, user):
    """The club's pending invites ``user`` may see: all of them for owners, their own for members."""
    expire_stale()
    invites = pending_invites().filter(club=club).select_related("recipient", "sender")
    member = membership(club, user)
    if not (member and member.is_admin):
        invites = invites.filter(sender=user)
    return invites


def my_invites(user):
    """Invites waiting on ``user``, newest first."""
    expire_stale()
    members = (ClubMember.objects.filter(club=OuterRef("club")).order_by().values("club")
               .annotate(n=Count("id")).values("n"))
    return (pending_invites().filter(recipient=user, club__isnull=False)
            .select_related("club", "sender", "club__book")
            .annotate(member_total=Coalesce(Subquery(members, output_field=IntegerField()), Value(0))))


def candidate_status(club, readers):
    """For reader cards: "member", "invited" or "none" in ``club``, by reader id (two queries)."""
    ids = [r["id"] for r in readers]
    members = set(ClubMember.objects.filter(club=club, user_id__in=ids).values_list("user_id", flat=True))
    invited = set(pending_invites().filter(club=club, recipient_id__in=ids).values_list("recipient_id", flat=True))
    return {i: "member" if i in members else "invited" if i in invited else "none" for i in ids}
