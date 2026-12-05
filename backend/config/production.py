import os
from pathlib import Path

from django.core.exceptions import ImproperlyConfigured

from .settings import *


def required_env(name):
    value = os.environ.get(name, "").strip()

    if not value:
        raise ImproperlyConfigured(
            f"Missing required environment variable: {name}"
        )

    return value


def env_list(name):
    return [
        value.strip()
        for value in os.environ.get(name, "").split(",")
        if value.strip()
    ]


# Production mode

DEBUG = False


# Production secret key

SECRET_KEY = required_env(
    "RAMYAS_PRODUCTION_SECRET_KEY"
)

if len(SECRET_KEY) < 50:
    raise ImproperlyConfigured(
        "Production secret key must be at least 50 characters."
    )


# Approved production domains

ALLOWED_HOSTS = env_list(
    "RAMYAS_PRODUCTION_ALLOWED_HOSTS"
)

if not ALLOWED_HOSTS or "*" in ALLOWED_HOSTS:
    raise ImproperlyConfigured(
        "Explicit production allowed hosts are required."
    )


# Production database credentials

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",

        "NAME": required_env(
            "RAMYAS_PRODUCTION_DB_NAME"
        ),

        "USER": required_env(
            "RAMYAS_PRODUCTION_DB_USER"
        ),

        "PASSWORD": required_env(
            "RAMYAS_PRODUCTION_DB_PASSWORD"
        ),

        "HOST": required_env(
            "RAMYAS_PRODUCTION_DB_HOST"
        ),

        "PORT": os.environ.get(
            "RAMYAS_PRODUCTION_DB_PORT",
            "5432",
        ),

        "CONN_MAX_AGE": 60,

        "CONN_HEALTH_CHECKS": True,

        "OPTIONS": {
            "sslmode": os.environ.get(
                "RAMYAS_PRODUCTION_DB_SSLMODE",
                "require",
            ),
        },
    },
}


# CORS and CSRF

CORS_ALLOW_ALL_ORIGINS = False

CORS_ALLOWED_ORIGINS = env_list(
    "RAMYAS_PRODUCTION_CORS_ORIGINS"
)

CORS_ALLOW_CREDENTIALS = False

CSRF_TRUSTED_ORIGINS = env_list(
    "RAMYAS_PRODUCTION_CSRF_ORIGINS"
)


# HTTPS and cookie security

SECURE_SSL_REDIRECT = True

SESSION_COOKIE_SECURE = True
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"

CSRF_COOKIE_SECURE = True
CSRF_COOKIE_SAMESITE = "Lax"

SECURE_CONTENT_TYPE_NOSNIFF = True

SECURE_REFERRER_POLICY = "same-origin"

X_FRAME_OPTIONS = "DENY"


# Enable proxy SSL handling only when explicitly configured
# and the trusted reverse proxy controls this header.

if os.environ.get(
    "RAMYAS_TRUST_PROXY_SSL_HEADER",
    "false",
).lower() == "true":

    SECURE_PROXY_SSL_HEADER = (
        "HTTP_X_FORWARDED_PROTO",
        "https",
    )

else:
    SECURE_PROXY_SSL_HEADER = None


# Enable HSTS after production HTTPS verification.

SECURE_HSTS_SECONDS = int(
    os.environ.get(
        "RAMYAS_PRODUCTION_HSTS_SECONDS",
        "0",
    )
)

SECURE_HSTS_INCLUDE_SUBDOMAINS = False
SECURE_HSTS_PRELOAD = False


# Production static files

STATIC_URL = "/static/"

STATIC_ROOT = BASE_DIR / "staticfiles"


# Persistent production media storage

MEDIA_URL = "/media/"

MEDIA_ROOT = Path(
    required_env(
        "RAMYAS_PRODUCTION_MEDIA_ROOT"
    )
)

if not MEDIA_ROOT.is_absolute():
    raise ImproperlyConfigured(
        "Production media root must be an absolute path."
    )


# Preserve Indian timezone

TIME_ZONE = "Asia/Kolkata"
USE_TZ = True