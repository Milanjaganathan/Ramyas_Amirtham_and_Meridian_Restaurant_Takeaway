
from django.contrib import admin
from .models import MenuCategory, MenuItem


@admin.register(MenuCategory)
class MenuCategoryAdmin(admin.ModelAdmin):
    list_display = (
        "name",
        "restaurant",
        "sort_order",
        "is_active",
    )

    list_filter = ("restaurant", "is_active")
    search_fields = ("name", "restaurant__name")
    ordering = ("restaurant", "sort_order")


@admin.register(MenuItem)
class MenuItemAdmin(admin.ModelAdmin):
    list_display = (
        "name",
        "restaurant",
        "category",
        "price",
        "offer_price",
        "is_popular",
        "offer_active",
        "availability",
        "is_veg",
        "is_active",
    )

    list_filter = (
        "restaurant",
        "category",
        "availability",
        "is_veg",
        "is_popular",
        "offer_active",
        "is_active",
    )

    search_fields = ("name", "description")
    
    list_editable = (
        "offer_active",
        "is_popular",
        "availability",
        "is_active",
    )

    ordering = ("restaurant", "category", "sort_order")
