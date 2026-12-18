from collections import defaultdict
from datetime import datetime, time, timedelta
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.db.models import Case, Count, Exists, OuterRef, Q, When
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework import serializers, status
from rest_framework.decorators import (
    api_view,
    authentication_classes,
    parser_classes,
    permission_classes,
    throttle_classes,
)
from rest_framework.parsers import JSONParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle, UserRateThrottle

from apps.dashboard.permissions import (
    IsAnyRestaurantStaff,
    IsRestaurantStaff,
    accessible_restaurant_roles,
)
from apps.menu.availability import RESTAURANT_TIMEZONE
from apps.orders.models import Order, OrderStatusHistory
from apps.orders.serializers import (
    MAX_MENU_ITEM_ID,
    OrderCreateSerializer,
    StrictPositiveIntegerField,
    StrictSerializer,
)
from apps.orders.services.order_creation import (
    IdempotencyConflict,
    OrderCreationError,
    OrderPriceChanged,
    RestaurantUnavailable,
    create_takeaway_order,
    validate_existing_order,
)
from apps.orders.services.order_modification import (
    ADMIN_EDITABLE_STATUSES,
    GUEST_EDITABLE_STATUSES,
    OrderModificationError,
    admin_delete_order_item,
    guest_modify_order_items,
)
from apps.orders.services.pricing import MAX_QUANTITY, ZERO, calculate_order_price
from apps.restaurants.models import Restaurant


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


# Stage 1: no online payment or external messaging.

ACK_NOTE = "Restaurant acknowledged order."
WAITING = Order.Status.AWAITING_CONFIRMATION
WAITING_STATUSES = (Order.Status.PLACED, Order.Status.AWAITING_CONFIRMATION)
PREPARING_STATUSES = (Order.Status.ACCEPTED, Order.Status.PREPARING)
READY_STATUSES = (Order.Status.READY,)
RECEIPT_STATUSES = (Order.Status.RECEIPT,)
DELIVERY_STATUSES = (Order.Status.DELIVERY,)
ACTIVE_STATUSES = (
    WAITING_STATUSES
    + PREPARING_STATUSES
    + READY_STATUSES
    + RECEIPT_STATUSES
    + DELIVERY_STATUSES
)
CLOSED_STATUSES = (
    Order.Status.REJECTED,
    Order.Status.CANCELLED,
    Order.Status.UNCONFIRMED,
    Order.Status.NO_SHOW,
)


class OrderSubmitThrottle(AnonRateThrottle):
    scope = "order_submit"
    rate = "15/min"


class OrderStatusThrottle(AnonRateThrottle):
    scope = "order_status"
    rate = "120/min"


class StaffOrderThrottle(UserRateThrottle):
    scope = "staff_orders"
    rate = "240/min"


def private_response(data, code=200):
    response = Response(data, status=code)
    response["Cache-Control"] = "no-store, max-age=0"
    return response


def _serialize_order_items(order):
    return [
        {
            "id": item.pk,
            "menu_item_id": item.menu_item_id,
            "name": item.name_snapshot,
            "quantity": item.quantity,
            "unit_price": str(item.unit_price_snapshot),
            "line_total": str(item.line_total),
            "is_free": (
                item.unit_price_snapshot == ZERO
                and item.name_snapshot.endswith(" (Free)")
            ),
        }
        for item in order.items.all()
    ]


def public_receipt(order):
    # Possession of the random tracking credential is required for status access.
    # No customer contact, address, notes, internal ID or staff data returned.
    return {
        "restaurant_slug": order.restaurant.slug,
        "restaurant_name": order.restaurant.name,
        "order_code": order.order_code,
        "tracking_token": order.tracking_token,
        "status": order.status,
        "payment_status": order.payment_status,
        "subtotal": str(order.subtotal),
        "discount_amount": str(order.discount_amount),
        "gst_percent": str(order.gst_percent_applied),
        "gst_amount": str(order.gst_amount),
        "total": str(order.total),
        "ready_by": order.ready_by,
        "created_at": order.created_at.isoformat(),
        "prep_minutes": order.prep_minutes,
        "can_edit_items": order.status in GUEST_EDITABLE_STATUSES,
        "items": _serialize_order_items(order),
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
            order = Order.objects.select_related("restaurant").prefetch_related("items").filter(idempotency_key=data["idempotency_key"]).first()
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
    order = (
        Order.objects.select_related("restaurant")
        .prefetch_related("items")
        .filter(restaurant__slug=slug, **lookup)
        .first()
        if slug in ("amirtham", "meridian")
        else None
    )
    if order is None:
        return order_failure("Order not found yet.", "NOT_FOUND", 404)
    return private_response({"success": True, "data": public_receipt(order)})


class GuestOrderItemModifySerializer(StrictSerializer):
    tracking_token = serializers.RegexField(r"\A[A-Za-z0-9_-]{43}\Z")
    action = serializers.ChoiceField(choices=["ADD", "DELETE", "SET_QUANTITY"])
    menu_item_id = StrictPositiveIntegerField(
        min_value=1, max_value=MAX_MENU_ITEM_ID, required=False
    )
    order_item_id = StrictPositiveIntegerField(
        min_value=1, max_value=MAX_MENU_ITEM_ID, required=False
    )
    quantity = StrictPositiveIntegerField(
        min_value=1, max_value=MAX_QUANTITY, required=False
    )

    def validate(self, attrs):
        action = attrs["action"]
        if action in ("ADD", "SET_QUANTITY") and "menu_item_id" not in attrs:
            raise serializers.ValidationError("menu_item_id is required.")
        if action == "SET_QUANTITY" and "quantity" not in attrs:
            raise serializers.ValidationError("quantity is required.")
        if action == "DELETE" and "menu_item_id" not in attrs and "order_item_id" not in attrs:
            raise serializers.ValidationError("Provide the food item to delete.")
        return attrs


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
@parser_classes([JSONParser])
@throttle_classes([OrderStatusThrottle])
def customer_order_items(request, slug):
    if slug not in ("amirtham", "meridian"):
        return order_failure("Restaurant not found.", "NOT_FOUND", 404)

    serializer = GuestOrderItemModifySerializer(data=request.data)
    if not serializer.is_valid():
        return private_response(
            {
                "success": False,
                "code": "INVALID_INPUT",
                "message": "Invalid order item request.",
                "errors": serializer.errors,
            },
            400,
        )

    data = serializer.validated_data
    order = (
        Order.objects.select_related("restaurant")
        .filter(restaurant__slug=slug, tracking_token=data["tracking_token"])
        .first()
    )
    if order is None:
        return order_failure("Order not found.", "NOT_FOUND", 404)

    try:
        updated = guest_modify_order_items(
            order.pk,
            slug,
            action=data["action"],
            menu_item_id=data.get("menu_item_id"),
            order_item_id=data.get("order_item_id"),
            quantity=data.get("quantity", 1),
        )
    except OrderModificationError as error:
        return order_failure(str(error), error.code, error.http_status)

    updated = (
        Order.objects.select_related("restaurant")
        .prefetch_related("items")
        .get(pk=updated.pk)
    )
    return private_response({"success": True, "data": public_receipt(updated)})


def acknowledgement_query():
    return OrderStatusHistory.objects.filter(order_id=OuterRef("pk"), from_status=WAITING, to_status=WAITING, note=ACK_NOTE)


def staff_order(order):
    return {
        "id": order.pk,
        "order_code": order.order_code,
        "restaurant_slug": order.restaurant.slug,
        "restaurant_name": order.restaurant.name,
        "status": order.status,
        "acknowledged": order.status not in WAITING_STATUSES or getattr(order, "acknowledged", True),
        "customer_name": order.customer_name,
        "customer_mobile": order.customer_mobile,
        "customer_address": order.customer_address,
        "notes": order.notes,
        "created_at": order.created_at,
        "requested_collection_time": order.requested_collection_time,
        "prep_minutes": order.prep_minutes,
        "ready_by": order.ready_by,
        "accepted_at": order.accepted_at,
        "ready_at": order.ready_at,
        "receipt_at": order.receipt_at,
        "delivery_at": order.delivery_at,
        "collected_at": order.collected_at,
        "subtotal": str(order.subtotal),
        "discount_percent": str(order.discount_percent_applied),
        "discount_amount": str(order.discount_amount),
        "gst_percent": str(order.gst_percent_applied),
        "gst_amount": str(order.gst_amount),
        "total": str(order.total),
        "payment_status": order.payment_status,
        "can_edit_items": order.status in ADMIN_EDITABLE_STATUSES,
        "items": _serialize_order_items(order),
    }


def _ist_day_bounds(target_date=None):
    now_local = timezone.localtime(timezone.now(), RESTAURANT_TIMEZONE)
    day = target_date or now_local.date()
    start = datetime.combine(day, time.min, tzinfo=RESTAURANT_TIMEZONE)
    end = start + timedelta(days=1)
    return day, start, end


def _stage_counts_for(slugs):
    _, today_start, today_end = _ist_day_bounds()
    base = Order.objects.filter(restaurant__slug__in=slugs)
    return {
        "accept": base.filter(status__in=WAITING_STATUSES).count(),
        "preparing": base.filter(status__in=PREPARING_STATUSES).count(),
        "ready": base.filter(status__in=READY_STATUSES).count(),
        "receipt": base.filter(status__in=RECEIPT_STATUSES).count(),
        "delivery": base.filter(status__in=DELIVERY_STATUSES).count(),
        "delivered_today": base.filter(
            status=Order.Status.COLLECTED,
        ).filter(
            Q(collected_at__gte=today_start, collected_at__lt=today_end)
            | Q(collected_at__isnull=True, created_at__gte=today_start, created_at__lt=today_end)
        ).count(),
    }


def _unacknowledged_counts(allowed_slugs):
    pending = Order.objects.filter(
        restaurant__slug__in=allowed_slugs, status__in=WAITING_STATUSES
    )
    counts = {slug: 0 for slug in allowed_slugs}
    counts.update(
        {
            row["restaurant__slug"]: row["count"]
            for row in pending.values("restaurant__slug")
            .annotate(count=Count("pk"))
            .order_by()
        }
    )
    return counts


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsRestaurantStaff])
@throttle_classes([StaffOrderThrottle])
def staff_orders(request, restaurant_slug):
    allowed_slugs = list(accessible_restaurant_roles(request.user).keys())
    if restaurant_slug not in allowed_slugs:
        return order_failure("Restaurant access denied.", "FORBIDDEN", 403)
    counts = _unacknowledged_counts(allowed_slugs)
    if request.query_params.get("summary") == "1":
        return private_response({"restaurant_slug": restaurant_slug, "unacknowledged": counts, "orders": []})
    _, today_start, _ = _ist_day_bounds()
    orders = (
        Order.objects.filter(restaurant__slug=restaurant_slug)
        .filter(
            Q(status__in=ACTIVE_STATUSES)
            | Q(status=Order.Status.COLLECTED, collected_at__gte=today_start)
        )
        .select_related("restaurant")
        .annotate(acknowledged=Exists(acknowledgement_query()))
        .annotate(
            priority=Case(
                When(status__in=WAITING_STATUSES, then=0),
                When(status__in=ACTIVE_STATUSES, then=1),
                default=2,
            )
        )
        .order_by("priority", "created_at", "pk")
        .prefetch_related("items")
    )
    return private_response({
        "restaurant_slug": restaurant_slug,
        "unacknowledged": counts,
        "orders": [staff_order(order) for order in orders[:100]],
    })


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsAnyRestaurantStaff])
@throttle_classes([StaffOrderThrottle])
def unified_staff_orders(request):
    allowed_slugs = list(accessible_restaurant_roles(request.user).keys())
    restaurant_param = request.query_params.get("restaurant", "all")
    if restaurant_param != "all":
        if restaurant_param not in allowed_slugs:
            return order_failure("Restaurant access denied.", "FORBIDDEN", 403)
        scoped_slugs = [restaurant_param]
    else:
        scoped_slugs = allowed_slugs

    stage = request.query_params.get("stage", "all")
    unacknowledged = _unacknowledged_counts(allowed_slugs)
    stage_counts = _stage_counts_for(scoped_slugs)

    if request.query_params.get("summary") == "1":
        return private_response({
            "restaurant": restaurant_param,
            "unacknowledged": unacknowledged,
            "stage_counts": stage_counts,
            "orders": [],
        })

    _, today_start, today_end = _ist_day_bounds()
    stage_filters = {
        "accept": Q(status__in=WAITING_STATUSES),
        "preparing": Q(status__in=PREPARING_STATUSES),
        "ready": Q(status__in=READY_STATUSES),
        "receipt": Q(status__in=RECEIPT_STATUSES),
        "delivery": (
            Q(status__in=DELIVERY_STATUSES)
            | (
                Q(status=Order.Status.COLLECTED)
                & (
                    Q(collected_at__gte=today_start, collected_at__lt=today_end)
                    | Q(
                        collected_at__isnull=True,
                        created_at__gte=today_start,
                        created_at__lt=today_end,
                    )
                )
            )
        ),
    }

    queryset = Order.objects.filter(restaurant__slug__in=scoped_slugs)
    if stage in stage_filters:
        queryset = queryset.filter(stage_filters[stage])
    else:
        queryset = queryset.filter(
            Q(status__in=ACTIVE_STATUSES)
            | Q(status=Order.Status.COLLECTED, collected_at__gte=today_start)
        )

    orders = (
        queryset.select_related("restaurant")
        .annotate(acknowledged=Exists(acknowledgement_query()))
        .annotate(
            priority=Case(
                When(status__in=WAITING_STATUSES, then=0),
                When(status__in=ACTIVE_STATUSES, then=1),
                default=2,
            )
        )
        .order_by("priority", "created_at", "pk")
        .prefetch_related("items")
    )

    return private_response({
        "restaurant": restaurant_param,
        "stage": stage,
        "unacknowledged": unacknowledged,
        "stage_counts": stage_counts,
        "orders": [staff_order(order) for order in orders[:200]],
    })


class OrderActionSerializer(StrictSerializer):
    action = serializers.ChoiceField(
        choices=[
            "ACKNOWLEDGE",
            "ACCEPT",
            "PREPARING",
            "READY",
            "RECEIPT",
            "DELIVERY",
            "COLLECT",
            "DELIVER",
            "CANCEL",
        ]
    )
    prep_minutes = StrictPositiveIntegerField(min_value=1, max_value=1440, required=False)
    payment_mode = serializers.ChoiceField(
        choices=Order.PaymentMode.values, required=False, allow_null=True
    )

    def validate(self, attrs):
        action = attrs["action"]
        if "prep_minutes" in attrs and action != "ACCEPT":
            raise serializers.ValidationError("Preparation time is only used when accepting an order.")
        return attrs


def _execute_order_action(order, data, actor):
    action = data["action"]
    old = order.status
    acknowledged = (
        old not in WAITING_STATUSES
        or order.status_history.filter(
            from_status__in=WAITING_STATUSES,
            to_status__in=WAITING_STATUSES,
            note=ACK_NOTE,
        ).exists()
    )
    now = timezone.now()

    if action == "ACKNOWLEDGE":
        if old not in WAITING_STATUSES:
            return None, order_failure(
                "Order status has changed. Refresh the list.",
                "INVALID_TRANSITION",
                409,
            )
        if not acknowledged:
            OrderStatusHistory.objects.create(
                order=order,
                from_status=old,
                to_status=old,
                changed_by=actor,
                note=ACK_NOTE,
            )
            acknowledged = True
        order.acknowledged = acknowledged
        return order, None

    if action == "CANCEL":
        if old not in ACTIVE_STATUSES:
            return None, order_failure(
                "Only active orders can be cancelled.",
                "INVALID_TRANSITION",
                409,
            )
        order.status = Order.Status.CANCELLED
        order.cancellation_reason = "Cancelled by restaurant admin"
        order.save(update_fields=["status", "cancellation_reason", "updated_at"])
        OrderStatusHistory.objects.create(
            order=order,
            from_status=old,
            to_status=Order.Status.CANCELLED,
            changed_by=actor,
            note="Order cancelled by admin.",
        )
        order.acknowledged = True
        return order, None

    fields = ["status", "updated_at"]

    if action == "ACCEPT":
        if old not in WAITING_STATUSES:
            return None, order_failure(
                "Order status has changed. Refresh the list.",
                "INVALID_TRANSITION",
                409,
            )
        if not acknowledged:
            OrderStatusHistory.objects.create(
                order=order,
                from_status=old,
                to_status=old,
                changed_by=actor,
                note=ACK_NOTE,
            )
            acknowledged = True
        prep_minutes = data.get("prep_minutes") or 15
        order.status = Order.Status.ACCEPTED
        order.prep_minutes = prep_minutes
        order.accepted_at = now
        order.ready_by = max(
            now + timedelta(minutes=prep_minutes),
            order.requested_collection_time or now,
        )
        fields += ["prep_minutes", "accepted_at", "ready_by"]

    elif action == "PREPARING":
        if old != Order.Status.ACCEPTED:
            return None, order_failure(
                "Order must be accepted before marking as preparing.",
                "INVALID_TRANSITION",
                409,
            )
        order.status = Order.Status.PREPARING

    elif action == "READY":
        if old not in PREPARING_STATUSES:
            return None, order_failure(
                "Order must be in Preparing before marking Order Ready.",
                "INVALID_TRANSITION",
                409,
            )
        order.status = Order.Status.READY
        order.ready_at = now
        fields += ["ready_at"]

    elif action == "RECEIPT":
        if old != Order.Status.READY:
            return None, order_failure(
                "Order must be marked Order Ready before generating Receipt.",
                "INVALID_TRANSITION",
                409,
            )
        order.status = Order.Status.RECEIPT
        order.receipt_at = now
        fields += ["receipt_at"]

    elif action == "DELIVERY":
        if old != Order.Status.RECEIPT:
            return None, order_failure(
                "Receipt must be completed before proceeding to Delivery.",
                "INVALID_TRANSITION",
                409,
            )
        order.status = Order.Status.DELIVERY
        order.delivery_at = now
        fields += ["delivery_at"]

    elif action in ("COLLECT", "DELIVER"):
        if old != Order.Status.DELIVERY:
            return None, order_failure(
                "Order must be on the Delivery step before completing delivery.",
                "INVALID_TRANSITION",
                409,
            )
        if order.payment_status != Order.PaymentStatus.PENDING:
            return None, order_failure(
                "Payment status requires review.",
                "INVALID_PAYMENT",
                409,
            )
        order.status = Order.Status.COLLECTED
        order.payment_status = Order.PaymentStatus.RECEIVED
        order.payment_mode = data.get("payment_mode") or None
        order.paid_at = now
        order.collected_at = now
        fields += ["payment_status", "payment_mode", "paid_at", "collected_at"]

    order.save(update_fields=fields)
    OrderStatusHistory.objects.create(
        order=order,
        from_status=old,
        to_status=order.status,
        changed_by=actor,
    )
    order.acknowledged = acknowledged
    return order, None


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsRestaurantStaff])
@parser_classes([JSONParser])
@throttle_classes([StaffOrderThrottle])
def staff_order_action(request, restaurant_slug, order_id):
    serializer = OrderActionSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    data = serializer.validated_data
    with transaction.atomic():
        if restaurant_slug not in accessible_restaurant_roles(request.user):
            return order_failure("Restaurant access denied.", "FORBIDDEN", 403)
        order = get_object_or_404(
            Order.objects.select_for_update()
            .select_related("restaurant")
            .filter(restaurant__slug=restaurant_slug),
            pk=order_id,
        )
        updated, error_response = _execute_order_action(
            order, data, f"staff:{request.user.pk}"
        )
        if error_response is not None:
            return error_response
        return private_response({
            "restaurant_slug": restaurant_slug,
            "order": staff_order(updated),
        })


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsAnyRestaurantStaff])
@parser_classes([JSONParser])
@throttle_classes([StaffOrderThrottle])
def unified_staff_order_action(request, order_id):
    serializer = OrderActionSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    data = serializer.validated_data
    allowed_slugs = list(accessible_restaurant_roles(request.user).keys())
    with transaction.atomic():
        order = get_object_or_404(
            Order.objects.select_for_update()
            .select_related("restaurant")
            .filter(restaurant__slug__in=allowed_slugs),
            pk=order_id,
        )
        updated, error_response = _execute_order_action(
            order, data, f"staff:{request.user.pk}"
        )
        if error_response is not None:
            return error_response
        return private_response({
            "restaurant_slug": updated.restaurant.slug,
            "order": staff_order(updated),
            "unacknowledged": _unacknowledged_counts(allowed_slugs),
            "stage_counts": _stage_counts_for(allowed_slugs),
        })


@api_view(["DELETE"])
@permission_classes([IsAuthenticated, IsAnyRestaurantStaff])
@throttle_classes([StaffOrderThrottle])
def staff_order_item_delete(request, order_id, item_id):
    allowed_slugs = list(accessible_restaurant_roles(request.user).keys())
    try:
        updated = admin_delete_order_item(
            order_id,
            allowed_slugs,
            item_id,
            actor=f"staff:{request.user.pk}",
        )
    except OrderModificationError as error:
        return order_failure(str(error), error.code, error.http_status)

    updated = (
        Order.objects.select_related("restaurant")
        .annotate(acknowledged=Exists(acknowledgement_query()))
        .prefetch_related("items")
        .get(pk=updated.pk)
    )
    return private_response({
        "restaurant_slug": updated.restaurant.slug,
        "order": staff_order(updated),
    })


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsAnyRestaurantStaff])
@throttle_classes([StaffOrderThrottle])
def daily_settlement_report(request):
    allowed_slugs = list(accessible_restaurant_roles(request.user).keys())
    date_param = request.query_params.get("date", "").strip()
    if date_param:
        try:
            target_date = datetime.strptime(date_param, "%Y-%m-%d").date()
        except ValueError:
            return order_failure("Enter a valid date in YYYY-MM-DD format.", "INVALID_DATE", 400)
    else:
        target_date = None

    day, day_start, day_end = _ist_day_bounds(target_date)

    restaurant_param = request.query_params.get("restaurant", "all")
    if restaurant_param != "all":
        if restaurant_param not in allowed_slugs:
            return order_failure("Restaurant access denied.", "FORBIDDEN", 403)
        scoped_slugs = [restaurant_param]
    else:
        scoped_slugs = allowed_slugs

    settled_qs = (
        Order.objects.filter(
            restaurant__slug__in=scoped_slugs,
            status=Order.Status.COLLECTED,
        )
        .filter(
            Q(collected_at__gte=day_start, collected_at__lt=day_end)
            | Q(
                collected_at__isnull=True,
                created_at__gte=day_start,
                created_at__lt=day_end,
            )
        )
        .select_related("restaurant")
        .prefetch_related("items")
        .order_by("-collected_at", "-created_at")
    )

    pending_qs = (
        Order.objects.filter(
            restaurant__slug__in=scoped_slugs,
            status__in=ACTIVE_STATUSES,
            created_at__gte=day_start,
            created_at__lt=day_end,
        )
        .select_related("restaurant")
        .prefetch_related("items")
        .order_by("-created_at")
    )

    cancelled_qs = (
        Order.objects.filter(
            restaurant__slug__in=scoped_slugs,
            status__in=CLOSED_STATUSES,
            updated_at__gte=day_start,
            updated_at__lt=day_end,
        )
        .select_related("restaurant")
        .prefetch_related("items")
        .order_by("-updated_at")
    )

    settled_orders = list(settled_qs)
    pending_orders = list(pending_qs)
    cancelled_orders = list(cancelled_qs)

    restaurant_names = dict(
        Restaurant.objects.filter(slug__in=scoped_slugs).values_list("slug", "name")
    )

    by_restaurant = {
        slug: {
            "restaurant_slug": slug,
            "restaurant_name": restaurant_names.get(slug, slug.title()),
            "settled_count": 0,
            "pending_count": 0,
            "cancelled_count": 0,
            "gross_subtotal": Decimal("0.00"),
            "discount_total": Decimal("0.00"),
            "gst_total": Decimal("0.00"),
            "settled_total": Decimal("0.00"),
            "pending_total": Decimal("0.00"),
        }
        for slug in scoped_slugs
    }

    item_totals = defaultdict(
        lambda: {
            "restaurant_slug": "",
            "restaurant_name": "",
            "item_name": "",
            "quantity_sold": 0,
            "total_amount": Decimal("0.00"),
        }
    )

    gross_subtotal = Decimal("0.00")
    discount_total = Decimal("0.00")
    gst_total = Decimal("0.00")
    settled_total = Decimal("0.00")
    pending_total = Decimal("0.00")

    for order in settled_orders:
        slug = order.restaurant.slug
        bucket = by_restaurant[slug]
        bucket["settled_count"] += 1
        bucket["gross_subtotal"] += order.subtotal
        bucket["discount_total"] += order.discount_amount
        bucket["gst_total"] += order.gst_amount
        bucket["settled_total"] += order.total

        gross_subtotal += order.subtotal
        discount_total += order.discount_amount
        gst_total += order.gst_amount
        settled_total += order.total

        for item in order.items.all():
            key = (slug, item.name_snapshot)
            row = item_totals[key]
            row["restaurant_slug"] = slug
            row["restaurant_name"] = order.restaurant.name
            row["item_name"] = item.name_snapshot
            row["quantity_sold"] += item.quantity
            row["total_amount"] += item.line_total

    for order in pending_orders:
        slug = order.restaurant.slug
        by_restaurant[slug]["pending_count"] += 1
        by_restaurant[slug]["pending_total"] += order.total
        pending_total += order.total

    for order in cancelled_orders:
        by_restaurant[order.restaurant.slug]["cancelled_count"] += 1

    restaurant_rows = []
    for slug in scoped_slugs:
        row = by_restaurant[slug]
        restaurant_rows.append({
            **row,
            "gross_subtotal": str(row["gross_subtotal"]),
            "discount_total": str(row["discount_total"]),
            "gst_total": str(row["gst_total"]),
            "settled_total": str(row["settled_total"]),
            "pending_total": str(row["pending_total"]),
        })

    item_rows = sorted(
        (
            {
                **row,
                "total_amount": str(row["total_amount"]),
            }
            for row in item_totals.values()
        ),
        key=lambda row: (-row["quantity_sold"], row["restaurant_name"], row["item_name"]),
    )

    all_day_orders = sorted(
        settled_orders + pending_orders + cancelled_orders,
        key=lambda order: order.created_at,
        reverse=True,
    )

    return private_response({
        "date": day.isoformat(),
        "timezone": "Asia/Kolkata",
        "restaurant": restaurant_param,
        "summary": {
            "total_orders": len(all_day_orders),
            "settled_count": len(settled_orders),
            "pending_count": len(pending_orders),
            "cancelled_count": len(cancelled_orders),
            "gross_subtotal": str(gross_subtotal),
            "discount_total": str(discount_total),
            "gst_total": str(gst_total),
            "settled_total": str(settled_total),
            "pending_total": str(pending_total),
        },
        "by_restaurant": restaurant_rows,
        "item_summary": item_rows,
        "orders": [staff_order(order) for order in all_day_orders],
    })
