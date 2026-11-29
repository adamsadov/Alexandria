from django.urls import path
from .views import SearchBarView

urlpatterns = [
    path("", SearchBarView.as_view(), name="search"),
]
