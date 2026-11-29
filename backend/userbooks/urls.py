from django.urls import path

from .views import BookProgressView

app_name = "progress"

urlpatterns = [
    path("<str:book_id>/", BookProgressView.as_view(), name="book-progress"),
]
