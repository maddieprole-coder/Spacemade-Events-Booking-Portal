"""eBay SOLD listing research.

Only ever reads the "Sold" / "Completed" filtered search -- active listings
are asking prices, not proof anyone will pay that, so they're never used
for the profit calc. Logged-out eBay hides a lot of sold history, so this
requires a saved eBay session (see auth.login_ebay) to be reliable.
"""

import re
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import List, Optional
from urllib.parse import quote_plus

from playwright.sync_api import sync_playwright

from sourcing_tool.config import (
    EBAY_BASE_URL,
    EBAY_STORAGE_STATE,
    EBAY_SOLD_WINDOW_DAYS,
    FAST_MOVING_THRESHOLD,
    MODERATE_MOVING_THRESHOLD,
)

PRICE_RE = re.compile(r"£\s?([0-9]+(?:[.,][0-9]{2})?)")
SOLD_DATE_RE = re.compile(r"Sold\s+(\d{1,2}\s[A-Za-z]{3}\s\d{4})")


@dataclass
class EbaySoldSummary:
    query: str
    search_url: str
    sold_count_30d: int = 0
    average_price_30d: Optional[float] = None
    min_price_30d: Optional[float] = None
    max_price_30d: Optional[float] = None
    velocity: str = "unknown"   # "fast", "moderate", "insufficient data"
    sample_prices: List[float] = field(default_factory=list)
    reliable: bool = False
    notes: List[str] = field(default_factory=list)


def _parse_price(text: str) -> Optional[float]:
    m = PRICE_RE.search(text or "")
    if not m:
        return None
    return float(m.group(1).replace(",", ""))


def _parse_sold_date(text: str) -> Optional[datetime]:
    m = SOLD_DATE_RE.search(text or "")
    if not m:
        return None
    try:
        return datetime.strptime(m.group(1), "%d %b %Y")
    except ValueError:
        return None


def sold_search_url(query: str) -> str:
    q = quote_plus(query)
    return (
        f"{EBAY_BASE_URL}/sch/i.html?_nkw={q}&_sacat=0"
        f"&LH_Sold=1&LH_Complete=1&_sop=13"
    )


def research_ebay_sold(query: str, days: int = EBAY_SOLD_WINDOW_DAYS) -> EbaySoldSummary:
    """Search eBay's SOLD/completed listings for `query` and summarise the
    last `days` days. Never uses active/current listings.
    """
    url = sold_search_url(query)
    summary = EbaySoldSummary(query=query, search_url=url)

    if not EBAY_STORAGE_STATE.exists():
        summary.notes.append(
            "No saved eBay session -- logged-out eBay hides most Sold history. "
            "Log in to eBay: https://www.ebay.co.uk/signin then re-run "
            "`python -m sourcing_tool.cli login ebay`."
        )
        return summary

    cutoff = datetime.utcnow() - timedelta(days=days)

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(storage_state=str(EBAY_STORAGE_STATE))
        page = context.new_page()
        page.goto(url, wait_until="domcontentloaded")
        page.wait_for_timeout(2000)

        items = page.locator(".s-item")
        count = items.count()

        prices_in_window: List[float] = []
        for i in range(count):
            item = items.nth(i)
            try:
                text = item.inner_text()
            except Exception:
                continue

            if "s-item__title" not in item.inner_html() and "Shop on eBay" in text:
                continue  # skip the placeholder first tile eBay injects

            sold_date = _parse_sold_date(text)
            price = _parse_price(text)

            if sold_date is None or price is None:
                continue
            if sold_date >= cutoff:
                prices_in_window.append(price)

        context.close()
        browser.close()

    summary.sold_count_30d = len(prices_in_window)
    summary.sample_prices = prices_in_window

    if prices_in_window:
        summary.average_price_30d = round(sum(prices_in_window) / len(prices_in_window), 2)
        summary.min_price_30d = min(prices_in_window)
        summary.max_price_30d = max(prices_in_window)

    if summary.sold_count_30d >= FAST_MOVING_THRESHOLD:
        summary.velocity = "fast-moving"
    elif summary.sold_count_30d >= MODERATE_MOVING_THRESHOLD:
        summary.velocity = "moderate"
    else:
        summary.velocity = "insufficient data"

    summary.reliable = summary.sold_count_30d >= MODERATE_MOVING_THRESHOLD

    if not summary.reliable:
        summary.notes.append(
            f"Only {summary.sold_count_30d} sold comps in the last {days} days "
            f"(need {MODERATE_MOVING_THRESHOLD}+) -- UNCERTAIN, do not treat as proof of demand/price."
        )

    return summary
