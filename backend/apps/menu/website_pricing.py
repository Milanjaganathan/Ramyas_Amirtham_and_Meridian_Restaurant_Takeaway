from decimal import Decimal, ROUND_HALF_UP

from django.utils import timezone


ZERO = Decimal("0.00")
HUNDRED = Decimal("100.00")
CENT = Decimal("0.01")


def money(value):
    return Decimal(str(value)).quantize(
        CENT,
        rounding=ROUND_HALF_UP,
    )


def is_offer_current(active, starts_at, ends_at, now):
    """Check whether a configured offer is currently applicable."""

    if not active:
        return False

    if starts_at is not None and now < starts_at:
        return False

    if ends_at is not None and now >= ends_at:
        return False

    return True


def calculate_discounted_price(
    original_price,
    offer_type,
    offer_value,
):
    """Calculate a non-negative discounted selling price."""

    original_price = money(original_price)

    if offer_value is None:
        return original_price

    value = Decimal(str(offer_value))

    if not value.is_finite() or value <= ZERO:
        return original_price

    if offer_type == "PERCENTAGE":
        if value > HUNDRED:
            return original_price

        discount = (
            original_price * value / HUNDRED
        )

    elif offer_type == "FIXED":
        discount = value

    else:
        return original_price

    return money(
        max(ZERO, original_price - discount)
    )


def build_price_result(
    original_price,
    selling_price,
    source="NONE",
    label="",
):
    original_price = money(original_price)
    selling_price = money(selling_price)

    savings = money(
        max(ZERO, original_price - selling_price)
    )

    has_offer = savings > ZERO

    discount_percent = ZERO

    if has_offer and original_price > ZERO:
        discount_percent = money(
            savings * HUNDRED / original_price
        )

    return {
        "original_price": original_price,
        "selling_price": selling_price,
        "has_offer": has_offer,
        "offer_source": source if has_offer else "NONE",
        "offer_label": label if has_offer else "",
        "savings_amount": savings,
        "discount_percent": discount_percent,
    }


def resolve_website_price(
    item,
    restaurant=None,
    now=None,
):
    """
    Website-only price calculation.

    Priority:
        1. Individual food offer
        2. Category offer
        3. Restaurant-wide website offer
        4. Original menu price

    Offers never stack.
    Original database prices are never modified.
    """

    if now is None:
        now = timezone.now()

    if restaurant is None:
        restaurant = item.restaurant

    original_price = money(item.price)

    category = item.category

    # Hidden items do not receive public offers.
    if (
        not restaurant.is_active
        or not category.is_active
        or not item.is_active
        or restaurant.pk != item.restaurant_id
        or category.restaurant_id != item.restaurant_id
    ):
        return build_price_result(
            original_price,
            original_price,
        )

    # PRIORITY 1: Individual food offer.
    # BOGO is advertised at the original unit price; quantity savings
    # are calculated only by the authoritative cart pricing service.
    if item.offer_active and item.offer_bogo and original_price > ZERO:
        result = build_price_result(original_price, original_price)
        result.update(
            has_offer=True,
            offer_source="BOGO",
            offer_label="Buy 1 Get 1 Free",
        )
        return result

    if (
        item.offer_active
        and item.offer_price is not None
    ):
        individual_price = money(
            item.offer_price
        )

        if ZERO <= individual_price < original_price:
            return build_price_result(
                original_price,
                individual_price,
                source="INDIVIDUAL",
                label=(
                    item.offer_label
                    or "Special Offer"
                ),
            )

    # PRIORITY 2: Category offer.

    if is_offer_current(
        category.offer_active,
        category.offer_starts_at,
        category.offer_ends_at,
        now,
    ):
        category_price = calculate_discounted_price(
            original_price,
            category.offer_type,
            category.offer_value,
        )

        if category_price < original_price:
            return build_price_result(
                original_price,
                category_price,
                source="CATEGORY",
                label=(
                    category.offer_label
                    or "Category Offer"
                ),
            )

    # PRIORITY 3: Restaurant-wide website offer.

    if is_offer_current(
        restaurant.website_offer_active,
        restaurant.website_offer_starts_at,
        restaurant.website_offer_ends_at,
        now,
    ):
        restaurant_price = calculate_discounted_price(
            original_price,
            restaurant.website_offer_type,
            restaurant.website_offer_value,
        )

        if restaurant_price < original_price:
            return build_price_result(
                original_price,
                restaurant_price,
                source="RESTAURANT",
                label=(
                    restaurant.website_offer_label
                    or "Special Promotion"
                ),
            )

    # PRIORITY 4: Original menu price.

    return build_price_result(
        original_price,
        original_price,
    )