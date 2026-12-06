from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.db import transaction
from django.utils import timezone
from datetime import timedelta

from rest_framework import serializers
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.serializers import (
    TokenObtainPairSerializer,
    TokenRefreshSerializer,
)
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.settings import api_settings
from apps.dashboard.permissions import active_restaurant_profiles

from apps.dashboard.models import StaffProfile
from apps.restaurants.models import Restaurant


User = get_user_model()

MAX_SESSION_AGE = timedelta(days=90)


class AmirthamTokenObtainPairSerializer(TokenObtainPairSerializer):

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token["session_started"] = int(timezone.now().timestamp())
        return token

    def validate(self, attrs):
        data = super().validate(attrs)

        if self.user.is_superuser:
            raise AuthenticationFailed(
                "Developer accounts cannot use the client CMS login."
            )

        staff_profile_exists = active_restaurant_profiles(self.user).exists()

        if not staff_profile_exists:
            raise AuthenticationFailed(
                "You do not have active restaurant staff access."
            )

        return data


class AmirthamTokenRefreshSerializer(TokenRefreshSerializer):

    def validate(self, attrs):
        try:
            refresh = RefreshToken(attrs["refresh"])
        except Exception:
            raise AuthenticationFailed("Session expired. Please log in again.")

        session_started = refresh.get("session_started")

        if not session_started:
            raise AuthenticationFailed(
                "Please log in again to continue."
            )

        current_timestamp = int(timezone.now().timestamp())

        if current_timestamp - int(session_started) > int(
            MAX_SESSION_AGE.total_seconds()
        ):
            raise AuthenticationFailed(
                "Your maximum session duration has ended. Please log in again."
            )

        user_id = refresh.get(api_settings.USER_ID_CLAIM)
        if user_id is None:
            raise AuthenticationFailed("Session expired. Please log in again.")

        user = User.objects.filter(
            **{api_settings.USER_ID_FIELD: user_id}
        ).first()
        if not active_restaurant_profiles(user).exists():
            raise AuthenticationFailed("Restaurant access is no longer active.")

        return super().validate(attrs)


class AmirthamStaffCreateSerializer(serializers.Serializer):

    username = serializers.CharField(max_length=150)

    email = serializers.EmailField(
        required=False,
        allow_blank=True,
    )

    password = serializers.CharField(
        write_only=True,
        min_length=8,
        trim_whitespace=False,
    )

    role = serializers.ChoiceField(
        choices=[
            StaffProfile.Role.MANAGER,
            StaffProfile.Role.STAFF,
        ]
    )

    def validate_username(self, value):
        value = value.strip()

        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError(
                "This username is already taken."
            )

        return value

    def validate_password(self, value):
        validate_password(value)
        return value

    @transaction.atomic
    def create(self, validated_data):

        restaurant = Restaurant.objects.filter(
            slug="amirtham",
            is_active=True,
        ).first()

        if not restaurant:
            raise serializers.ValidationError(
                "Active Amirtham restaurant not found."
            )

        user = User.objects.create_user(
            username=validated_data["username"],
            email=validated_data.get("email", ""),
            password=validated_data["password"],
        )

        StaffProfile.objects.create(
            user=user,
            restaurant=restaurant,
            role=validated_data["role"],
            is_active=True,
        )

        return user


class AmirthamStaffUpdateSerializer(serializers.ModelSerializer):

    role = serializers.ChoiceField(
        choices=[
            StaffProfile.Role.MANAGER,
            StaffProfile.Role.STAFF,
        ],
        required=False,
    )

    class Meta:
        model = StaffProfile
        fields = ["role", "is_active"]

    def validate(self, attrs):
        if not attrs:
            raise serializers.ValidationError(
                "At least one field is required."
            )

        return attrs
