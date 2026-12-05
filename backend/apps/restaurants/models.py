
from django.core.validators import MinValueValidator, MaxValueValidator
from django.db import models
from django.db.models import Q, F
from django.utils.text import slugify


class Restaurant(models.Model):
    VEG_CHOICES = [
        ("VEG", "Vegetarian"),
        ("NONVEG", "Non-Vegetarian"),
    ]

    # Basic identity
    name = models.CharField(max_length=150)
    slug = models.SlugField(max_length=160, unique=True, blank=True)
    code_prefix = models.CharField(max_length=3, unique=True)
    veg_type = models.CharField(max_length=10, choices=VEG_CHOICES)
    domain = models.CharField(max_length=255, blank=True)

    # Restaurant profile
    description = models.TextField(blank=True)
    logo = models.ImageField(
        upload_to="restaurants/logos/",
        blank=True,
        null=True,
    )
    address = models.TextField(blank=True)
    phone = models.CharField(max_length=20, blank=True)
    email = models.EmailField(blank=True)
    whatsapp_number = models.CharField(max_length=20, blank=True)
    coordinator_whatsapp_number = models.CharField(
        max_length=20,
        blank=True,
    )

    # Customer landing page hero section
    hero_title = models.CharField(max_length=150, blank=True)
    hero_description = models.TextField(blank=True)
    hero_image = models.ImageField(
        upload_to="restaurants/hero/",
        blank=True,
        null=True,
    )
    hero_button_text = models.CharField(
        max_length=50,
        default="Order Takeaway",
    )

    # Footer and operating information
    opening_hours = models.TextField(blank=True)
    terms_url = models.URLField(blank=True)
    privacy_url = models.URLField(blank=True)

    # Restaurant controls
    accepting_orders = models.BooleanField(default=True)
    is_active = models.BooleanField(default=True)

    # Pricing configuration
    gst_percent = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=5.00,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
    )
    discount_percent = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=15.00,
        validators=[MinValueValidator(0), MaxValueValidator(100)],
    )
    discount_active = models.BooleanField(default=True)
    discount_before_gst = models.BooleanField(default=True)

    discount_starts_at = models.DateTimeField(blank=True, null=True)
    discount_ends_at = models.DateTimeField(blank=True, null=True)
    discount_min_order = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        blank=True,
        null=True,
        validators=[MinValueValidator(0)],
    )

    # Website promotion configuration
    WEBSITE_OFFER_TYPES = [
        ("PERCENTAGE", "Percentage"),
        ("FIXED", "Fixed Amount"),
    ]

    website_offer_active = models.BooleanField(
        default=False,
    )

    website_offer_type = models.CharField(
        max_length=12,
        choices=WEBSITE_OFFER_TYPES,
        default="PERCENTAGE",
    )

    website_offer_value = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=0,
        validators=[MinValueValidator(0)],
    )

    website_offer_label = models.CharField(
        max_length=60,
        blank=True,
        default="",
    )

    website_offer_starts_at = models.DateTimeField(
        blank=True,
        null=True,
    )

    website_offer_ends_at = models.DateTimeField(
        blank=True,
        null=True,
    )

    # Order reminder configuration
    reminder_after_seconds = models.PositiveIntegerField(default=120)
    escalate_after_seconds = models.PositiveIntegerField(default=300)

    # Order ID counter
    order_counter = models.PositiveIntegerField(default=0)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]

        constraints = [
            models.CheckConstraint(
                condition=Q(
                    website_offer_value__gte=0
                ),
                name="restaurant_web_offer_nonnegative",
            ),
            models.CheckConstraint(
                condition=Q(
                    website_offer_type__in=[
                        "PERCENTAGE", "FIXED"
                    ]
                ),
                name="restaurant_web_offer_valid_type",
            ),
            models.CheckConstraint(
                condition=(
                    ~Q(website_offer_type="PERCENTAGE")
                    | Q(website_offer_value__lte=100)
                ),
                name="restaurant_web_offer_percent_limit",
            ),
            models.CheckConstraint(
                condition=(
                    Q(website_offer_active=False)
                    | Q(website_offer_value__gt=0)
                ),
                name="restaurant_web_offer_positive",
            ),
            models.CheckConstraint(
                condition=(
                    Q(website_offer_starts_at__isnull=True)
                    | Q(website_offer_ends_at__isnull=True)
                    | Q(
                        website_offer_ends_at__gt=F(
                            "website_offer_starts_at"
                        )
                    )
                ),
                name="restaurant_web_offer_valid_dates",
            ),
        ]

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.name)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class RestaurantBanner(models.Model):
    restaurant = models.ForeignKey(
        Restaurant,
        on_delete=models.CASCADE,
        related_name="banners",
    )
    title = models.CharField(max_length=150)
    subtitle = models.CharField(max_length=255, blank=True)
    image = models.ImageField(upload_to="restaurants/banners/")
    button_text = models.CharField(
        max_length=50,
        default="Order Takeaway",
    )
    sort_order = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["sort_order"]

    def __str__(self):
        return f"{self.restaurant.name} - {self.title}"
