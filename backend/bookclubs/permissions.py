"""Who can see and change a book club."""
from django.db.models import Exists, OuterRef, Q
from django.shortcuts import get_object_or_404
from rest_framework import permissions
from rest_framework.exceptions import PermissionDenied

from library.models import BookClub, ClubMember


def is_member(club, user):
    return ClubMember.objects.filter(club=club, user=user).exists()


def is_admin(club, user):
    return ClubMember.objects.filter(club=club, user=user, is_admin=True).exists()


def visible_clubs(user):
    """Public clubs, plus the private ones ``user`` belongs to."""
    membership = ClubMember.objects.filter(club=OuterRef("pk"), user=user)
    return BookClub.objects.filter(Q(is_private=False) | Q(Exists(membership)))


def get_visible_club(user, club_id):
    """The club, or 404 if it doesn't exist or is private and ``user`` isn't in it."""
    return get_object_or_404(visible_clubs(user), pk=club_id)


def require_admin(club, user, action="do that"):
    """Raise 403 unless ``user`` is an admin of ``club``."""
    membership = ClubMember.objects.filter(club=club, user=user).first()
    if membership is None:
        raise PermissionDenied("You are not a member of this club.")
    if not membership.is_admin:
        raise PermissionDenied(f"Only club admins can {action}.")


class IsClubMemberForPost(permissions.BasePermission):
    """Only members of the club in the URL (club_id) can create posts in it."""

    def has_permission(self, request, view):
        if request.method != "POST":
            return True
        return ClubMember.objects.filter(club_id=view.kwargs.get("club_id"), user=request.user).exists()


class IsClubAdmin(permissions.BasePermission):
    """Owners (admins in the API) of the club: the object itself, or the club in the URL (club_id)."""

    def has_object_permission(self, request, view, obj):
        if isinstance(obj, BookClub):
            return is_admin(obj, request.user)
        # Something inside a club (a schedule, a milestone): has_permission already
        # checked the club in the URL, and the view's queryset is limited to it.
        return bool(view.kwargs.get("club_id"))

    def has_permission(self, request, view):
        club_id = view.kwargs.get("club_id")
        if not club_id:
            return True
        return ClubMember.objects.filter(club_id=club_id, user=request.user, is_admin=True).exists()
