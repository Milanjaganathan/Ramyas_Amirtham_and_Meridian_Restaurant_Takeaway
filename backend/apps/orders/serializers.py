from collections.abc import Mapping

from datetime import timedelta

from django.core.exceptions import (
    ValidationError as DjangoValidationError,
)

from django.utils import timezone

from rest_framework import serializers

from apps.orders.services.pricing import (
    MAX_CART_LINES,
    MAX_QUANTITY,
    MAX_DISTINCT_ITEMS,
    validate_positive_integer,
)


MAX_PICKUP_DAYS = 7

MAX_MENU_ITEM_ID = 9223372036854775807


class StrictSerializer(serializers.Serializer):
    """
    Reject unexpected fields rather than silently ignoring them.
    """

    def to_internal_value(self, data):

        if not isinstance(data, Mapping):
            raise serializers.ValidationError(
                "Expected a JSON object."
            )

        unexpected = set(data.keys()) - set(
            self.fields.keys()
        )

        if unexpected:
            raise serializers.ValidationError({
                "non_field_errors": [
                    "Unexpected request fields."
                ]
            })

        return super().to_internal_value(data)


class StrictPositiveIntegerField(
    serializers.IntegerField
):

    def to_internal_value(self, data):

        try:
            value = validate_positive_integer(
                data,
                self.field_name,
            )

        except DjangoValidationError as error:
            raise serializers.ValidationError(
                error.messages
            )

        return super().to_internal_value(value)


class StrictBooleanField(
    serializers.BooleanField
):

    def to_internal_value(self, data):

        if type(data) is not bool:
            raise serializers.ValidationError(
                "Expected a boolean value."
            )

        return data


class OrderCartItemSerializer(StrictSerializer):

    menu_item_id = StrictPositiveIntegerField(
        min_value=1,
        max_value=MAX_MENU_ITEM_ID,
    )

    quantity = StrictPositiveIntegerField(
        min_value=1,
        max_value=MAX_QUANTITY,
    )


class OrderCreateSerializer(StrictSerializer):
    """
    Validate customer order input.

    Does not create or update database records.

    Expected total is used only to detect price changes.
    The server independently calculates all actual prices.
    """

    customer_name = serializers.CharField(
        min_length=2,
        max_length=150,
        trim_whitespace=True,
    )

    customer_mobile = serializers.RegexField(
        regex=r"\A\+91[6-9][0-9]{9}\Z",
        max_length=13,
        error_messages={
            "invalid": (
                "Enter a valid Indian mobile number "
                "in +91 format."
            ),
        },
    )

    customer_email = serializers.EmailField(
        required=False,
        allow_blank=True,
        default="",
        max_length=254,
    )

    customer_address = serializers.CharField(
        required=False,
        allow_blank=True,
        default="",
        max_length=500,
        trim_whitespace=True,
    )

    requested_collection_time = (
        serializers.DateTimeField(
            required=False,
            allow_null=True,
            default=None,
        )
    )

    notes = serializers.CharField(
        required=False,
        allow_blank=True,
        default="",
        max_length=500,
        trim_whitespace=True,
    )

    whatsapp_consent = StrictBooleanField(
        required=False,
        default=False,
    )

    idempotency_key = serializers.UUIDField(
        required=True,
    )

    expected_total = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        min_value=0,
        required=True,
    )

    items = OrderCartItemSerializer(
        many=True,
        allow_empty=False,
        max_length=MAX_CART_LINES,
    )

    def validate_customer_name(self, value):

        if not any(
            character.isalpha()
            for character in value
        ):
            raise serializers.ValidationError(
                "Enter a valid customer name."
            )

        if any(
            ord(character) < 32
            for character in value
        ):
            raise serializers.ValidationError(
                "Customer name contains invalid characters."
            )

        return value

    def validate_idempotency_key(self, value):

        if value.version != 4:
            raise serializers.ValidationError(
                "A valid UUID version 4 key is required."
            )

        return str(value)

    def validate_items(self, items):

        quantities = {}

        for item in items:

            item_id = item["menu_item_id"]

            quantity = item["quantity"]

            quantities[item_id] = (
                quantities.get(item_id, 0)
                + quantity
            )

            if quantities[item_id] > MAX_QUANTITY:
                raise serializers.ValidationError(
                    "Maximum quantity per item is 99."
                )

        if len(quantities) > MAX_DISTINCT_ITEMS:
            raise serializers.ValidationError(
                "Too many different food items."
            )

        return [
            {
                "menu_item_id": item_id,
                "quantity": quantity,
            }
            for item_id, quantity in sorted(
                quantities.items()
            )
        ]

    def validate(self, attrs):

        pickup_time = attrs.get(
            "requested_collection_time"
        )

        # During an idempotent retry, the order service
        # must check an existing order before applying
        # time-sensitive validation.

        return attrs


def validate_new_order_pickup_time(pickup_time):
    """
    Validate pickup time for a genuinely new order.

    Called by the atomic order service after checking
    whether the request is an idempotent retry.
    """

    if pickup_time is None:
        return

    now = timezone.now()

    if timezone.is_naive(pickup_time):
        raise serializers.ValidationError({
            "requested_collection_time": [
                "Pickup time must include a timezone."
            ]
        })

    if pickup_time <= now:
        raise serializers.ValidationError({
            "requested_collection_time": [
                "Collection time must be in the future."
            ]
        })

    if pickup_time > now + timedelta(
        days=MAX_PICKUP_DAYS
    ):
        raise serializers.ValidationError({
            "requested_collection_time": [
                "Collection time cannot be more "
                "than 7 days in advance."
            ]
        })