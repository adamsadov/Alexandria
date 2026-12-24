"""
Club announcements: anyone who can see the club reads them; admins write
them. A new one lands in every other member's noticeboard (#75), unless
they've muted the club (#81).

Each can come down on its own (#76): the board shows the live ones, and
owners can ask for the past ones (?past=1) to put one back up. Taking one
down moves it to the past ones; deleting it is for good.
"""
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics, permissions, status
from rest_framework.response import Response

from library.models import Announcement, BookClub, ClubMember, Notification, NotificationKind
from library.schema import MessageSerializer

from ..mute import hears_club
from ..permissions import IsClubAdmin, get_visible_club, require_admin
from ..queries import announcements_queryset
from ..serializers import AnnouncementSerializer


@extend_schema(parameters=[OpenApiParameter(
    "past", bool, description="Owners only: the announcements that have come down, most recently first")])
class AnnouncementListView(generics.ListAPIView):
    """What's on the board, pinned first, then newest."""
    serializer_class = AnnouncementSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        club = get_visible_club(self.request.user, self.kwargs["club_id"])
        announcements = announcements_queryset().filter(club=club)
        if self.request.query_params.get("past") in ("1", "true"):
            require_admin(club, self.request.user, "see past announcements")
            return announcements.past().order_by("-expires_on", "-id")
        return announcements.live()


class AnnouncementCreateView(generics.CreateAPIView):
    serializer_class = AnnouncementSerializer
    permission_classes = [permissions.IsAuthenticated, IsClubAdmin]

    def perform_create(self, serializer):
        club = get_object_or_404(BookClub, id=self.kwargs["club_id"])
        with transaction.atomic():
            announcement = serializer.save(club=club, created_by=self.request.user)
            notify_members(announcement)


def notify_members(announcement):
    """Tell every active member but the one who posted it and those who muted the club; one insert."""
    readers = (ClubMember.objects.filter(hears_club(), club_id=announcement.club_id, user__is_active=True)
               .exclude(user_id=announcement.created_by_id)
               .values_list("user_id", flat=True))
    Notification.objects.bulk_create(
        Notification(recipient_id=reader, actor_id=announcement.created_by_id,
                     announcement=announcement, kind=NotificationKind.ANNOUNCEMENT)
        for reader in readers
    )


class AdminAnnouncementMixin:
    """Look up the announcement, then require the user to admin its club."""
    permission_classes = [permissions.IsAuthenticated]
    queryset = Announcement.objects.select_related("club", "created_by")
    action_name = "change announcements"

    def get_object(self):
        announcement = super().get_object()
        require_admin(announcement.club, self.request.user, self.action_name)
        return announcement


class AnnouncementUpdateView(AdminAnnouncementMixin, generics.UpdateAPIView):
    """PUT or PATCH: title, content, is_pinned. Fields left out keep their value."""
    serializer_class = AnnouncementSerializer
    action_name = "update announcements"

    def put(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)


@extend_schema(request=None, responses=AnnouncementSerializer)
class AnnouncementTakeDownView(AdminAnnouncementMixin, generics.GenericAPIView):
    """Off the board now (and unpinned), into the past ones; an owner can put it back up."""
    serializer_class = AnnouncementSerializer
    action_name = "take announcements down"

    def post(self, request, *args, **kwargs):
        announcement = self.get_object()
        announcement.expires_on = timezone.now()
        announcement.is_pinned = False
        announcement.save(update_fields=["expires_on", "is_pinned"])
        return Response(self.get_serializer(announcement).data)


@extend_schema(request=None, responses=MessageSerializer)
class AnnouncementDeleteView(AdminAnnouncementMixin, generics.DestroyAPIView):
    action_name = "delete announcements"

    def destroy(self, request, *args, **kwargs):
        self.get_object().delete()
        return Response({"message": "Announcement deleted successfully"}, status=status.HTTP_200_OK)
