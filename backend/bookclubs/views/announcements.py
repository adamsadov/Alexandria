"""Club announcements: anyone who can see the club reads them; admins write them."""
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import generics, permissions, status
from rest_framework.response import Response

from library.models import Announcement, BookClub
from library.schema import MessageSerializer

from ..permissions import IsClubAdmin, get_visible_club, require_admin
from ..queries import announcements_queryset
from ..serializers import AnnouncementSerializer


class AnnouncementListView(generics.ListAPIView):
    """Pinned first, then newest."""
    serializer_class = AnnouncementSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        club = get_visible_club(self.request.user, self.kwargs["club_id"])
        return announcements_queryset().filter(club=club)


class AnnouncementCreateView(generics.CreateAPIView):
    serializer_class = AnnouncementSerializer
    permission_classes = [permissions.IsAuthenticated, IsClubAdmin]

    def perform_create(self, serializer):
        club = get_object_or_404(BookClub, id=self.kwargs["club_id"])
        serializer.save(club=club, created_by=self.request.user)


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


@extend_schema(request=None, responses=MessageSerializer)
class AnnouncementDeleteView(AdminAnnouncementMixin, generics.DestroyAPIView):
    action_name = "delete announcements"

    def destroy(self, request, *args, **kwargs):
        self.get_object().delete()
        return Response({"message": "Announcement deleted successfully"}, status=status.HTTP_200_OK)
