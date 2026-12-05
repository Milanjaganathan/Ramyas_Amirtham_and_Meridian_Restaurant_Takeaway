
from rest_framework import serializers

from apps.menu.models import MenuCategory, MenuItem
from apps.restaurants.models import Restaurant
from apps.menu.website_pricing import resolve_website_price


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
        return obj.items.count()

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

    def validate_category(self, value):
        if value.restaurant.slug != "amirtham":
            raise serializers.ValidationError(
                "Select an Amirtham category."
            )

        return value

    def validate(self, attrs):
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

        if offer_active and offer_price is None:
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
            "is_popular",
            "offer_active",
            "offer_price",
            "offer_label",
            "sort_order",
            "pricing",
        ]


class PublicMenuCategorySerializer(serializers.ModelSerializer):
    items = PublicMenuItemSerializer(many=True, read_only=True)

    class Meta:
        model = MenuCategory
        fields = [
            "id",
            "name",
            "sort_order",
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
