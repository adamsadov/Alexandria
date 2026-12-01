"""Discussion: posts, comments and likes."""
from django.db.models import F
from django.http import Http404
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import generics, permissions, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from library.models import BookClub, Post, PostComment
from library.schema import LikeSerializer

from ..permissions import IsClubMemberForPost, get_visible_club, is_member
from ..queries import comment_trees, posts_queryset
from ..serializers import ClubPostSerializer, PostCommentSerializer


def can_see(post, user):
    """Posts in a private club are only visible to its members."""
    return not (post.club and post.club.is_private) or is_member(post.club, user)


class ClubPostView(generics.ListAPIView):
    """A club's posts, newest first."""
    serializer_class = ClubPostSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        club = get_visible_club(self.request.user, self.kwargs["club_id"])
        return posts_queryset(Post.objects.filter(club=club)).order_by("-created_on")


class ClubPostCreateView(generics.CreateAPIView):
    serializer_class = ClubPostSerializer
    permission_classes = [permissions.IsAuthenticated, IsClubMemberForPost]

    def perform_create(self, serializer):
        club = get_object_or_404(BookClub, id=self.kwargs["club_id"])
        serializer.save(user=self.request.user, club=club)


class PostDetailView(generics.RetrieveAPIView):
    serializer_class = ClubPostSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        post = get_object_or_404(posts_queryset().select_related("club"), id=self.kwargs["pk"])
        if not can_see(post, self.request.user):
            raise Http404
        return post


class PostCommentsListView(APIView):
    """GET /posts/<post_id>/comments/: top-level comments (newest first), each with its replies."""
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(responses=PostCommentSerializer(many=True))
    def get(self, request, post_id):
        post = get_object_or_404(Post.objects.select_related("club"), id=post_id)
        if not can_see(post, request.user):
            return Response([])
        return Response(PostCommentSerializer(comment_trees(post), many=True).data)


class PostCommentCreateView(generics.CreateAPIView):
    """Comment on a post; send ``parent`` to reply to a comment."""
    serializer_class = PostCommentSerializer
    permission_classes = [permissions.IsAuthenticated]

    def perform_create(self, serializer):
        post = get_object_or_404(Post.objects.select_related("club"), id=self.kwargs["post_id"])
        if not can_see(post, self.request.user):
            raise PermissionDenied("You don't have access to this post")
        parent_id = self.request.data.get("parent")
        parent = get_object_or_404(PostComment, id=parent_id, post=post) if parent_id else None
        serializer.save(user=self.request.user, post=post, parent=parent)


class PostLikeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(request=None, responses=LikeSerializer)
    def post(self, request, pk):
        post = get_object_or_404(Post.objects.select_related("club"), pk=pk)
        if not can_see(post, request.user):
            return Response({"error": "You don't have access to this post"}, status=status.HTTP_403_FORBIDDEN)
        Post.objects.filter(pk=pk).update(like_count=F("like_count") + 1)
        post.refresh_from_db(fields=["like_count"])
        return Response({"like_count": post.like_count, "message": "Post liked successfully"})


class CommentLikeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(request=None, responses=LikeSerializer)
    def post(self, request, pk):
        comment = get_object_or_404(PostComment.objects.select_related("post__club"), pk=pk)
        if not can_see(comment.post, request.user):
            return Response({"error": "You don't have access to this content"}, status=status.HTTP_403_FORBIDDEN)
        PostComment.objects.filter(pk=pk).update(like_count=F("like_count") + 1)
        comment.refresh_from_db(fields=["like_count"])
        return Response({"like_count": comment.like_count, "message": "Comment liked successfully"})
