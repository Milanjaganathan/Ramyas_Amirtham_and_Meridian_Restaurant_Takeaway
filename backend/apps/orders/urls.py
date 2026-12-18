from django.urls import path

from apps.orders.views import (
    cart_price_preview,
    customer_order_items,
    customer_order_status,
    daily_settlement_report,
    staff_order_action,
    staff_order_item_delete,
    staff_orders,
    submit_order,
    unified_staff_order_action,
    unified_staff_orders,
)

app_name = "orders"

urlpatterns = [
    path("restaurants/<slug:slug>/orders/", submit_order, name="submit-order"),
    path("restaurants/<slug:slug>/orders/status/", customer_order_status, name="customer-order-status"),
    path("restaurants/<slug:slug>/orders/items/", customer_order_items, name="customer-order-items"),
    path("cms/orders/", unified_staff_orders, name="unified-staff-orders"),
    path("cms/orders/<int:order_id>/action/", unified_staff_order_action, name="unified-staff-order-action"),
    path("cms/orders/<int:order_id>/items/<int:item_id>/", staff_order_item_delete, name="staff-order-item-delete"),
    path("cms/reports/daily-settlement/", daily_settlement_report, name="daily-settlement-report"),
    path("cms/restaurants/<slug:restaurant_slug>/orders/", staff_orders, name="staff-orders"),
    path("cms/restaurants/<slug:restaurant_slug>/orders/<int:order_id>/action/", staff_order_action, name="staff-order-action"),
    path(
        "restaurants/<slug:slug>/cart/price/",
        cart_price_preview,
        name="cart-price-preview",
    ),
]
