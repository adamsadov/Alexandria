"""
Querysets for the club endpoints, loaded so the query count stays fixed no
matter how many clubs, members, posts or books there are.
"""
from django.db.models import Count, Exists, OuterRef, Prefetch, Value

from library.models import (
    Announcement, BookClubHistory, ClubMember, Post, PostComment, ReadingSchedule,
)
from library.selectors import books_with_details


def with_counts(clubs, user):
    """Annotate ``member_total`` and ``viewer_is_member`` (read by the serializers)."""
    if user.is_authenticated:
        viewer = Exists(ClubMember.objects.filter(club=OuterRef("pk"), user=user))
    else:
        viewer = Value(False)
    return clubs.annotate(member_total=Count("clubmember", distinct=True), viewer_is_member=viewer)


def posts_queryset(posts=None):
    posts = Post.objects.all() if posts is None else posts
    return posts.select_related("user").annotate(comment_total=Count("comments"))


def club_list_queryset(clubs, user):
    return with_counts(clubs, user).select_related("book")


def club_detail_queryset(clubs, user):
    # Only what the club page shows: sliced prefetches (one query each) rather
    # than every member and post of a big club. Sliced prefetches need to_attr;
    # BookClubDetailSerializer reads these attributes.
    return with_counts(clubs, user).prefetch_related(
        Prefetch("book", queryset=books_with_details()),
        Prefetch("clubmember_set", queryset=ClubMember.objects.select_related("user").order_by("id")[:5],
                 to_attr="first_members"),
        Prefetch("club_posts", queryset=posts_queryset().order_by("-created_on")[:3], to_attr="latest_posts"),
        Prefetch("reading_history", queryset=history_queryset()[:5], to_attr="latest_history"),
        Prefetch("announcements", queryset=announcements_queryset()[:5], to_attr="latest_announcements"),
        Prefetch("reading_schedules", queryset=schedules_queryset().filter(is_active=True)[:1],
                 to_attr="active_schedules"),
    )


def history_queryset():
    return (BookClubHistory.objects.order_by("-end_date")
            .prefetch_related(Prefetch("book", queryset=books_with_details())))


def announcements_queryset():
    return Announcement.objects.select_related("created_by").order_by("-is_pinned", "-created_on")


def schedules_queryset():
    return (ReadingSchedule.objects.order_by("-is_active", "-start_date")
            .prefetch_related("milestones", Prefetch("book", queryset=books_with_details())))


def comment_trees(post):
    """The post's top-level comments, each with its replies already loaded."""
    comments = (PostComment.objects.filter(post=post)
                .select_related("user", "parent__user")
                .order_by("tree_id", "lft"))
    return sorted(comments.get_cached_trees(), key=lambda c: c.created_on, reverse=True)
