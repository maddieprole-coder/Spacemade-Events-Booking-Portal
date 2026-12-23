"""Pick an effect from the date. No Home Assistant imports, so easy to test."""

from __future__ import annotations

from datetime import datetime

EFFECTS = [
    "christmas",
    "snow",
    "newyear",
    "fireworks",
    "valentines",
    "spring",
    "summer",
    "autumn",
    "halloween",
    "birthday",
]


def effect_for(now: datetime, southern: bool = False) -> str:
    """Return the effect for a local date and time."""
    day = (now.month, now.day)

    if (day == (12, 31) and now.hour >= 18) or day == (1, 1):
        return "newyear"
    if day == (11, 5):
        return "fireworks"
    if day >= (12, 1) or day <= (1, 5):
        return "christmas"
    if day == (2, 14):
        return "valentines"
    if (10, 24) <= day <= (10, 31):
        return "halloween"

    month = (now.month + 5) % 12 + 1 if southern else now.month
    if month in (12, 1, 2):
        return "snow"
    if month <= 5:
        return "spring"
    if month <= 8:
        return "summer"
    return "autumn"
