from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient


class SeedDemoCommandTests(TestCase):
    def test_seed_demo_creates_public_menus_and_admin_login(self):
        call_command("seed_demo")
        client = APIClient()

        amr = client.get("/api/menu/public/amirtham/")
        self.assertEqual(amr.status_code, 200)
        self.assertEqual(amr.json()["restaurant"]["slug"], "amirtham")
        self.assertTrue(len(amr.json()["categories"]) > 0)

        mrd = client.get("/api/menu/public/meridian/")
        self.assertEqual(mrd.status_code, 200)
        self.assertEqual(mrd.json()["restaurant"]["slug"], "meridian")
        self.assertTrue(len(mrd.json()["categories"]) > 0)

        login = client.post(
            "/api/cms/login/",
            {"username": "admin", "password": "Admin@12345"},
            format="json",
        )
        self.assertEqual(login.status_code, 200)
