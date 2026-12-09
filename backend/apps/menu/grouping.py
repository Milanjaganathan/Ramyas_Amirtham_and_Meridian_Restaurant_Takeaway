"""Restaurant-scoped navigation configuration. Existing category rows are untouched."""
from django.db import transaction
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.menu.models import MenuCategory, MenuGroupConfiguration
from apps.restaurants.models import Restaurant
from apps.menu.views import RestaurantAdminPermissionMixin


class GroupSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100, trim_whitespace=True)
    enabled = serializers.BooleanField()
    category_ids = serializers.ListField(child=serializers.IntegerField(min_value=1), max_length=500, allow_empty=True)


class GroupConfigurationSerializer(serializers.Serializer):
    revision = serializers.IntegerField(min_value=0)
    groups = GroupSerializer(many=True, max_length=50)

    def validate_groups(self, groups):
        valid = set(MenuCategory.objects.filter(restaurant=self.context["restaurant"]).values_list("pk", flat=True))
        names, seen = set(), set()
        for group in groups:
            name = group["name"].casefold()
            if name in names:
                raise serializers.ValidationError("Group names must be unique.")
            names.add(name)
            for cid in group["category_ids"]:
                if cid not in valid:
                    raise serializers.ValidationError("Category does not belong to this restaurant or no longer exists.")
                if cid in seen:
                    raise serializers.ValidationError("A category can be assigned only once.")
                seen.add(cid)
        return groups


def group_configuration(restaurant, valid_ids=None, public=False):
    obj = MenuGroupConfiguration.objects.filter(restaurant=restaurant).first()
    if obj is None:
        return {"revision": 0, "groups": []}
    if valid_ids is None:
        valid_ids = set(MenuCategory.objects.filter(restaurant=restaurant).values_list("pk", flat=True))
    groups = []
    for group in obj.groups:
        if public and not group["enabled"]:
            continue
        ids = [cid for cid in group["category_ids"] if cid in valid_ids]
        if public and not ids:
            continue
        groups.append({**group, "category_ids": ids})
    return {"revision": obj.revision, "groups": groups}


class MenuGroupConfigurationView(RestaurantAdminPermissionMixin, APIView):
    def get(self, request, restaurant_slug):
        return Response(group_configuration(self.get_restaurant()))

    @transaction.atomic
    def put(self, request, restaurant_slug):
        restaurant = Restaurant.objects.select_for_update().get(pk=self.get_restaurant().pk)
        serializer = GroupConfigurationSerializer(data=request.data, context={"restaurant": restaurant})
        serializer.is_valid(raise_exception=True)
        obj, _ = MenuGroupConfiguration.objects.get_or_create(restaurant=restaurant)
        if obj.revision != serializer.validated_data["revision"]:
            return Response({"detail": "Group configuration changed. Reload before saving."}, status=409)
        obj.groups = serializer.validated_data["groups"]
        obj.revision += 1
        obj.save(update_fields=["groups", "revision"])
        return Response(group_configuration(restaurant))
