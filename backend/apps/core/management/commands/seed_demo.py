from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import transaction

from apps.dashboard.models import StaffProfile
from apps.menu.models import MenuCategory, MenuItem
from apps.restaurants.models import Restaurant

User = get_user_model()


class Command(BaseCommand):
    help = "Seed Amirtham & Meridian restaurants, sample menu items, and an admin login if empty."

    @transaction.atomic
    def handle(self, *args, **options):
        amirtham, amr_created = Restaurant.objects.get_or_create(
            slug="amirtham",
            defaults={
                "name": "Amirtham",
                "code_prefix": "AMR",
                "veg_type": "VEG",
                "description": "Pure Vegetarian South Indian & Traditional Dining",
                "address": "13-D/2, Williams Road, Cantonment, Tiruchirappalli - 620001",
                "gst_percent": Decimal("5.00"),
                "accepting_orders": True,
                "is_active": True,
            },
        )
        if not amirtham.is_active:
            amirtham.is_active = True
            amirtham.save(update_fields=["is_active"])

        meridian, mrd_created = Restaurant.objects.get_or_create(
            slug="meridian",
            defaults={
                "name": "Meridian",
                "code_prefix": "MRD",
                "veg_type": "NONVEG",
                "description": "Multi-Cuisine Vegetarian & Non-Vegetarian Takeaway",
                "address": "13-D/2, Williams Road, Cantonment, Tiruchirappalli - 620001",
                "gst_percent": Decimal("5.00"),
                "accepting_orders": True,
                "is_active": True,
            },
        )
        if not meridian.is_active:
            meridian.is_active = True
            meridian.save(update_fields=["is_active"])

        self.stdout.write(
            f"Amirtham: {'created' if amr_created else 'exists'}, "
            f"Meridian: {'created' if mrd_created else 'exists'}"
        )

        if not MenuCategory.objects.filter(restaurant=amirtham).exists():
            tiffin = MenuCategory.objects.create(
                restaurant=amirtham, name="Tiffin & Dosa", sort_order=1, is_active=True
            )
            meals = MenuCategory.objects.create(
                restaurant=amirtham, name="Meals & Rice", sort_order=2, is_active=True
            )
            beverages = MenuCategory.objects.create(
                restaurant=amirtham, name="Beverages", sort_order=3, is_active=True
            )
            MenuItem.objects.bulk_create([
                MenuItem(
                    restaurant=amirtham,
                    category=tiffin,
                    name="Masala Dosa",
                    description="Crispy roasted dosa with spiced potato masala, sambar and chutneys.",
                    price=Decimal("110.00"),
                    is_veg=True,
                    is_popular=True,
                    availability="AVAILABLE",
                    sort_order=1,
                ),
                MenuItem(
                    restaurant=amirtham,
                    category=tiffin,
                    name="Idli Vada Combo",
                    description="Two soft steamed idlis paired with crispy medu vada.",
                    price=Decimal("75.00"),
                    is_veg=True,
                    is_popular=True,
                    availability="AVAILABLE",
                    sort_order=2,
                ),
                MenuItem(
                    restaurant=amirtham,
                    category=meals,
                    name="Special Veg Meals",
                    description="Traditional South Indian takeaway meal with rice, sambar, rasam, poriyal & sweet.",
                    price=Decimal("180.00"),
                    is_veg=True,
                    availability="AVAILABLE",
                    sort_order=1,
                ),
                MenuItem(
                    restaurant=amirtham,
                    category=beverages,
                    name="Madras Filter Coffee",
                    description="Freshly brewed South Indian degree filter coffee.",
                    price=Decimal("45.00"),
                    is_veg=True,
                    availability="AVAILABLE",
                    sort_order=1,
                ),
            ])
            self.stdout.write("Seeded sample Amirtham menu items.")

        if not MenuCategory.objects.filter(restaurant=meridian).exists():
            starters = MenuCategory.objects.create(
                restaurant=meridian, name="Starters", sort_order=1, is_active=True
            )
            biryani = MenuCategory.objects.create(
                restaurant=meridian, name="Biryani & Rice", sort_order=2, is_active=True
            )
            drinks = MenuCategory.objects.create(
                restaurant=meridian, name="Beverages", sort_order=3, is_active=True
            )
            MenuItem.objects.bulk_create([
                MenuItem(
                    restaurant=meridian,
                    category=starters,
                    name="Chicken 65",
                    description="Crispy spiced South Indian boneless chicken starter.",
                    price=Decimal("220.00"),
                    is_veg=False,
                    is_popular=True,
                    availability="AVAILABLE",
                    sort_order=1,
                ),
                MenuItem(
                    restaurant=meridian,
                    category=starters,
                    name="Paneer Tikka",
                    description="Char-grilled cottage cheese cubes marinated in aromatic spices.",
                    price=Decimal("195.00"),
                    is_veg=True,
                    availability="AVAILABLE",
                    sort_order=2,
                ),
                MenuItem(
                    restaurant=meridian,
                    category=biryani,
                    name="Meridian Chicken Biryani",
                    description="Fragrant basmati dum biryani served with raita and salna.",
                    price=Decimal("260.00"),
                    is_veg=False,
                    is_popular=True,
                    availability="AVAILABLE",
                    sort_order=1,
                ),
                MenuItem(
                    restaurant=meridian,
                    category=drinks,
                    name="Fresh Lime Soda",
                    description="Refreshing chilled sweet & salted lime soda.",
                    price=Decimal("70.00"),
                    is_veg=True,
                    availability="AVAILABLE",
                    sort_order=1,
                ),
            ])
            self.stdout.write("Seeded sample Meridian menu items.")

        if not StaffProfile.objects.filter(is_active=True).exists():
            user = User.objects.filter(username="admin").first()
            if user is None:
                user = User.objects.create_user(
                    username="admin",
                    email="admin@ramyashotels.com",
                    password="Admin@12345",
                )
            elif user.is_superuser:
                user = User.objects.create_user(
                    username="ramyas_admin",
                    email="admin@ramyashotels.com",
                    password="Admin@12345",
                )

            StaffProfile.objects.get_or_create(
                user=user,
                restaurant=amirtham,
                defaults={"role": StaffProfile.Role.OWNER, "is_active": True},
            )
            self.stdout.write(
                f"Created admin login -> username: {user.username} | password: Admin@12345"
            )
        else:
            self.stdout.write("Active staff login already exists.")
