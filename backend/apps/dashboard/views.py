
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from apps.dashboard.models import StaffProfile
from apps.dashboard.permissions import (
    IsAmirthamStaff,
    IsAmirthamOwner,
)
from apps.dashboard.serializers import (
    AmirthamTokenObtainPairSerializer,
    AmirthamTokenRefreshSerializer,
    AmirthamStaffCreateSerializer,
    AmirthamStaffUpdateSerializer,
)


class AmirthamLoginView(TokenObtainPairView):
    serializer_class = AmirthamTokenObtainPairSerializer
    permission_classes = [AllowAny]


class AmirthamTokenRefreshView(TokenRefreshView):
    serializer_class = AmirthamTokenRefreshSerializer
    permission_classes = [AllowAny]


class AmirthamMeView(APIView):
    permission_classes = [IsAuthenticated, IsAmirthamStaff]

    def get(self, request):
        profile = StaffProfile.objects.select_related(
            "restaurant"
        ).get(
            user=request.user,
            restaurant__slug="amirtham",
            restaurant__is_active=True,
            is_active=True,
        )

        return Response({
            "username": request.user.username,
            "email": request.user.email,
            "restaurant": profile.restaurant.name,
            "role": profile.role,
            "permissions": self.get_role_permissions(profile.role),
        })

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
                "record_payment",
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
