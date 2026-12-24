"""Membership: join, leave, mute, the member list, and your reading progress in a club."""
from django.db import transaction
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from library.models import BookClub, ClubMember
from library.schema import MessageSerializer

from .. import invites
from ..mute import mute_data, mute_until
from ..permissions import get_visible_club, require_admin
from ..progress import clamp_page, set_reading_page, sync_reading_page
from ..serializers import (
    ClubMemberSerializer, MemberManageSerializer, MemberProgressSerializer, MuteChoiceSerializer, MuteStateSerializer,
)


class JoinClubView(APIView):
    """Join a club. A private one takes an invite (bookclubs/invites.py); joining accepts yours."""
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(request=None, responses={201: MessageSerializer})
    def post(self, request, pk):
        club = get_object_or_404(BookClub, pk=pk)
        if ClubMember.objects.filter(club=club, user=request.user).exists():
            return Response({"error": "You are already a member of this club."},
                            status=status.HTTP_400_BAD_REQUEST)
        with transaction.atomic():
            if invites.accept_on_join(club, request.user):
                return Response({"message": f"You have successfully joined {club.name}"},
                                status=status.HTTP_201_CREATED)
            if club.is_private:
                return Response({"error": "This is a private club. You need an invitation to join."},
                                status=status.HTTP_403_FORBIDDEN)
            ClubMember.objects.create(club=club, user=request.user)
        return Response({"message": f"You have successfully joined {club.name}"}, status=status.HTTP_201_CREATED)


class LeaveClubView(APIView):
    """Leave a club. The last member to leave deletes it; the last owner to leave passes it on."""
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(request=None, responses=MessageSerializer)
    def post(self, request, pk):
        club = get_object_or_404(BookClub, pk=pk)
        leaving = ClubMember.objects.filter(club=club, user=request.user).first()
        deleted, _ = ClubMember.objects.filter(club=club, user=request.user).delete()
        # The last owner leaving hands the club to whoever has been in it longest
        if leaving and leaving.is_admin and not ClubMember.objects.filter(club=club, is_admin=True).exists():
            heir = ClubMember.objects.filter(club=club).order_by("join_date", "id").first()
            if heir:
                heir.is_admin = True
                heir.save(update_fields=["is_admin"])
        if not deleted:
            return Response({"error": "You are not a member of this club."}, status=status.HTTP_400_BAD_REQUEST)

        if not ClubMember.objects.filter(club=club).exists():
            name = club.name
            club.delete()
            return Response({"message": f"You have left {name}. The club has been deleted as it has no more members."})
        return Response({"message": f"You have left {club.name}"})


class MuteClubView(APIView):
    """Stop (POST) or bring back (DELETE) this club's notifications, for you only (bookclubs/mute.py)."""
    permission_classes = [permissions.IsAuthenticated]

    def answer(self, request, club_id, muted_until):
        changed = ClubMember.objects.filter(club_id=club_id, user=request.user).update(muted_until=muted_until)
        if not changed:
            return Response({"error": "You are not a member of this club."}, status=status.HTTP_404_NOT_FOUND)
        return Response(MuteStateSerializer({"mute": mute_data(muted_until)}).data)

    @extend_schema(request=MuteChoiceSerializer, responses=MuteStateSerializer)
    def post(self, request, club_id):
        choice = MuteChoiceSerializer(data=request.data)
        choice.is_valid(raise_exception=True)
        return self.answer(request, club_id, mute_until(choice.validated_data["until"]))

    @extend_schema(request=None, responses=MuteStateSerializer)
    def delete(self, request, club_id):
        return self.answer(request, club_id, None)


class ClubMemberView(generics.ListAPIView):
    serializer_class = ClubMemberSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        club = get_visible_club(self.request.user, self.kwargs["club_id"])
        return ClubMember.objects.filter(club=club).select_related("user").order_by("id")


class MemberProgressView(APIView):
    """GET /clubs/<club_id>/progress/: your reading status and page in this club."""
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(responses=MemberProgressSerializer)
    def get(self, request, club_id):
        club = get_object_or_404(BookClub, id=club_id)
        member = ClubMember.objects.filter(club=club, user=request.user).first()
        if member is None:
            return Response({"error": "You are not a member of this club."}, status=status.HTTP_403_FORBIDDEN)
        return Response(MemberProgressSerializer(member).data)


class UpdateMemberProgressView(APIView):
    """
    POST /clubs/<club_id>/progress/update/ {"reading_status", "current_page"}.
    An unknown status or a non-numeric page is ignored. The app now uses
    PATCH /api/progress/<book_id>/ instead; this stays for older clients and
    saves the page in the same places.
    """
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(request=MemberProgressSerializer(partial=True), responses=MemberProgressSerializer)
    def post(self, request, club_id):
        club = get_object_or_404(BookClub, id=club_id)
        member = ClubMember.objects.filter(club=club, user=request.user).first()
        if member is None:
            return Response({"error": "You are not a member of this club"}, status=status.HTTP_403_FORBIDDEN)

        reading_status = request.data.get("reading_status")
        if reading_status in dict(ClubMember.READING_STATUS_CHOICES):
            member.reading_status = reading_status

        page_given = False
        current_page = request.data.get("current_page")
        if current_page is not None:
            try:
                member.current_page = clamp_page(current_page)
                page_given = True
            except (TypeError, ValueError):
                pass

        member.save()
        if club.book_id and page_given:
            # Your page everywhere: your own copy and every club of yours reading this book
            set_reading_page(request.user, club.book, member.current_page, member.reading_status)
        elif club.book_id:
            sync_reading_page(request.user, club.book, member.current_page, member.reading_status)
        return Response(MemberProgressSerializer(member).data)


class ManageMemberView(APIView):
    """
    Owners managing the people in their club (the API calls owners admins):
      PATCH  /clubs/<club_id>/members/<member_id>/ {"is_admin": true}  make them an owner too, or not
      DELETE /clubs/<club_id>/members/<member_id>/                      remove them from the club
    A club always keeps at least one owner, and owners step down rather than remove themselves.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get_member(self, request, club_id, member_id, action):
        club = get_object_or_404(BookClub, id=club_id)
        require_admin(club, request.user, action)
        return get_object_or_404(ClubMember.objects.select_related("user"), id=member_id, club=club)

    @extend_schema(request=MemberManageSerializer, responses=ClubMemberSerializer)
    def patch(self, request, club_id, member_id):
        member = self.get_member(request, club_id, member_id, "change who runs the club")
        body = MemberManageSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        make_owner = body.validated_data["is_admin"]
        if not make_owner and member.is_admin and not ClubMember.objects.filter(
                club_id=club_id, is_admin=True).exclude(id=member.id).exists():
            return Response({"error": "A club needs at least one owner. Make someone else an owner first."},
                            status=status.HTTP_400_BAD_REQUEST)
        member.is_admin = make_owner
        member.save(update_fields=["is_admin"])
        return Response(ClubMemberSerializer(member).data)

    @extend_schema(request=None, responses={204: None})
    def delete(self, request, club_id, member_id):
        member = self.get_member(request, club_id, member_id, "remove members")
        if member.user_id == request.user.id:
            return Response({"error": "Use Leave to step out of the club yourself."},
                            status=status.HTTP_400_BAD_REQUEST)
        if member.is_admin:
            return Response({"error": "Remove their owner role first."}, status=status.HTTP_400_BAD_REQUEST)
        member.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
