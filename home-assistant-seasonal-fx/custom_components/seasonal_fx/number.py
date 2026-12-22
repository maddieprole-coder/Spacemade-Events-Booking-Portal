"""Intensity control."""

from __future__ import annotations

from homeassistant.components.number import NumberMode, RestoreNumber
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import PERCENTAGE
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Add the intensity slider."""
    async_add_entities([IntensityNumber(entry)])


class IntensityNumber(RestoreNumber):
    """How much is on screen."""

    _attr_has_entity_name = True
    _attr_translation_key = "intensity"
    _attr_icon = "mdi:tune-variant"
    _attr_should_poll = False
    _attr_mode = NumberMode.SLIDER
    _attr_native_min_value = 20
    _attr_native_max_value = 200
    _attr_native_step = 10
    _attr_native_unit_of_measurement = PERCENTAGE
    _attr_native_value = 100
    _attr_extra_state_attributes = {"seasonal_fx": "intensity"}

    def __init__(self, entry: ConfigEntry) -> None:
        """Set the unique ID."""
        self._attr_unique_id = f"{entry.entry_id}_intensity"

    async def async_added_to_hass(self) -> None:
        """Restore the last value."""
        await super().async_added_to_hass()
        last = await self.async_get_last_number_data()
        if last and last.native_value is not None:
            self._attr_native_value = last.native_value

    async def async_set_native_value(self, value: float) -> None:
        """Change the intensity."""
        self._attr_native_value = value
        self.async_write_ha_state()
