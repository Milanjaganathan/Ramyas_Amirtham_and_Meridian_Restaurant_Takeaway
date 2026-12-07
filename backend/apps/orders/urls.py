from django.urls import path

from apps.orders.views import (
    cart_price_preview, submit_order, customer_order_status, staff_orders, staff_order_action,
)

app_name = "orders"

urlpatterns = [
    path("restaurants/<slug:slug>/orders/", submit_order, name="submit-order"),
    path("restaurants/<slug:slug>/orders/status/", customer_order_status, name="customer-order-status"),
    path("cms/restaurants/<slug:restaurant_slug>/orders/", staff_orders, name="staff-orders"),
    path("cms/restaurants/<slug:restaurant_slug>/orders/<int:order_id>/action/", staff_order_action, name="staff-order-action"),
    path(
        "restaurants/<slug:slug>/cart/price/",
        cart_price_preview,
        name="cart-price-preview",
    ),
]
