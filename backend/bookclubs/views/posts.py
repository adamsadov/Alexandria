"""Discussion: posts, comments, replies, likes and emoji reactions."""
from django.db import IntegrityError, transaction
from django.db.models import F
from django.http import Http404
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema, inline_serializer
from rest_framework import generics, permissions, serializers, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from library.models import BookClub, ClubMember, CommentLike, CommentReaction, Post, PostComment, PostLike

from ..permissions import IsClubMemberForPost, get_visible_club, is_member
from ..queries import comment_page, comment_with_thread, posts_queryset, reply_page
from ..serializers import (
    ClubPostSerializer, CommentPageSerializer, PostCommentSerializer, PostLimitSerializer,
    ReactionSerializer, ReactionToggleSerializer,
)


def can_see(post, user):
    """Posts in a private club are only visible to its members."""
    return not (post.club and post.club.is_private) or is_member(post.club, user)


def viewer_page(club_id, user):
    """Your page in the club's book (None if you're not a member): what spoilers are measured against."""
    if not club_id:
        return None
    return ClubMember.objects.filter(club_id=club_id, user=user).values_list("current_page", flat=True).first()


class PostPagination(PageNumberPagination):
    page_size = 10
    page_size_query_param = "page_size"
    max_page_size = 30


class ClubPostView(generics.ListAPIView):
    """A club's posts, newest first, ten to a page (?page=2)."""
    serializer_class = ClubPostSerializer
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = PostPagination

    def get_queryset(self):
        self.club = get_visible_club(self.request.user, self.kwargs["club_id"])
        return posts_queryset(Post.objects.filter(club=self.club), self.request.user).order_by("-created_on", "-id")

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context["viewer_page"] = viewer_page(self.kwargs["club_id"], self.request.user)
        return context


class ClubPostCreateView(generics.CreateAPIView):
    """Start a discussion. ``page_num`` marks how far into the book it goes (for spoilers)."""
    serializer_class = ClubPostSerializer
    permission_classes = [permissions.IsAuthenticated, IsClubMemberForPost]

    def perform_create(self, serializer):
        club = get_object_or_404(BookClub, id=self.kwargs["club_id"])
        serializer.save(user=self.request.user, club=club)


class PostDetailView(generics.RetrieveAPIView):
    """One discussion. Whoever started it can PATCH its page limit; replies already past it stay."""
    serializer_class = ClubPostSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        post = get_object_or_404(posts_queryset(user=self.request.user).select_related("club"), id=self.kwargs["pk"])
        if not can_see(post, self.request.user):
            raise Http404
        self.post_club_id = post.club_id
        return post

    def get_serializer_context(self):
        context = super().get_serializer_context()
        if hasattr(self, "post_club_id"):
            context["viewer_page"] = viewer_page(self.post_club_id, self.request.user)
        return context

    def retrieve(self, request, *args, **kwargs):
        post = self.get_object()
        return Response(self.get_serializer(post).data)

    @extend_schema(request=PostLimitSerializer, responses=ClubPostSerializer)
    def patch(self, request, *args, **kwargs):
        post = self.get_object()
        if post.user_id != request.user.id or (post.club_id and not is_member(post.club, request.user)):
            raise PermissionDenied("Only the reader who started this discussion can change its limit.")
        body = PostLimitSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        post.page_num = body.validated_data["page_num"]
        post.save(update_fields=["page_num"])
        return Response(self.get_serializer(post).data)


OFFSET = OpenApiParameter("offset", int, description="Skip this many (from the last page's next_offset)")
SORT = OpenApiParameter("sort", str, enum=["new", "old", "top"], description="Newest (default), oldest, most liked")


class PostCommentsListView(APIView):
    """
    GET /posts/<post_id>/comments/: ten top-level comments at a time, each
    with a preview of its replies (see queries.comment_page).
    """
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(parameters=[OFFSET, SORT], responses=CommentPageSerializer)
    def get(self, request, post_id):
        post = get_object_or_404(Post.objects.select_related("club"), id=post_id)
        if not can_see(post, request.user):
            return Response({"count": 0, "next_offset": None, "results": []})
        context = {"request": request, "viewer_page": viewer_page(post.club_id, request.user)}
        return Response(CommentPageSerializer(comment_page(post, request), context=context).data)


class CommentRepliesView(APIView):
    """GET /comments/<pk>/replies/: ten of a comment's replies at a time (oldest first), each with a preview."""
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(parameters=[OFFSET], responses=CommentPageSerializer)
    def get(self, request, pk):
        comment = get_object_or_404(PostComment.objects.select_related("post__club"), pk=pk)
        if not can_see(comment.post, request.user):
            raise Http404
        context = {"request": request, "viewer_page": viewer_page(comment.post.club_id, request.user)}
        return Response(CommentPageSerializer(reply_page(comment, request), context=context).data)


class PostCommentCreateView(generics.CreateAPIView):
    """
    Comment on a post; send ``parent`` to reply to a comment.

    ``page_num`` is required: the page the comment goes up to, so readers
    behind it see it veiled. A discussion with a page of its own is the limit:
    comments can't go past it. (Comments from before this rule may have none.)
    """
    serializer_class = PostCommentSerializer
    permission_classes = [permissions.IsAuthenticated]

    def perform_create(self, serializer):
        post = get_object_or_404(Post.objects.select_related("club"), id=self.kwargs["post_id"])
        if not can_see(post, self.request.user):
            raise PermissionDenied("You don't have access to this post")
        if post.club_id and not is_member(post.club, self.request.user):
            raise PermissionDenied("Join the club to join the discussion.")
        parent_id = self.request.data.get("parent")
        parent = get_object_or_404(PostComment, id=parent_id, post=post) if parent_id else None
        page = serializer.validated_data.get("page_num")
        if page is None:
            raise ValidationError({"page_num": ["Add the page you're on, so nobody gets spoiled."]})
        if post.page_num and page > post.page_num:
            raise ValidationError({"page_num": [f"This discussion only goes up to page {post.page_num}."]})
        comment = serializer.save(user=self.request.user, post=post, parent=parent)
        comment_with_thread(comment, self.request.user)
        serializer.context["viewer_page"] = viewer_page(post.club_id, self.request.user)


LIKED = inline_serializer("LikeToggled", {"like_count": serializers.IntegerField(),
                                          "liked": serializers.BooleanField()})


def toggle_like(model, counted, owner_field, obj, user):
    """Like ``obj`` if ``user`` hasn't, otherwise take the like back. Returns (count, liked)."""
    with transaction.atomic():
        removed, _ = model.objects.filter(**{owner_field: obj, "user": user}).delete()
        if removed:
            counted.objects.filter(pk=obj.pk, like_count__gt=0).update(like_count=F("like_count") - 1)
            liked = False
        else:
            try:
                with transaction.atomic():
                    model.objects.create(**{owner_field: obj, "user": user})
            except IntegrityError:  # a double click raced us; it's liked either way
                pass
            else:
                counted.objects.filter(pk=obj.pk).update(like_count=F("like_count") + 1)
            liked = True
    obj.refresh_from_db(fields=["like_count"])
    return obj.like_count, liked


class PostLikeView(APIView):
    """POST /posts/<pk>/like/: like the post, or take your like back."""
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(request=None, responses=LIKED)
    def post(self, request, pk):
        post = get_object_or_404(Post.objects.select_related("club"), pk=pk)
        if not can_see(post, request.user):
            return Response({"error": "You don't have access to this post"}, status=status.HTTP_403_FORBIDDEN)
        count, liked = toggle_like(PostLike, Post, "post", post, request.user)
        return Response({"like_count": count, "liked": liked})


class CommentLikeView(APIView):
    """POST /comments/<pk>/like/: like the comment, or take your like back."""
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(request=None, responses=LIKED)
    def post(self, request, pk):
        comment = get_object_or_404(PostComment.objects.select_related("post__club"), pk=pk)
        if not can_see(comment.post, request.user):
            return Response({"error": "You don't have access to this content"}, status=status.HTTP_403_FORBIDDEN)
        count, liked = toggle_like(CommentLike, PostComment, "comment", comment, request.user)
        return Response({"like_count": count, "liked": liked})


class CommentReactView(APIView):
    """POST /comments/<pk>/react/ {"emoji": "🔥"}: leave that emoji, or take it back. Returns all reactions."""
    permission_classes = [permissions.IsAuthenticated]

    @extend_schema(request=ReactionToggleSerializer, responses=ReactionSerializer(many=True))
    def post(self, request, pk):
        comment = get_object_or_404(PostComment.objects.select_related("post__club"), pk=pk)
        if not can_see(comment.post, request.user):
            return Response({"error": "You don't have access to this content"}, status=status.HTTP_403_FORBIDDEN)
        body = ReactionToggleSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        emoji = body.validated_data["emoji"]
        removed, _ = CommentReaction.objects.filter(comment=comment, user=request.user, emoji=emoji).delete()
        if not removed:
            CommentReaction.objects.get_or_create(comment=comment, user=request.user, emoji=emoji)
        return Response(comment_with_thread(comment, request.user).thread_reactions)
