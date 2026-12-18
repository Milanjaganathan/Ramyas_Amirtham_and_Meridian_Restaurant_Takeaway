from ipaddress import ip_address

from rest_framework import status
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from apps.dashboard.models import StaffProfile
from apps.dashboard.permissions import (
    accessible_restaurant_roles,
    active_restaurant_profiles,
    IsAmirthamOwner,
)
from apps.restaurants.models import Restaurant
from apps.dashboard.serializers import (
    AmirthamTokenObtainPairSerializer,
    AmirthamTokenRefreshSerializer,
    AmirthamStaffCreateSerializer,
    AmirthamStaffUpdateSerializer,
)


class CmsClientThrottle(SimpleRateThrottle):
    """Only trust the final forwarded hop from the verified local reverse proxy.

    Deployment must verify the backend is loopback-only and Nginx appends or
    overwrites X-Forwarded-For. Direct non-loopback clients cannot spoof keys.
    DRF cache throttles are best-effort, not a hard distributed limit.
    """
    def get_cache_key(self, request, view):
        peer = request.META.get("REMOTE_ADDR", "")
        try:
            address = ip_address(peer)
        except ValueError:
            return self.cache_format % {"scope": self.scope, "ident": "unknown"}
        if address.is_loopback:
            forwarded = request.META.get("HTTP_X_FORWARDED_FOR", "").split(",")[-1].strip()
            if forwarded:
                try:
                    address = ip_address(forwarded)
                except ValueError:
                    pass
        return self.cache_format % {"scope": self.scope, "ident": str(address)}


class CmsLoginThrottle(CmsClientThrottle):
    scope = "ramyas_cms_login"
    rate = "5/min"


class CmsRefreshThrottle(CmsClientThrottle):
    scope = "ramyas_cms_refresh"
    rate = "60/min"


class AmirthamLoginView(TokenObtainPairView):
    serializer_class = AmirthamTokenObtainPairSerializer
    permission_classes = [AllowAny]
    throttle_classes = [CmsLoginThrottle]


class AmirthamTokenRefreshView(TokenRefreshView):
    serializer_class = AmirthamTokenRefreshSerializer
    permission_classes = [AllowAny]
    throttle_classes = [CmsRefreshThrottle]


class AmirthamMeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        role_map = accessible_restaurant_roles(request.user)

        if not role_map:
            return Response(
                {"detail": "No active restaurant access."},
                status=status.HTTP_403_FORBIDDEN,
            )

        restaurant_objects = {
            r.slug: r
            for r in Restaurant.objects.filter(
                slug__in=list(role_map.keys()),
                is_active=True,
            ).order_by("slug")
        }

        restaurants = [
            {
                "slug": slug,
                "name": restaurant_objects[slug].name,
                "role": role,
                "permissions": self.get_role_permissions(role),
            }
            for slug, role in role_map.items()
            if slug in restaurant_objects
        ]
        if not restaurants:
            return Response(
                {"detail": "No active restaurant access."},
                status=status.HTTP_403_FORBIDDEN,
            )

        default = restaurants[0]
        response = Response({
            "username": request.user.username,
            "email": request.user.email,
            "restaurant": default["name"],
            "role": default["role"],
            "permissions": default["permissions"],
            "restaurants": restaurants,
        })
        response["Cache-Control"] = "no-store"
        return response

    def get_role_permissions(self, role):
        role_permissions = {
            "OWNER": [
                "view_dashboard",
                "manage_menu",
                "manage_orders",
                "manage_content",
                "manage_offers",
                "view_reports",
                "manage_staff",
            ],
            "MANAGER": [
                "view_dashboard",
                "manage_menu",
                "manage_orders",
                "manage_content",
                "manage_offers",
                "view_reports",
            ],
            "STAFF": [
                "view_dashboard",
                "manage_orders",
                "view_reports",
            ],
        }

        return role_permissions.get(role, [])


class AmirthamStaffListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsAmirthamOwner]

    def get(self, request):
        profiles = StaffProfile.objects.filter(
            restaurant__slug="amirtham",
            restaurant__is_active=True,
        ).select_related(
            "user",
            "restaurant",
        ).order_by(
            "role",
            "user__username",
        )

        staff_list = []

        for profile in profiles:
            staff_list.append({
                "id": profile.id,
                "username": profile.user.username,
                "email": profile.user.email,
                "role": profile.role,
                "is_active": profile.is_active,
                "created_at": profile.created_at,
            })

        return Response({
            "count": len(staff_list),
            "results": staff_list,
        })

    def post(self, request):
        serializer = AmirthamStaffCreateSerializer(
            data=request.data
        )

        serializer.is_valid(raise_exception=True)
        user = serializer.save()

        profile = StaffProfile.objects.get(
            user=user,
            restaurant__slug="amirtham",
        )

        return Response(
            {
                "message": "Staff account created successfully.",
                "staff": {
                    "id": profile.id,
                    "username": user.username,
                    "email": user.email,
                    "role": profile.role,
                    "is_active": profile.is_active,
                },
            },
            status=status.HTTP_201_CREATED,
        )


class AmirthamStaffDetailView(APIView):
    permission_classes = [IsAuthenticated, IsAmirthamOwner]

    def get_staff_profile(self, profile_id):
        return StaffProfile.objects.filter(
            id=profile_id,
            restaurant__slug="amirtham",
            restaurant__is_active=True,
            role__in=[
                StaffProfile.Role.MANAGER,
                StaffProfile.Role.STAFF,
            ],
        ).select_related(
            "user",
            "restaurant",
        ).first()

    def patch(self, request, profile_id):
        profile = self.get_staff_profile(profile_id)

        if not profile:
            return Response(
                {"error": "Staff account not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        serializer = AmirthamStaffUpdateSerializer(
            profile,
            data=request.data,
            partial=True,
        )

        serializer.is_valid(raise_exception=True)
        serializer.save()

        return Response({
            "message": "Staff account updated successfully.",
            "staff": {
                "id": profile.id,
                "username": profile.user.username,
                "email": profile.user.email,
                "role": profile.role,
                "is_active": profile.is_active,
            },
        })
