from rest_framework.permissions import BasePermission

from apps.dashboard.models import StaffProfile


def active_restaurant_profiles(user):
    queryset = StaffProfile.objects.filter(
        restaurant__slug__in=("amirtham", "meridian"),
        restaurant__is_active=True,
        is_active=True,
        role__in=StaffProfile.Role.values,
    )
    if not user or not user.is_authenticated or not user.is_active or user.is_superuser:
        return queryset.none()
    return queryset.filter(user=user)


class IsRestaurantStaff(BasePermission):

    message = "You do not have access to this restaurant CMS."

    def restaurant_slug(self, view):
        return view.kwargs.get("restaurant_slug", "amirtham")

    def has_permission(self, request, view):
        return active_restaurant_profiles(request.user).filter(
            restaurant__slug=self.restaurant_slug(view),
        ).exists()


class IsRestaurantMenuManager(IsRestaurantStaff):
    message = "Only an authorised owner or manager can manage this restaurant menu."

    def has_permission(self, request, view):
        return active_restaurant_profiles(request.user).filter(
            restaurant__slug=self.restaurant_slug(view),
            role__in=(StaffProfile.Role.OWNER, StaffProfile.Role.MANAGER),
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

        return active_restaurant_profiles(user).filter(
            restaurant__slug="amirtham",
            role=StaffProfile.Role.OWNER,
        ).exists()
