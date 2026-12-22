"""Seasonal FX: crisp animated effects over every dashboard."""

from __future__ import annotations

from pathlib import Path

from homeassistant.components.frontend import add_extra_js_url, remove_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant
from homeassistant.loader import async_get_integration

from .const import DOMAIN, SCRIPT_URL

PLATFORMS = [Platform.NUMBER, Platform.SELECT]


async def _script_url(hass: HomeAssistant) -> str:
    # The version busts the browser cache after an update.
    integration = await async_get_integration(hass, DOMAIN)
    return f"{SCRIPT_URL}?v={integration.version}"


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Serve the script, load it in the frontend and create the entities."""
    # A static path cannot be removed, so register it once per run.
    if DOMAIN not in hass.data:
        path = Path(__file__).parent / "frontend" / "seasonal-fx.js"
        await hass.http.async_register_static_paths(
            [StaticPathConfig(SCRIPT_URL, str(path), True)]
        )
        hass.data[DOMAIN] = True

    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    add_extra_js_url(hass, await _script_url(hass))
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Unload the entities and stop loading the script."""
    if not await hass.config_entries.async_unload_platforms(entry, PLATFORMS):
        return False
    remove_extra_js_url(hass, await _script_url(hass))
    return True
