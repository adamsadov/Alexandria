"""
Querysets for the club endpoints, loaded so the query count stays fixed no
matter how many clubs, members, posts or books there are.
"""
from django.db.models import Count, DateTimeField, Exists, IntegerField, OuterRef, Prefetch, Subquery, Value
from django.db.models.functions import Coalesce

from collections import defaultdict

from library.models import (
    Announcement, BookClubHistory, ClubMember, CommentLike, CommentReaction, Post, PostComment, PostLike,
    ReadingSchedule,
)
from library.selectors import books_with_details

from .mute import is_muted


def with_counts(clubs, user):
    """Annotate ``member_total`` and ``viewer_is_member`` (read by the serializers)."""
    if user.is_authenticated:
        viewer = Exists(ClubMember.objects.filter(club=OuterRef("pk"), user=user))
    else:
        viewer = Value(False)
    return clubs.annotate(member_total=Count("clubmember", distinct=True), viewer_is_member=viewer)


def posts_queryset(posts=None, user=None):
    posts = Post.objects.all() if posts is None else posts
    if user is not None and user.is_authenticated:
        liked = Exists(PostLike.objects.filter(post=OuterRef("pk"), user=user))
    else:
        liked = Value(False)
    return posts.select_related("user").annotate(comment_total=Count("comments", distinct=True), viewer_liked=liked)


def club_list_queryset(clubs, user):
    # The book with its cover and authors, and the club's first owner, for
    # BookClubListSerializer: one query each for all clubs. viewer_is_owner
    # marks the clubs the viewer runs, viewer_has_muted the ones they muted.
    if user.is_authenticated:
        mine = ClubMember.objects.filter(club=OuterRef("pk"), user=user)
        owner, muted = Exists(mine.filter(is_admin=True)), Exists(mine.filter(is_muted()))
    else:
        owner = muted = Value(False)
    return with_counts(clubs, user).annotate(viewer_is_owner=owner, viewer_has_muted=muted).prefetch_related(
        Prefetch("book", queryset=books_with_details()),
        Prefetch("clubmember_set", queryset=ClubMember.objects.filter(is_admin=True).select_related("user")
                 .order_by("id")[:1], to_attr="first_owners"),
    )


def club_detail_queryset(clubs, user):
    # Only what the club page shows: sliced prefetches (one query each) rather
    # than every member and post of a big club. Sliced prefetches need to_attr;
    # BookClubDetailSerializer reads these attributes.
    if user.is_authenticated:
        mine = ClubMember.objects.filter(club=OuterRef("pk"), user=user)
        viewer = {"viewer_is_admin": Exists(mine.filter(is_admin=True)),
                  "viewer_page": Subquery(mine.values("current_page")[:1]),
                  "viewer_muted_until": Subquery(mine.values("muted_until")[:1])}
    else:
        viewer = {"viewer_is_admin": Value(False), "viewer_page": Value(None, output_field=IntegerField()),
                  "viewer_muted_until": Value(None, output_field=DateTimeField())}
    # Subqueries, not Count: joined counts would multiply each other
    def total(model):
        rows = model.objects.filter(club=OuterRef("pk")).order_by().values("club")
        return Coalesce(Subquery(rows.annotate(n=Count("pk")).values("n")), 0)

    totals = {"books_read_total": total(BookClubHistory), "discussion_total": total(Post)}
    return with_counts(clubs, user).annotate(**viewer, **totals).prefetch_related(
        Prefetch("book", queryset=books_with_details()),
        Prefetch("clubmember_set", queryset=ClubMember.objects.select_related("user").order_by("id")[:5],
                 to_attr="first_members"),
        Prefetch("clubmember_set", queryset=ClubMember.objects.filter(is_admin=True)
                 .select_related("user__related_user_profile").order_by("id"), to_attr="all_owners"),
        Prefetch("club_posts", queryset=posts_queryset(user=user).order_by("-created_on")[:3], to_attr="latest_posts"),
        Prefetch("reading_history", queryset=history_queryset()[:5], to_attr="latest_history"),
        Prefetch("announcements", queryset=announcements_queryset().live()[:5], to_attr="latest_announcements"),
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
            .prefetch_related(Prefetch("book", queryset=books_with_details())))


# How much of a thread one request sends. A top-level comment shows its first
# REPLY_PREVIEW replies, each of those its first REPLY_PREVIEW - 1, and so on;
# nothing past MAX_DEPTH. The rest is fetched on demand (/comments/<id>/replies/).
COMMENTS_PER_PAGE = 10
REPLIES_PER_PAGE = 10
REPLY_PREVIEW = 3
MAX_DEPTH = 4


def _page_bounds(request, size):
    try:
        offset = max(int(request.query_params.get("offset", 0)), 0)
    except (TypeError, ValueError):
        offset = 0
    return offset, offset + size


def _hang_threads(roots, flat, user):
    """
    Attach to each comment what PostCommentSerializer reads: its replies
    (pruned, oldest first), its reply count, whether ``user`` liked it, and
    its reactions. ``flat`` is every comment in the roots' subtrees. Two
    queries: the viewer's likes and the reactions.
    """
    by_id = {c.id: c for c in flat}
    for c in roots:
        by_id.setdefault(c.id, c)
    children = defaultdict(list)
    for c in by_id.values():
        if c.parent_id in by_id:
            children[c.parent_id].append(c)
    for kids in children.values():
        kids.sort(key=lambda c: (c.created_on, c.id))

    ids = list(by_id)
    liked = set()
    if user is not None and user.is_authenticated:
        liked = set(CommentLike.objects.filter(user=user, comment_id__in=ids).values_list("comment_id", flat=True))
    counts = defaultdict(lambda: defaultdict(lambda: [0, False]))
    for comment_id, emoji, who in CommentReaction.objects.filter(comment_id__in=ids).values_list(
            "comment_id", "emoji", "user_id"):
        entry = counts[comment_id][emoji]
        entry[0] += 1
        entry[1] = entry[1] or (user is not None and who == user.id)

    def hang(comment, depth, preview):
        kids = children.get(comment.id, [])
        comment.thread_reply_count = len(kids)
        shown = kids[:max(preview, 0)] if depth < MAX_DEPTH else []
        comment.thread_children = shown
        comment.thread_liked = comment.id in liked
        comment.thread_reactions = [{"emoji": e, "count": n, "mine": mine}
                                    for e, (n, mine) in counts[comment.id].items()]
        for kid in shown:
            hang(kid, depth + 1, max(preview - 1, 1))

    for root in roots:
        hang(root, 0, REPLY_PREVIEW)
    return roots


def _thread_comments():
    return PostComment.objects.select_related("user", "parent__user")


COMMENT_ORDERS = {"new": ("-created_on", "-id"), "old": ("created_on", "id"), "top": ("-like_count", "-created_on")}


def comment_page(post, request):
    """
    One page of the post's top-level comments, each with a preview of its
    thread: {count, next_offset, results}. Fixed query count: the page, the
    count, the threads, likes, reactions.
    """
    order = COMMENT_ORDERS.get(request.query_params.get("sort"), COMMENT_ORDERS["new"])
    top = _thread_comments().filter(post=post, parent__isnull=True)
    start, end = _page_bounds(request, COMMENTS_PER_PAGE)
    roots = list(top.order_by(*order)[start:end])
    total = top.count()
    flat = list(_thread_comments().filter(post=post, tree_id__in={c.tree_id for c in roots})) if roots else []
    _hang_threads(roots, flat, request.user)
    return {"count": total, "next_offset": end if end < total else None, "results": roots}


def reply_page(comment, request):
    """One page of a comment's direct replies (oldest first), each with a preview of its own."""
    start, end = _page_bounds(request, REPLIES_PER_PAGE)
    flat = list(comment.get_descendants().select_related("user", "parent__user"))
    direct = sorted((c for c in flat if c.parent_id == comment.id), key=lambda c: (c.created_on, c.id))
    roots = direct[start:end]
    _hang_threads(roots, flat, request.user)
    return {"count": len(direct), "next_offset": end if end < len(direct) else None, "results": roots}


def comment_with_thread(comment, user):
    """A single (new) comment, ready for PostCommentSerializer."""
    return _hang_threads([comment], [], user)[0]
