"""
URL configuration: one resource per prefix, plural nouns, trailing slashes.

    /api/auth/...             accounts: csrf, profile, public profiles, user lists
    /api/books/<book_id>/     book page
    /api/authors/<author_id>/ author page
    /api/editions/<isbn>/     edition page
    /api/search/              catalog search
    /api/shelves/...          shelves and the editions on them
    /api/journals/...         reading journals
    /api/journal-entries/...  entries in those journals
    /api/reviews/...
    /api/bookclubs/...
    /api/discovery/...        Discover page shelves
    /api/progress/<book_id>/  your reading progress in a book
    /api/schema/              OpenAPI schema (DEBUG or staff)
    /api/docs/                Swagger UI for it (DEBUG or staff)
    /_allauth/...             sign-in, sign-up, password reset (django-allauth)
"""

from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

from entity_pages.urls import author_urls, book_urls, edition_urls
from journals.urls import entry_urls, journal_urls
from social.urls import friend_urls, notification_urls

urlpatterns = [
    path("admin/", admin.site.urls),
    # Auth: login, sign-up, logout, email verification, password reset (JSON API)
    path("_allauth/", include("allauth.headless.urls")),
    path("api/auth/", include("accounts.urls", namespace="accounts")),
    path("api/books/", include(book_urls)),
    path("api/authors/", include(author_urls)),
    path("api/editions/", include(edition_urls)),
    path("api/search/", include("search.urls")),
    path("api/shelves/", include("shelves.urls")),
    path("api/journals/", include((journal_urls, "journals"))),
    path("api/journal-entries/", include((entry_urls, "journal-entries"))),
    path("api/reviews/", include("reviews.urls", namespace="reviews")),
    path("api/bookclubs/", include("bookclubs.urls")),
    path("api/discovery/", include("discovery.urls")),
    path("api/progress/", include("userbooks.urls")),
    path("api/friends/", include((friend_urls, "friends"))),
    path("api/notifications/", include((notification_urls, "notifications"))),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="api-docs"),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
