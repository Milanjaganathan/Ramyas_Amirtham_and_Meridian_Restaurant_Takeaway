
from datetime import datetime, timedelta

from django.utils import timezone
from rest_framework import serializers

from apps.menu.models import MenuCategory, MenuItem
from apps.restaurants.models import Restaurant
from apps.menu.website_pricing import resolve_website_price
from apps.menu.availability import RESTAURANT_TIMEZONE, is_session_active


class MenuCategorySerializer(serializers.ModelSerializer):
    item_count = serializers.SerializerMethodField()

    class Meta:
        model = MenuCategory
        fields = [
            "id",
            "name",
            "sort_order",
            "is_active",
            "item_count",
            "available_from",
            "available_to",
            "offer_active",
            "offer_type",
            "offer_value",
            "offer_label",
            "offer_starts_at",
            "offer_ends_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "item_count",
            "created_at",
            "updated_at",
        ]

    def validate(self, attrs):
        def current_value(field, default=None):
            if field in attrs:
                return attrs[field]

            if self.instance is not None:
                return getattr(self.instance, field, default)

            return default

        offer_active = current_value(
            "offer_active", False
        )

        offer_type = current_value(
            "offer_type", "PERCENTAGE"
        )

        offer_value = current_value(
            "offer_value", 0
        )

        starts_at = current_value(
            "offer_starts_at"
        )

        ends_at = current_value(
            "offer_ends_at"
        )

        errors = {}

        session_start = current_value("available_from")
        session_end = current_value("available_to")
        if (session_start is None) != (session_end is None):
            errors["available_to"] = "Set both session times or leave both empty."
        elif session_start is not None and session_start == session_end:
            errors["available_to"] = "Session start and end must differ."

        if offer_value < 0:
            errors["offer_value"] = (
                "Discount cannot be negative."
            )

        if offer_type not in (
            "PERCENTAGE", "FIXED"
        ):
            errors["offer_type"] = (
                "Select a valid discount type."
            )

        if (
            offer_type == "PERCENTAGE"
            and offer_value > 100
        ):
            errors["offer_value"] = (
                "Percentage discount cannot exceed 100."
            )

        if offer_active and offer_value <= 0:
            errors["offer_value"] = (
                "Enter a discount greater than zero."
            )

        if (
            starts_at is not None
            and ends_at is not None
            and ends_at <= starts_at
        ):
            errors["offer_ends_at"] = (
                "End date must be after the start date."
            )

        if errors:
            raise serializers.ValidationError(errors)

        return attrs

    def get_item_count(self, obj):
        return obj.items.filter(restaurant_id=obj.restaurant_id).count()

    def validate_name(self, value):
        restaurant = self.context.get("restaurant")

        queryset = MenuCategory.objects.filter(
            restaurant=restaurant,
            name__iexact=value.strip(),
        )

        if self.instance:
            queryset = queryset.exclude(pk=self.instance.pk)

        if queryset.exists():
            raise serializers.ValidationError(
                "This category already exists."
            )

        return value.strip()


class MenuItemSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(
        source="category.name",
        read_only=True,
    )

    class Meta:
        model = MenuItem
        fields = [
            "id",
            "category",
            "category_name",
            "name",
            "description",
            "price",
            "image",
            "is_veg",
            "availability",
            "is_popular",
            "sort_order",
            "is_active",
            "offer_active",
            "offer_bogo",
            "offer_price",
            "offer_label",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "category_name",
            "created_at",
            "updated_at",
        ]

    def validate_image(self, value):
        if value is None:
            return value

        max_size = 5 * 1024 * 1024

        if value.size > max_size:
            raise serializers.ValidationError(
                "Image size must not exceed 5 MB."
            )

        image = getattr(value, "image", None)
        image_format = getattr(image, "format", None)

        if image_format not in {"JPEG", "PNG", "WEBP"}:
            raise serializers.ValidationError(
                "Only JPG, PNG and WebP images are supported."
            )

        value.seek(0)
        return value

    def get_fields(self):
        fields = super().get_fields()
        restaurant = self.context.get("restaurant")
        fields["category"].queryset = (
            MenuCategory.objects.filter(restaurant=restaurant)
            if restaurant is not None else MenuCategory.objects.none()
        )
        return fields

    def validate_category(self, value):
        restaurant = self.context.get("restaurant")
        if restaurant is None or value.restaurant_id != restaurant.pk:
            raise serializers.ValidationError(
                "Select a category from this restaurant."
            )
        return value

    def validate(self, attrs):
        restaurant = self.context.get("restaurant")
        category = attrs.get(
            "category", self.instance.category if self.instance else None
        )
        if (
            restaurant is None
            or category is None
            or category.restaurant_id != restaurant.pk
            or (self.instance is not None and self.instance.restaurant_id != restaurant.pk)
        ):
            raise serializers.ValidationError({
                "category": "Invalid restaurant category."
            })

        price = attrs.get(
            "price",
            self.instance.price if self.instance else None,
        )

        offer_active = attrs.get(
            "offer_active",
            self.instance.offer_active if self.instance else False,
        )

        offer_price = attrs.get(
            "offer_price",
            self.instance.offer_price if self.instance else None,
        )

        offer_bogo = attrs.get(
            "offer_bogo",
            self.instance.offer_bogo if self.instance else False,
        )

        if offer_bogo and (
            offer_price is not None or price is None or price <= 0
        ):
            raise serializers.ValidationError({
                "offer_bogo": "BOGO requires a positive original price and no special price."
            })

        if offer_active and not offer_bogo and offer_price is None:
            raise serializers.ValidationError({
                "offer_price": "Enter an offer price when an offer is active."
            })

        if (
            offer_price is not None
            and price is not None
            and offer_price > price
        ):
            raise serializers.ValidationError({
                "offer_price": "Offer price cannot exceed the original price."
            })

        return attrs


class PublicMenuItemSerializer(serializers.ModelSerializer):
    pricing = serializers.SerializerMethodField()
    availability = serializers.SerializerMethodField()
    next_available_at = serializers.SerializerMethodField()

    def get_availability(self, obj):
        if obj.availability != "AVAILABLE":
            return "TEMP_UNAVAILABLE"
        restaurant = self.context.get("restaurant")
        if (
            restaurant is None
            or not restaurant.accepting_orders
            or not is_session_active(obj.category, self.context.get("pricing_now"))
        ):
            return "TEMP_UNAVAILABLE"
        return obj.availability

    def get_next_available_at(self, obj):
        # Only predict a reopening for an otherwise orderable, scheduled item.
        restaurant = self.context.get("restaurant")
        category = obj.category
        if (obj.availability != "AVAILABLE" or restaurant is None
                or not restaurant.accepting_orders or not category.is_active):
            return None
        start, end = category.available_from, category.available_to
        if start is None or end is None or start == end:
            return None
        now = self.context.get("pricing_now") or timezone.now()
        if is_session_active(category, now):
            return None
        local_now = timezone.localtime(now, RESTAURANT_TIMEZONE)
        next_start = datetime.combine(local_now.date(), start, tzinfo=RESTAURANT_TIMEZONE)
        if next_start <= local_now:
            next_start += timedelta(days=1)
        return next_start.isoformat()

    def get_pricing(self, obj):
        result = resolve_website_price(
            obj,
            restaurant=self.context.get("restaurant"),
            now=self.context.get("pricing_now"),
        )

        return {
            "original_price": str(
                result["original_price"]
            ),
            "selling_price": str(
                result["selling_price"]
            ),
            "has_offer": result["has_offer"],
            "offer_source": result["offer_source"],
            "offer_label": result["offer_label"],
            "savings_amount": str(
                result["savings_amount"]
            ),
            "discount_percent": str(
                result["discount_percent"]
            ),
        }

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
            "next_available_at",
            "is_popular",
            "offer_active",
            "offer_bogo",
            "offer_price",
            "offer_label",
            "sort_order",
            "pricing",
        ]


class PublicMenuCategorySerializer(serializers.ModelSerializer):
    items = PublicMenuItemSerializer(many=True, read_only=True)
    session_active = serializers.SerializerMethodField()

    def get_session_active(self, obj):
        return is_session_active(obj, self.context.get("pricing_now"))

    class Meta:
        model = MenuCategory
        fields = [
            "id",
            "name",
            "sort_order",
            "available_from",
            "available_to",
            "session_active",
            "items",
        ]


class RestaurantWebsiteOfferSerializer(serializers.ModelSerializer):

    class Meta:
        model = Restaurant

        fields = [
            "website_offer_active",
            "website_offer_type",
            "website_offer_value",
            "website_offer_label",
            "website_offer_starts_at",
            "website_offer_ends_at",
        ]

    def validate(self, attrs):
        def current_value(field, default=None):
            if field in attrs:
                return attrs[field]

            if self.instance is not None:
                return getattr(
                    self.instance,
                    field,
                    default,
                )

            return default

        active = current_value(
            "website_offer_active", False
        )

        offer_type = current_value(
            "website_offer_type", "PERCENTAGE"
        )

        value = current_value(
            "website_offer_value", 0
        )

        starts_at = current_value(
            "website_offer_starts_at"
        )

        ends_at = current_value(
            "website_offer_ends_at"
        )

        errors = {}

        if value < 0:
            errors["website_offer_value"] = (
                "Discount cannot be negative."
            )

        if offer_type not in (
            "PERCENTAGE",
            "FIXED",
        ):
            errors["website_offer_type"] = (
                "Select a valid discount type."
            )

        if (
            offer_type == "PERCENTAGE"
            and value > 100
        ):
            errors["website_offer_value"] = (
                "Percentage discount cannot exceed 100."
            )

        if active and value <= 0:
            errors["website_offer_value"] = (
                "Active offers require a discount greater than zero."
            )

        if (
            starts_at is not None
            and ends_at is not None
            and ends_at <= starts_at
        ):
            errors["website_offer_ends_at"] = (
                "End date must be after the start date."
            )

        if errors:
            raise serializers.ValidationError(errors)

        return attrs
