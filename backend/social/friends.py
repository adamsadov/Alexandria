"""
Becoming friends: sending, accepting, declining and cancelling friend
requests, and unfriending. Every change goes through here, so the request,
the friendship and the notifications always agree.

    send       A asks B; B gets a notification. If B had already asked A,
               this accepts B's request instead (they both want it).
    accept     B says yes: they're friends, and A gets a notification.
    decline    B says no, quietly. A isn't told: to A it still reads
               "Requested" until they cancel it, and after cancelling they
               can't ask again for ASK_AGAIN_AFTER.
    cancel     A takes back a request (pending or quietly declined); B's
               notification about it goes away.
    unfriend   Either of them ends it. No one is told.

Where one reader stands with another (``relationship``) is one of NONE,
FRIENDS, REQUEST_SENT (the viewer asked) or REQUEST_RECEIVED (the other
asked the viewer), with the id of the request it's about.
"""
from datetime import timedelta

from django.db import IntegrityError, transaction
from django.utils import timezone

from library.models import Friendship, Notification, NotificationKind, RequestKind, RequestStatus, UserRequest

NONE = "none"
FRIENDS = "friends"
REQUEST_SENT = "request_sent"
REQUEST_RECEIVED = "request_received"

#: After a declined request is cancelled, how long before the sender can ask again
ASK_AGAIN_AFTER = timedelta(days=7)

#: A sender's request that's still open as far as they know
OPEN_TO_SENDER = (RequestStatus.PENDING, RequestStatus.DECLINED)


class FriendshipProblem(Exception):
    """Something the reader can't do, in words they can read."""


def friend_requests():
    return UserRequest.objects.filter(kind=RequestKind.FRIEND)


def are_friends(a, b):
    pair = Friendship.between(a, b)
    return Friendship.objects.filter(user_one_id=pair.user_one_id, user_two_id=pair.user_two_id).exists()


def open_request(sender, recipient):
    """``sender``'s request to ``recipient`` that still reads "Requested" to the sender."""
    return friend_requests().filter(sender=sender, recipient=recipient, status__in=OPEN_TO_SENDER).first()


def waiting_request(sender, recipient):
    """``sender``'s request to ``recipient`` that's waiting on the recipient."""
    return friend_requests().filter(sender=sender, recipient=recipient, status=RequestStatus.PENDING).first()


def relationship(viewer, other):
    """Where ``viewer`` stands with ``other``: {"status": ..., "request_id": ...}."""
    if are_friends(viewer, other):
        return {"status": FRIENDS, "request_id": None}
    received = waiting_request(other, viewer)
    if received:
        return {"status": REQUEST_RECEIVED, "request_id": received.id}
    sent = open_request(viewer, other)
    if sent:
        return {"status": REQUEST_SENT, "request_id": sent.id}
    return {"status": NONE, "request_id": None}


def _clear_news(request):
    """``request`` is answered: its notification is no longer news."""
    request.notifications.filter(read_on__isnull=True).update(read_on=timezone.now())


def _befriend(request):
    """Accept ``request`` (pending): the friendship, and a notification for whoever asked."""
    request.status = RequestStatus.ACCEPTED
    request.responded_on = timezone.now()
    request.save(update_fields=["status", "responded_on"])
    pair = Friendship.between(request.sender, request.recipient)
    Friendship.objects.get_or_create(user_one_id=pair.user_one_id, user_two_id=pair.user_two_id)
    _clear_news(request)
    Notification.objects.create(recipient=request.sender, actor=request.recipient, request=request,
                                kind=NotificationKind.FRIEND_ACCEPTED)


def send(sender, recipient):
    """``sender`` asks ``recipient`` to be friends (or accepts their request, if they asked first)."""
    if sender.pk == recipient.pk:
        raise FriendshipProblem("You can't send yourself a friend request.")
    if not recipient.is_active or "@" in recipient.username:
        raise FriendshipProblem("That reader can't be found.")
    with transaction.atomic():
        if are_friends(sender, recipient):
            raise FriendshipProblem("You're already friends.")
        if open_request(sender, recipient):
            raise FriendshipProblem("You've already asked. It's waiting for them.")
        theirs = (friend_requests().select_for_update()
                  .filter(sender=recipient, recipient=sender, status=RequestStatus.PENDING).first())
        if theirs:
            _befriend(theirs)
            return relationship(sender, recipient)
        asked_lately = friend_requests().filter(
            sender=sender, recipient=recipient, status=RequestStatus.CANCELLED,
            responded_on__gt=timezone.now() - ASK_AGAIN_AFTER,  # set only if it was declined first
        ).exists()
        if asked_lately:
            raise FriendshipProblem("You asked recently. Give it a few days before asking again.")
        # The recipient once quietly declined this sender, and now asks them: that old one is done with
        friend_requests().filter(sender=recipient, recipient=sender, status=RequestStatus.DECLINED).update(
            status=RequestStatus.CANCELLED)
        try:
            with transaction.atomic():
                request = UserRequest.objects.create(kind=RequestKind.FRIEND, sender=sender, recipient=recipient)
        except IntegrityError:  # a double click: the first one already made it
            raise FriendshipProblem("You've already asked. It's waiting for them.")
        Notification.objects.create(recipient=recipient, actor=sender, request=request,
                                    kind=NotificationKind.FRIEND_REQUEST)
    return relationship(sender, recipient)


def _request_for(user, request_id, *, as_recipient, statuses):
    who = {"recipient": user} if as_recipient else {"sender": user}
    request = (friend_requests().select_for_update().select_related("sender", "recipient")
               .filter(id=request_id, **who).first())
    if request is None:
        raise UserRequest.DoesNotExist
    if request.status not in statuses:
        raise FriendshipProblem("That request has already been answered.")
    return request


def accept(user, request_id):
    """``user`` accepts a friend request sent to them."""
    with transaction.atomic():
        request = _request_for(user, request_id, as_recipient=True, statuses=[RequestStatus.PENDING])
        _befriend(request)
    return relationship(user, request.sender)


def decline(user, request_id):
    """``user`` turns down a friend request sent to them (the sender isn't told)."""
    with transaction.atomic():
        request = _request_for(user, request_id, as_recipient=True, statuses=[RequestStatus.PENDING])
        request.status = RequestStatus.DECLINED
        request.responded_on = timezone.now()
        request.save(update_fields=["status", "responded_on"])
        _clear_news(request)
    return relationship(user, request.sender)


def cancel(user, request_id):
    """``user`` takes back a friend request they sent; its notification goes away."""
    with transaction.atomic():
        request = _request_for(user, request_id, as_recipient=False, statuses=OPEN_TO_SENDER)
        request.status = RequestStatus.CANCELLED  # responded_on stays: it says whether it was declined
        request.save(update_fields=["status"])
        request.notifications.all().delete()
    return relationship(user, request.recipient)


def unfriend(user, other):
    """End the friendship between ``user`` and ``other`` (no one is told)."""
    pair = Friendship.between(user, other)
    deleted, _ = Friendship.objects.filter(user_one_id=pair.user_one_id, user_two_id=pair.user_two_id).delete()
    if not deleted:
        raise FriendshipProblem("You aren't friends.")
    return relationship(user, other)


def incoming(user):
    """Friend requests waiting on ``user``, newest first."""
    return (friend_requests().filter(recipient=user, status=RequestStatus.PENDING, sender__is_active=True)
            .select_related("sender"))


def outgoing(user):
    """Friend requests ``user`` sent that still read "Requested" to them, newest first."""
    return (friend_requests().filter(sender=user, status__in=OPEN_TO_SENDER, recipient__is_active=True)
            .select_related("recipient"))
