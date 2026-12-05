
from django.http import JsonResponse


def health_check(request):
    return JsonResponse({
        "status": "success",
        "message": "Ramya's Takeaway API is running"
    })
