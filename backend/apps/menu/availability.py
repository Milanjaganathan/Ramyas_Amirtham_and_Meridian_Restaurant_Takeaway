"""Shared restaurant menu session rules (Indian local time)."""
from zoneinfo import ZoneInfo

from django.utils import timezone


RESTAURANT_TIMEZONE = ZoneInfo("Asia/Kolkata")


def is_session_active(category, now=None):
    if not category.is_active:
        return False

    start = category.available_from
    end = category.available_to
    if start is None and end is None:
        return True
    if start is None or end is None or start == end:
        return False

    current = timezone.localtime(
        now if now is not None else timezone.now(),
        RESTAURANT_TIMEZONE,
    ).time()
    if start < end:
        return start <= current < end
    return current >= start or current < end
