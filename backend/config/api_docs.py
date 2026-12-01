"""
API docs: the OpenAPI schema (/api/schema/) and Swagger UI (/api/docs/).

Open to everyone while DEBUG is on; in production, staff only.
"""
from django.conf import settings
from drf_spectacular.extensions import OpenApiAuthenticationExtension
from rest_framework.permissions import BasePermission


class DebugOrStaff(BasePermission):
    def has_permission(self, request, view):
        return settings.DEBUG or bool(request.user and request.user.is_staff)


class SessionAuthenticationScheme(OpenApiAuthenticationExtension):
    """
    Documents our session auth so Swagger's "Try it out" works while signed in:
    the browser sends the session cookie itself, and drf-spectacular's Swagger
    page adds the CSRF header to every request.
    """
    target_class = "accounts.authentication.SessionAuthentication401"
    name = "cookieAuth"

    def get_security_definition(self, auto_schema):
        return {"type": "apiKey", "in": "cookie", "name": settings.SESSION_COOKIE_NAME}
