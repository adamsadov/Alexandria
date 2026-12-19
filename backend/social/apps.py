from django.apps import AppConfig


class SocialConfig(AppConfig):
    """Friend requests and notifications (the models live in library.models)."""
    default_auto_field = "django.db.models.BigAutoField"
    name = "social"
