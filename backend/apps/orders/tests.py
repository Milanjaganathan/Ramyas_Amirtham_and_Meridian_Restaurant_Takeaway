import uuid
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.dashboard.models import StaffProfile
from apps.menu.models import MenuCategory, MenuItem
from apps.orders.models import Order, OrderItem
from apps.restaurants.models import Restaurant

User = get_user_model()


class RequirementsEndToEndTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.amirtham = Restaurant.objects.create(
            name="Amirtham",
            slug="amirtham",
            code_prefix="AMR",
            veg_type="VEG",
            gst_percent=Decimal("5.00"),
            is_active=True,
            accepting_orders=True,
        )
        self.meridian = Restaurant.objects.create(
            name="Meridian",
            slug="meridian",
            code_prefix="MRD",
            veg_type="NONVEG",
            gst_percent=Decimal("5.00"),
            is_active=True,
            accepting_orders=True,
        )

        self.amr_cat = MenuCategory.objects.create(
            restaurant=self.amirtham, name="Tiffin", is_active=True
        )
        self.mrd_cat = MenuCategory.objects.create(
            restaurant=self.meridian, name="Biryani", is_active=True
        )

        self.dosa = MenuItem.objects.create(
            restaurant=self.amirtham,
            category=self.amr_cat,
            name="Masala Dosa",
            price=Decimal("100.00"),
            availability="AVAILABLE",
            is_active=True,
        )
        self.idli = MenuItem.objects.create(
            restaurant=self.amirtham,
            category=self.amr_cat,
            name="Idli Vada",
            price=Decimal("60.00"),
            availability="AVAILABLE",
            is_active=True,
        )
        self.biryani = MenuItem.objects.create(
            restaurant=self.meridian,
            category=self.mrd_cat,
            name="Chicken Biryani",
            price=Decimal("200.00"),
            availability="AVAILABLE",
            is_active=True,
        )

        self.admin_user = User.objects.create_user(
            username="owner_admin",
            password="StrongPassword123!",
        )
        StaffProfile.objects.create(
            user=self.admin_user,
            restaurant=self.amirtham,
            role=StaffProfile.Role.OWNER,
            is_active=True,
        )

    def _login_admin(self):
        response = self.client.post(
            "/api/cms/login/",
            {"username": "owner_admin", "password": "StrongPassword123!"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        return response.json()

    def _place_order(self, slug, items, expected_total):
        response = self.client.post(
            f"/api/restaurants/{slug}/orders/",
            {
                "customer_name": "Karthik",
                "customer_mobile": "+919876543210",
                "customer_email": "",
                "customer_address": "Trichy",
                "requested_collection_time": None,
                "notes": "No onions",
                "whatsapp_consent": False,
                "idempotency_key": str(uuid.uuid4()),
                "expected_total": str(expected_total),
                "items": items,
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.content)
        return response.json()["data"]

    def test_single_admin_panel_and_persistent_refresh(self):
        tokens = self._login_admin()
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")

        me = self.client.get("/api/cms/me/")
        self.assertEqual(me.status_code, 200)
        slugs = [r["slug"] for r in me.json()["restaurants"]]
        self.assertEqual(slugs, ["amirtham", "meridian"])

        # Rotating refresh token must not invalidate concurrent/retried refresh calls.
        refresh1 = self.client.post(
            "/api/cms/token/refresh/",
            {"refresh": tokens["refresh"]},
            format="json",
        )
        self.assertEqual(refresh1.status_code, 200)
        refresh2 = self.client.post(
            "/api/cms/token/refresh/",
            {"refresh": tokens["refresh"]},
            format="json",
        )
        self.assertEqual(refresh2.status_code, 200)

    def test_sold_out_option_removed(self):
        tokens = self._login_admin()
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")

        bad_patch = self.client.patch(
            f"/api/menu/restaurants/amirtham/items/{self.dosa.id}/",
            {"availability": "SOLD_OUT"},
            format="json",
        )
        self.assertEqual(bad_patch.status_code, 400)

        self.assertNotIn("SOLD_OUT", dict(MenuItem.AVAILABILITY_CHOICES))

    def test_five_step_workflow_without_payment_method_and_settlement_report(self):
        amr_receipt = self._place_order(
            "amirtham",
            [{"menu_item_id": self.dosa.id, "quantity": 1}],
            Decimal("105.00"),
        )
        mrd_receipt = self._place_order(
            "meridian",
            [{"menu_item_id": self.biryani.id, "quantity": 1}],
            Decimal("210.00"),
        )

        tokens = self._login_admin()
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")

        # Unified orders endpoint returns both Amirtham and Meridian orders.
        orders_res = self.client.get("/api/cms/orders/")
        self.assertEqual(orders_res.status_code, 200)
        codes = {o["order_code"]: o for o in orders_res.json()["orders"]}
        self.assertIn(amr_receipt["order_code"], codes)
        self.assertIn(mrd_receipt["order_code"], codes)

        amr_id = codes[amr_receipt["order_code"]]["id"]
        mrd_id = codes[mrd_receipt["order_code"]]["id"]

        # Step 1 -> 2 -> 3 -> 4 -> 5 -> Delivered (no payment_mode needed)
        step_actions = [
            ({"action": "ACCEPT", "prep_minutes": 15}, "ACCEPTED"),
            ({"action": "READY"}, "READY"),
            ({"action": "RECEIPT"}, "RECEIPT"),
            ({"action": "DELIVERY"}, "DELIVERY"),
            ({"action": "DELIVER"}, "COLLECTED"),
        ]
        for payload, expected_status in step_actions:
            res = self.client.post(
                f"/api/cms/orders/{amr_id}/action/",
                payload,
                format="json",
            )
            self.assertEqual(res.status_code, 200, res.content)
            self.assertEqual(res.json()["order"]["status"], expected_status)

        # Daily settlement report consolidates settled (AMR) and pending (MRD) orders.
        report = self.client.get("/api/cms/reports/daily-settlement/")
        self.assertEqual(report.status_code, 200)
        summary = report.json()["summary"]
        self.assertEqual(summary["settled_count"], 1)
        self.assertEqual(summary["settled_total"], "105.00")
        self.assertEqual(summary["pending_count"], 1)
        self.assertEqual(summary["pending_total"], "210.00")

        # Complete Meridian order too and re-check settlement
        for payload in (
            {"action": "ACCEPT", "prep_minutes": 20},
            {"action": "READY"},
            {"action": "RECEIPT"},
            {"action": "DELIVERY"},
            {"action": "DELIVER"},
        ):
            r = self.client.post(
                f"/api/cms/orders/{mrd_id}/action/",
                payload,
                format="json",
            )
            self.assertEqual(r.status_code, 200)

        report2 = self.client.get("/api/cms/reports/daily-settlement/")
        self.assertEqual(report2.json()["summary"]["settled_count"], 2)
        self.assertEqual(report2.json()["summary"]["settled_total"], "315.00")

    def test_guest_add_delete_and_admin_delete_food_items(self):
        receipt = self._place_order(
            "amirtham",
            [{"menu_item_id": self.dosa.id, "quantity": 1}],
            Decimal("105.00"),
        )
        token = receipt["tracking_token"]

        # Guest adds Idli Vada (60 + 5% GST = 63 => total 168.00)
        add_res = self.client.post(
            "/api/restaurants/amirtham/orders/items/",
            {
                "tracking_token": token,
                "action": "ADD",
                "menu_item_id": self.idli.id,
                "quantity": 1,
            },
            format="json",
        )
        self.assertEqual(add_res.status_code, 200, add_res.content)
        self.assertEqual(add_res.json()["data"]["total"], "168.00")
        self.assertEqual(len(add_res.json()["data"]["items"]), 2)

        # Guest deletes Masala Dosa -> 63.00 remains
        del_res = self.client.post(
            "/api/restaurants/amirtham/orders/items/",
            {
                "tracking_token": token,
                "action": "DELETE",
                "menu_item_id": self.dosa.id,
            },
            format="json",
        )
        self.assertEqual(del_res.status_code, 200, del_res.content)
        self.assertEqual(del_res.json()["data"]["total"], "63.00")

        # Guest cannot delete the last remaining item
        last_del = self.client.post(
            "/api/restaurants/amirtham/orders/items/",
            {
                "tracking_token": token,
                "action": "DELETE",
                "menu_item_id": self.idli.id,
            },
            format="json",
        )
        self.assertEqual(last_del.status_code, 400)

        # Guest adds Masala Dosa back so order has 2 items
        add_again = self.client.post(
            "/api/restaurants/amirtham/orders/items/",
            {
                "tracking_token": token,
                "action": "ADD",
                "menu_item_id": self.dosa.id,
                "quantity": 1,
            },
            format="json",
        )
        self.assertEqual(add_again.status_code, 200)
        order = Order.objects.get(tracking_token=token)
        idli_row = OrderItem.objects.get(order=order, menu_item=self.idli)

        # Admin deletes Idli Vada from guest order
        tokens = self._login_admin()
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
        admin_del = self.client.delete(
            f"/api/cms/orders/{order.id}/items/{idli_row.id}/"
        )
        self.assertEqual(admin_del.status_code, 200, admin_del.content)
        self.assertEqual(admin_del.json()["order"]["total"], "105.00")
        self.assertEqual(len(admin_del.json()["order"]["items"]), 1)
