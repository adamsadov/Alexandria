"""Club events and their .ics files (bookclubs/events.py says how they work)."""
from django.db import transaction
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils.text import slugify
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiResponse, extend_schema
from rest_framework import generics, permissions
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from library.models import ClubEvent, ClubMember, EventReply, NotificationKind

from ..events import calendar_file, is_over
from ..notify import notify_club
from ..permissions import IsClubAdmin, get_visible_club, is_member
from ..serializers import ClubEventSerializer, EventReplyChoiceSerializer


def club_events(club_id):
    return ClubEvent.objects.filter(club_id=club_id).select_related("created_by").prefetch_related(
        "links", "replies__member__user")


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
        member = self.request.user.is_authenticated and is_member(self.kwargs.get("club_id"), self.request.user)
        return {**super().get_serializer_context(), "viewer_is_member": member}


class ClubEventListView(ClubEventsMixin, generics.ListCreateAPIView):
    """Every event of the club, soonest first; past ones are in here too."""

    def perform_create(self, serializer):
        club = get_visible_club(self.request.user, self.kwargs["club_id"])
        with transaction.atomic():
            event = serializer.save(club=club, created_by=self.request.user)
            notify_club(club.id, self.request.user.id, NotificationKind.CLUB_EVENT, event=event)


class ClubEventDetailView(ClubEventsMixin, generics.RetrieveUpdateDestroyAPIView):
    http_method_names = ["get", "patch", "delete"]


class ClubEventReplyView(ClubEventsMixin, generics.GenericAPIView):
    """Say whether you're coming, or take it back. Returns the event."""

    def get_permissions(self):
        return [permissions.IsAuthenticated()]

    def answer(self, change):
        event = self.get_object()
        member = ClubMember.objects.filter(club_id=event.club_id, user=self.request.user).first()
        if member is None:
            raise PermissionDenied("Join the club to say whether you're coming.")
        if is_over(event):
            raise ValidationError({"error": "This event is over."})
        change(event, member)
        return Response(self.get_serializer(self.get_object()).data)

    @extend_schema(request=EventReplyChoiceSerializer, responses=ClubEventSerializer)
    def put(self, request, club_id, pk):
        choice = EventReplyChoiceSerializer(data=request.data)
        choice.is_valid(raise_exception=True)
        return self.answer(lambda event, member: EventReply.objects.update_or_create(
            event=event, member=member, defaults=choice.validated_data))

    @extend_schema(request=None, responses=ClubEventSerializer)
    def delete(self, request, club_id, pk):
        return self.answer(lambda event, member: EventReply.objects.filter(event=event, member=member).delete())


class ClubEventCalendarView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(responses={(200, "text/calendar"): OpenApiResponse(OpenApiTypes.STR, "The event, as an .ics file")})
    def get(self, request, club_id, pk):
        club = get_visible_club(request.user, club_id)
        event = get_object_or_404(club_events(club.id).select_related("club"), pk=pk)
        response = HttpResponse(calendar_file(event), content_type="text/calendar; charset=utf-8")
        # inline, so an iPhone offers to add it; browsers that can't show one save it
        response["Content-Disposition"] = f'inline; filename="{slugify(event.title) or "event"}.ics"'
        return response
