"""Wires Vinted search -> eBay sold-comp verification -> profit calc
-> risk classification. This is the only place that decides whether an
item is "Verified", "Uncertain", or "Research manually first" -- see the
docstring on classify() for the exact rule.
"""

from dataclasses import dataclass
from typing import List, Optional

from sourcing_tool.vinted import VintedListing, search_vinted
from sourcing_tool.ebay import EbaySoldSummary, research_ebay_sold
from sourcing_tool.profit import ProfitBreakdown, calculate_profit
from sourcing_tool.config import MIN_SOLD_COUNT, MIN_PROFIT_MARGIN


@dataclass
class SourcingResult:
    listing: VintedListing
    ebay: EbaySoldSummary
    profit: Optional[ProfitBreakdown]
    risk: str          # "Verified" | "Uncertain - few sales" | "Research manually first"
    reasons: List[str]


def classify(listing: VintedListing, ebay: EbaySoldSummary, profit: Optional[ProfitBreakdown]) -> tuple:
    """
    Verified            -> 5+ sold comps in 30d AND profit margin >= 25% AND
                            no unresolved condition/description flags.
    Uncertain - few sales -> fewer than MIN_SOLD_COUNT sold comps, so the
                            "profit" is a guess dressed up as a number.
    Research manually first -> enough sales data, but condition is unclear/
                            flagged, price couldn't be read, or margin is
                            below threshold / negative.
    """
    reasons = []

    if listing.needs_manual_review:
        reasons.extend(listing.flags)

    if ebay.sold_count_30d < MIN_SOLD_COUNT:
        reasons.append(
            f"Only {ebay.sold_count_30d} eBay sold comps in last 30 days "
            f"(minimum {MIN_SOLD_COUNT} required) -- not enough data to trust a price."
        )
        return "Uncertain - few sales", reasons

    if profit is None or listing.price is None:
        reasons.append("Could not read Vinted buy price reliably -- open the listing to check.")
        return "Research manually first", reasons

    if listing.needs_manual_review:
        return "Research manually first", reasons

    if not profit.meets_threshold:
        reasons.append(
            f"Profit margin {profit.profit_margin_on_spend:.0%} is below the "
            f"{MIN_PROFIT_MARGIN:.0%} minimum -- not worth the risk."
        )
        return "Research manually first", reasons

    reasons.append(
        f"{ebay.sold_count_30d} sold comps in 30 days, avg £{ebay.average_price_30d}, "
        f"profit margin {profit.profit_margin_on_spend:.0%}."
    )
    return "Verified", reasons


def run_pipeline(search_terms: List[str], max_items_per_term: int = 10, deep: bool = True) -> List[SourcingResult]:
    results: List[SourcingResult] = []

    for term in search_terms:
        listings = search_vinted(term, max_items=max_items_per_term, deep=deep)

        for listing in listings:
            ebay_query = listing.brand and f"{listing.brand} {term}" or (listing.title or term)
            ebay_summary = research_ebay_sold(ebay_query)

            profit = None
            if listing.price is not None and ebay_summary.average_price_30d is not None:
                profit = calculate_profit(
                    buy_price=listing.price,
                    sell_price=ebay_summary.average_price_30d,
                )

            risk, reasons = classify(listing, ebay_summary, profit)
            results.append(SourcingResult(listing=listing, ebay=ebay_summary, profit=profit, risk=risk, reasons=reasons))

    return results
