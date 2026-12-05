
from django.urls import path

from apps.dashboard.views import (
    AmirthamLoginView,
    AmirthamMeView,
    AmirthamTokenRefreshView,
)

urlpatterns = [
    path("login/", AmirthamLoginView.as_view(), name="admin-login"),
    path(
        "token/refresh/",
        AmirthamTokenRefreshView.as_view(),
        name="token-refresh",
    ),
    path("me/", AmirthamMeView.as_view(), name="admin-me"),
]
    