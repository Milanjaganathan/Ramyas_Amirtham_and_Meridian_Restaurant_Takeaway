from collections import OrderedDict
from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from apps.menu.availability import is_session_active
from apps.menu.models import MenuCategory, MenuItem
from apps.menu.website_pricing import money, resolve_website_price
from apps.orders.models import Order, OrderItem, OrderStatusHistory
from apps.orders.services.pricing import (
    MAX_DISTINCT_ITEMS,
    MAX_ORDER_AMOUNT,
    MAX_QUANTITY,
    ONE_HUNDRED,
    ZERO,
)

GUEST_EDITABLE_STATUSES = (
    Order.Status.PLACED,
    Order.Status.AWAITING_CONFIRMATION,
)

ADMIN_EDITABLE_STATUSES = (
    Order.Status.PLACED,
    Order.Status.AWAITING_CONFIRMATION,
    Order.Status.ACCEPTED,
    Order.Status.PREPARING,
    Order.Status.READY,
    Order.Status.RECEIPT,
)


class OrderModificationError(Exception):
    def __init__(self, message, code="INVALID_ORDER_EDIT", http_status=400):
        self.code = code
        self.http_status = http_status
        super().__init__(message)


def _is_free_row(order_item):
    return (
        order_item.unit_price_snapshot == ZERO
        and order_item.name_snapshot.endswith(" (Free)")
    )


def _group_order_items(order):
    """Group existing OrderItem rows into logical editable entries."""
    by_menu_id = OrderedDict()
    legacy_rows = []

    for row in order.items.select_related("menu_item", "menu_item__category").order_by("id"):
        if row.menu_item_id is None:
            legacy_rows.append(
                {
                    "kind": "legacy",
                    "id": row.pk,
                    "name": row.name_snapshot,
                    "unit_price": money(row.unit_price_snapshot),
                    "original_unit_price": money(row.unit_price_snapshot),
                    "quantity": row.quantity,
                }
            )
            continue

        entry = by_menu_id.get(row.menu_item_id)
        if entry is None:
            entry = {
                "kind": "menu",
                "menu_item_id": row.menu_item_id,
                "menu_item": row.menu_item,
                "name": row.name_snapshot[:-7]
                if row.name_snapshot.endswith(" (Free)")
                else row.name_snapshot,
                "paid_unit_price": None,
                "paid_qty": 0,
                "free_qty": 0,
                "total_qty": 0,
                "had_free": False,
            }
            by_menu_id[row.menu_item_id] = entry

        if _is_free_row(row):
            entry["free_qty"] += row.quantity
            entry["had_free"] = True
        else:
            entry["paid_qty"] += row.quantity
            entry["paid_unit_price"] = money(row.unit_price_snapshot)
            entry["name"] = row.name_snapshot

        entry["total_qty"] += row.quantity

    return by_menu_id, legacy_rows


def _rebuild_order_items_and_totals(
    order,
    by_menu_id,
    legacy_rows,
    *,
    increased_menu_ids,
    pricing_now,
    actor,
    history_note,
):
    distinct_count = len(by_menu_id) + len(legacy_rows)
    if distinct_count == 0:
        raise OrderModificationError(
            "An order must keep at least one food item.",
            code="LAST_ITEM",
            http_status=400,
        )
    if distinct_count > MAX_DISTINCT_ITEMS:
        raise OrderModificationError(
            "Too many different food items.",
            code="TOO_MANY_ITEMS",
            http_status=400,
        )

    new_order_items = []
    original_subtotal = ZERO
    discounted_subtotal = ZERO

    for menu_item_id, entry in by_menu_id.items():
        total_qty = entry["total_qty"]
        if total_qty <= 0:
            continue
        if total_qty > MAX_QUANTITY:
            raise OrderModificationError(
                f"Maximum quantity per item is {MAX_QUANTITY}.",
                code="MAX_QUANTITY",
                http_status=400,
            )

        menu_item = entry["menu_item"]
        if menu_item_id in increased_menu_ids:
            if (
                menu_item is None
                or menu_item.restaurant_id != order.restaurant_id
                or not menu_item.is_active
                or not menu_item.category.is_active
            ):
                raise OrderModificationError(
                    "Selected food item is no longer available.",
                    code="ITEM_UNAVAILABLE",
                    http_status=400,
                )
            if menu_item.availability != "AVAILABLE":
                raise OrderModificationError(
                    f"{menu_item.name} is currently unavailable.",
                    code="ITEM_UNAVAILABLE",
                    http_status=400,
                )
            if not is_session_active(menu_item.category, pricing_now):
                raise OrderModificationError(
                    f"{menu_item.name} is outside its available session.",
                    code="OUTSIDE_SESSION",
                    http_status=400,
                )

            pricing = resolve_website_price(
                menu_item,
                restaurant=order.restaurant,
                now=pricing_now,
            )
            original_unit_price = pricing["original_price"]
            selling_unit_price = pricing["selling_price"]
            if (
                original_unit_price < ZERO
                or selling_unit_price < ZERO
                or selling_unit_price > original_unit_price
            ):
                raise OrderModificationError(
                    "Invalid menu pricing configuration.",
                    code="INVALID_PRICING",
                    http_status=400,
                )
            free_qty = total_qty // 2 if pricing["offer_source"] == "BOGO" else 0
            paid_qty = total_qty - free_qty
            item_name = menu_item.name
        else:
            item_name = entry["name"]
            if entry["paid_unit_price"] is not None:
                selling_unit_price = entry["paid_unit_price"]
            elif menu_item is not None:
                selling_unit_price = resolve_website_price(
                    menu_item,
                    restaurant=order.restaurant,
                    now=pricing_now,
                )["selling_price"]
            else:
                selling_unit_price = ZERO

            if menu_item is not None:
                original_unit_price = max(
                    selling_unit_price, money(menu_item.price)
                )
            else:
                original_unit_price = selling_unit_price

            is_bogo_current = (
                menu_item is not None
                and menu_item.offer_active
                and menu_item.offer_bogo
                and original_unit_price > ZERO
            )
            if entry["had_free"] or is_bogo_current:
                free_qty = total_qty // 2
                paid_qty = total_qty - free_qty
            else:
                free_qty = 0
                paid_qty = total_qty

        line_original = money(original_unit_price * total_qty)
        line_total = money(selling_unit_price * paid_qty)
        original_subtotal += line_original
        discounted_subtotal += line_total

        if paid_qty > 0:
            new_order_items.append(
                OrderItem(
                    order=order,
                    menu_item=menu_item,
                    name_snapshot=item_name,
                    unit_price_snapshot=selling_unit_price,
                    quantity=paid_qty,
                    line_total=line_total,
                )
            )
        if free_qty > 0:
            new_order_items.append(
                OrderItem(
                    order=order,
                    menu_item=menu_item,
                    name_snapshot=f"{item_name} (Free)",
                    unit_price_snapshot=ZERO,
                    quantity=free_qty,
                    line_total=ZERO,
                )
            )

    for legacy in legacy_rows:
        qty = legacy["quantity"]
        if qty <= 0:
            continue
        line_total = money(legacy["unit_price"] * qty)
        original_subtotal += line_total
        discounted_subtotal += line_total
        new_order_items.append(
            OrderItem(
                order=order,
                menu_item=None,
                name_snapshot=legacy["name"],
                unit_price_snapshot=legacy["unit_price"],
                quantity=qty,
                line_total=line_total,
            )
        )

    if not new_order_items:
        raise OrderModificationError(
            "An order must keep at least one food item.",
            code="LAST_ITEM",
            http_status=400,
        )

    original_subtotal = money(original_subtotal)
    discounted_subtotal = money(discounted_subtotal)
    discount_amount = money(max(ZERO, original_subtotal - discounted_subtotal))
    discount_percent = (
        money(discount_amount * ONE_HUNDRED / original_subtotal)
        if original_subtotal > ZERO
        else ZERO
    )
    gst_percent = Decimal(str(order.gst_percent_applied))
    gst_base = (
        discounted_subtotal if order.discount_before_gst else original_subtotal
    )
    gst_amount = money(gst_base * gst_percent / ONE_HUNDRED)
    total = money(discounted_subtotal + gst_amount)

    if original_subtotal > MAX_ORDER_AMOUNT or total > MAX_ORDER_AMOUNT:
        raise OrderModificationError(
            "Order amount exceeds the permitted limit.",
            code="AMOUNT_LIMIT",
            http_status=400,
        )

    order.items.all().delete()
    OrderItem.objects.bulk_create(new_order_items)
    if hasattr(order, "_prefetched_objects_cache"):
        order._prefetched_objects_cache.pop("items", None)

    order.subtotal = original_subtotal
    order.discount_percent_applied = discount_percent
    order.discount_amount = discount_amount
    order.gst_amount = gst_amount
    order.total = total
    order.save(
        update_fields=[
            "subtotal",
            "discount_percent_applied",
            "discount_amount",
            "gst_amount",
            "total",
            "updated_at",
        ]
    )

    OrderStatusHistory.objects.create(
        order=order,
        from_status=order.status,
        to_status=order.status,
        changed_by=actor,
        note=history_note,
    )
    return order


@transaction.atomic
def guest_modify_order_items(
    order_id,
    restaurant_slug,
    *,
    action,
    menu_item_id=None,
    order_item_id=None,
    quantity=1,
):
    order = (
        Order.objects.select_for_update()
        .select_related("restaurant")
        .filter(pk=order_id, restaurant__slug=restaurant_slug)
        .first()
    )
    if order is None:
        raise OrderModificationError(
            "Order not found.", code="NOT_FOUND", http_status=404
        )

    if order.status not in GUEST_EDITABLE_STATUSES:
        raise OrderModificationError(
            "Items can only be changed before the restaurant accepts your order.",
            code="ORDER_LOCKED",
            http_status=409,
        )

    if not order.restaurant.is_active or not order.restaurant.accepting_orders:
        if action in ("ADD", "SET_QUANTITY"):
            raise OrderModificationError(
                "Restaurant is not accepting menu changes right now.",
                code="RESTAURANT_UNAVAILABLE",
                http_status=409,
            )

    by_menu_id, legacy_rows = _group_order_items(order)
    increased_menu_ids = set()
    pricing_now = timezone.now()

    if action == "ADD":
        if menu_item_id is None:
            raise OrderModificationError("Select a food item to add.")
        menu_item = (
            MenuItem.objects.select_related("category")
            .filter(pk=menu_item_id, restaurant=order.restaurant)
            .first()
        )
        if menu_item is None:
            raise OrderModificationError(
                "Food item not found for this restaurant.",
                code="ITEM_NOT_FOUND",
                http_status=404,
            )
        # Lock category and item consistently.
        MenuCategory.objects.select_for_update().filter(
            pk=menu_item.category_id
        ).first()
        menu_item = (
            MenuItem.objects.select_for_update()
            .select_related("category")
            .get(pk=menu_item.pk)
        )
        if menu_item_id in by_menu_id:
            entry = by_menu_id[menu_item_id]
            entry["menu_item"] = menu_item
            entry["total_qty"] += quantity
        else:
            by_menu_id[menu_item_id] = {
                "kind": "menu",
                "menu_item_id": menu_item_id,
                "menu_item": menu_item,
                "name": menu_item.name,
                "paid_unit_price": None,
                "paid_qty": 0,
                "free_qty": 0,
                "total_qty": quantity,
                "had_free": False,
            }
        increased_menu_ids.add(menu_item_id)
        note = f"Customer added {quantity} x {menu_item.name}."

    elif action == "SET_QUANTITY":
        if menu_item_id is None:
            raise OrderModificationError("Select a food item to update.")
        if menu_item_id not in by_menu_id:
            raise OrderModificationError(
                "Food item is not in this order.",
                code="ITEM_NOT_FOUND",
                http_status=404,
            )
        entry = by_menu_id[menu_item_id]
        prev_qty = entry["total_qty"]
        if quantity > prev_qty:
            menu_item = (
                MenuItem.objects.select_for_update()
                .select_related("category")
                .filter(pk=menu_item_id, restaurant=order.restaurant)
                .first()
            )
            entry["menu_item"] = menu_item
            increased_menu_ids.add(menu_item_id)
        entry["total_qty"] = quantity
        note = f"Customer updated {entry['name']} quantity to {quantity}."

    elif action == "DELETE":
        removed_name = None
        if menu_item_id is not None and menu_item_id in by_menu_id:
            removed_name = by_menu_id.pop(menu_item_id)["name"]
        elif order_item_id is not None:
            target = order.items.filter(pk=order_item_id).first()
            if target is None:
                raise OrderModificationError(
                    "Food item not found in this order.",
                    code="ITEM_NOT_FOUND",
                    http_status=404,
                )
            if target.menu_item_id is not None and target.menu_item_id in by_menu_id:
                removed_name = by_menu_id.pop(target.menu_item_id)["name"]
            else:
                legacy_rows = [
                    row for row in legacy_rows if row["id"] != order_item_id
                ]
                removed_name = target.name_snapshot
        else:
            raise OrderModificationError(
                "Food item not found in this order.",
                code="ITEM_NOT_FOUND",
                http_status=404,
            )

        if not by_menu_id and not legacy_rows:
            raise OrderModificationError(
                "An order must keep at least one food item.",
                code="LAST_ITEM",
                http_status=400,
            )
        note = f"Customer removed {removed_name}."

    else:
        raise OrderModificationError("Unsupported order item action.")

    return _rebuild_order_items_and_totals(
        order,
        by_menu_id,
        legacy_rows,
        increased_menu_ids=increased_menu_ids,
        pricing_now=pricing_now,
        actor="customer",
        history_note=note,
    )


@transaction.atomic
def admin_delete_order_item(order_id, allowed_slugs, order_item_id, actor):
    order = (
        Order.objects.select_for_update()
        .select_related("restaurant")
        .filter(pk=order_id, restaurant__slug__in=allowed_slugs)
        .first()
    )
    if order is None:
        raise OrderModificationError(
            "Order not found.", code="NOT_FOUND", http_status=404
        )

    if order.status not in ADMIN_EDITABLE_STATUSES:
        raise OrderModificationError(
            "Food items cannot be deleted after proceeding to delivery.",
            code="ORDER_LOCKED",
            http_status=409,
        )

    target = order.items.filter(pk=order_item_id).first()
    if target is None:
        raise OrderModificationError(
            "Food item not found in this order.",
            code="ITEM_NOT_FOUND",
            http_status=404,
        )

    by_menu_id, legacy_rows = _group_order_items(order)
    if target.menu_item_id is not None and target.menu_item_id in by_menu_id:
        removed_name = by_menu_id.pop(target.menu_item_id)["name"]
    else:
        legacy_rows = [row for row in legacy_rows if row["id"] != order_item_id]
        removed_name = target.name_snapshot

    if not by_menu_id and not legacy_rows:
        raise OrderModificationError(
            "Cannot delete the last food item from an order. Cancel the order instead.",
            code="LAST_ITEM",
            http_status=400,
        )

    return _rebuild_order_items_and_totals(
        order,
        by_menu_id,
        legacy_rows,
        increased_menu_ids=set(),
        pricing_now=timezone.now(),
        actor=actor,
        history_note=f"Admin removed {removed_name}.",
    )
