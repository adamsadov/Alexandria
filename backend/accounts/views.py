import os
import uuid

from django.conf import settings
from django.db.models import Prefetch
from django.shortcuts import get_object_or_404
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import ensure_csrf_cookie
from drf_spectacular.utils import OpenApiParameter, extend_schema, inline_serializer
from rest_framework import serializers
from rest_framework import generics, status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from bookclubs.permissions import visible_clubs
from bookclubs.queries import with_counts
from library.models import BookClub, ClubMember
from library.schema import extend_serializer
from library.selectors import book_page_count, books_with_details

from .models import User, UserProfile
from .serializers import (
    ClubRefSerializer, CurrentlyReadingSerializer, PublicUserSerializer, UserClubSerializer,
    UserProfileSerializer,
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
    """POST {"displayName", "bio", "zipCode", "socialLinks"}: any subset."""
    permission_classes = [IsAuthenticated]

    @extend_schema(
        request=inline_serializer("ProfileUpdate", {
            "displayName": serializers.CharField(required=False, help_text="New username"),
            "bio": serializers.CharField(required=False),
            "zipCode": serializers.CharField(required=False),
            "socialLinks": serializers.CharField(required=False),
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

        for field, attr in [("bio", "bio"), ("zipCode", "zip_code"), ("socialLinks", "social_links")]:
            if field in request.data:
                setattr(profile, attr, request.data[field])
        profile.save()
        return Response({"success": True, "message": "Profile updated successfully"})


class UserProfilePictureUpdateView(APIView):
    """POST a ``profilePicture`` (or ``profile_picture``) image: JPEG, PNG, GIF or WebP, 1 KB to 5 MB."""
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    ALLOWED_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"]
    MAX_SIZE = 5 * 1024 * 1024
    MIN_SIZE = 1024

    @extend_schema(
        request={"multipart/form-data": inline_serializer("ProfilePictureUpload", {
            "profilePicture": serializers.ImageField()})},
        responses=inline_serializer("ProfilePictureUpdated", {
            "success": serializers.BooleanField(),
            "message": serializers.CharField(),
            "profile_pic_url": serializers.CharField(),
        }),
    )
    def post(self, request):
        picture = request.FILES.get("profilePicture") or request.FILES.get("profile_picture")
        if not picture:
            return self.error("No profile picture provided in request. Available fields: "
                              + ", ".join(request.FILES.keys()))
        if picture.content_type not in self.ALLOWED_TYPES:
            return self.error(f"Invalid file type. Allowed types: {', '.join(self.ALLOWED_TYPES)}")
        if picture.size > self.MAX_SIZE:
            return self.error("File size exceeds 5MB limit")
        if picture.size < self.MIN_SIZE:
            return self.error("File is too small (minimum 1KB)")

        directory = os.path.join(settings.MEDIA_ROOT, "profile_pics")
        os.makedirs(directory, exist_ok=True)
        filename = f"{request.user.id}_{uuid.uuid4().hex}{os.path.splitext(picture.name)[1]}"
        with open(os.path.join(directory, filename), "wb+") as destination:
            for chunk in picture.chunks():
                destination.write(chunk)

        request.user.profile_pic = f"/media/profile_pics/{filename}"
        request.user.save(update_fields=["profile_pic"])
        return Response({"success": True, "message": "Profile picture updated successfully",
                         "profile_pic_url": request.user.profile_pic})

    @staticmethod
    def error(message):
        return Response({"success": False, "message": message}, status=status.HTTP_400_BAD_REQUEST)


class UserDeleteView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(responses=ResultSerializer)
    def delete(self, request):
        request.user.delete()
        return Response({"success": True, "message": "Account deleted successfully"}, status=status.HTTP_200_OK)


@extend_schema(responses=extend_serializer(
    "PublicProfile", PublicUserSerializer,
    bio=serializers.CharField(required=False),
    social_links=serializers.CharField(required=False),
))
class UserPublicProfileView(generics.RetrieveAPIView):
    """Anyone's public profile: name, picture, bio and links."""
    queryset = User.objects.select_related("related_user_profile")
    serializer_class = PublicUserSerializer
    permission_classes = [AllowAny]

    def retrieve(self, request, *args, **kwargs):
        user = self.get_object()
        data = self.get_serializer(user).data
        profile = UserProfile.objects.filter(user=user).first()
        if profile is None:
            return Response(data)
        return Response({
            **data,
            "bio": profile.bio or "",
            "social_links": profile.social_links or "",
        })


def profile_user(request):
    """The user named by ?user_id=, else the signed-in user."""
    user_id = request.query_params.get("user_id")
    return get_object_or_404(User, id=user_id) if user_id else request.user


def memberships_for(user, viewer):
    """
    ``user``'s club memberships that ``viewer`` may see (private clubs only if
    it's their own profile or they're in the club), with each club's member
    count and book details loaded up front.
    """
    memberships = ClubMember.objects.filter(user=user)
    if user != viewer:
        memberships = memberships.filter(club__in=visible_clubs(viewer))
    return memberships.order_by("id").prefetch_related(
        Prefetch("club", queryset=with_counts(BookClub.objects.all(), viewer)),
        Prefetch("club__book", queryset=books_with_details()),
    )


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
