import re

from django.db import transaction
from django.core.exceptions import ValidationError

from apps.restaurants.models import Restaurant

from apps.menu.models import (
    MenuCategory,
    MenuItem,
)

from apps.orders.models import (
    Order,
    OrderItem,
    OrderStatusHistory,
)

from apps.orders.serializers import (
    validate_new_order_pickup_time,
)

from apps.orders.services.pricing import (
    calculate_order_price,
)


MAX_ORDER_COUNTER = 2147483647


class OrderCreationError(Exception):
    """Base exception for order creation failures."""

    code = "ORDER_CREATION_FAILED"


class OrderPriceChanged(OrderCreationError):
    """The payable amount has changed."""

    code = "PRICE_CHANGED"

    def __init__(self, pricing):
        self.pricing = pricing

        super().__init__(
            "Order prices have changed. "
            "Please review the updated bill."
        )


class IdempotencyConflict(OrderCreationError):
    """An order request key was reused with different details."""

    code = "IDEMPOTENCY_CONFLICT"


class RestaurantUnavailable(OrderCreationError):

    code = "RESTAURANT_UNAVAILABLE"


class OrderCounterError(OrderCreationError):

    code = "ORDER_COUNTER_ERROR"


def validate_existing_order(
    order,
    restaurant,
    validated_data,
):
    """
    Confirm that a retry matches the original saved order.

    Do not recalculate prices for a successfully created order.
    """

    if order.restaurant_id != restaurant.pk:
        raise IdempotencyConflict(
            "This order request key cannot be reused."
        )

    if order.customer_address != validated_data.get(
        "customer_address", ""
    ):
        raise IdempotencyConflict(
            "This order request key cannot be reused "
            "with a different address."
        )

    customer_fields = (
        "customer_name",
        "customer_mobile",
        "customer_email",
        "requested_collection_time",
        "notes",
        "whatsapp_consent",
    )

    for field in customer_fields:

        if getattr(order, field) != validated_data[field]:
            raise IdempotencyConflict(
                "This order request key cannot be reused "
                "with different order details."
            )

    if order.total != validated_data["expected_total"]:
        raise IdempotencyConflict(
            "This order request key cannot be reused "
            "with a different payable amount."
        )

    requested_items = {
        item["menu_item_id"]: item["quantity"]

        for item in validated_data["items"]
    }

    saved_items = {}

    for item in order.items.all():

        if item.menu_item_id is None:
            raise IdempotencyConflict(
                "The original order contains a removed "
                "menu item. Contact the restaurant."
            )

        saved_items[item.menu_item_id] = (
            saved_items.get(
                item.menu_item_id,
                0,
            )
            + item.quantity
        )

    if requested_items != saved_items:
        raise IdempotencyConflict(
            "This order request key cannot be reused "
            "with different food items."
        )


def generate_next_order_code(restaurant):
    """
    Allocate the next order code.

    Must be called after locking the restaurant record
    inside an atomic database transaction.
    """

    counter = restaurant.order_counter

    prefix = restaurant.code_prefix

    if not re.fullmatch(r"[A-Z]{3}", prefix) or (restaurant.slug == "amirtham" and prefix != "AMR"):
        raise OrderCounterError(
            "Invalid restaurant order code configuration."
        )

    while counter < MAX_ORDER_COUNTER:

        counter += 1

        code = f"{prefix}{counter:04d}"

        if not Order.objects.filter(
            order_code=code
        ).exists():

            restaurant.order_counter = counter

            return code

    raise OrderCounterError(
        "The order counter limit has been reached."
    )


def lock_menu_records(
    restaurant,
    cart_items,
):
    """
    Lock relevant categories and food records while
    creating an order.

    Acquire locks in a consistent primary key order.
    """

    item_ids = [
        item["menu_item_id"]
        for item in cart_items
    ]

    category_ids = list(
        MenuItem.objects.filter(
            restaurant=restaurant,
            id__in=item_ids,
        )
        .values_list(
            "category_id",
            flat=True,
        )
        .distinct()
    )

    locked_categories = list(
        MenuCategory.objects.select_for_update()
        .filter(
            restaurant=restaurant,
            pk__in=category_ids,
        )
        .order_by("pk")
        .values_list("pk", flat=True)
    )

    locked_items = list(
        MenuItem.objects.select_for_update()
        .filter(
            restaurant=restaurant,
            pk__in=item_ids,
        )
        .order_by("pk")
        .values_list(
            "pk",
            "category_id",
        )
    )

    locked_category_set = set(
        locked_categories
    )

    if len(locked_items) != len(item_ids):
        raise ValidationError(
            "One or more menu items are unavailable."
        )

    for item_id, category_id in locked_items:

        if category_id not in locked_category_set:
            raise ValidationError(
                "Menu information has changed. "
                "Please refresh your cart."
            )


@transaction.atomic
def create_takeaway_order(validated_data, restaurant_slug="amirtham"):
    """
    Create one authoritative restaurant-scoped takeaway order.

    Input must originate from a successfully validated
    OrderCreateSerializer.

    Returns:
        (order, created)

    No external WhatsApp calls are made inside the
    database transaction.
    """

    if restaurant_slug not in ("amirtham", "meridian"):
        raise RestaurantUnavailable("Restaurant not found.")

    try:
        restaurant = (
            Restaurant.objects
            .select_for_update()
            .get(slug=restaurant_slug)
        )

    except Restaurant.DoesNotExist:
        raise RestaurantUnavailable(
            "Restaurant is currently unavailable."
        )

    idempotency_key = validated_data[
        "idempotency_key"
    ]


    # Check successful retries before new-order validation.

    existing_order = (
        Order.objects.filter(
            idempotency_key=idempotency_key
        ).first()
    )

    if existing_order is not None:

        validate_existing_order(
            existing_order,
            restaurant,
            validated_data,
        )

        return existing_order, False


    # Validate new order availability.

    if not restaurant.is_active:
        raise RestaurantUnavailable(
            "Restaurant is currently unavailable."
        )

    if not restaurant.accepting_orders:
        raise RestaurantUnavailable(
            "Restaurant is not accepting orders right now."
        )

    validate_new_order_pickup_time(
        validated_data[
            "requested_collection_time"
        ]
    )

    cart_items = validated_data["items"]

    lock_menu_records(
        restaurant,
        cart_items,
    )


    # Calculate all prices again using authoritative data.

    pricing = calculate_order_price(
        restaurant=restaurant,
        cart_items=cart_items,
    )

    if (
        pricing["total"]
        != validated_data["expected_total"]
    ):
        raise OrderPriceChanged(pricing)


    # Allocate unique restaurant order code.

    order_code = generate_next_order_code(
        restaurant
    )


    # Create the order.

    order = Order.objects.create(

        restaurant=restaurant,

        order_code=order_code,

        idempotency_key=idempotency_key,

        customer_name=validated_data[
            "customer_name"
        ],

        customer_mobile=validated_data[
            "customer_mobile"
        ],

        customer_email=validated_data[
            "customer_email"
        ],

        customer_address=validated_data.get(
            "customer_address", ""
        ),

        requested_collection_time=validated_data[
            "requested_collection_time"
        ],

        notes=validated_data["notes"],

        whatsapp_consent=validated_data[
            "whatsapp_consent"
        ],

        subtotal=pricing[
            "original_subtotal"
        ],

        discount_percent_applied=pricing[
            "discount_percent"
        ],

        discount_amount=pricing[
            "discount_amount"
        ],

        gst_percent_applied=pricing[
            "gst_percent"
        ],

        gst_amount=pricing[
            "gst_amount"
        ],

        total=pricing["total"],

        discount_before_gst=pricing[
            "discount_before_gst"
        ],

        status=Order.Status.PLACED,

        payment_status=Order.PaymentStatus.PENDING,
    )


    # Save immutable food name and price snapshots.

    order_items = []

    for line in pricing["items"]:

        order_items.append(
            OrderItem(

                order=order,

                menu_item=line["menu_item"],

                name_snapshot=line["name"],

                unit_price_snapshot=line[
                    "unit_price"
                ],

                quantity=line["quantity"] - line["free_quantity"],

                line_total=line[
                    "line_total"
                ],
            )
        )

        if line["free_quantity"]:
            order_items.append(
                OrderItem(
                    order=order,
                    menu_item=line["menu_item"],
                    name_snapshot=f'{line["name"]} (Free)',
                    unit_price_snapshot=0,
                    quantity=line["free_quantity"],
                    line_total=0,
                )
            )

    OrderItem.objects.bulk_create(
        order_items
    )


    # Record the original placed status.

    OrderStatusHistory.objects.create(

        order=order,

        from_status="",

        to_status=Order.Status.PLACED,

        changed_by="customer",

        note="Takeaway order placed.",
    )


    # Move to restaurant confirmation.

    order.status = (
        Order.Status.AWAITING_CONFIRMATION
    )

    order.save(
        update_fields=[
            "status",
            "updated_at",
        ]
    )

    OrderStatusHistory.objects.create(

        order=order,

        from_status=Order.Status.PLACED,

        to_status=(
            Order.Status.AWAITING_CONFIRMATION
        ),

        changed_by="system",

        note="Awaiting restaurant confirmation.",
    )


    # Save order counter within the same transaction.

    restaurant.save(
        update_fields=[
            "order_counter",
            "updated_at",
        ]
    )

    return order, True
