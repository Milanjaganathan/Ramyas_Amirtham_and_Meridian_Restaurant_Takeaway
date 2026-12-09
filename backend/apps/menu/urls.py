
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
    path(
        "public/meridian/",
        PublicAmirthamMenuView.as_view(),
        {"restaurant_slug": "meridian"},
        name="public-meridian-menu",
    ),
]


# Restaurant-scoped CMS routes; legacy routes remain Amirtham-only.
urlpatterns += [
    path(
        "restaurants/<slug:restaurant_slug>/categories/",
        MenuCategoryListCreateView.as_view(),
        name="restaurant-category-list",
    ),
    path(
        "restaurants/<slug:restaurant_slug>/categories/<int:category_id>/",
        MenuCategoryDetailView.as_view(),
        name="restaurant-category-detail",
    ),
    path(
        "restaurants/<slug:restaurant_slug>/items/",
        MenuItemListCreateView.as_view(),
        name="restaurant-item-list",
    ),
    path(
        "restaurants/<slug:restaurant_slug>/items/<int:item_id>/",
        MenuItemDetailView.as_view(),
        name="restaurant-item-detail",
    ),
    path(
        "restaurants/<slug:restaurant_slug>/restaurant-offer/",
        RestaurantWebsiteOfferView.as_view(),
        name="restaurant-offer",
    ),
]


from apps.menu.grouping import MenuGroupConfigurationView

urlpatterns += [path("restaurants/<slug:restaurant_slug>/menu-groups/", MenuGroupConfigurationView.as_view(), name="restaurant-menu-groups")]

from apps.menu.variants import MenuVariantConfigurationView

urlpatterns += [path("restaurants/<slug:restaurant_slug>/menu-variants/", MenuVariantConfigurationView.as_view(), name="restaurant-menu-variants")]
