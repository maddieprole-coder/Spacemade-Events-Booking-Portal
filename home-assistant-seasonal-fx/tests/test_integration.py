"""Set the integration up in a real Home Assistant test instance."""

import pytest
from homeassistant.components.frontend import DATA_EXTRA_MODULE_URL
from homeassistant.core import State
from homeassistant.setup import async_setup_component
from pytest_homeassistant_custom_component.common import (
    MockConfigEntry,
    mock_restore_cache,
)

DOMAIN = "seasonal_fx"


@pytest.fixture(autouse=True)
def _enable(enable_custom_integrations):
    pass


async def test_flow_entities_script_and_unload(hass, hass_client_no_auth):
    assert await async_setup_component(hass, "http", {})
    flow = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    done = await hass.config_entries.flow.async_configure(flow["flow_id"], {})
    await hass.async_block_till_done()
    assert done["type"] == "create_entry"

    select = next(iter(hass.states.async_all("select")))
    number = next(iter(hass.states.async_all("number")))
    assert select.state == "auto"
    assert select.attributes["seasonal_fx"] == "effect"
    assert number.attributes["seasonal_fx"] == "intensity"

    await hass.services.async_call(
        "select", "select_option",
        {"entity_id": select.entity_id, "option": "halloween"}, blocking=True,
    )
    assert hass.states.get(select.entity_id).attributes["active_effect"] == "halloween"

    urls = [u for u in hass.data[DATA_EXTRA_MODULE_URL].urls if DOMAIN in u]
    assert len(urls) == 1
    client = await hass_client_no_auth()
    reply = await client.get(urls[0])
    assert reply.status == 200
    assert "seasonalFx" in await reply.text()

    entry = done["result"]
    assert await hass.config_entries.async_reload(entry.entry_id)
    assert await hass.config_entries.async_unload(entry.entry_id)
    assert not [u for u in hass.data[DATA_EXTRA_MODULE_URL].urls if DOMAIN in u]


async def test_choice_survives_restart(hass):
    entry = MockConfigEntry(domain=DOMAIN, entry_id="abc")
    entry.add_to_hass(hass)
    mock_restore_cache(hass, [State("select.seasonal_effect", "autumn")])
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert hass.states.get("select.seasonal_effect").state == "autumn"
