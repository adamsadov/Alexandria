"""
Club invites (bookclubs/invites.py).

    GET    /clubs/<id>/invites/                 pending invites you sent (owners: all of them)
    POST   /clubs/<id>/invites/  {"user_id"}    invite a reader (30 an hour)
    DELETE /clubs/<id>/invites/<invite_id>/     take one back
    GET    /clubs/<id>/invites/candidates/?q=   readers to invite: your friends, or a search,
                                                each marked member / invited / none
    GET    /invites/                            invites waiting on you
    POST   /invites/<id>/accept/                join the club (decline/ too)

Problems answer 400 {"detail": "..."} in words the reader can be shown.
"""
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import permissions, serializers, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from accounts.people import friends_of, search_readers
from accounts.serializers import ReaderBriefSerializer, ReaderCardSerializer
from library.models import User, UserRequest

from .. import invites
from ..permissions import get_visible_club, is_member


def problem(message):
    return Response({"detail": message}, status=status.HTTP_400_BAD_REQUEST)


def gone():
    return Response({"detail": "That invite isn't there any more."}, status=status.HTTP_404_NOT_FOUND)


def brief(user):
    return {"id": user.id, "username": user.username, "profile_pic": user.profile_pic or None}


def club_preview(club, member_count):
    """What an invited reader may see of a club before joining (private ones too): no posts."""
    return {
        "id": club.id,
        "name": club.name,
        "club_image": club.club_image or None,
        "is_private": club.is_private,
        "member_count": member_count,
        "book_title": club.book.title if club.book_id else None,
    }


class ClubPreviewSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()
    club_image = serializers.CharField(allow_null=True)
    is_private = serializers.BooleanField()
    member_count = serializers.IntegerField()
    book_title = serializers.CharField(allow_null=True)


class SentInviteSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    created_on = serializers.DateTimeField()
    expires_on = serializers.DateTimeField()
    reader = ReaderBriefSerializer(help_text="Who was invited")
    sender = ReaderBriefSerializer()


class MyInviteSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    created_on = serializers.DateTimeField()
    expires_on = serializers.DateTimeField()
    sender = ReaderBriefSerializer()
    club = ClubPreviewSerializer()


class InviteCandidateSerializer(ReaderCardSerializer):
    club_status = serializers.ChoiceField(choices=["member", "invited", "none"])


class SendInviteSerializer(serializers.Serializer):
    user_id = serializers.IntegerField()


class JoinedSerializer(serializers.Serializer):
    club_id = serializers.IntegerField()
    message = serializers.CharField()


def sent_data(r):
    return {"id": r.id, "created_on": r.created_on, "expires_on": r.expires_on,
            "reader": brief(r.recipient), "sender": brief(r.sender)}


class ClubInvitesView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    throttle_scope = "club-invite"

    def get_throttles(self):
        return [ScopedRateThrottle()] if self.request.method == "POST" else []

    def club(self, club_id):
        club = get_visible_club(self.request.user, club_id)
        if not is_member(club, self.request.user):
            raise PermissionDenied("Only members can see this club's invites.")
        return club

    @extend_schema(responses=SentInviteSerializer(many=True))
    def get(self, request, club_id):
        return Response([sent_data(r) for r in invites.sent_invites(self.club(club_id), request.user)])

    @extend_schema(request=SendInviteSerializer, responses={201: SentInviteSerializer})
    def post(self, request, club_id):
        club = self.club(club_id)
        data = SendInviteSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        recipient = get_object_or_404(User.objects.filter(is_active=True).exclude(username__contains="@"),
                                      pk=data.validated_data["user_id"])
        try:
            request_ = invites.invite(request.user, club, recipient)
        except invites.InviteProblem as e:
            return problem(str(e))
        return Response(sent_data(request_), status=status.HTTP_201_CREATED)


class ClubInviteDetailView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(responses={204: None})
    def delete(self, request, club_id, pk):
        club = get_visible_club(request.user, club_id)
        try:
            invites.cancel(request.user, club, pk)
        except UserRequest.DoesNotExist:
            return gone()
        return Response(status=status.HTTP_204_NO_CONTENT)


class InviteCandidatesView(APIView):
    """Readers you could invite: with ?q=, a search by name; without, your friends."""
    permission_classes = [permissions.IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "reader-search"

    @extend_schema(parameters=[OpenApiParameter("q", str, required=False)],
                   responses=InviteCandidateSerializer(many=True))
    def get(self, request, club_id):
        club = get_visible_club(request.user, club_id)
        invites.require_inviter(club, request.user)
        q = request.query_params.get("q", "").strip()
        readers = search_readers(request.user, q, 20) if q else friends_of(request.user)
        status_of = invites.candidate_status(club, readers)
        return Response([{**r, "club_status": status_of[r["id"]]} for r in readers])


class MyInvitesView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(responses=MyInviteSerializer(many=True))
    def get(self, request):
        return Response([{"id": r.id, "created_on": r.created_on, "expires_on": r.expires_on,
                          "sender": brief(r.sender), "club": club_preview(r.club, r.member_total)}
                         for r in invites.my_invites(request.user)])


class AnswerInviteView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(request=None, responses=JoinedSerializer, operation_id="bookclubs_invites_answer")
    def post(self, request, pk, action):
        try:
            if action == "accept":
                invite = invites.accept(request.user, pk)
                return Response({"club_id": invite.club_id, "message": f"Welcome to {invite.club.name}"})
            invite = invites.decline(request.user, pk)
            return Response({"club_id": invite.club_id, "message": "Invite declined"})
        except UserRequest.DoesNotExist:
            return gone()
        except invites.InviteProblem as e:
            return problem(str(e))
