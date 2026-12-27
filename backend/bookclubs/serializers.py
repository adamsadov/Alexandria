"""
Book club serializers.

Counts (members, comments) and "is the viewer a member" read annotations when
the view's queryset provides them (see bookclubs/queries.py) and fall back to
a query otherwise. Books read from library.selectors, so a queryset built with
books_with_details() costs no extra queries per book.
"""
from datetime import timedelta

from django.db import transaction
from django.utils import timezone
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from accounts.people import short_bio
from library.models import (
    Announcement, Book, BookClub, BookClubHistory, ClubMember, CommentReaction, Post, PostComment,
    ClubEvent, ClubEventLink, EventAnswer, ReadingSchedule, Report,
)
from library.selectors import author_names, book_cover, book_page_count

from .mute import is_muted, mute_data
from .progress import is_spoiler


class MuteChoiceSerializer(serializers.Serializer):
    until = serializers.ChoiceField(choices=["week", "forever"])


class MuteSerializer(serializers.Serializer):
    until = serializers.DateTimeField(allow_null=True, help_text="When it ends by itself; null: when you unmute")


class MuteStateSerializer(serializers.Serializer):
    mute = MuteSerializer(allow_null=True, help_text="Null: not muted")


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
        fields = ["id", "name", "club_desc", "is_private", "members_can_invite", "book", "is_user_member",
                  "member_count", "book_title", "about_content", "club_image"]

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


class ClubOwnerSerializer(serializers.Serializer):
    """Who runs a club: the first member who became an owner."""
    username = serializers.CharField(source="user.username")
    profile_pic = serializers.CharField(source="user.profile_pic", allow_null=True)


class ClubKeeperSerializer(ClubOwnerSerializer):
    """One of a club's owners, as its About page introduces them."""
    user = serializers.IntegerField(source="user_id", help_text="Their profile is /profile/<user>")
    bio = serializers.SerializerMethodField(help_text="Cut to about 140 characters")
    join_date = serializers.DateTimeField()

    def get_bio(self, obj) -> str:
        profile = getattr(obj.user, "related_user_profile", None)
        return short_bio(profile.bio) if profile else ""


class BookClubListSerializer(BookClubSerializer):
    """A club in the clubs list: its basics, the book it's reading (cover, authors) and its owner."""
    book_details = ClubBookSerializer(source="book", read_only=True, allow_null=True)
    owner = serializers.SerializerMethodField()
    is_user_owner = serializers.SerializerMethodField(help_text="The viewer owns (runs) this club")
    is_muted = serializers.SerializerMethodField(help_text="The viewer muted this club")

    class Meta(BookClubSerializer.Meta):
        fields = BookClubSerializer.Meta.fields + ["book_details", "owner", "is_user_owner", "is_muted"]

    def get_is_muted(self, obj) -> bool:
        if hasattr(obj, "viewer_has_muted"):
            return obj.viewer_has_muted
        request = self.context.get("request")
        if request and request.user.is_authenticated:
            return obj.clubmember_set.filter(is_muted(), user=request.user).exists()
        return False

    def get_is_user_owner(self, obj) -> bool:
        if hasattr(obj, "viewer_is_owner"):
            return obj.viewer_is_owner
        request = self.context.get("request")
        if request and request.user.is_authenticated:
            return obj.clubmember_set.filter(user=request.user, is_admin=True).exists()
        return False

    @extend_schema_field(ClubOwnerSerializer(allow_null=True))
    def get_owner(self, obj):
        if hasattr(obj, "first_owners"):
            owner = obj.first_owners[0] if obj.first_owners else None
        else:
            owner = obj.clubmember_set.filter(is_admin=True).select_related("user").order_by("id").first()
        return ClubOwnerSerializer(owner).data if owner else None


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


def viewer_page_from(context):
    """The viewer's page in the club's book, when the view put it in the context"""
    return context.get("viewer_page")


def spoils(obj, context) -> bool:
    """Whether a post or comment goes past the viewer's page. Your own words never spoil you."""
    request = context.get("request")
    if request and obj.user_id == request.user.id:
        return False
    return is_spoiler(obj.page_num, viewer_page_from(context))


class PostLimitSerializer(serializers.Serializer):
    """Change how far a discussion goes; null takes the limit off."""
    page_num = serializers.IntegerField(allow_null=True, min_value=1, max_value=20000)


class ClubPostSerializer(serializers.ModelSerializer):
    """
    A discussion post. ``page_num`` marks how far into the book it goes;
    comments can't go past it. ``spoiler`` is true when that's past the
    viewer's page (the club page veils it until they say they don't mind),
    never for their own post.
    """
    username = serializers.CharField(source="user.username", read_only=True)
    profile_pic = serializers.CharField(source="user.profile_pic", read_only=True, allow_null=True)
    comment_count = serializers.SerializerMethodField()
    liked = serializers.SerializerMethodField()
    spoiler = serializers.SerializerMethodField()
    page_num = serializers.IntegerField(required=False, allow_null=True, min_value=1, max_value=20000)

    class Meta:
        model = Post
        fields = ["id", "title", "content", "user", "created_on", "like_count", "comment_count", "username",
                  "profile_pic", "page_num", "liked", "spoiler"]
        read_only_fields = ["user", "club", "created_on", "like_count", "comment_count"]
        extra_kwargs = {"title": {"max_length": 250}}

    def get_comment_count(self, obj) -> int:
        if hasattr(obj, "comment_total"):
            return obj.comment_total
        return obj.comments.count()

    def get_liked(self, obj) -> bool:
        """Whether you've liked it"""
        if hasattr(obj, "viewer_liked"):
            return bool(obj.viewer_liked)
        request = self.context.get("request")
        return bool(request and request.user.is_authenticated and obj.likes.filter(user=request.user).exists())

    def get_spoiler(self, obj) -> bool:
        """Goes past the page you're on"""
        return spoils(obj, self.context)


class BookClubHistorySerializer(serializers.ModelSerializer):
    book_details = ClubBookSerializer(source="book", read_only=True)

    class Meta:
        model = BookClubHistory
        fields = ["id", "book", "book_details", "start_date", "end_date", "club_rating", "order", "ended_early"]


class AnnouncementSerializer(serializers.ModelSerializer):
    """
    ``expires_on`` is when it comes off the board (null: when someone takes
    it down). Setting it again on an expired one puts it back up.
    """
    created_by_username = serializers.CharField(source="created_by.username", read_only=True, allow_null=True)

    #: The furthest ahead an announcement can be set to come down
    LONGEST = timedelta(days=366)
    #: The most announcements a club's board shows at once
    BOARD_LIMIT = 9

    class Meta:
        model = Announcement
        fields = ["id", "title", "content", "created_by", "created_by_username", "created_on", "is_pinned",
                  "expires_on", "club"]
        read_only_fields = ["created_by", "created_on", "club"]
        extra_kwargs = {"expires_on": {"required": False, "allow_null": True}}

    def validate_expires_on(self, value):
        if value is None:
            return value
        now = timezone.now()
        if value <= now:
            raise serializers.ValidationError("Pick a time that's still ahead.")
        if value > now + self.LONGEST:
            raise serializers.ValidationError("An announcement can stay up for a year at most. "
                                              "Choose “until I take it down” to keep it longer.")
        return value

    def validate(self, attrs):
        """Room on the board: posting, or putting one back up, needs fewer than BOARD_LIMIT up."""
        instance = self.instance
        pinned = attrs.get("is_pinned", instance.is_pinned if instance else False)
        expires_on = attrs["expires_on"] if "expires_on" in attrs else (instance.expires_on if instance else None)
        now = timezone.now()

        def is_up(pinned, expires_on):
            return pinned or expires_on is None or expires_on > now

        if not is_up(pinned, expires_on) or (instance and is_up(instance.is_pinned, instance.expires_on)):
            return attrs
        club_id = instance.club_id if instance else self.context["view"].kwargs["club_id"]
        up = Announcement.objects.filter(club_id=club_id).live()
        if instance:
            up = up.exclude(pk=instance.pk)
        if up.count() >= self.BOARD_LIMIT:
            raise serializers.ValidationError(
                f"The board holds {self.BOARD_LIMIT} announcements. Take one down to make room.")
        return attrs


class ReadingScheduleSerializer(serializers.ModelSerializer):
    book_details = ClubBookSerializer(source="book", read_only=True, allow_null=True)

    class Meta:
        model = ReadingSchedule
        fields = ["id", "book", "book_details", "start_date", "end_date", "is_active"]
        extra_kwargs = {"book": {"required": False, "allow_null": True}}


class ClubEventLinkSerializer(serializers.ModelSerializer):
    class Meta:
        model = ClubEventLink
        fields = ["label", "url"]
        extra_kwargs = {"label": {"required": False}}

    def validate_url(self, value):
        # URLField lets ftp:// through too
        if not value.lower().startswith(("http://", "https://")):
            raise serializers.ValidationError("Links have to start with http:// or https://.")
        return value


class EventReplyChoiceSerializer(serializers.Serializer):
    answer = serializers.ChoiceField(choices=EventAnswer.choices)


class EventReplierSerializer(serializers.Serializer):
    id = serializers.IntegerField(source="member.user_id")
    username = serializers.CharField(source="member.user.username")
    profile_pic = serializers.CharField(source="member.user.profile_pic", allow_null=True)
    answer = serializers.ChoiceField(choices=EventAnswer.choices)


class EventRepliesSerializer(serializers.Serializer):
    """Who's coming. The view says whether the viewer is a member (``viewer_is_member``)."""
    going = serializers.IntegerField()
    maybe = serializers.IntegerField()
    cant = serializers.IntegerField()
    mine = serializers.ChoiceField(choices=EventAnswer.choices, allow_null=True, help_text="Your own answer")
    people = EventReplierSerializer(many=True, allow_null=True,
                                    help_text="Who answered what, first to answer first; null unless you're a member")


class ClubEventSerializer(serializers.ModelSerializer):
    """``links``, when sent, replace the ones it has."""
    replies = serializers.SerializerMethodField()
    links = ClubEventLinkSerializer(many=True, required=False)
    created_by_username = serializers.CharField(source="created_by.username", read_only=True, allow_null=True)

    MOST_LINKS = 8

    class Meta:
        model = ClubEvent
        fields = ["id", "title", "description", "starts_at", "color", "links", "replies",
                  "created_by_username", "created_on"]
        read_only_fields = ["created_on"]

    @extend_schema_field(EventRepliesSerializer)
    def get_replies(self, obj):
        replies = list(obj.replies.all())
        request = self.context.get("request")
        viewer = request.user.id if request else None
        return EventRepliesSerializer({
            **{answer: sum(r.answer == answer for r in replies) for answer in EventAnswer.values},
            "mine": next((r.answer for r in replies if r.member.user_id == viewer), None),
            "people": replies if self.context.get("viewer_is_member") else None,
        }).data

    def validate_starts_at(self, value):
        moved = self.instance is None or self.instance.starts_at != value
        if moved and value <= timezone.now():
            raise serializers.ValidationError("Pick a time that's still ahead.")
        return value

    def validate_links(self, links):
        if len(links) > self.MOST_LINKS:
            raise serializers.ValidationError(f"An event can have {self.MOST_LINKS} links at most.")
        return links

    @transaction.atomic
    def create(self, validated_data):
        links = validated_data.pop("links", [])
        event = super().create(validated_data)
        self._set_links(event, links)
        return event

    @transaction.atomic
    def update(self, instance, validated_data):
        links = validated_data.pop("links", None)
        event = super().update(instance, validated_data)
        if links is not None:
            event.links.all().delete()
            self._set_links(event, links)
        return event

    def _set_links(self, event, links):
        ClubEventLink.objects.bulk_create(ClubEventLink(event=event, **link) for link in links)
        event._prefetched_objects_cache = {}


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
    viewer_mute = serializers.SerializerMethodField()
    owners = serializers.SerializerMethodField(help_text="Who runs it: the owner first, then the co-owners")
    books_read = serializers.SerializerMethodField(help_text="How many books the club has finished")
    discussion_count = serializers.SerializerMethodField()

    class Meta:
        model = BookClub
        fields = [
            "id", "name", "club_desc", "is_private", "members_can_invite", "book", "about_content",
            "members", "recent_posts", "book_details", "reading_history",
            "announcements", "reading_schedules", "is_user_member", "member_count",
            "created_on", "club_image", "viewer_is_admin", "viewer_page", "viewer_mute",
            "owners", "books_read", "discussion_count",
        ]

    @extend_schema_field(ClubKeeperSerializer(many=True))
    def get_owners(self, obj):
        owners = getattr(obj, "all_owners", None)
        if owners is None:
            owners = obj.clubmember_set.filter(is_admin=True).select_related("user__related_user_profile").order_by("id")
        return ClubKeeperSerializer(owners, many=True).data

    def get_books_read(self, obj) -> int:
        return obj.books_read_total if hasattr(obj, "books_read_total") else obj.reading_history.count()

    def get_discussion_count(self, obj) -> int:
        return obj.discussion_total if hasattr(obj, "discussion_total") else obj.club_posts.count()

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

    @extend_schema_field(MuteSerializer(allow_null=True))
    def get_viewer_mute(self, obj):
        """Your mute on this club's notifications; null if it isn't muted"""
        if hasattr(obj, "viewer_muted_until"):
            return mute_data(obj.viewer_muted_until)
        member = self._viewer_membership(obj)
        return mute_data(member.muted_until) if member else None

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
        context = {**self.context, "viewer_page": self.get_viewer_page(obj)}
        return ClubPostSerializer(posts, many=True, context=context).data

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
            announcements = obj.announcements.live().order_by("-is_pinned", "-created_on")[:5]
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


class ReactionSerializer(serializers.Serializer):
    emoji = serializers.CharField()
    count = serializers.IntegerField()
    mine = serializers.BooleanField(help_text="You left this one")


class PostCommentSerializer(serializers.ModelSerializer):
    """
    A comment and a preview of its replies (oldest first). The view builds
    the thread (queries.comment_page, reply_page) and hangs what this reads on each
    comment: ``thread_children`` (the replies shown), ``thread_reply_count``
    (all its direct replies), ``thread_liked`` and ``thread_reactions``.
    ``more_replies`` is how many direct replies weren't sent: fetch them from
    /comments/<id>/replies/?offset=<len(children)>.
    """
    username = serializers.CharField(source="user.username", read_only=True)
    profile_pic = serializers.CharField(source="user.profile_pic", read_only=True, allow_null=True)
    parent_username = serializers.SerializerMethodField()
    children = serializers.SerializerMethodField()
    reply_count = serializers.SerializerMethodField()
    more_replies = serializers.SerializerMethodField()
    liked = serializers.SerializerMethodField()
    reactions = serializers.SerializerMethodField()
    spoiler = serializers.SerializerMethodField()
    content = serializers.CharField(max_length=5000)
    page_num = serializers.IntegerField(required=False, allow_null=True, min_value=1, max_value=20000)

    class Meta:
        model = PostComment
        fields = ["id", "content", "created_on", "user", "username", "profile_pic", "parent",
                  "parent_username", "like_count", "children", "reply_count", "more_replies", "liked",
                  "reactions", "page_num", "spoiler"]
        read_only_fields = ["user", "created_on", "like_count", "parent"]

    def get_parent_username(self, obj) -> str | None:
        return obj.parent.user.username if obj.parent_id and obj.parent else None

    def get_children(self, obj):
        children = getattr(obj, "thread_children", [])
        return PostCommentSerializer(children, many=True, context=self.context).data

    def get_reply_count(self, obj) -> int:
        return getattr(obj, "thread_reply_count", 0)

    def get_more_replies(self, obj) -> int:
        return max(self.get_reply_count(obj) - len(getattr(obj, "thread_children", [])), 0)

    def get_liked(self, obj) -> bool:
        return bool(getattr(obj, "thread_liked", False))

    @extend_schema_field(ReactionSerializer(many=True))
    def get_reactions(self, obj):
        return getattr(obj, "thread_reactions", [])

    def get_spoiler(self, obj) -> bool:
        return spoils(obj, self.context)


# Replies are comments too (a recursive schema).
extend_schema_field(PostCommentSerializer(many=True))(PostCommentSerializer.get_children)


class CommentPageSerializer(serializers.Serializer):
    """A page of comments (or of one comment's replies)."""
    count = serializers.IntegerField(help_text="All of them, not just this page")
    next_offset = serializers.IntegerField(allow_null=True, help_text="Send as ?offset= for the next page")
    results = PostCommentSerializer(many=True)


class ReactionToggleSerializer(serializers.Serializer):
    emoji = serializers.ChoiceField(choices=CommentReaction.EMOJI)


class ReportSerializer(serializers.ModelSerializer):
    """Flag a club, a post or a comment: send ``kind`` and that thing's ``target`` id."""
    target = serializers.IntegerField(write_only=True)

    class Meta:
        model = Report
        fields = ["id", "kind", "target", "reason", "details", "created_on"]
        read_only_fields = ["id", "created_on"]
        extra_kwargs = {"details": {"max_length": 1000, "required": False}}


class MemberManageSerializer(serializers.Serializer):
    """An owner changing a member: make them an owner too, or not."""
    is_admin = serializers.BooleanField(help_text="Owner of the club (the API calls owners admins)")
