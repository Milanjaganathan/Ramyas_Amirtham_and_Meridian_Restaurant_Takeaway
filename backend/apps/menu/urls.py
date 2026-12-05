
from django.urls import path

from apps.menu.views import (
    MenuCategoryListCreateView,
    MenuCategoryDetailView,
    MenuItemListCreateView,
    MenuItemDetailView,
    PublicAmirthamMenuView,
    RestaurantWebsiteOfferView,
)

urlpatterns = [
    # Admin menu categories
    path(
        "categories/",
        MenuCategoryListCreateView.as_view(),
        name="menu-category-list",
    ),
    path(
        "categories/<int:category_id>/",
        MenuCategoryDetailView.as_view(),
        name="menu-category-detail",
    ),

    # Admin food items
    path(
        "items/",
        MenuItemListCreateView.as_view(),
        name="menu-item-list",
    ),
    path(
        "items/<int:item_id>/",
        MenuItemDetailView.as_view(),
        name="menu-item-detail",
    ),

    # Admin restaurant website offer
    path(
        "restaurant-offer/",
        RestaurantWebsiteOfferView.as_view(),
        name="restaurant-website-offer",
    ),

    # Public landing page menu
    path(
        "public/amirtham/",
        PublicAmirthamMenuView.as_view(),
        name="public-amirtham-menu",
    ),
]
