"""Presentation-only variants. Existing menu item IDs remain authoritative."""
from django.db import transaction
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.menu.models import MenuItem, MenuVariantConfiguration
from apps.restaurants.models import Restaurant
from apps.menu.views import RestaurantAdminPermissionMixin


class VariantGroupSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100, trim_whitespace=True)
    enabled = serializers.BooleanField()
    item_ids = serializers.ListField(child=serializers.IntegerField(min_value=1, max_value=9223372036854775807), min_length=2, max_length=30)


class VariantConfigurationSerializer(serializers.Serializer):
    revision = serializers.IntegerField(min_value=0, max_value=2147483646)
    groups = VariantGroupSerializer(many=True, max_length=100)

    def validate_groups(self, groups):
        items = dict(MenuItem.objects.filter(restaurant=self.context["restaurant"], category__restaurant=self.context["restaurant"]).values_list("pk", "category_id"))
        seen, names = set(), set()
        for group in groups:
            ids = group["item_ids"]
            if any(i not in items for i in ids) or len({items[i] for i in ids}) != 1:
                raise serializers.ValidationError("All variants must belong to the same category and restaurant.")
            if len(set(ids)) != len(ids) or seen.intersection(ids):
                raise serializers.ValidationError("A food item can belong to only one variant group.")
            key = (items[ids[0]], group["name"].casefold())
            if key in names:
                raise serializers.ValidationError("Variant group names must be unique within a category.")
            seen.update(ids)
            names.add(key)
        return groups


def variant_configuration(restaurant, public_categories=None):
    obj = MenuVariantConfiguration.objects.filter(restaurant=restaurant).first()
    if obj is None:
        return {"revision": 0, "groups": []}
    if public_categories is None:
        # Return stale assignments to admin, so they can be explicitly repaired.
        return {"revision": obj.revision, "groups": obj.groups}
    category_for = {item["id"]: cat["id"] for cat in public_categories for item in cat["items"]}
    groups, seen = [], set()
    for group in obj.groups:
        if not group["enabled"]:
            continue
        ids = [i for i in group["item_ids"] if i in category_for and i not in seen]
        # A moved/deleted/inactive item must never disappear because of stale grouping.
        if len(ids) < 2 or len({category_for[i] for i in ids}) != 1:
            continue
        groups.append({**group, "item_ids": ids})
        seen.update(ids)
    return {"revision": obj.revision, "groups": groups}


class MenuVariantConfigurationView(RestaurantAdminPermissionMixin, APIView):
    def get(self, request, restaurant_slug):
        return Response(variant_configuration(self.get_restaurant()))

    @transaction.atomic
    def put(self, request, restaurant_slug):
        restaurant = Restaurant.objects.select_for_update().get(pk=self.get_restaurant().pk)
        serializer = VariantConfigurationSerializer(data=request.data, context={"restaurant": restaurant})
        serializer.is_valid(raise_exception=True)
        obj, _ = MenuVariantConfiguration.objects.get_or_create(restaurant=restaurant)
        if obj.revision != serializer.validated_data["revision"]:
            return Response({"detail": "Variant configuration changed. Reload before saving."}, status=409)
        obj.groups = serializer.validated_data["groups"]
        obj.revision += 1
        obj.save(update_fields=["groups", "revision"])
        return Response(variant_configuration(restaurant))
