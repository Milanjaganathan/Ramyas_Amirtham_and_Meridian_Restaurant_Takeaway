
from django.db.models import Prefetch
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework import generics, status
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
from apps.dashboard.permissions import IsAmirthamStaff


def get_amirtham_restaurant():
    return get_object_or_404(
        Restaurant,
        slug="amirtham",
        is_active=True,
    )


class AmirthamAdminPermissionMixin:
    permission_classes = [IsAuthenticated, IsAmirthamStaff]
    parser_classes = [JSONParser, FormParser, MultiPartParser]


# -------------------------
# ADMIN: MENU CATEGORIES
# -------------------------

class MenuCategoryListCreateView(
    AmirthamAdminPermissionMixin,
    generics.ListCreateAPIView,
):
    serializer_class = MenuCategorySerializer

    def get_queryset(self):
        return MenuCategory.objects.filter(
            restaurant__slug="amirtham",
            restaurant__is_active=True,
        ).order_by("sort_order", "name")

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context["restaurant"] = get_amirtham_restaurant()
        return context

    def perform_create(self, serializer):
        serializer.save(restaurant=get_amirtham_restaurant())


class MenuCategoryDetailView(
    AmirthamAdminPermissionMixin,
    generics.RetrieveUpdateDestroyAPIView,
):
    serializer_class = MenuCategorySerializer
    lookup_url_kwarg = "category_id"

    def get_queryset(self):
        return MenuCategory.objects.filter(
            restaurant__slug="amirtham",
            restaurant__is_active=True,
        )

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context["restaurant"] = get_amirtham_restaurant()
        return context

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
    AmirthamAdminPermissionMixin,
    generics.ListCreateAPIView,
):
    serializer_class = MenuItemSerializer

    def get_queryset(self):
        queryset = MenuItem.objects.filter(
            restaurant__slug="amirtham",
            restaurant__is_active=True,
        ).select_related("category").order_by(
            "category__sort_order",
            "sort_order",
            "name",
        )

        category_id = self.request.query_params.get("category")

        if category_id:
            queryset = queryset.filter(category_id=category_id)

        return queryset

    def perform_create(self, serializer):
        serializer.save(restaurant=get_amirtham_restaurant())


class MenuItemDetailView(
    AmirthamAdminPermissionMixin,
    generics.RetrieveUpdateDestroyAPIView,
):
    serializer_class = MenuItemSerializer
    lookup_url_kwarg = "item_id"

    def get_queryset(self):
        return MenuItem.objects.filter(
            restaurant__slug="amirtham",
            restaurant__is_active=True,
        ).select_related("category")


# -------------------------
# PUBLIC: LANDING PAGE MENU
# -------------------------

class PublicAmirthamMenuView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        restaurant = get_amirtham_restaurant()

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

        response = Response({
            "restaurant": {
                "name": restaurant.name,
                "slug": restaurant.slug,
                "description": restaurant.description,

                "veg_type": restaurant.veg_type,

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
    AmirthamAdminPermissionMixin,
    APIView,
):

    def get(self, request):
        restaurant = get_amirtham_restaurant()

        serializer = RestaurantWebsiteOfferSerializer(
            restaurant,
            context={"request": request},
        )

        return Response(serializer.data)

    def patch(self, request):
        restaurant = get_amirtham_restaurant()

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
