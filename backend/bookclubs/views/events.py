"""Club events and their .ics files (bookclubs/events.py says how they work)."""
from django.db import transaction
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils.text import slugify
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import generics, permissions
from rest_framework.views import APIView

from library.models import ClubEvent, NotificationKind

from ..events import calendar_file
from ..notify import notify_club
from ..permissions import IsClubAdmin, get_visible_club
from ..serializers import ClubEventSerializer


def club_events(club_id):
    return (ClubEvent.objects.filter(club_id=club_id)
            .select_related("created_by", "milestone").prefetch_related("links"))


class ClubEventsMixin:
    serializer_class = ClubEventSerializer
    pagination_class = None

    def get_permissions(self):
        owners_only = self.request.method not in permissions.SAFE_METHODS
        return [permissions.IsAuthenticated(), *([IsClubAdmin()] if owners_only else [])]

    def get_queryset(self):
        club = get_visible_club(self.request.user, self.kwargs["club_id"])
        return club_events(club.id)

    def get_serializer_context(self):
        return {**super().get_serializer_context(), "club_id": self.kwargs.get("club_id")}


class ClubEventListView(ClubEventsMixin, generics.ListCreateAPIView):
    """Every event of the club, soonest first; past ones are in here too."""

    def perform_create(self, serializer):
        club = get_visible_club(self.request.user, self.kwargs["club_id"])
        with transaction.atomic():
            event = serializer.save(club=club, created_by=self.request.user)
            notify_club(club.id, self.request.user.id, NotificationKind.CLUB_EVENT, event=event)


class ClubEventDetailView(ClubEventsMixin, generics.RetrieveUpdateDestroyAPIView):
    http_method_names = ["get", "patch", "delete"]


class ClubEventCalendarView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(responses={(200, "text/calendar"): OpenApiResponse(OpenApiTypes.STR, "The event, as an .ics file")})
    def get(self, request, club_id, pk):
        club = get_visible_club(request.user, club_id)
        event = get_object_or_404(club_events(club.id).select_related("club"), pk=pk)
        response = HttpResponse(calendar_file(event), content_type="text/calendar; charset=utf-8")
        response["Content-Disposition"] = f'attachment; filename="{slugify(event.title) or "event"}.ics"'
        return response
