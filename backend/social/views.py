"""
Friend requests (social/friends.py) and notifications (social/notifications.py).

    GET    /api/friends/requests/                   {incoming, outgoing}
    POST   /api/friends/requests/  {"user_id": 7}   ask (or accept theirs)
    POST   /api/friends/requests/<id>/accept/       (decline/, cancel/)
    GET    /api/friends/with/<user_id>/             where you stand with them
    DELETE /api/friends/with/<user_id>/             unfriend

Every change answers with where you now stand with that reader,
{"status": "none" | "friends" | "request_sent" | "request_received", "request_id"},
or 400 {"detail": "..."} in words the reader can be shown.
"""
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from library.models import User, UserRequest

from . import friends, notifications
from .serializers import (FriendRequestsSerializer, MarkedSerializer, MarkReadSerializer, NotificationListSerializer,
                          RelationshipSerializer, SendFriendRequestSerializer, UnreadSerializer, brief,
                          notification_data)


def problem(message):
    return Response({"detail": message}, status=status.HTTP_400_BAD_REQUEST)


def findable(user_id):
    return get_object_or_404(User.objects.filter(is_active=True).exclude(username__contains="@"), pk=user_id)


class FriendRequestsView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_scope = "friend-request"

    def get_throttles(self):
        return [ScopedRateThrottle()] if self.request.method == "POST" else []

    @extend_schema(responses=FriendRequestsSerializer)
    def get(self, request):
        return Response({
            "incoming": [{"id": r.id, "created_on": r.created_on, "reader": brief(r.sender)}
                         for r in friends.incoming(request.user)],
            "outgoing": [{"id": r.id, "created_on": r.created_on, "reader": brief(r.recipient)}
                         for r in friends.outgoing(request.user)],
        })

    @extend_schema(request=SendFriendRequestSerializer, responses=RelationshipSerializer)
    def post(self, request):
        data = SendFriendRequestSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        try:
            return Response(friends.send(request.user, findable(data.validated_data["user_id"])))
        except friends.FriendshipProblem as e:
            return problem(str(e))


class FriendRequestActionView(APIView):
    permission_classes = [IsAuthenticated]
    actions = {"accept": friends.accept, "decline": friends.decline, "cancel": friends.cancel}

    @extend_schema(request=None, responses=RelationshipSerializer, operation_id="friends_requests_answer")
    def post(self, request, pk, action):
        try:
            return Response(self.actions[action](request.user, pk))
        except UserRequest.DoesNotExist:
            return Response({"detail": "That request isn't there any more."}, status=status.HTTP_404_NOT_FOUND)
        except friends.FriendshipProblem as e:
            return problem(str(e))


class FriendshipView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses=RelationshipSerializer)
    def get(self, request, user_id):
        return Response(friends.relationship(request.user, get_object_or_404(User, pk=user_id)))

    @extend_schema(responses=RelationshipSerializer)
    def delete(self, request, user_id):
        try:
            return Response(friends.unfriend(request.user, get_object_or_404(User, pk=user_id)))
        except friends.FriendshipProblem as e:
            return problem(str(e))


class NotificationsView(APIView):
    """Your newest notifications, and how many are unread."""
    permission_classes = [IsAuthenticated]

    @extend_schema(responses=NotificationListSerializer)
    def get(self, request):
        notes = notifications.notifications_for(request.user)[:notifications.PAGE_SIZE]
        return Response({"unread": notifications.unread_count(request.user),
                         "results": [notification_data(n) for n in notes]})


class UnreadNotificationsView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses=UnreadSerializer)
    def get(self, request):
        return Response({"unread": notifications.unread_count(request.user)})


class MarkNotificationsReadView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(request=MarkReadSerializer, responses=MarkedSerializer)
    def post(self, request):
        data = MarkReadSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        marked = notifications.mark_read(request.user, data.validated_data.get("ids"))
        return Response({"marked": marked, "unread": notifications.unread_count(request.user)})
