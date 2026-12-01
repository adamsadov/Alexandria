"""Membership: join, leave, the member list, and your reading progress in a club."""
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from library.models import BookClub, ClubMember
from library.schema import MessageSerializer

from ..permissions import get_visible_club
from ..serializers import ClubMemberSerializer, MemberProgressSerializer


class JoinClubView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(request=None, responses={201: MessageSerializer})
    def post(self, request, pk):
        club = get_object_or_404(BookClub, pk=pk)
        if club.is_private:
            return Response({"error": "This is a private club. You need an invitation to join."},
                            status=status.HTTP_403_FORBIDDEN)
        if ClubMember.objects.filter(club=club, user=request.user).exists():
            return Response({"error": "You are already a member of this club."},
                            status=status.HTTP_400_BAD_REQUEST)
        ClubMember.objects.create(club=club, user=request.user)
        return Response({"message": f"You have successfully joined {club.name}"}, status=status.HTTP_201_CREATED)


class LeaveClubView(APIView):
    """Leave a club. The last member to leave deletes it."""
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(request=None, responses=MessageSerializer)
    def post(self, request, pk):
        club = get_object_or_404(BookClub, pk=pk)
        deleted, _ = ClubMember.objects.filter(club=club, user=request.user).delete()
        if not deleted:
            return Response({"error": "You are not a member of this club."}, status=status.HTTP_400_BAD_REQUEST)

        if not ClubMember.objects.filter(club=club).exists():
            name = club.name
            club.delete()
            return Response({"message": f"You have left {name}. The club has been deleted as it has no more members."})
        return Response({"message": f"You have left {club.name}"})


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
    An unknown status or a non-numeric page is ignored.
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

        current_page = request.data.get("current_page")
        if current_page is not None:
            try:
                member.current_page = max(int(current_page), 0)
            except (TypeError, ValueError):
                pass

        member.save()
        return Response(MemberProgressSerializer(member).data)
