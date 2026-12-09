
from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import Q, F

from apps.restaurants.models import Restaurant


class MenuCategory(models.Model):
    restaurant = models.ForeignKey(
        Restaurant,
        on_delete=models.CASCADE,
        related_name="menu_categories",
    )
    name = models.CharField(max_length=100)
    sort_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    # Category offer configuration
    OFFER_TYPE_CHOICES = [
        ("PERCENTAGE", "Percentage"),
        ("FIXED", "Fixed Amount"),
    ]

    offer_active = models.BooleanField(default=False)

    offer_type = models.CharField(
        max_length=12,
        choices=OFFER_TYPE_CHOICES,
        default="PERCENTAGE",
    )

    offer_value = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0)],
    )

    offer_label = models.CharField(
        max_length=60,
        blank=True,
        default="",
    )

    offer_starts_at = models.DateTimeField(
        blank=True,
        null=True,
    )

    offer_ends_at = models.DateTimeField(
        blank=True,
        null=True,
    )

    # Reserved for future menu scheduling
    available_from = models.TimeField(blank=True, null=True)
    available_to = models.TimeField(blank=True, null=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["sort_order", "name"]
        constraints = [
            models.UniqueConstraint(
                fields=["restaurant", "name"],
                name="unique_category_per_restaurant",
            ),
            models.CheckConstraint(
                condition=Q(offer_value__gte=0),
                name="category_offer_nonnegative",
            ),
            models.CheckConstraint(
                condition=Q(
                    offer_type__in=["PERCENTAGE", "FIXED"]
                ),
                name="category_offer_valid_type",
            ),
            models.CheckConstraint(
                condition=(
                    ~Q(offer_type="PERCENTAGE")
                    | Q(offer_value__lte=100)
                ),
                name="category_offer_percent_limit",
            ),
            models.CheckConstraint(
                condition=(
                    Q(offer_active=False)
                    | Q(offer_value__gt=0)
                ),
                name="category_active_offer_positive",
            ),
            models.CheckConstraint(
                condition=(
                    Q(offer_starts_at__isnull=True)
                    | Q(offer_ends_at__isnull=True)
                    | Q(offer_ends_at__gt=F("offer_starts_at"))
                ),
                name="category_offer_valid_dates",
            ),
        ]

    def __str__(self):
        return f"{self.restaurant.name} - {self.name}"


class MenuItem(models.Model):
    AVAILABILITY_CHOICES = [
        ("AVAILABLE", "Available"),
        ("TEMP_UNAVAILABLE", "Temporarily Unavailable"),
        ("SOLD_OUT", "Sold Out"),
    ]

    restaurant = models.ForeignKey(
        Restaurant,
        on_delete=models.CASCADE,
        related_name="menu_items",
    )
    category = models.ForeignKey(
        MenuCategory,
        on_delete=models.PROTECT,
        related_name="items",
    )

    name = models.CharField(max_length=150)
    description = models.TextField(blank=True)
    price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(0)],
    )
    image = models.ImageField(
        upload_to="menu/items/",
        blank=True,
        null=True,
    )

    is_veg = models.BooleanField(default=True)
    availability = models.CharField(
        max_length=20,
        choices=AVAILABILITY_CHOICES,
        default="AVAILABLE",
    )

    # Customer page display controls
    is_popular = models.BooleanField(default=False)
    sort_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    # Offer configuration
    offer_active = models.BooleanField(default=False)
    offer_bogo = models.BooleanField(default=False)
    offer_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        blank=True,
        null=True,
        validators=[MinValueValidator(0)],
    )
    offer_label = models.CharField(max_length=60, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["sort_order", "name"]
        indexes = [
            models.Index(
                fields=["restaurant", "is_active", "availability"],
                name="menu_item_availability_idx",
            ),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(price__gte=0),
                name="menu_item_price_nonnegative",
            ),
            models.CheckConstraint(
                condition=(
                    Q(offer_price__isnull=True)
                    | Q(offer_price__gte=0)
                ),
                name="menu_offer_price_nonnegative",
            ),
            models.CheckConstraint(
                condition=(
                    Q(offer_price__isnull=True)
                    | Q(offer_price__lte=F("price"))
                ),
                name="menu_offer_not_above_price",
            ),
            models.CheckConstraint(
                condition=Q(offer_bogo=False) | (
                    Q(offer_price__isnull=True) & Q(price__gt=0)
                ),
                name="menu_bogo_valid_price",
            ),
        ]

    def clean(self):
        super().clean()

        if (
            self.restaurant_id
            and self.category_id
            and self.category.restaurant_id != self.restaurant_id
        ):
            raise ValidationError({
                "category": (
                    "Category must belong to the selected restaurant."
                )
            })

        if self.offer_bogo and (
            self.offer_price is not None or self.price is None or self.price <= 0
        ):
            raise ValidationError({
                "offer_bogo": "BOGO requires a positive original price and no special price."
            })

        if (
            self.offer_active
            and not self.offer_bogo
            and self.offer_price is None
        ):
            raise ValidationError({
                "offer_price": "Enter an offer price when an offer is active."
            })

    def __str__(self):
        return self.name

class MenuGroupConfiguration(models.Model):
    """Presentation only; never changes food category or availability records."""
    restaurant = models.OneToOneField(
        Restaurant, on_delete=models.CASCADE, related_name="menu_group_configuration"
    )
    groups = models.JSONField(default=list, blank=True)
    revision = models.PositiveIntegerField(default=0)


class MenuVariantConfiguration(models.Model):
    """Display-only groups of separately priced, orderable existing menu items."""
    restaurant = models.OneToOneField(
        Restaurant, on_delete=models.CASCADE, related_name="menu_variant_configuration"
    )
    groups = models.JSONField(default=list, blank=True)
    revision = models.PositiveIntegerField(default=0)
