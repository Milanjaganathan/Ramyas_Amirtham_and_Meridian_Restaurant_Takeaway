
from rest_framework.permissions import BasePermission

from apps.dashboard.models import StaffProfile


class IsRestaurantStaff(BasePermission):

    message = "You do not have access to this restaurant CMS."

    def restaurant_slug(self, view):
        return view.kwargs.get("restaurant_slug", "amirtham")

    def has_permission(self, request, view):
        user = request.user

        if not user or not user.is_authenticated:
            return False

        if user.is_superuser or not user.is_active:
            return False

        return StaffProfile.objects.filter(
            user=user,
            restaurant__slug=self.restaurant_slug(view),
            restaurant__is_active=True,
            is_active=True,
        ).exists()


class IsAmirthamStaff(IsRestaurantStaff):
    message = "You do not have access to the Amirtham CMS."

    def restaurant_slug(self, view):
        return "amirtham"


class IsAmirthamOwner(BasePermission):

    message = "Only the Amirtham Owner can manage staff."

    def has_permission(self, request, view):
        user = request.user

        if not user or not user.is_authenticated:
            return False

        if user.is_superuser:
            return False

        return StaffProfile.objects.filter(
            user=user,
            restaurant__slug="amirtham",
            restaurant__is_active=True,
            is_active=True,
            role=StaffProfile.Role.OWNER,
        ).exists()
