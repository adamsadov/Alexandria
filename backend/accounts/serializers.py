from rest_framework import serializers

from library.selectors import author_names, book_cover, book_page_count

from .models import User, UserProfile

# User profile
class UserProfileSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source='user.username', read_only=True)
    profile_pic =serializers.SerializerMethodField()
    class Meta:
        model = UserProfile
        fields = ('bio', 'zip_code', 'social_links', 'username', 'profile_pic')

    def get_profile_pic(self, obj):
        # Get the profile picture from the user model
        return obj.user.profile_pic if obj.user else None
        
    def get_username(self, obj):
        # Get the username from the user model
        return obj.user.username if obj.user else None

class PublicUserSerializer(serializers.ModelSerializer):
    profile_pic_url = serializers.SerializerMethodField()
    
    class Meta:
        model = User
        fields = ['id', 'username', 'first_name', 'last_name', 'profile_pic', 'profile_pic_url']
    
    def get_profile_pic_url(self, obj):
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

    def get_authors(self, book):
        return author_names(book)

    def get_cover_url(self, book):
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

    def get_member_count(self, membership):
        club = membership.club
        return club.member_total if hasattr(club, "member_total") else club.users.count()

    def to_representation(self, membership):
        data = super().to_representation(membership)
        if membership.club.book:
            data["book"] = ClubBookSummarySerializer(membership.club.book).data
        return data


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
    club = serializers.SerializerMethodField()

    def get_author(self, membership):
        return ", ".join(author_names(membership.club.book))

    def get_cover_image(self, membership):
        return book_cover(membership.club.book)

    def get_total_pages(self, membership):
        return book_page_count(membership.club.book)

    def get_progress_percentage(self, membership):
        pages = book_page_count(membership.club.book)
        if not (pages and membership.current_page):
            return None
        return membership.current_page / pages * 100

    def get_last_updated(self, membership):
        return None  # ClubMember doesn't record when progress changed

    def get_club(self, membership):
        return {"id": membership.club.id, "name": membership.club.name}
