from django.core.exceptions import ValidationError
from django.shortcuts import get_object_or_404

from rest_framework.decorators import (
    api_view,
    authentication_classes,
    permission_classes,
    parser_classes,
    throttle_classes,
)

from rest_framework.parsers import JSONParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework import status

from apps.restaurants.models import Restaurant

from apps.orders.services.pricing import (
    calculate_order_price,
)


class CartPricingThrottle(AnonRateThrottle):
    scope = "cart_pricing"
    rate = "120/min"


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
@parser_classes([JSONParser])
@throttle_classes([CartPricingThrottle])
def cart_price_preview(request, slug):
    """
    Public restaurant cart pricing preview.

    Accept item IDs and quantities only.
    All monetary values are calculated server-side.
    No orders or database records are created.
    """

    if slug not in ("amirtham", "meridian"):
        return Response(
            {
                "success": False,
                "message": [
                    "Restaurant not found."
                ],
            },
            status=status.HTTP_404_NOT_FOUND,
        )

    restaurant = get_object_or_404(
        Restaurant,
        slug=slug,
        is_active=True,
    )

    if not isinstance(request.data, dict):
        return Response(
            {
                "success": False,
                "message": [
                    "Request must be a JSON object."
                ],
            },
            status=status.HTTP_400_BAD_REQUEST,
        )

    if set(request.data.keys()) != {"items"}:
        return Response(
            {
                "success": False,
                "message": [
                    "Only the items field is accepted."
                ],
            },
            status=status.HTTP_400_BAD_REQUEST,
        )

    cart_items = request.data.get("items")

    if not isinstance(cart_items, list):
        return Response(
            {
                "success": False,
                "message": [
                    "Cart items must be a list."
                ],
            },
            status=status.HTTP_400_BAD_REQUEST,
        )

    for item in cart_items:

        if (
            not isinstance(item, dict)
            or set(item.keys()) != {
                "menu_item_id",
                "quantity",
            }
        ):
            return Response(
                {
                    "success": False,
                    "message": [
                        "Each cart item must contain "
                        "only menu_item_id and quantity."
                    ],
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

    try:
        pricing = calculate_order_price(
            restaurant=restaurant,
            cart_items=cart_items,
        )

    except ValidationError as error:
        response = Response(
            {
                "success": False,
                "message": error.messages,
            },
            status=status.HTTP_400_BAD_REQUEST,
        )

        response["Cache-Control"] = (
            "no-store, max-age=0"
        )

        return response

    response_items = []

    for line in pricing["items"]:

        response_items.append({
            "menu_item_id": line["menu_item"].id,

            "name": line["name"],

            "quantity": line["quantity"],

            "free_quantity": line["free_quantity"],

            "original_unit_price": str(
                line["original_unit_price"]
            ),

            "unit_price": str(
                line["unit_price"]
            ),

            "original_line_total": str(
                line["original_line_total"]
            ),

            "line_total": str(
                line["line_total"]
            ),

            "savings_amount": str(
                line["savings_amount"]
            ),

            "has_offer": line["has_offer"],

            "offer_source": line["offer_source"],

            "offer_label": line["offer_label"],

            "discount_percent": str(
                line["discount_percent"]
            ),
        })

    response = Response(
        {
            "success": True,

            "data": {
                "restaurant": restaurant.name, "restaurant_slug": restaurant.slug,

                "currency": "INR",

                "items": response_items,

                "subtotal": str(
                    pricing["subtotal"]
                ),

                "original_subtotal": str(
                    pricing["original_subtotal"]
                ),

                "discounted_subtotal": str(
                    pricing["discounted_subtotal"]
                ),

                "discount_percent": str(
                    pricing["discount_percent"]
                ),

                "discount_amount": str(
                    pricing["discount_amount"]
                ),

                "gst_percent": str(
                    pricing["gst_percent"]
                ),

                "gst_base": str(
                    pricing["gst_base"]
                ),

                "gst_amount": str(
                    pricing["gst_amount"]
                ),

                "total": str(
                    pricing["total"]
                ),

                "discount_before_gst": (
                    pricing["discount_before_gst"]
                ),

                "payment_method": "PAY_AT_COUNTER",
            },
        },
        status=status.HTTP_200_OK,
    )

    response["Cache-Control"] = (
        "no-store, max-age=0"
    )

    return response