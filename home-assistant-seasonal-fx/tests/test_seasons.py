from datetime import datetime

import pytest

from custom_components.seasonal_fx.seasons import effect_for


@pytest.mark.parametrize(
    ("when", "southern", "effect"),
    [
        ("2026-12-22T12:00", False, "christmas"),
        ("2026-12-31T17:59", False, "christmas"),
        ("2026-12-31T18:00", False, "newyear"),
        ("2027-01-01T23:59", False, "newyear"),
        ("2027-01-02T00:00", False, "christmas"),
        ("2027-01-05T09:00", False, "christmas"),
        ("2027-01-06T09:00", False, "snow"),
        ("2027-02-14T09:00", False, "valentines"),
        ("2027-04-01T09:00", False, "spring"),
        ("2027-07-01T09:00", False, "summer"),
        ("2027-07-01T09:00", True, "snow"),
        ("2027-10-23T09:00", False, "autumn"),
        ("2027-10-31T23:00", False, "halloween"),
        ("2027-11-05T19:00", False, "fireworks"),
        ("2027-11-30T19:00", False, "autumn"),
        ("2027-02-20T09:00", True, "summer"),
    ],
)
def test_effect_for(when, southern, effect):
    assert effect_for(datetime.fromisoformat(when), southern) == effect
