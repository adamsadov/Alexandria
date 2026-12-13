"""Reading schedules and their milestones: anyone who can see the club reads them; admins write them."""
from django.shortcuts import get_object_or_404
from rest_framework import generics, permissions

from library.models import BookClub, ReadingSchedule, ScheduleMilestone

from ..permissions import IsClubAdmin, get_visible_club
from ..queries import schedules_queryset
from ..serializers import ReadingScheduleSerializer, ScheduleMilestoneSerializer


class ReadingScheduleListView(generics.ListAPIView):
    """The active schedule first, then newest."""
    serializer_class = ReadingScheduleSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        club = get_visible_club(self.request.user, self.kwargs["club_id"])
        return schedules_queryset().filter(club=club)


class ReadingScheduleCreateView(generics.CreateAPIView):
    """A new active schedule replaces the club's current one."""
    serializer_class = ReadingScheduleSerializer
    permission_classes = [permissions.IsAuthenticated, IsClubAdmin]

    def perform_create(self, serializer):
        club = get_object_or_404(BookClub, id=self.kwargs["club_id"])
        if serializer.validated_data.get("is_active", True):
            ReadingSchedule.objects.filter(club=club, is_active=True).update(is_active=False)
        serializer.save(club=club)


class ScheduleMilestoneView(generics.ListAPIView):
    serializer_class = ScheduleMilestoneSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        club = get_visible_club(self.request.user, self.kwargs["club_id"])
        schedule = get_object_or_404(ReadingSchedule, id=self.kwargs["schedule_id"], club=club)
        return ScheduleMilestone.objects.filter(schedule=schedule).order_by("target_date")


class ScheduleMilestoneCreateView(generics.CreateAPIView):
    serializer_class = ScheduleMilestoneSerializer
    permission_classes = [permissions.IsAuthenticated, IsClubAdmin]

    def perform_create(self, serializer):
        schedule = get_object_or_404(ReadingSchedule, id=self.kwargs["schedule_id"], club_id=self.kwargs["club_id"])
        serializer.save(schedule=schedule)


class ReadingScheduleDetailView(generics.RetrieveUpdateDestroyAPIView):
    """
    PATCH /clubs/<club_id>/schedules/<pk>/: change the dates (or make it the
    active one); DELETE: take it down with its milestones. Owners only.
    """
    serializer_class = ReadingScheduleSerializer
    permission_classes = [permissions.IsAuthenticated, IsClubAdmin]
    http_method_names = ["get", "patch", "delete"]

    def get_queryset(self):
        return schedules_queryset().filter(club_id=self.kwargs["club_id"])

    def perform_update(self, serializer):
        if serializer.validated_data.get("is_active"):
            ReadingSchedule.objects.filter(club_id=self.kwargs["club_id"], is_active=True).exclude(
                pk=serializer.instance.pk).update(is_active=False)
        serializer.save()


class ScheduleMilestoneDetailView(generics.RetrieveUpdateDestroyAPIView):
    """PATCH or DELETE /clubs/<club_id>/schedules/<schedule_id>/milestones/<pk>/ (owners only)."""
    serializer_class = ScheduleMilestoneSerializer
    permission_classes = [permissions.IsAuthenticated, IsClubAdmin]
    http_method_names = ["get", "patch", "delete"]

    def get_queryset(self):
        return ScheduleMilestone.objects.filter(schedule_id=self.kwargs["schedule_id"],
                                                schedule__club_id=self.kwargs["club_id"])
