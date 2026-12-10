from datetime import timedelta

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.db.models import Case, Count, Exists, OuterRef, Q, When
from django.utils import timezone
from django.shortcuts import get_object_or_404

from rest_framework.decorators import (
    api_view,
    authentication_classes,
    permission_classes,
    parser_classes,
    throttle_classes,
)

from rest_framework.parsers import JSONParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle, UserRateThrottle
from rest_framework import status

from apps.restaurants.models import Restaurant

from apps.orders.services.pricing import (
    calculate_order_price,
)


from apps.dashboard.permissions import IsRestaurantStaff, active_restaurant_profiles
from apps.orders.models import Order, OrderStatusHistory
from apps.orders.serializers import OrderCreateSerializer, StrictSerializer, StrictPositiveIntegerField
from apps.orders.services.order_creation import (
    create_takeaway_order, validate_existing_order, OrderCreationError,
    OrderPriceChanged, IdempotencyConflict, RestaurantUnavailable,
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


# Stage 1: no online payment, external messaging, or new database tables.

ACK_NOTE = "Restaurant acknowledged order."
WAITING = Order.Status.AWAITING_CONFIRMATION
ACTIVE_STATUSES = (WAITING, Order.Status.ACCEPTED, Order.Status.PREPARING, Order.Status.READY)


class OrderSubmitThrottle(AnonRateThrottle):
    scope = "order_submit"
    rate = "15/min"


class OrderStatusThrottle(AnonRateThrottle):
    scope = "order_status"
    rate = "120/min"


class StaffOrderThrottle(UserRateThrottle):
    scope = "staff_orders"
    rate = "180/min"


def private_response(data, code=200):
    response = Response(data, status=code)
    response["Cache-Control"] = "no-store, max-age=0"
    return response


def public_receipt(order):
    # Possession of the random tracking credential is required for status access.
    # No customer contact, address, notes, internal ID or staff data returned.
    return {
        "restaurant_slug": order.restaurant.slug,
        "order_code": order.order_code,
        "tracking_token": order.tracking_token,
        "status": order.status,
        "payment_status": order.payment_status,
        "total": str(order.total),
        "ready_by": order.ready_by,
        "created_at": order.created_at.isoformat(),
        "prep_minutes": order.prep_minutes,
    }


def order_failure(message, code, http_status):
    return private_response({"success": False, "code": code, "message": message}, http_status)


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
@parser_classes([JSONParser])
@throttle_classes([OrderSubmitThrottle])
def submit_order(request, slug):
    if slug not in ("amirtham", "meridian"):
        return order_failure("Restaurant not found.", "NOT_FOUND", 404)
    serializer = OrderCreateSerializer(data=request.data)
    if not serializer.is_valid():
        return private_response({"success": False, "code": "INVALID_INPUT", "message": "Check your order details.", "errors": serializer.errors}, 400)
    data = serializer.validated_data
    try:
        try:
            order, created = create_takeaway_order(data, restaurant_slug=slug)
        except IntegrityError:
            # The atomic service has rolled back. A simultaneous request using
            # the globally unique key at another restaurant must not leak data.
            order = Order.objects.select_related("restaurant").filter(idempotency_key=data["idempotency_key"]).first()
            if order is None:
                return order_failure("Order could not be verified. Retry the same request.", "RETRY", 503)
            if order.restaurant.slug != slug:
                raise IdempotencyConflict("This order request key cannot be reused.")
            validate_existing_order(order, order.restaurant, data)
            created = False
    except OrderPriceChanged as error:
        return order_failure(str(error), error.code, 409)
    except IdempotencyConflict as error:
        return order_failure(str(error), error.code, 409)
    except RestaurantUnavailable as error:
        return order_failure(str(error), error.code, 409)
    except (ValidationError, serializers.ValidationError):
        return order_failure("Menu availability or order details have changed. Please review your cart.", "INVALID_ORDER", 400)
    except OrderCreationError:
        return order_failure("Order could not be verified. Retry the same request.", "RETRY", 503)
    return private_response({"success": True, "data": public_receipt(order)}, 201 if created else 200)


class OrderLookupSerializer(StrictSerializer):
    tracking_token = serializers.RegexField(r"\A[A-Za-z0-9_-]{43}\Z", required=False)
    idempotency_key = serializers.UUIDField(required=False)

    def validate(self, attrs):
        if len(attrs) != 1 or ("idempotency_key" in attrs and attrs["idempotency_key"].version != 4):
            raise serializers.ValidationError("Provide one valid order credential.")
        return attrs


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
@parser_classes([JSONParser])
@throttle_classes([OrderStatusThrottle])
def customer_order_status(request, slug):
    serializer = OrderLookupSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    lookup = {key: str(value) for key, value in serializer.validated_data.items()}
    order = Order.objects.select_related("restaurant").filter(restaurant__slug=slug, **lookup).first() if slug in ("amirtham", "meridian") else None
    if order is None:
        return order_failure("Order not found yet.", "NOT_FOUND", 404)
    return private_response({"success": True, "data": public_receipt(order)})


def acknowledgement_query():
    return OrderStatusHistory.objects.filter(order_id=OuterRef("pk"), from_status=WAITING, to_status=WAITING, note=ACK_NOTE)


def staff_order(order):
    return {
        "id": order.pk, "order_code": order.order_code, "status": order.status,
        "acknowledged": order.status != WAITING or order.acknowledged,
        "customer_name": order.customer_name, "customer_mobile": order.customer_mobile,
        "customer_address": order.customer_address, "notes": order.notes,
        "created_at": order.created_at, "requested_collection_time": order.requested_collection_time,
        "prep_minutes": order.prep_minutes, "ready_by": order.ready_by,
        "subtotal": str(order.subtotal), "discount_amount": str(order.discount_amount),
        "gst_amount": str(order.gst_amount), "total": str(order.total),
        "payment_status": order.payment_status, "payment_mode": order.payment_mode,
        "items": [{"name": item.name_snapshot, "quantity": item.quantity, "line_total": str(item.line_total)} for item in order.items.all()],
    }


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsRestaurantStaff])
@throttle_classes([StaffOrderThrottle])
def staff_orders(request, restaurant_slug):
    assigned = list(active_restaurant_profiles(request.user).values_list("restaurant__slug", flat=True))
    if restaurant_slug not in assigned:
        return order_failure("Restaurant access denied.", "FORBIDDEN", 403)
    # Legacy response key unacknowledged counts all orders awaiting acceptance.
    pending = Order.objects.filter(restaurant__slug__in=assigned, status=WAITING)
    counts = {slug: 0 for slug in assigned}
    counts.update({row["restaurant__slug"]: row["count"] for row in pending.values("restaurant__slug").annotate(count=Count("pk")).order_by()})
    if request.query_params.get("summary") == "1":
        return private_response({"restaurant_slug": restaurant_slug, "unacknowledged": counts, "orders": []})
    # Prioritise unacknowledged orders, then active orders; bounded result set.
    orders = (Order.objects.filter(restaurant__slug=restaurant_slug)
              .filter(Q(status__in=ACTIVE_STATUSES) | Q(status=Order.Status.COLLECTED, collected_at__gte=timezone.now()-timedelta(days=1)))
              .annotate(acknowledged=Exists(acknowledgement_query()))
              .annotate(priority=Case(
                  When(status=WAITING, then=0),
                  When(status__in=ACTIVE_STATUSES, then=1), default=2))
              .order_by("priority", "created_at", "pk").prefetch_related("items"))
    return private_response({"restaurant_slug": restaurant_slug, "unacknowledged": counts, "orders": [staff_order(order) for order in orders[:100]]})


class OrderActionSerializer(StrictSerializer):
    action = serializers.ChoiceField(choices=["ACKNOWLEDGE", "ACCEPT", "PREPARING", "READY", "COLLECT"])
    prep_minutes = StrictPositiveIntegerField(min_value=1, max_value=1440, required=False)
    payment_mode = serializers.ChoiceField(choices=Order.PaymentMode.values, required=False)

    def validate(self, attrs):
        action = attrs["action"]
        if ("prep_minutes" in attrs) != (action == "ACCEPT") or ("payment_mode" in attrs) != (action == "COLLECT"):
            raise serializers.ValidationError("Provide only the details required for this action.")
        return attrs


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsRestaurantStaff])
@parser_classes([JSONParser])
@throttle_classes([StaffOrderThrottle])
def staff_order_action(request, restaurant_slug, order_id):
    serializer = OrderActionSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    data = serializer.validated_data
    action = data["action"]
    with transaction.atomic():
        # Recheck restaurant membership and lock the actual restaurant-scoped order.
        if not active_restaurant_profiles(request.user).filter(restaurant__slug=restaurant_slug).exists():
            return order_failure("Restaurant access denied.", "FORBIDDEN", 403)
        order = get_object_or_404(Order.objects.select_for_update().filter(restaurant__slug=restaurant_slug), pk=order_id)
        old = order.status
        acknowledged = order.status != WAITING or order.status_history.filter(from_status=WAITING, to_status=WAITING, note=ACK_NOTE).exists()
        now = timezone.now()
        actor = f"staff:{request.user.pk}"
        if action == "ACKNOWLEDGE":
            if old != WAITING:
                return order_failure("Order status has changed. Refresh the list.", "INVALID_TRANSITION", 409)
            if not acknowledged:
                OrderStatusHistory.objects.create(order=order, from_status=old, to_status=old, changed_by=actor, note=ACK_NOTE)
                acknowledged = True
        else:
            transitions = {"ACCEPT": (WAITING, Order.Status.ACCEPTED), "PREPARING": (Order.Status.ACCEPTED, Order.Status.PREPARING), "READY": (Order.Status.PREPARING, Order.Status.READY), "COLLECT": (Order.Status.READY, Order.Status.COLLECTED)}
            required, target = transitions[action]
            if old != required or not acknowledged:
                return order_failure("Acknowledge the order and follow its current status.", "INVALID_TRANSITION", 409)
            fields = ["status", "updated_at"]
            order.status = target
            if action == "ACCEPT":
                order.prep_minutes = data["prep_minutes"]
                order.accepted_at = now
                order.ready_by = max(now + timedelta(minutes=order.prep_minutes), order.requested_collection_time or now)
                fields += ["prep_minutes", "accepted_at", "ready_by"]
            elif action == "READY":
                order.ready_at = now
                fields += ["ready_at"]
            elif action == "COLLECT":
                if order.payment_status != Order.PaymentStatus.PENDING:
                    return order_failure("Payment status requires review.", "INVALID_PAYMENT", 409)
                order.payment_status = Order.PaymentStatus.RECEIVED
                order.payment_mode = data["payment_mode"]
                order.paid_at = now
                order.collected_at = now
                fields += ["payment_status", "payment_mode", "paid_at", "collected_at"]
            order.save(update_fields=fields)
            OrderStatusHistory.objects.create(order=order, from_status=old, to_status=target, changed_by=actor)
        order.acknowledged = acknowledged
        return private_response({"restaurant_slug": restaurant_slug, "order": staff_order(order)})
