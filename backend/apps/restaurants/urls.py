
from django.urls import path
from . import views

urlpatterns = [
    path(
        "<slug:slug>/",
        views.restaurant_detail,
        name="restaurant-detail",
    ),
]
