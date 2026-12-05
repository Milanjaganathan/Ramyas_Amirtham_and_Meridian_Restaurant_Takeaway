
from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import path, include


urlpatterns = [
    path("admin/", admin.site.urls),

    path("api/", include("apps.core.urls")),

    path("api/cms/", include("apps.dashboard.urls")),

    path("api/menu/", include("apps.menu.urls")),
    path("api/", include("apps.orders.urls")),
]


if settings.DEBUG:
    urlpatterns += static(
        settings.MEDIA_URL,
        document_root=settings.MEDIA_ROOT
    )
