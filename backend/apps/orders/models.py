import secrets

from django.db import models
from django.db.models import Q


def generate_tracking_token():
    return secrets.token_urlsafe(32)


class Order(models.Model):

    class Status(models.TextChoices):
        PLACED = "PLACED", "Placed"
        AWAITING_CONFIRMATION = "AWAITING_CONFIRMATION", "Awaiting Confirmation"
        ACCEPTED = "ACCEPTED", "Accepted"
        PREPARING = "PREPARING", "Preparing"
        READY = "READY", "Ready for Collection"
        RECEIPT = "RECEIPT", "Receipt Generated"
        DELIVERY = "DELIVERY", "Out for Delivery"
        COLLECTED = "COLLECTED", "Delivered"
        REJECTED = "REJECTED", "Rejected"
        CANCELLED = "CANCELLED", "Cancelled"
        UNCONFIRMED = "UNCONFIRMED", "Unconfirmed"
        NO_SHOW = "NO_SHOW", "No Show"

    class PaymentStatus(models.TextChoices):
        PENDING = "PENDING", "Payment Pending"
        RECEIVED = "RECEIVED", "Payment Received"
        REFUNDED = "REFUNDED", "Payment Refunded"

    class PaymentMode(models.TextChoices):
        CASH = "CASH", "Cash"
        UPI = "UPI", "UPI"
        CARD = "CARD", "Card"

    restaurant = models.ForeignKey(
        "restaurants.Restaurant",
        on_delete=models.PROTECT,
        related_name="orders",
    )

    order_code = models.CharField(
        max_length=30,
        unique=True,
        null=True,
        blank=True,
    )

    tracking_token = models.CharField(
        max_length=100,
        unique=True,
        default=generate_tracking_token,
        editable=False,
    )

    idempotency_key = models.CharField(
        max_length=100,
        unique=True,
    )

    customer_name = models.CharField(max_length=150)
    customer_mobile = models.CharField(max_length=16)
    customer_email = models.EmailField(blank=True, default="")
    customer_address = models.CharField(
        max_length=500,
        blank=True,
        default="",
    )
    notes = models.TextField(blank=True, default="")
    whatsapp_consent = models.BooleanField(default=False)

    requested_collection_time = models.DateTimeField(
        null=True,
        blank=True,
    )

    subtotal = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
    )

    discount_percent_applied = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=0,
    )

    discount_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
    )

    gst_percent_applied = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=0,
    )

    gst_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
    )

    total = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
    )

    discount_before_gst = models.BooleanField(default=True)

    status = models.CharField(
        max_length=30,
        choices=Status.choices,
        default=Status.PLACED,
        db_index=True,
    )

    payment_status = models.CharField(
        max_length=20,
        choices=PaymentStatus.choices,
        default=PaymentStatus.PENDING,
    )

    payment_mode = models.CharField(
        max_length=10,
        choices=PaymentMode.choices,
        null=True,
        blank=True,
    )

    paid_at = models.DateTimeField(null=True, blank=True)

    prep_minutes = models.PositiveIntegerField(
        null=True,
        blank=True,
    )

    accepted_at = models.DateTimeField(null=True, blank=True)
    ready_by = models.DateTimeField(null=True, blank=True)
    ready_at = models.DateTimeField(null=True, blank=True)
    receipt_at = models.DateTimeField(null=True, blank=True)
    delivery_at = models.DateTimeField(null=True, blank=True)
    collected_at = models.DateTimeField(null=True, blank=True)

    rejection_reason = models.CharField(
        max_length=100,
        blank=True,
        default="",
    )

    rejection_note = models.TextField(blank=True, default="")
    cancellation_reason = models.TextField(blank=True, default="")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["restaurant", "status"]),
            models.Index(fields=["restaurant", "created_at"]),
            models.Index(fields=["order_code"]),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(subtotal__gte=0),
                name="order_subtotal_nonnegative",
            ),
            models.CheckConstraint(
                condition=Q(discount_amount__gte=0),
                name="order_discount_nonnegative",
            ),
            models.CheckConstraint(
                condition=Q(gst_amount__gte=0),
                name="order_gst_nonnegative",
            ),
            models.CheckConstraint(
                condition=Q(total__gte=0),
                name="order_total_nonnegative",
            ),
        ]

    def __str__(self):
        return self.order_code or f"Order #{self.pk}"


class OrderItem(models.Model):

    order = models.ForeignKey(
        Order,
        on_delete=models.CASCADE,
        related_name="items",
    )

    menu_item = models.ForeignKey(
        "menu.MenuItem",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="ordered_items",
    )

    name_snapshot = models.CharField(max_length=200)

    unit_price_snapshot = models.DecimalField(
        max_digits=10,
        decimal_places=2,
    )

    quantity = models.PositiveIntegerField()

    line_total = models.DecimalField(
        max_digits=12,
        decimal_places=2,
    )

    class Meta:
        ordering = ["id"]
        constraints = [
            models.CheckConstraint(
                condition=Q(quantity__gt=0),
                name="order_item_quantity_positive",
            ),
            models.CheckConstraint(
                condition=Q(unit_price_snapshot__gte=0),
                name="order_item_price_nonnegative",
            ),
            models.CheckConstraint(
                condition=Q(line_total__gte=0),
                name="order_item_total_nonnegative",
            ),
        ]

    def __str__(self):
        return f"{self.name_snapshot} x {self.quantity}"


class OrderStatusHistory(models.Model):

    order = models.ForeignKey(
        Order,
        on_delete=models.CASCADE,
        related_name="status_history",
    )

    from_status = models.CharField(
        max_length=30,
        blank=True,
        default="",
    )

    to_status = models.CharField(max_length=30)

    changed_by = models.CharField(
        max_length=30,
        default="system",
    )

    note = models.TextField(blank=True, default="")

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]
        indexes = [
            models.Index(fields=["order", "created_at"]),
        ]

    def __str__(self):
        return f"{self.order} → {self.to_status}"
