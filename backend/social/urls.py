from django.urls import path, re_path

from .views import (FriendRequestActionView, FriendRequestsView, FriendshipView, MarkNotificationsReadView,
                    NotificationsView, UnreadNotificationsView)

friend_urls = [
    path("requests/", FriendRequestsView.as_view(), name="friend-requests"),
    re_path(r"^requests/(?P<pk>[0-9]+)/(?P<action>accept|decline|cancel)/$", FriendRequestActionView.as_view(),
            name="friend-request-action"),
    path("with/<int:user_id>/", FriendshipView.as_view(), name="friendship"),
]

notification_urls = [
    path("", NotificationsView.as_view(), name="notifications"),
    path("unread/", UnreadNotificationsView.as_view(), name="notifications-unread"),
    path("read/", MarkNotificationsReadView.as_view(), name="notifications-read"),
]
