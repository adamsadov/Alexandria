"""
Book club serializers.

Counts (members, comments) and "is the viewer a member" read annotations when
the view's queryset provides them (see bookclubs/queries.py) and fall back to
a query otherwise. Books read from library.selectors, so a queryset built with
books_with_details() costs no extra queries per book.
"""
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from library.models import (
    Announcement, Book, BookClub, BookClubHistory, ClubMember, Post, PostComment,
    ReadingSchedule, ScheduleMilestone,
)
from library.selectors import author_names, book_cover, book_page_count


class ClubBookSerializer(serializers.ModelSerializer):
    """A book as the club pages show it (the club's book, its history and schedules)."""
    authors = serializers.SerializerMethodField()
    cover_url = serializers.SerializerMethodField()
    page_count = serializers.SerializerMethodField()

    class Meta:
        model = Book
        fields = ["id", "book_id", "title", "summary", "authors", "year_published", "cover_url", "page_count"]

    def get_authors(self, obj) -> list[str]:
        return author_names(obj)

    def get_cover_url(self, obj) -> str | None:
        return book_cover(obj)

    def get_page_count(self, obj) -> int | None:
        return book_page_count(obj)


def member_count(club):
    if hasattr(club, "member_total"):
        return club.member_total
    return club.users.count()


def viewer_is_member(serializer, club):
    if hasattr(club, "viewer_is_member"):
        return club.viewer_is_member
    request = serializer.context.get("request")
    if request and request.user.is_authenticated:
        return club.users.filter(id=request.user.id).exists()
    return False


class BookClubSerializer(serializers.ModelSerializer):
    """A club's basic information; also used to create and update clubs."""
    member_count = serializers.SerializerMethodField()
    book_title = serializers.SerializerMethodField()
    is_user_member = serializers.SerializerMethodField()
    book = serializers.PrimaryKeyRelatedField(queryset=Book.objects.all(), required=False, allow_null=True)

    class Meta:
        model = BookClub
        fields = ["id", "name", "club_desc", "is_private", "book", "is_user_member", "member_count",
                  "book_title", "about_content", "club_image"]

    def get_member_count(self, obj) -> int:
        return member_count(obj)

    def get_book_title(self, obj) -> str | None:
        return obj.book.title if obj.book else None

    def get_is_user_member(self, obj) -> bool:
        return viewer_is_member(self, obj)

    def update(self, instance, validated_data):
        # Leaving "book" out (or sending null) keeps the club's current book.
        if validated_data.get("book") is None:
            validated_data.pop("book", None)
        return super().update(instance, validated_data)


class BookClubListSerializer(BookClubSerializer):
    """A club in the clubs list: its basics plus the book it's reading (cover, authors)."""
    book_details = ClubBookSerializer(source="book", read_only=True, allow_null=True)

    class Meta(BookClubSerializer.Meta):
        fields = BookClubSerializer.Meta.fields + ["book_details"]


class ClubSummarySerializer(serializers.ModelSerializer):
    """A club in a list of clubs reading a book."""
    description = serializers.CharField(source="club_desc")
    member_count = serializers.SerializerMethodField()
    is_member = serializers.SerializerMethodField()

    class Meta:
        model = BookClub
        fields = ["id", "name", "description", "member_count", "is_private", "club_image", "is_member"]

    def get_member_count(self, obj) -> int:
        return member_count(obj)

    def get_is_member(self, obj) -> bool:
        return viewer_is_member(self, obj)


class ClubMemberSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source="user.username", read_only=True)
    profile_pic = serializers.CharField(source="user.profile_pic", read_only=True, allow_null=True)

    class Meta:
        model = ClubMember
        fields = ["id", "user", "club", "username", "profile_pic", "is_admin", "join_date",
                  "reading_status", "current_page"]


class MemberProgressSerializer(serializers.ModelSerializer):
    """Your reading status and page in a club."""
    class Meta:
        model = ClubMember
        fields = ["reading_status", "current_page"]


class ClubPostSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source="user.username", read_only=True)
    comment_count = serializers.SerializerMethodField()

    class Meta:
        model = Post
        fields = ["id", "title", "content", "user", "created_on", "like_count", "comment_count", "username"]
        read_only_fields = ["user", "club", "created_on", "like_count", "comment_count"]

    def get_comment_count(self, obj) -> int:
        if hasattr(obj, "comment_total"):
            return obj.comment_total
        return obj.comments.count()


class BookClubHistorySerializer(serializers.ModelSerializer):
    book_details = ClubBookSerializer(source="book", read_only=True)

    class Meta:
        model = BookClubHistory
        fields = ["id", "book", "book_details", "start_date", "end_date", "club_rating", "order"]


class AnnouncementSerializer(serializers.ModelSerializer):
    created_by_username = serializers.CharField(source="created_by.username", read_only=True, allow_null=True)

    class Meta:
        model = Announcement
        fields = ["id", "title", "content", "created_by", "created_by_username", "created_on", "is_pinned", "club"]
        read_only_fields = ["created_by", "created_on", "club"]


class ScheduleMilestoneSerializer(serializers.ModelSerializer):
    class Meta:
        model = ScheduleMilestone
        fields = ["id", "title", "target_date", "page_start", "page_end", "chapter_start", "chapter_end",
                  "description"]
        read_only_fields = ["schedule"]


class ReadingScheduleSerializer(serializers.ModelSerializer):
    milestones = ScheduleMilestoneSerializer(many=True, read_only=True)
    book_details = ClubBookSerializer(source="book", read_only=True, allow_null=True)

    class Meta:
        model = ReadingSchedule
        fields = ["id", "book", "book_details", "start_date", "end_date", "is_active", "milestones"]
        extra_kwargs = {"book": {"required": False, "allow_null": True}}


class BookClubDetailSerializer(serializers.ModelSerializer):
    """
    A club with what its page shows: the first members, recent posts, the
    current book, history, announcements and the active schedule.

    The lists come from the club's prefetched relations (see
    queries.club_detail_queryset), so the query count doesn't grow with them.
    """
    members = serializers.SerializerMethodField()
    recent_posts = serializers.SerializerMethodField()
    book_details = ClubBookSerializer(source="book", read_only=True, allow_null=True)
    reading_history = serializers.SerializerMethodField()
    announcements = serializers.SerializerMethodField()
    reading_schedules = serializers.SerializerMethodField()
    is_user_member = serializers.SerializerMethodField()
    member_count = serializers.SerializerMethodField()
    viewer_is_admin = serializers.SerializerMethodField()
    viewer_page = serializers.SerializerMethodField()

    class Meta:
        model = BookClub
        fields = [
            "id", "name", "club_desc", "is_private", "book", "about_content",
            "members", "recent_posts", "book_details", "reading_history",
            "announcements", "reading_schedules", "is_user_member", "member_count",
            "created_on", "club_image", "viewer_is_admin", "viewer_page",
        ]

    def _viewer_membership(self, obj):
        request = self.context.get("request")
        if not (request and request.user.is_authenticated):
            return None
        return obj.clubmember_set.filter(user=request.user).first()

    def get_viewer_is_admin(self, obj) -> bool:
        """Whether you run this club (can edit it, set the book and schedule)"""
        if hasattr(obj, "viewer_is_admin"):
            return obj.viewer_is_admin
        member = self._viewer_membership(obj)
        return bool(member and member.is_admin)

    def get_viewer_page(self, obj) -> int | None:
        """The page you're on in the club's book; null if you're not a member"""
        if hasattr(obj, "viewer_page"):
            return obj.viewer_page
        member = self._viewer_membership(obj)
        return member.current_page if member else None

    @extend_schema_field(ClubMemberSerializer(many=True))
    def get_members(self, obj):
        members = getattr(obj, "first_members", None)
        if members is None:
            members = obj.clubmember_set.select_related("user").order_by("id")[:5]
        return ClubMemberSerializer(members, many=True).data

    @extend_schema_field(ClubPostSerializer(many=True))
    def get_recent_posts(self, obj):
        posts = getattr(obj, "latest_posts", None)
        if posts is None:
            posts = obj.club_posts.order_by("-created_on")[:3]
        return ClubPostSerializer(posts, many=True).data

    @extend_schema_field(BookClubHistorySerializer(many=True))
    def get_reading_history(self, obj):
        history = getattr(obj, "latest_history", None)
        if history is None:
            history = obj.reading_history.order_by("-end_date")[:5]
        return BookClubHistorySerializer(history, many=True).data

    @extend_schema_field(AnnouncementSerializer(many=True))
    def get_announcements(self, obj):
        announcements = getattr(obj, "latest_announcements", None)
        if announcements is None:
            announcements = obj.announcements.order_by("-is_pinned", "-created_on")[:5]
        return AnnouncementSerializer(announcements, many=True).data

    @extend_schema_field(ReadingScheduleSerializer(allow_null=True))
    def get_reading_schedules(self, obj):
        schedules = getattr(obj, "active_schedules", None)
        if schedules is None:
            schedules = obj.reading_schedules.filter(is_active=True)[:1]
        return ReadingScheduleSerializer(schedules[0]).data if schedules else None

    def get_is_user_member(self, obj) -> bool:
        return viewer_is_member(self, obj)

    def get_member_count(self, obj) -> int:
        return member_count(obj)


class PostCommentSerializer(serializers.ModelSerializer):
    """
    A comment and its replies. Replies come from get_children(), which reads
    the tree cached by get_cached_trees() when the view built one.
    """
    username = serializers.CharField(source="user.username", read_only=True)
    profile_pic = serializers.CharField(source="user.profile_pic", read_only=True, allow_null=True)
    parent_username = serializers.SerializerMethodField()
    children = serializers.SerializerMethodField()

    class Meta:
        model = PostComment
        fields = ["id", "content", "created_on", "user", "username", "profile_pic", "parent",
                  "parent_username", "like_count", "children", "page_num"]
        read_only_fields = ["user", "created_on", "like_count"]

    def get_parent_username(self, obj) -> str | None:
        return obj.parent.user.username if obj.parent else None

    def get_children(self, obj):
        return PostCommentSerializer(obj.get_children(), many=True).data


# Replies are comments too (a recursive schema).
extend_schema_field(PostCommentSerializer(many=True))(PostCommentSerializer.get_children)
