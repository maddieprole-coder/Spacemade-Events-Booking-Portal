import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sourcing_tool.profit import calculate_profit
from sourcing_tool.pipeline import classify
from sourcing_tool.vinted import VintedListing
from sourcing_tool.ebay import EbaySoldSummary


def test_profit_basic_math():
    p = calculate_profit(buy_price=10.0, sell_price=30.0, needs_special_packaging=False)
    assert p.vinted_fee == 0.5
    assert p.ebay_fee == 3.84
    assert p.postage == 3.0
    assert p.cleaning_cost == 0.0
    spend = 10.0 + 0.5 + 3.0 + 0.0
    assert abs(p.total_cost - (spend + 3.84)) < 1e-6
    assert p.profit == round(30.0 - (spend + 3.84), 2)


def test_profit_defaults_to_conservative_postage_when_unknown():
    p = calculate_profit(buy_price=10.0, sell_price=30.0)  # packaging unknown
    assert p.postage == 5.0


def test_profit_meets_threshold_flag():
    cheap = calculate_profit(buy_price=5.0, sell_price=40.0, needs_special_packaging=False)
    assert cheap.meets_threshold is True

    thin = calculate_profit(buy_price=20.0, sell_price=25.0, needs_special_packaging=False)
    assert thin.meets_threshold is False


def test_classify_uncertain_when_too_few_sales():
    listing = VintedListing(title="Jellycat Bunny", url="http://x", price=8.0, search_term="jellycat")
    ebay = EbaySoldSummary(query="jellycat bunny", search_url="http://y", sold_count_30d=2)
    risk, reasons = classify(listing, ebay, None)
    assert risk == "Uncertain - few sales"
    assert any("Only 2" in r for r in reasons)


def test_classify_verified_when_clean_and_profitable():
    listing = VintedListing(title="Jellycat Bunny", url="http://x", price=8.0, search_term="jellycat")
    ebay = EbaySoldSummary(
        query="jellycat bunny", search_url="http://y", sold_count_30d=12,
        average_price_30d=30.0, min_price_30d=20.0, max_price_30d=35.0, velocity="fast-moving", reliable=True,
    )
    profit = calculate_profit(buy_price=8.0, sell_price=30.0, needs_special_packaging=False)
    risk, reasons = classify(listing, ebay, profit)
    assert risk == "Verified"


def test_classify_flags_description_issues_even_with_good_sales():
    listing = VintedListing(title="Vintage Coat", url="http://x", price=15.0, search_term="vintage")
    listing.flags.append("description mentions 'stained'")
    ebay = EbaySoldSummary(
        query="vintage coat", search_url="http://y", sold_count_30d=8,
        average_price_30d=60.0, min_price_30d=40.0, max_price_30d=80.0, velocity="moderate", reliable=True,
    )
    profit = calculate_profit(buy_price=15.0, sell_price=60.0, needs_special_packaging=False)
    risk, reasons = classify(listing, ebay, profit)
    assert risk == "Research manually first"
    assert any("stained" in r for r in reasons)


def test_classify_low_margin_pushed_to_manual_review():
    listing = VintedListing(title="Designer Scarf", url="http://x", price=25.0, search_term="designer scarf")
    ebay = EbaySoldSummary(
        query="designer scarf", search_url="http://y", sold_count_30d=6,
        average_price_30d=32.0, min_price_30d=28.0, max_price_30d=36.0, velocity="moderate", reliable=True,
    )
    profit = calculate_profit(buy_price=25.0, sell_price=32.0, needs_special_packaging=False)
    risk, reasons = classify(listing, ebay, profit)
    assert risk == "Research manually first"
