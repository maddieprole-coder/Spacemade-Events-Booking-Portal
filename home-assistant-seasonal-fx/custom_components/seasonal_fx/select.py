"""Effect selector."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from homeassistant.components.select import SelectEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback
from homeassistant.helpers.event import async_track_time_change
from homeassistant.helpers.restore_state import RestoreEntity
from homeassistant.util import dt as dt_util

from .seasons import EFFECTS, effect_for


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Add the selector."""
    async_add_entities([EffectSelect(entry)])


class EffectSelect(SelectEntity, RestoreEntity):
    """Auto, off, or one fixed effect."""

    _attr_has_entity_name = True
    _attr_translation_key = "effect"
    _attr_icon = "mdi:creation"
    _attr_should_poll = False
    _attr_options = ["auto", "off", *EFFECTS]
    _attr_current_option = "auto"

    def __init__(self, entry: ConfigEntry) -> None:
        """Set the unique ID."""
        self._attr_unique_id = f"{entry.entry_id}_effect"

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        """Tell the frontend script what to draw, whatever the entity ID is."""
        effect = self.current_option
        if effect == "auto":
            effect = effect_for(dt_util.now(), self.hass.config.latitude < 0)
        return {"seasonal_fx": "effect", "active_effect": effect}

    async def async_added_to_hass(self) -> None:
        """Restore the choice and re-check the calendar every hour."""
        await super().async_added_to_hass()
        last = await self.async_get_last_state()
        if last and last.state in self.options:
            self._attr_current_option = last.state
        self.async_on_remove(
            async_track_time_change(self.hass, self._hourly, minute=0, second=0)
        )

    @callback
    def _hourly(self, _now: datetime) -> None:
        self.async_write_ha_state()

    async def async_select_option(self, option: str) -> None:
        """Change the effect."""
        self._attr_current_option = option
        self.async_write_ha_state()
