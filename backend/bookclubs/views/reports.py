"""Reports: a reader flagging a club, a discussion post or a comment. Stored for now; nobody reviews them yet."""
from django.shortcuts import get_object_or_404
from rest_framework import generics, permissions
from rest_framework.exceptions import ValidationError

from library.models import BookClub, Post, PostComment, Report

from ..permissions import get_visible_club
from ..serializers import ReportSerializer
from .posts import can_see


class ReportCreateView(generics.CreateAPIView):
    """POST /reports/ {"kind": "comment", "target": 12, "reason": "spoilers", "details": "..."}"""
    serializer_class = ReportSerializer
    permission_classes = [permissions.IsAuthenticated]

    def perform_create(self, serializer):
        user = self.request.user
        kind = serializer.validated_data["kind"]
        target = serializer.validated_data.pop("target")
        if kind == "club":
            found = {"club": get_visible_club(user, target)}
        elif kind == "post":
            post = get_object_or_404(Post.objects.select_related("club"), pk=target)
            if not can_see(post, user):
                raise ValidationError({"target": "No such post."})
            found = {"post": post, "club": post.club}
        else:
            comment = get_object_or_404(PostComment.objects.select_related("post__club"), pk=target)
            if not can_see(comment.post, user):
                raise ValidationError({"target": "No such comment."})
            found = {"comment": comment, "post": comment.post, "club": comment.post.club}
        # One open report per reader per thing is enough
        existing = Report.objects.filter(reporter=user, kind=kind, status="open", **{kind: found[kind]}).first()
        if existing:
            serializer.instance = existing
            return
        serializer.save(reporter=user, **found)
