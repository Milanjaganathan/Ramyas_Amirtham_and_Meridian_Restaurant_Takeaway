from collections.abc import Mapping

from django.db.models import Prefetch
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework import generics, status
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import (
    JSONParser,
    FormParser,
    MultiPartParser,
)
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.restaurants.models import Restaurant
from apps.menu.models import MenuCategory, MenuItem
from apps.menu.serializers import (
    MenuCategorySerializer,
    MenuItemSerializer,
    PublicMenuCategorySerializer,
    RestaurantWebsiteOfferSerializer,
)
from apps.dashboard.permissions import IsRestaurantMenuManager


def get_amirtham_restaurant(restaurant_slug="amirtham"):
    return get_object_or_404(
        Restaurant,
        slug=restaurant_slug,
        is_active=True,
    )


class RestaurantAdminPermissionMixin:
    permission_classes = [IsAuthenticated, IsRestaurantMenuManager]
    parser_classes = [JSONParser, FormParser, MultiPartParser]

    def get_restaurant(self):
        if not hasattr(self, "_restaurant"):
            self._restaurant = get_amirtham_restaurant(
                self.kwargs.get("restaurant_slug", "amirtham")
            )
        return self._restaurant

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context["restaurant"] = self.get_restaurant()
        return context


# -------------------------
# ADMIN: MENU CATEGORIES
# -------------------------

class MenuCategoryListCreateView(
    RestaurantAdminPermissionMixin,
    generics.ListCreateAPIView,
):
    serializer_class = MenuCategorySerializer

    def get_queryset(self):
        return MenuCategory.objects.filter(
            restaurant=self.get_restaurant(),
        ).order_by("sort_order", "name")

    def perform_create(self, serializer):
        serializer.save(restaurant=self.get_restaurant())


class MenuCategoryDetailView(
    RestaurantAdminPermissionMixin,
    generics.RetrieveUpdateDestroyAPIView,
):
    serializer_class = MenuCategorySerializer
    lookup_url_kwarg = "category_id"

    def get_queryset(self):
        return MenuCategory.objects.filter(
            restaurant=self.get_restaurant(),
        )

    def perform_destroy(self, instance):
        if instance.items.exists():
            from rest_framework.exceptions import ValidationError

            raise ValidationError({
                "error": (
                    "This category contains food items. "
                    "Move or delete those items before deleting the category."
                )
            })

        instance.delete()


# -------------------------
# ADMIN: FOOD ITEMS
# -------------------------

class MenuItemListCreateView(
    RestaurantAdminPermissionMixin,
    generics.ListCreateAPIView,
):
    serializer_class = MenuItemSerializer

    def get_queryset(self):
        queryset = MenuItem.objects.filter(
            restaurant=self.get_restaurant(),
            category__restaurant=self.get_restaurant(),
        ).select_related("category").order_by(
            "category__sort_order",
            "sort_order",
            "name",
        )

        category_id = self.request.query_params.get("category")

        if category_id:
            if (not category_id.isascii() or not category_id.isdecimal()
                    or len(category_id) > 19 or not 1 <= int(category_id) <= 9223372036854775807):
                raise ValidationError({"category": "Enter a valid positive category ID."})
            queryset = queryset.filter(category_id=int(category_id))

        return queryset

    def perform_create(self, serializer):
        serializer.save(restaurant=self.get_restaurant())


class MenuItemDetailView(
    RestaurantAdminPermissionMixin,
    generics.RetrieveUpdateDestroyAPIView,
):
    serializer_class = MenuItemSerializer
    lookup_url_kwarg = "item_id"

    def get_queryset(self):
        return MenuItem.objects.filter(
            restaurant=self.get_restaurant(),
            category__restaurant=self.get_restaurant(),
        ).select_related("category")


# -------------------------
# PUBLIC: LANDING PAGE MENU
# -------------------------

class PublicAmirthamMenuView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, restaurant_slug="amirtham"):
        restaurant = get_object_or_404(
            Restaurant,
            slug=restaurant_slug,
            is_active=True,
        )

        categories = MenuCategory.objects.filter(
            restaurant=restaurant,
            is_active=True,
        ).prefetch_related(
            Prefetch(
                "items",
                queryset=MenuItem.objects.filter(
                    restaurant=restaurant,
                    is_active=True,
                ).select_related(
                    "category"
                ).order_by("sort_order", "name"),
            )
        ).order_by("sort_order", "name")

        pricing_now = timezone.now()

        serializer = PublicMenuCategorySerializer(
            categories,
            many=True,
            context={
                "request": request,
                "restaurant": restaurant,
                "pricing_now": pricing_now,
            },
        )

        from apps.menu.website_pricing import is_offer_current

        promotion_active = is_offer_current(
            restaurant.website_offer_active,
            restaurant.website_offer_starts_at,
            restaurant.website_offer_ends_at,
            pricing_now,
        )

        from apps.menu.grouping import group_configuration
        public_categories = serializer.data
        public_groups = group_configuration(restaurant, {c["id"] for c in public_categories}, public=True)["groups"]

        from apps.menu.variants import variant_configuration
        response = Response({
            "variant_groups": variant_configuration(restaurant, public_categories)["groups"],
            "menu_groups": public_groups,
            "restaurant": {
                "name": restaurant.name,
                "slug": restaurant.slug,
                "description": restaurant.description,

                "veg_type": restaurant.veg_type,
                "accepting_orders": restaurant.accepting_orders,

                "logo": (
                    request.build_absolute_uri(
                        restaurant.logo.url
                    )
                    if restaurant.logo
                    else None
                ),

                "hero_title": restaurant.hero_title,

                "hero_description": restaurant.hero_description,

                "hero_image": (
                    request.build_absolute_uri(
                        restaurant.hero_image.url
                    )
                    if restaurant.hero_image
                    else None
                ),

                "hero_button_text": "Explore Our Menu",

                "address": restaurant.address,

                "opening_hours": restaurant.opening_hours,

                "phone": restaurant.phone,

                "email": restaurant.email,

                "whatsapp_number": restaurant.whatsapp_number,

                "terms_url": restaurant.terms_url,

                "privacy_url": restaurant.privacy_url,

                "promotion": {
                    "active": promotion_active,

                    "type": (
                        restaurant.website_offer_type
                        if promotion_active
                        else None
                    ),

                    "value": (
                        str(restaurant.website_offer_value)
                        if promotion_active
                        else "0.00"
                    ),

                    "label": (
                        restaurant.website_offer_label
                        or "Special Promotion"
                    ) if promotion_active else "",

                    "ends_at": (
                        restaurant.website_offer_ends_at
                        if promotion_active
                        else None
                    ),
                },
            },
            "categories": serializer.data,
        })

        response["Cache-Control"] = "no-store, max-age=0"

        return response


# -------------------------
# ADMIN: RESTAURANT WEBSITE OFFER
# -------------------------

class RestaurantWebsiteOfferView(
    RestaurantAdminPermissionMixin,
    APIView,
):

    def get(self, request, *args, **kwargs):
        restaurant = self.get_restaurant()

        serializer = RestaurantWebsiteOfferSerializer(
            restaurant,
            context={"request": request},
        )

        return Response(serializer.data)

    def patch(self, request, *args, **kwargs):
        if not isinstance(request.data, Mapping):
            raise ValidationError({"detail": "Expected a JSON object or form fields."})
        restaurant = self.get_restaurant()

        serializer = RestaurantWebsiteOfferSerializer(
            restaurant,
            data=request.data,
            partial=True,
            context={"request": request},
        )

        allowed_fields = set(serializer.fields.keys())

        unexpected_fields = (
            set(request.data.keys()) - allowed_fields
        )

        if unexpected_fields:
            return Response(
                {
                    "error": (
                        "Only website offer fields can be updated."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer.is_valid(raise_exception=True)

        serializer.save()

        return Response(
            serializer.data,
            status=status.HTTP_200_OK,
        )
