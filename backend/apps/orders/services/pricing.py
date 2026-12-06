from decimal import Decimal, InvalidOperation

from django.core.exceptions import ValidationError
from django.utils import timezone

from apps.menu.models import MenuItem
from apps.menu.availability import is_session_active

from apps.menu.website_pricing import (
    money,
    resolve_website_price,
)


ZERO = Decimal("0.00")
ONE_HUNDRED = Decimal("100.00")

MAX_QUANTITY = 99
MAX_DISTINCT_ITEMS = 100
MAX_CART_LINES = 100

MAX_ORDER_AMOUNT = Decimal("9999999999.99")


def get_item_price(item):
    """Return the current website selling price."""

    result = resolve_website_price(item)

    return result["selling_price"]


def validate_positive_integer(value, field_name):
    """Reject invalid values without silently truncating decimals."""

    if type(value) is int:
        result = value

    elif (
        isinstance(value, str)
        and value.isascii()
        and value.isdecimal()
        and len(value) <= 19
    ):
        result = int(value)

    else:
        raise ValidationError(
            f"Invalid {field_name}."
        )

    if result <= 0:
        raise ValidationError(
            f"Invalid {field_name}."
        )

    return result


def calculate_order_price(
    restaurant,
    cart_items,
):
    """
    Calculate authoritative takeaway pricing.

    Website offer priority:
    Individual > Category > Restaurant > Regular.

    Legacy restaurant discounts are not applied again.
    All monetary values are calculated using Decimal.
    """

    if not restaurant.is_active:
        raise ValidationError(
            "This restaurant is currently unavailable."
        )

    if not restaurant.accepting_orders:
        raise ValidationError(
            "This restaurant is not accepting orders right now."
        )

    if not isinstance(cart_items, list):
        raise ValidationError(
            "Cart items must be a list."
        )

    if not cart_items:
        raise ValidationError(
            "Your cart is empty."
        )

    if len(cart_items) > MAX_CART_LINES:
        raise ValidationError(
            "Too many cart entries."
        )


    # Validate and aggregate quantities.

    quantities = {}

    for cart_item in cart_items:

        if not isinstance(cart_item, dict):
            raise ValidationError(
                "Invalid cart item details."
            )

        item_id = validate_positive_integer(
            cart_item.get("menu_item_id"),
            "menu item ID",
        )

        if item_id > 9223372036854775807:
            raise ValidationError(
                "Invalid menu item ID."
            )

        quantity = validate_positive_integer(
            cart_item.get("quantity"),
            "quantity",
        )

        if quantity > MAX_QUANTITY:
            raise ValidationError(
                "Maximum quantity per item is 99."
            )

        quantities[item_id] = (
            quantities.get(item_id, 0)
            + quantity
        )

        if quantities[item_id] > MAX_QUANTITY:
            raise ValidationError(
                "Maximum quantity per item is 99."
            )

    if len(quantities) > MAX_DISTINCT_ITEMS:
        raise ValidationError(
            "Too many different food items."
        )


    # Fetch authoritative menu records.

    menu_items = MenuItem.objects.select_related(
        "category"
    ).filter(
        id__in=quantities.keys(),
        restaurant=restaurant,
        category__restaurant=restaurant,
        category__is_active=True,
        is_active=True,
    )

    menu_item_map = {
        item.id: item
        for item in menu_items
    }

    if len(menu_item_map) != len(quantities):
        raise ValidationError(
            "One or more menu items are invalid or unavailable."
        )


    # Use one timestamp for all offer calculations.

    pricing_now = timezone.now()

    original_subtotal = ZERO

    discounted_subtotal = ZERO

    order_lines = []


    # Calculate individual food lines.

    for item_id, quantity in quantities.items():

        item = menu_item_map[item_id]

        if item.availability != "AVAILABLE":
            raise ValidationError(
                f"{item.name} is currently unavailable."
            )

        if not is_session_active(item.category, pricing_now):
            raise ValidationError(
                f"{item.name} is outside its available session."
            )

        pricing = resolve_website_price(
            item,
            restaurant=restaurant,
            now=pricing_now,
        )

        original_price = pricing["original_price"]

        selling_price = pricing["selling_price"]

        if (
            original_price < ZERO
            or selling_price < ZERO
            or selling_price > original_price
        ):
            raise ValidationError(
                "Invalid menu pricing configuration."
            )

        original_line_total = money(
            original_price * quantity
        )

        free_quantity = (
            quantity // 2 if pricing["offer_source"] == "BOGO" else 0
        )
        line_total = money(
            selling_price * (quantity - free_quantity)
        )

        line_savings = money(
            original_line_total - line_total
        )

        original_subtotal += original_line_total

        discounted_subtotal += line_total

        order_lines.append({
            "menu_item": item,

            "name": item.name,

            "quantity": quantity,

            "free_quantity": free_quantity,

            "original_unit_price": original_price,

            "unit_price": selling_price,

            "original_line_total": original_line_total,

            "line_total": line_total,

            "savings_amount": line_savings,

            "has_offer": line_savings > ZERO,

            "offer_source": pricing["offer_source"],

            "offer_label": pricing["offer_label"],

            "discount_percent": (
                money(line_savings * ONE_HUNDRED / original_line_total)
                if original_line_total > ZERO else ZERO
            ),
        })


    # Calculate total savings.

    original_subtotal = money(
        original_subtotal
    )

    discounted_subtotal = money(
        discounted_subtotal
    )

    discount_amount = money(
        original_subtotal - discounted_subtotal
    )

    discount_percent = ZERO

    if original_subtotal > ZERO:
        discount_percent = money(
            discount_amount
            * ONE_HUNDRED
            / original_subtotal
        )


    # Calculate GST using existing restaurant settings.

    try:
        gst_percent = Decimal(
            str(restaurant.gst_percent)
        )

    except (
        InvalidOperation,
        TypeError,
        ValueError,
    ):
        raise ValidationError(
            "Invalid GST configuration."
        )

    if (
        not gst_percent.is_finite()
        or gst_percent < ZERO
        or gst_percent > ONE_HUNDRED
    ):
        raise ValidationError(
            "Invalid GST configuration."
        )

    discount_before_gst = bool(
        restaurant.discount_before_gst
    )

    gst_base = (
        discounted_subtotal
        if discount_before_gst
        else original_subtotal
    )

    gst_amount = money(
        gst_base
        * gst_percent
        / ONE_HUNDRED
    )

    total = money(
        discounted_subtotal + gst_amount
    )

    if (
        original_subtotal > MAX_ORDER_AMOUNT
        or total > MAX_ORDER_AMOUNT
    ):
        raise ValidationError(
            "Cart amount exceeds the permitted limit."
        )


    # Maintain compatibility with existing order fields.

    return {
        "items": order_lines,

        "subtotal": original_subtotal,

        "original_subtotal": original_subtotal,

        "discounted_subtotal": discounted_subtotal,

        "discount_percent": discount_percent,

        "discount_amount": discount_amount,

        "gst_percent": money(gst_percent),

        "gst_base": gst_base,

        "gst_amount": gst_amount,

        "total": total,

        "discount_before_gst": discount_before_gst,
    }
