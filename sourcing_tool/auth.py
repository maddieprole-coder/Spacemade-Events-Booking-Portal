"""Manual-login helpers.

We never touch your password. This opens a real, visible browser window
to the site's own login page, you log in by hand (including any 2FA/
CAPTCHA), then we save the resulting session cookies to disk so later
runs don't need you to log in again. Session files stay local and are
gitignored -- never commit them.
"""

from playwright.sync_api import sync_playwright

from sourcing_tool.config import (
    STORAGE_DIR,
    VINTED_LOGIN_URL,
    VINTED_STORAGE_STATE,
    EBAY_LOGIN_URL,
    EBAY_STORAGE_STATE,
)


def _interactive_login(login_url: str, storage_state_path, site_name: str, logged_in_hint: str) -> None:
    STORAGE_DIR.mkdir(parents=True, exist_ok=True)

    print(f"\nOpening a browser window for {site_name} login: {login_url}")
    print("Log in normally (email/password, 2FA, CAPTCHA -- whatever it asks).")
    print(f"Once you can see {logged_in_hint}, come back to this terminal and press Enter.")

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=False)
        context = browser.new_context()
        page = context.new_page()
        page.goto(login_url)

        input("\nPress Enter here once you're logged in... ")

        context.storage_state(path=str(storage_state_path))
        browser.close()

    print(f"Saved {site_name} session to {storage_state_path}. You shouldn't need to log in again "
          f"until the session expires -- if searches start returning logged-out results, "
          f"re-run this login step.")


def login_vinted() -> None:
    _interactive_login(
        VINTED_LOGIN_URL,
        VINTED_STORAGE_STATE,
        "Vinted",
        "your Vinted feed/profile (i.e. you're logged in)",
    )


def login_ebay() -> None:
    _interactive_login(
        EBAY_LOGIN_URL,
        EBAY_STORAGE_STATE,
        "eBay",
        "your eBay account name in the top nav (i.e. you're logged in)",
    )


def has_vinted_session() -> bool:
    return VINTED_STORAGE_STATE.exists()


def has_ebay_session() -> bool:
    return EBAY_STORAGE_STATE.exists()
