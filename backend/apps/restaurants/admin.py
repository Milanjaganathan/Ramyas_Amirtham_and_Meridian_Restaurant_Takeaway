
from django.contrib import admin
from .models import Restaurant, RestaurantBanner


class RestaurantBannerInline(admin.TabularInline):
    model = RestaurantBanner
    extra = 1
    fields = (
        "title",
        "subtitle",
        "image",
        "button_text",
        "sort_order",
        "is_active",
    )


@admin.register(Restaurant)
class RestaurantAdmin(admin.ModelAdmin):
    list_display = (
        "name",
        "code_prefix",
        "veg_type",
        "phone",
        "accepting_orders",
        "is_active",
    )

    list_filter = (
        "veg_type",
        "accepting_orders",
        "is_active",
    )

    search_fields = (
        "name",
        "slug",
        "code_prefix",
        "phone",
    )

    prepopulated_fields = {"slug": ("name",)}

    inlines = [RestaurantBannerInline]

    fieldsets = (
        ("Basic Information", {
            "fields": (
                "name",
                "slug",
                "code_prefix",
                "veg_type",
                "domain",
                "description",
            )
        }),
        ("Branding", {
            "fields": (
                "logo",
                "hero_title",
                "hero_description",
                "hero_image",
                "hero_button_text",
            )
        }),
        ("Contact Information", {
            "fields": (
                "phone",
                "email",
                "whatsapp_number",
                "coordinator_whatsapp_number",
                "address",
                "opening_hours",
            )
        }),
        ("Pricing Settings", {
            "fields": (
                "gst_percent",
                "discount_percent",
                "discount_active",
                "discount_starts_at",
                "discount_ends_at",
                "discount_min_order",
                "discount_before_gst",
            )
        }),
        ("Order Settings", {
            "fields": (
                "accepting_orders",
                "is_active",
                "reminder_after_seconds",
                "escalate_after_seconds",
                "order_counter",
            )
        }),
        ("Legal Information", {
            "fields": (
                "terms_url",
                "privacy_url",
            )
        }),
    )


@admin.register(RestaurantBanner)
class RestaurantBannerAdmin(admin.ModelAdmin):
    list_display = (
        "title",
        "restaurant",
        "sort_order",
        "is_active",
    )

    list_filter = ("restaurant", "is_active")
    search_fields = ("title", "restaurant__name")
