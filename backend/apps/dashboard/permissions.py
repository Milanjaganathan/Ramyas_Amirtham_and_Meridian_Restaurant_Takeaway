from rest_framework.permissions import BasePermission

from apps.dashboard.models import StaffProfile
from apps.restaurants.models import Restaurant


MANAGED_RESTAURANT_SLUGS = ("amirtham", "meridian")
ROLE_PRIORITY = {
    StaffProfile.Role.OWNER: 3,
    StaffProfile.Role.MANAGER: 2,
    StaffProfile.Role.STAFF: 1,
}


def active_restaurant_profiles(user):
    queryset = StaffProfile.objects.filter(
        restaurant__slug__in=MANAGED_RESTAURANT_SLUGS,
        restaurant__is_active=True,
        is_active=True,
        role__in=StaffProfile.Role.values,
    )
    if not user or not user.is_authenticated or not user.is_active or user.is_superuser:
        return queryset.none()
    return queryset.filter(user=user)


def accessible_restaurant_roles(user):
    """Return {slug: role} for all active managed restaurants in the single admin panel."""
    profiles = list(
        active_restaurant_profiles(user).select_related("restaurant")
    )
    if not profiles:
        return {}

    explicit_roles = {
        profile.restaurant.slug: profile.role
        for profile in profiles
    }
    highest_role = max(
        (profile.role for profile in profiles),
        key=lambda role: ROLE_PRIORITY.get(role, 0),
    )

    active_slugs = list(
        Restaurant.objects.filter(
            slug__in=MANAGED_RESTAURANT_SLUGS,
            is_active=True,
        )
        .order_by("slug")
        .values_list("slug", flat=True)
    )
    return {
        slug: explicit_roles.get(slug, highest_role)
        for slug in active_slugs
    }


class IsAnyRestaurantStaff(BasePermission):

    message = "You do not have access to the Ramyas Takeaway Admin Panel."

    def has_permission(self, request, view):
        return bool(accessible_restaurant_roles(request.user))


class IsRestaurantStaff(BasePermission):

    message = "You do not have access to this restaurant CMS."

    def restaurant_slug(self, view):
        return view.kwargs.get("restaurant_slug", "amirtham")

    def has_permission(self, request, view):
        roles = accessible_restaurant_roles(request.user)
        return self.restaurant_slug(view) in roles


class IsRestaurantMenuManager(IsRestaurantStaff):
    message = "Only an authorised owner or manager can manage this restaurant menu."

    def has_permission(self, request, view):
        roles = accessible_restaurant_roles(request.user)
        role = roles.get(self.restaurant_slug(view))
        return role in (StaffProfile.Role.OWNER, StaffProfile.Role.MANAGER)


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
