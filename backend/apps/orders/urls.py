
from django.urls import path

from apps.orders.views import cart_price_preview

app_name = "orders"

urlpatterns = [
    path(
        "restaurants/<slug:slug>/cart/price/",
        cart_price_preview,
        name="cart-price-preview",
    ),
]
