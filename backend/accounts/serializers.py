from rest_framework import serializers

from library.models import BannerColor, BannerEngraving
from library.selectors import author_names, book_cover, book_page_count

from .models import User, UserProfile

# User profile
class UserProfileSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source='user.username', read_only=True)
    profile_pic =serializers.SerializerMethodField()
    class Meta:
        model = UserProfile
        fields = ('bio', 'zip_code', 'social_links', 'username', 'profile_pic')

    def get_profile_pic(self, obj) -> str | None:
        # Get the profile picture from the user model
        return obj.user.profile_pic if obj.user else None
        
    def get_username(self, obj) -> str | None:
        # Get the username from the user model
        return obj.user.username if obj.user else None

class PublicUserSerializer(serializers.ModelSerializer):
    profile_pic_url = serializers.SerializerMethodField()
    
    class Meta:
        model = User
        fields = ['id', 'username', 'first_name', 'last_name', 'profile_pic', 'profile_pic_url']
    
    def get_profile_pic_url(self, obj) -> str | None:
        """
        Return the full URL for the profile picture if it exists
        """
        if not obj.profile_pic:
            return None
            
        # If it's already a full URL, return as-is
        if obj.profile_pic.startswith(('http://', 'https://')):
            return obj.profile_pic
        
        # Get the request from context
        request = self.context.get('request')
        
        # If request is available, use build_absolute_uri
        if request:
            return request.build_absolute_uri(obj.profile_pic)
        
        # Fallback to hardcoded URL
        base_url = 'http://localhost:8000'
        
        # Ensure the path starts with /media/
        profile_pic = obj.profile_pic if obj.profile_pic.startswith('/media/') else f'/media/{obj.profile_pic}'
        
        return f"{base_url}{profile_pic}"


# ---------------------------------------------------------------------------
# Profile page: the clubs a user is in, and what they're reading in them.
# Built from ClubMember rows loaded by accounts.views.memberships_for().

class ClubBookSummarySerializer(serializers.Serializer):
    id = serializers.IntegerField()
    book_id = serializers.CharField()
    title = serializers.CharField()
    authors = serializers.SerializerMethodField()
    cover_url = serializers.SerializerMethodField()

    def get_authors(self, book) -> list[str]:
        return author_names(book)

    def get_cover_url(self, book) -> str | None:
        return book_cover(book)


class UserClubSerializer(serializers.Serializer):
    """A club on someone's profile, with their membership in it."""
    id = serializers.IntegerField(source="club.id")
    name = serializers.CharField(source="club.name")
    description = serializers.CharField(source="club.club_desc", allow_null=True)
    is_private = serializers.BooleanField(source="club.is_private")
    member_count = serializers.SerializerMethodField()
    club_image = serializers.CharField(source="club.club_image", allow_null=True)
    joined_date = serializers.DateTimeField(source="join_date")
    is_admin = serializers.BooleanField()
    reading_status = serializers.CharField()
    current_page = serializers.IntegerField()
    book = ClubBookSummarySerializer(source="club.book", allow_null=True)

    def get_member_count(self, membership) -> int:
        club = membership.club
        return club.member_total if hasattr(club, "member_total") else club.users.count()


class ClubRefSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()


class CurrentlyReadingSerializer(serializers.Serializer):
    """A book someone is reading in one of their clubs."""
    id = serializers.CharField(source="club.book.book_id")
    title = serializers.CharField(source="club.book.title")
    author = serializers.SerializerMethodField()
    cover_image = serializers.SerializerMethodField()
    current_page = serializers.IntegerField()
    total_pages = serializers.SerializerMethodField()
    progress_percentage = serializers.SerializerMethodField()
    last_updated = serializers.SerializerMethodField()
    club = ClubRefSerializer()

    def get_author(self, membership) -> str:
        return ", ".join(author_names(membership.club.book))

    def get_cover_image(self, membership) -> str | None:
        return book_cover(membership.club.book)

    def get_total_pages(self, membership) -> int | None:
        return book_page_count(membership.club.book)

    def get_progress_percentage(self, membership) -> float | None:
        pages = book_page_count(membership.club.book)
        if not (pages and membership.current_page):
            return None
        return membership.current_page / pages * 100

    def get_last_updated(self, membership) -> str | None:
        return None  # ClubMember doesn't record when progress changed


# ---------------------------------------------------------------------------
# The profile page (accounts.profile_page.profile_page builds the data)

class ProfileCountsSerializer(serializers.Serializer):
    books_read = serializers.IntegerField()
    shelves = serializers.IntegerField()
    journals = serializers.IntegerField()
    reviews = serializers.IntegerField()
    clubs = serializers.IntegerField()


class ProfileShelfSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()
    shelf_type = serializers.CharField()
    is_private = serializers.BooleanField()
    book_count = serializers.IntegerField()
    covers = serializers.ListField(child=serializers.CharField(), help_text="The newest few books' covers")


class ProfileReadingSerializer(serializers.Serializer):
    book_id = serializers.CharField()
    title = serializers.CharField()
    authors = serializers.ListField(child=serializers.CharField())
    cover_url = serializers.CharField(allow_null=True)
    total_pages = serializers.IntegerField(allow_null=True)
    current_page = serializers.IntegerField(allow_null=True, help_text="Their page in a club reading it, if any")
    club = ClubRefSerializer(allow_null=True)


class ProfileBannerSerializer(serializers.Serializer):
    color = serializers.ChoiceField(choices=BannerColor.choices)
    engraving = serializers.ChoiceField(choices=BannerEngraving.choices)


class ProfileBookSerializer(serializers.Serializer):
    book_id = serializers.CharField()
    title = serializers.CharField()
    authors = serializers.ListField(child=serializers.CharField())
    cover_url = serializers.CharField(allow_null=True)


class ProfilePageSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    username = serializers.CharField()
    profile_pic = serializers.CharField(allow_null=True)
    bio = serializers.CharField(allow_blank=True)
    date_joined = serializers.DateTimeField()
    banner = ProfileBannerSerializer()
    favorite_book = ProfileBookSerializer(allow_null=True, help_text="The one book pinned to their profile")
    is_you = serializers.BooleanField()
    need_setup = serializers.BooleanField(help_text="Your username is still your email: ask for one")
    counts = ProfileCountsSerializer(help_text="Counted from what you can see")
    shelves = ProfileShelfSerializer(many=True)
    currently_reading = ProfileReadingSerializer(many=True)


class ReaderCountsSerializer(serializers.Serializer):
    books_read = serializers.IntegerField()
    clubs = serializers.IntegerField()


class RelationshipSerializer(serializers.Serializer):
    """Where you stand with another reader (social/friends.py)."""
    status = serializers.ChoiceField(choices=["none", "friends", "request_sent", "request_received"])
    request_id = serializers.IntegerField(allow_null=True, help_text="The friend request it's about, if any")


class ReaderBriefSerializer(serializers.Serializer):
    """Another reader, smallest: who sent a request or a notification."""
    id = serializers.IntegerField()
    username = serializers.CharField()
    profile_pic = serializers.CharField(allow_null=True)


class ReaderCardSerializer(serializers.Serializer):
    """Another reader, small: in user search results and your friends list (accounts/people.py)."""
    id = serializers.IntegerField()
    username = serializers.CharField()
    profile_pic = serializers.CharField(allow_null=True)
    bio = serializers.CharField(help_text="Cut to about 140 characters")
    date_joined = serializers.DateTimeField()
    counts = ReaderCountsSerializer()
    shared_clubs = serializers.IntegerField(help_text="Clubs you and this reader are both in")
    is_friend = serializers.BooleanField()
    friends_since = serializers.DateTimeField(allow_null=True)
    relationship = RelationshipSerializer()
