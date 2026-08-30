"""Vinted search + listing scraping.

Vinted is a JS-heavy site and its markup changes without notice, so this
uses a couple of resilient strategies (stable-ish URL patterns + regex on
visible text) rather than brittle CSS class names. Even so: if Vinted
changes their layout, this can silently return fewer/zero results rather
than wrong ones -- it's written to fail closed (return nothing / flag
"couldn't parse") instead of guessing.
"""

import re
from dataclasses import dataclass, field
from typing import List, Optional

from playwright.sync_api import sync_playwright

from sourcing_tool.config import (
    VINTED_BASE_URL,
    VINTED_STORAGE_STATE,
    DAMAGE_FLAG_KEYWORDS,
)

PRICE_RE = re.compile(r"£\s?([0-9]+(?:[.,][0-9]{2})?)")


@dataclass
class VintedListing:
    title: str
    url: str
    price: Optional[float]
    brand: Optional[str] = None
    condition: Optional[str] = None
    description: Optional[str] = None
    search_term: str = ""
    flags: List[str] = field(default_factory=list)

    @property
    def needs_manual_review(self) -> bool:
        return bool(self.flags)


def _parse_price(text: str) -> Optional[float]:
    m = PRICE_RE.search(text or "")
    if not m:
        return None
    return float(m.group(1).replace(",", ""))


def _flag_description(text: str) -> List[str]:
    if not text:
        return ["No description text found -- can't assess condition, check photos manually"]
    lowered = text.lower()
    hits = [kw for kw in DAMAGE_FLAG_KEYWORDS if kw in lowered]
    return [f"description mentions '{kw}'" for kw in hits]


def search_vinted(search_term: str, max_items: int = 20, deep: bool = True) -> List[VintedListing]:
    """Search Vinted for `search_term` and return listings.

    If deep=True, visits each item page to pull the full description and
    flag anything unclear/damaged (slower, but this tool is accuracy-first).
    Requires a prior `login vinted` for full listing visibility.
    """
    if not VINTED_STORAGE_STATE.exists():
        raise RuntimeError(
            "No saved Vinted session found. Run the login step first: "
            "`python -m sourcing_tool.cli login vinted`\n"
            "You'll need to log in to Vinted: https://www.vinted.co.uk/login"
        )

    results: List[VintedListing] = []

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(storage_state=str(VINTED_STORAGE_STATE))
        page = context.new_page()

        search_url = f"{VINTED_BASE_URL}/catalog?search_text={search_term.replace(' ', '+')}&order=newest_first"
        page.goto(search_url, wait_until="domcontentloaded")
        page.wait_for_timeout(2000)

        item_links = page.locator('a[href*="/items/"]')
        count = min(item_links.count(), max_items)

        seen_urls = set()
        raw_items = []
        for i in range(count):
            link = item_links.nth(i)
            href = link.get_attribute("href") or ""
            if not href.startswith("http"):
                href = VINTED_BASE_URL + href
            href = href.split("?")[0]
            if href in seen_urls:
                continue
            seen_urls.add(href)
            try:
                card_text = link.inner_text()
            except Exception:
                card_text = ""
            raw_items.append((href, card_text))

        for href, card_text in raw_items:
            price = _parse_price(card_text)
            title = card_text.split("\n")[0].strip() if card_text else "(title unavailable -- log in to view)"

            listing = VintedListing(title=title, url=href, price=price, search_term=search_term)

            if deep:
                try:
                    detail = context.new_page()
                    detail.goto(href, wait_until="domcontentloaded", timeout=15000)
                    detail.wait_for_timeout(1500)
                    body_text = detail.inner_text("body")
                    listing.description = body_text
                    listing.flags.extend(_flag_description(body_text))
                    if listing.price is None:
                        listing.price = _parse_price(body_text)
                    detail.close()
                except Exception:
                    listing.flags.append("Could not open full listing to verify description -- review manually")
            else:
                listing.flags.append("Description not checked (fast mode) -- log in and open the listing before buying")

            if listing.price is None:
                listing.flags.append("Could not read price reliably -- verify on the listing page")

            results.append(listing)

        context.close()
        browser.close()

    return results
