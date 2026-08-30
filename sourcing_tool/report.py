"""Turns pipeline results into a markdown report with every caveat the
spec asked for baked in -- login reminders, manual verification notes,
search terms used, and risk flags on every single row.
"""

from datetime import datetime
from typing import List

from sourcing_tool.pipeline import SourcingResult


HEADER = """# eBay Sourcing Report
Generated: {timestamp}

## Before you trust anything below

- **Log in to Vinted** (https://vinted.co.uk/login) to see full listings, contact sellers,
  and confirm condition/description -- some data here may be limited without it.
- **Log in to eBay** (https://ebay.co.uk/login) to see full Sold listing history -- it is
  NOT reliably visible to logged-out users, so numbers below assume you ran the login step.
- Every "profit" figure is an estimate built from the **average of recent eBay sold prices**,
  not a guaranteed selling price. eBay sold averages can be skewed by condition differences
  between comps and your actual item.
- **YOU must manually verify every item on eBay's actual Sold listings** before buying --
  click the eBay search link below each item and check the comps yourself.
- Assumptions baked into every profit calc: eBay fee 12.8%, Vinted fee 5% of buy price,
  Royal Mail postage £3 (small/light) or £5 (default, unconfirmed size/fragility),
  cleaning £1-2 only if flagged. If an item needs special packaging, its real postage
  cost may be higher than assumed here -- check before buying.
"""

RISK_ORDER = {"Verified": 0, "Uncertain - few sales": 1, "Research manually first": 2}


def _format_result(r: SourcingResult, index: int) -> str:
    listing = r.listing
    ebay = r.ebay
    profit = r.profit

    lines = [f"### {index}. {listing.title}  —  `{r.risk}`", ""]
    lines.append(f"- **Vinted price:** {'£%.2f' % listing.price if listing.price is not None else 'unknown -- check listing'}")
    lines.append(f"- **Vinted URL (log in to view full listing):** {listing.url}")
    lines.append(f"- **Search term used:** `{listing.search_term}`")

    if ebay.average_price_30d is not None:
        lines.append(
            f"- **eBay sold avg (last 30 days):** £{ebay.average_price_30d} "
            f"(range £{ebay.min_price_30d}–£{ebay.max_price_30d})"
        )
    else:
        lines.append("- **eBay sold avg (last 30 days):** not enough data")
    lines.append(f"- **eBay sold comps in last 30 days:** {ebay.sold_count_30d} ({ebay.velocity})")
    lines.append(f"- **eBay Sold search (log in, verify yourself):** {ebay.search_url}")

    if profit is not None:
        lines.append(
            f"- **Estimated profit:** £{profit.profit} "
            f"(margin {profit.profit_margin_on_spend:.0%} on spend of £{profit.buy_price + profit.vinted_fee + profit.postage + profit.cleaning_cost:.2f})"
        )
        lines.append(
            f"  - Costs: eBay fee £{profit.ebay_fee}, Vinted fee £{profit.vinted_fee}, "
            f"postage £{profit.postage}, cleaning £{profit.cleaning_cost}"
        )
    else:
        lines.append("- **Estimated profit:** not calculated -- insufficient price data")

    if r.reasons:
        lines.append("- **Notes / flags:**")
        for reason in r.reasons:
            lines.append(f"  - {reason}")

    if ebay.notes:
        for n in ebay.notes:
            lines.append(f"  - {n}")

    lines.append(
        "- **USER MUST verify this on eBay sold listings yourself before buying** -- "
        "click the eBay search link above, log in, and confirm the comps match "
        "brand/model/condition."
    )
    lines.append("")
    return "\n".join(lines)


def build_report(results: List[SourcingResult]) -> str:
    ordered = sorted(results, key=lambda r: RISK_ORDER.get(r.risk, 99))

    out = [HEADER.format(timestamp=datetime.now().strftime("%Y-%m-%d %H:%M"))]

    verified = [r for r in ordered if r.risk == "Verified"]
    uncertain = [r for r in ordered if r.risk == "Uncertain - few sales"]
    manual = [r for r in ordered if r.risk == "Research manually first"]

    out.append(f"\n## Summary: {len(verified)} verified, {len(uncertain)} uncertain, {len(manual)} need manual research\n")

    if verified:
        out.append("\n## ✅ Verified (5+ sold comps, 25%+ certain profit)\n")
        for i, r in enumerate(verified, 1):
            out.append(_format_result(r, i))

    if manual:
        out.append("\n## ⚠️ Research manually first (data exists but flagged)\n")
        for i, r in enumerate(manual, 1):
            out.append(_format_result(r, i))

    if uncertain:
        out.append("\n## ❓ Uncertain — too few eBay sales to trust (shown for reference only, not recommended)\n")
        for i, r in enumerate(uncertain, 1):
            out.append(_format_result(r, i))

    return "\n".join(out)
