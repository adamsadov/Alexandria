from rest_framework import serializers

from accounts.serializers import ReaderBriefSerializer, RelationshipSerializer  # noqa: F401 (re-exported)
from library.models import Notification, NotificationKind, RequestStatus


class SendFriendRequestSerializer(serializers.Serializer):
    user_id = serializers.IntegerField()


class FriendRequestSerializer(serializers.Serializer):
    """A friend request, from the side of whoever's looking: ``reader`` is the other person."""
    id = serializers.IntegerField()
    created_on = serializers.DateTimeField()
    reader = ReaderBriefSerializer()


class FriendRequestsSerializer(serializers.Serializer):
    incoming = FriendRequestSerializer(many=True)
    outgoing = FriendRequestSerializer(many=True)


class NotificationRequestSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    status = serializers.ChoiceField(choices=RequestStatus.choices,
                                     help_text="For the recipient: pending, accepted or declined")


class NotificationSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    kind = serializers.ChoiceField(choices=NotificationKind.choices)
    created_on = serializers.DateTimeField()
    read = serializers.BooleanField()
    actor = ReaderBriefSerializer(allow_null=True)
    request = NotificationRequestSerializer(allow_null=True)


class NotificationListSerializer(serializers.Serializer):
    unread = serializers.IntegerField()
    results = NotificationSerializer(many=True)


class UnreadSerializer(serializers.Serializer):
    unread = serializers.IntegerField()


class MarkReadSerializer(serializers.Serializer):
    ids = serializers.ListField(child=serializers.IntegerField(), required=False,
                                help_text="Leave out to mark them all read")


class MarkedSerializer(serializers.Serializer):
    marked = serializers.IntegerField()
    unread = serializers.IntegerField()


def brief(user):
    if user is None:
        return None
    return {"id": user.id, "username": user.username, "profile_pic": user.profile_pic or None}


def notification_data(note):
    request = note.request
    return {
        "id": note.id,
        "kind": note.kind,
        "created_on": note.created_on,
        "read": note.read_on is not None,
        "actor": brief(note.actor),
        "request": {"id": request.id, "status": request.status} if request else None,
    }
