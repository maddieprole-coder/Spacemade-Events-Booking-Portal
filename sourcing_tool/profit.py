"""Profit calculation. Deliberately conservative -- see README for the
assumptions baked in here. Nothing in this module guesses a selling price;
it only ever takes one you (or the eBay sold-comp average) provide.
"""

from dataclasses import dataclass
from typing import Optional

from sourcing_tool.config import (
    EBAY_FEE_RATE,
    VINTED_FEE_RATE,
    POSTAGE_SMALL_LIGHT,
    POSTAGE_STANDARD,
    CLEANING_COST_LOW,
    CLEANING_COST_HIGH,
    MIN_PROFIT_MARGIN,
)


@dataclass
class ProfitBreakdown:
    buy_price: float
    sell_price: float
    vinted_fee: float
    ebay_fee: float
    postage: float
    cleaning_cost: float
    total_cost: float
    profit: float
    profit_margin_on_spend: float   # profit / (buy_price + vinted_fee + postage + cleaning)
    meets_threshold: bool


def calculate_profit(
    buy_price: float,
    sell_price: float,
    needs_special_packaging: Optional[bool] = None,
    needs_cleaning: bool = False,
    cleaning_severity: str = "low",  # "low" or "high"
) -> ProfitBreakdown:
    """Compute profit with ALL known costs. `needs_special_packaging` is
    left as None (unknown) unless you've confirmed it -- in that case we
    default to the higher £5 postage estimate, since assuming the cheap
    option and being wrong is how "certain" profit turns into a loss.
    """
    if needs_special_packaging is False:
        postage = POSTAGE_SMALL_LIGHT
    else:
        # None (unknown/unasked) or True -> conservative default
        postage = POSTAGE_STANDARD

    cleaning_cost = 0.0
    if needs_cleaning:
        cleaning_cost = CLEANING_COST_HIGH if cleaning_severity == "high" else CLEANING_COST_LOW

    vinted_fee = round(buy_price * VINTED_FEE_RATE, 2)
    ebay_fee = round(sell_price * EBAY_FEE_RATE, 2)

    spend = buy_price + vinted_fee + postage + cleaning_cost
    total_cost = spend + ebay_fee
    profit = round(sell_price - total_cost, 2)
    margin = round(profit / spend, 4) if spend > 0 else 0.0

    return ProfitBreakdown(
        buy_price=buy_price,
        sell_price=sell_price,
        vinted_fee=vinted_fee,
        ebay_fee=ebay_fee,
        postage=postage,
        cleaning_cost=cleaning_cost,
        total_cost=round(total_cost, 2),
        profit=profit,
        profit_margin_on_spend=margin,
        meets_threshold=margin >= MIN_PROFIT_MARGIN,
    )
