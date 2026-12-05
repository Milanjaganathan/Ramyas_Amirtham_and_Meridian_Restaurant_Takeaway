
from django.shortcuts import get_object_or_404

from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .models import Restaurant
from .serializers import RestaurantSerializer


@api_view(["GET"])
@permission_classes([AllowAny])
def restaurant_detail(request, slug):
    restaurant = get_object_or_404(
        Restaurant,
        slug=slug,
        is_active=True,
    )

    serializer = RestaurantSerializer(
        restaurant,
        context={"request": request},
    )

    return Response({
        "status": "success",
        "data": serializer.data,
    })
