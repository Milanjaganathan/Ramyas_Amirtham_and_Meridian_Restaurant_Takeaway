
from rest_framework import serializers

from apps.restaurants.models import Restaurant
from apps.menu.models import MenuCategory, MenuItem


class MenuItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = MenuItem
        fields = [
            "id",
            "name",
            "description",
            "price",
            "image",
            "is_veg",
            "availability",
            "is_popular",
            "offer_active",
            "offer_bogo",
            "offer_label",
            "offer_price",
        ]


class MenuCategorySerializer(serializers.ModelSerializer):
    items = serializers.SerializerMethodField()

    class Meta:
        model = MenuCategory
        fields = [
            "id",
            "name",
            "sort_order",
            "items",
        ]

    def get_items(self, category):
        items = category.items.filter(
            is_active=True,
            availability="AVAILABLE",
            restaurant=category.restaurant,
        ).order_by("sort_order", "name")

        return MenuItemSerializer(
            items,
            many=True,
            context=self.context,
        ).data


class RestaurantSerializer(serializers.ModelSerializer):
    categories = serializers.SerializerMethodField()

    class Meta:
        model = Restaurant
        fields = [
            "name",
            "slug",
            "veg_type",
            "description",
            "logo",
            "hero_title",
            "hero_description",
            "hero_image",
            "hero_button_text",
            "address",
            "opening_hours",
            "phone",
            "email",
            "whatsapp_number",
            "accepting_orders",
            "discount_active",
            "discount_percent",
            "discount_starts_at",
            "discount_ends_at",
            "discount_min_order",
            "discount_before_gst",
            "terms_url",
            "privacy_url",
            "categories",
        ]

    def get_categories(self, restaurant):
        categories = restaurant.menu_categories.filter(
            is_active=True
        ).order_by("sort_order", "name")

        return MenuCategorySerializer(
            categories,
            many=True,
            context=self.context,
        ).data
