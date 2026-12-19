from django.db.models import Prefetch
from django.shortcuts import get_object_or_404
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import ensure_csrf_cookie
from drf_spectacular.utils import OpenApiParameter, extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework import status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from library.images import PROFILE_PICTURE, Crop, PictureProblem, save_picture
from library.models import BannerColor, BannerEngraving, Book, ClubMember
from library.schema import extend_serializer
from library.selectors import book_page_count, books_with_details

from .models import User, UserProfile
from .people import DEFAULT_LIMIT, MAX_LIMIT, friends_of, search_readers
from .profile_page import BIO_MAX_LENGTH, FAREWELL_WORD, memberships_for, profile_page
from .serializers import (
    ClubRefSerializer, CurrentlyReadingSerializer, ProfilePageSerializer, ReaderCardSerializer,
    UserClubSerializer, UserProfileSerializer,
)

ResultSerializer = inline_serializer("Result", {"success": serializers.BooleanField(),
                                                "message": serializers.CharField()})
USER_ID = OpenApiParameter("user_id", int, description="Whose profile; defaults to you")


@method_decorator(ensure_csrf_cookie, name="get")
class CsrfCookieView(APIView):
    """
    Sets the `csrftoken` cookie. The frontend calls this once before its
    first POST/PUT/PATCH/DELETE so it can send the X-CSRFToken header.
    """
    permission_classes = [AllowAny]

    @extend_schema(responses=inline_serializer("CsrfCookie", {"detail": serializers.CharField()}))
    def get(self, request):
        return Response({"detail": "CSRF cookie set"})


class UserProfileView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses=extend_serializer(
        "MyProfile", UserProfileSerializer,
        id=serializers.IntegerField(),
        need_setup=serializers.BooleanField(help_text="The username is still the email: ask for one"),
    ))
    def get(self, request):
        data = UserProfileSerializer(request.user.related_user_profile).data
        data["id"] = request.user.id
        # Sign-up sets the username to the email; the frontend then asks for a real one.
        data["need_setup"] = request.user.username == request.user.email
        data["profile_pic"] = request.user.profile_pic
        return Response(data)

    @extend_schema(request=UserProfileSerializer(partial=True), responses=UserProfileSerializer)
    def put(self, request):
        serializer = UserProfileSerializer(request.user.related_user_profile, data=request.data, partial=True)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class UserProfileUpdateView(APIView):
    """
    POST any subset of {"displayName", "bio", "zipCode", "socialLinks",
    "bannerColor", "bannerEngraving", "favoriteBook"}. ``favoriteBook`` is a
    book_id, or null to unpin it.
    """
    permission_classes = [IsAuthenticated]

    @extend_schema(
        request=inline_serializer("ProfileUpdate", {
            "displayName": serializers.CharField(required=False, help_text="New username"),
            "bio": serializers.CharField(required=False, max_length=BIO_MAX_LENGTH),
            "zipCode": serializers.CharField(required=False),
            "socialLinks": serializers.CharField(required=False),
            "bannerColor": serializers.ChoiceField(choices=BannerColor.choices, required=False),
            "bannerEngraving": serializers.ChoiceField(choices=BannerEngraving.choices, required=False),
            "favoriteBook": serializers.CharField(required=False, allow_null=True, help_text="A book_id, or null"),
        }),
        responses=ResultSerializer,
    )
    def post(self, request):
        user = request.user
        profile, _ = UserProfile.objects.get_or_create(user=user)

        if "displayName" in request.data:
            username = (request.data["displayName"] or "").strip()
            if not username:
                return Response({"success": False, "message": "Username cannot be empty", "field": "displayName"},
                                status=status.HTTP_400_BAD_REQUEST)
            if User.objects.exclude(id=user.id).filter(username=username).exists():
                return Response({"success": False, "message": "Username already taken", "field": "displayName"},
                                status=status.HTTP_400_BAD_REQUEST)
            user.username = username
            user.save(update_fields=["username"])

        if "bio" in request.data:
            bio = (request.data["bio"] or "").strip()
            if len(bio) > BIO_MAX_LENGTH:
                return Response({"success": False, "field": "bio",
                                 "message": f"Keep your bio to {BIO_MAX_LENGTH} characters"},
                                status=status.HTTP_400_BAD_REQUEST)
            profile.bio = bio

        for field, attr, choices in [("bannerColor", "banner_color", BannerColor),
                                     ("bannerEngraving", "banner_engraving", BannerEngraving)]:
            if field in request.data:
                value = request.data[field]
                if value not in choices.values:
                    return Response({"success": False, "field": field, "message": "Pick one of the presets"},
                                    status=status.HTTP_400_BAD_REQUEST)
                setattr(profile, attr, value)

        if "favoriteBook" in request.data:
            book_id = request.data["favoriteBook"]
            if book_id in (None, ""):
                profile.favorite_book = None
            else:
                book = Book.objects.filter(book_id=str(book_id)).first()
                if book is None:
                    return Response({"success": False, "field": "favoriteBook", "message": "We couldn't find that book"},
                                    status=status.HTTP_400_BAD_REQUEST)
                profile.favorite_book = book

        for field, attr in [("zipCode", "zip_code"), ("socialLinks", "social_links")]:
            if field in request.data:
                setattr(profile, attr, request.data[field])
        profile.save()
        return Response({"success": True, "message": "Profile updated successfully"})


class UserProfilePictureUpdateView(APIView):
    """
    POST a ``profilePicture`` (or ``profile_picture``) image, up to 5 MB, with an
    optional crop box (``crop_x``, ``crop_y``, ``crop_width``, ``crop_height``)
    from the cropper. It's checked, turned upright, cropped square, shrunk to
    512 px, stripped of its metadata and stored as WebP; the old one is deleted.
    """
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    @extend_schema(
        request={"multipart/form-data": inline_serializer("ProfilePictureUpload", {
            "profilePicture": serializers.ImageField(),
            "crop_x": serializers.FloatField(required=False, help_text="Crop box, in source pixels of the upright image"),
            "crop_y": serializers.FloatField(required=False),
            "crop_width": serializers.FloatField(required=False),
            "crop_height": serializers.FloatField(required=False),
        })},
        responses=inline_serializer("ProfilePictureUpdated", {
            "success": serializers.BooleanField(),
            "message": serializers.CharField(),
            "profile_pic_url": serializers.CharField(),
        }),
    )
    def post(self, request):
        picture = request.FILES.get("profilePicture") or request.FILES.get("profile_picture")
        if not picture:
            return self.error("Pick a picture to upload.")
        try:
            request.user.profile_pic = save_picture(
                picture, PROFILE_PICTURE, owner_id=request.user.id,
                crop=Crop.from_data(request.data), replacing=request.user.profile_pic,
            )
        except PictureProblem as problem:
            return self.error(str(problem))
        request.user.save(update_fields=["profile_pic"])
        return Response({"success": True, "message": "Profile picture updated successfully",
                         "profile_pic_url": request.user.profile_pic})

    @staticmethod
    def error(message):
        return Response({"success": False, "message": message}, status=status.HTTP_400_BAD_REQUEST)


class UserDeleteView(APIView):
    """
    DELETE {"confirm": "farewell"}: close your account for good, with your
    shelves, journals, reviews and club memberships. The word has to be typed
    out, so a stray request (or a stray click) can't do it.
    """
    permission_classes = [IsAuthenticated]

    @extend_schema(
        request=inline_serializer("AccountDelete", {
            "confirm": serializers.CharField(help_text=f'Must be "{FAREWELL_WORD}"'),
        }),
        responses={200: ResultSerializer, 400: ResultSerializer},
    )
    def delete(self, request):
        word = str(request.data.get("confirm", "")).strip().lower()
        if word != FAREWELL_WORD:
            return Response({"success": False, "message": f'Type "{FAREWELL_WORD}" to close your account'},
                            status=status.HTTP_400_BAD_REQUEST)
        request.user.delete()
        return Response({"success": True, "message": "Account deleted successfully"}, status=status.HTTP_200_OK)


class UserPublicProfileView(APIView):
    """
    Someone's profile page: name, picture, bio, counts, a summary of their
    shelves and what they're reading. Private shelves, journals and clubs
    only show (and only count) on your own profile.
    """
    permission_classes = [AllowAny]

    @extend_schema(responses=ProfilePageSerializer)
    def get(self, request, pk):
        user = get_object_or_404(User.objects.select_related("related_user_profile"), pk=pk)
        return Response(ProfilePageSerializer(profile_page(user, request.user)).data)


class UserSearchView(APIView):
    """
    GET ?q=hypatia: other readers by name, best match
    first. Signed-in readers only, and rate-limited, so the list of readers
    can't be scraped. Emails are never searched or shown (accounts/people.py).
    """
    permission_classes = [IsAuthenticated]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "reader-search"

    @extend_schema(parameters=[OpenApiParameter("q", str, required=True),
                               OpenApiParameter("limit", int, description=f"At most {MAX_LIMIT} (default {DEFAULT_LIMIT})")],
                   responses=ReaderCardSerializer(many=True))
    def get(self, request):
        try:
            limit = int(request.query_params.get("limit", DEFAULT_LIMIT))
        except (TypeError, ValueError):
            limit = DEFAULT_LIMIT
        results = search_readers(request.user, request.query_params.get("q", ""), limit)
        return Response(ReaderCardSerializer(results, many=True).data)


class FriendsView(APIView):
    """GET: your friends, by name. Requests and unfriending are under /api/friends/ (social/)."""
    permission_classes = [IsAuthenticated]

    @extend_schema(responses=ReaderCardSerializer(many=True))
    def get(self, request):
        return Response(ReaderCardSerializer(friends_of(request.user), many=True).data)


def profile_user(request):
    """The user named by ?user_id=, else the signed-in user."""
    user_id = request.query_params.get("user_id")
    return get_object_or_404(User, id=user_id) if user_id else request.user


class UserCurrentlyReadingView(APIView):
    """GET ?user_id=: the books someone is reading in their clubs."""
    permission_classes = [IsAuthenticated]

    @extend_schema(parameters=[USER_ID], responses=CurrentlyReadingSerializer(many=True))
    def get(self, request):
        memberships = memberships_for(profile_user(request), request.user).filter(
            reading_status__in=["Reading", "started"], club__book__isnull=False)
        return Response(CurrentlyReadingSerializer(memberships, many=True).data)


class UserBookClubsView(APIView):
    """GET ?user_id=: the clubs someone is in."""
    permission_classes = [IsAuthenticated]

    @extend_schema(parameters=[USER_ID], responses=UserClubSerializer(many=True))
    def get(self, request):
        memberships = memberships_for(profile_user(request), request.user)
        return Response(UserClubSerializer(memberships, many=True).data)


class UserBookProgressView(APIView):
    """GET /books/<book_id>/progress/: your progress in this book in your most recent club reading it."""
    permission_classes = [IsAuthenticated]

    @extend_schema(responses=inline_serializer("ClubBookProgress", {
        "reading": serializers.BooleanField(),
        "message": serializers.CharField(required=False, help_text="Only when not reading"),
        "current_page": serializers.IntegerField(required=False),
        "total_pages": serializers.IntegerField(required=False, allow_null=True),
        "reading_status": serializers.CharField(required=False),
        "club": ClubRefSerializer(required=False),
    }))
    def get(self, request, book_id):
        membership = (ClubMember.objects.filter(user=request.user, club__book__book_id=book_id)
                      .select_related("club__book").order_by("-id").first())
        if membership is None:
            return Response({"reading": False, "message": "You are not currently reading this book in any club"})
        return Response({
            "reading": True,
            "current_page": membership.current_page or 0,
            "total_pages": book_page_count(membership.club.book),
            "reading_status": membership.reading_status,
            "club": {"id": membership.club.id, "name": membership.club.name},
        })
