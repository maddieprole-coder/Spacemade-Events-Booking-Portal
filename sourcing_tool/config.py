"""Fixed constants and defaults for the sourcing tool.

Every number here is an assumption, not a guarantee. Check the README
before trusting the profit output on real money.
"""

from pathlib import Path

# --- Fees (from the task spec; not configurable per-listing without --ask flags) ---
EBAY_FEE_RATE = 0.128          # 12.8% of selling price
VINTED_FEE_RATE = 0.05         # 5% of your buy price

# Royal Mail postage: ranges depending on size/weight. Default to the
# CONSERVATIVE (higher) figure unless the item is confirmed small/light,
# because overestimating cost is safer than overestimating profit.
POSTAGE_SMALL_LIGHT = 3.0      # e.g. small collectibles, no special packaging
POSTAGE_STANDARD = 5.0         # default assumption: bulkier or fragile

CLEANING_COST_LOW = 1.0
CLEANING_COST_HIGH = 2.0

MIN_PROFIT_MARGIN = 0.25       # 25% minimum, and must be "certain" not optimistic
MIN_SOLD_COUNT = 5             # fewer than this = UNCERTAIN, per spec

EBAY_SOLD_WINDOW_DAYS = 30

# Sales velocity thresholds (sold count in the last 30 days)
FAST_MOVING_THRESHOLD = 10      # >=10 sales/30d
MODERATE_MOVING_THRESHOLD = 5   # 5-9 sales/30d
# below MODERATE_MOVING_THRESHOLD -> excluded anyway (MIN_SOLD_COUNT)

# High-demand categories/keywords to search on Vinted by default.
# Edit this list freely -- it's just a starting point.
DEFAULT_SEARCH_TERMS = [
    "jellycat",
    "vintage designer bag",
    "vintage levi jacket",
    "designer scarf",
    "vintage camera",
    "collectible figurine",
    "vintage jewellery",
]

# Keywords in a Vinted description that should trigger a "flag for manual
# review" — the tool cannot assess condition from photos, so anything
# hinting at damage/wear/uncertainty gets surfaced, not silently trusted.
DAMAGE_FLAG_KEYWORDS = [
    "damage", "damaged", "flaw", "flawed", "stain", "stained", "mark", "marks",
    "scratch", "scratched", "chip", "chipped", "tear", "torn", "rip", "ripped",
    "missing tag", "no tag", "repair", "repaired", "fade", "faded", "worn",
    "as is", "as-is", "see photos for condition", "read description",
    "sold as seen", "fault", "faulty", "crack", "cracked", "hole", "smell",
    "odour", "odor", "yellowing", "discoloured", "discolored",
]

STORAGE_DIR = Path.home() / ".sourcing_tool"
VINTED_STORAGE_STATE = STORAGE_DIR / "vinted_state.json"
EBAY_STORAGE_STATE = STORAGE_DIR / "ebay_state.json"

VINTED_BASE_URL = "https://www.vinted.co.uk"
VINTED_LOGIN_URL = "https://www.vinted.co.uk/login"
EBAY_BASE_URL = "https://www.ebay.co.uk"
EBAY_LOGIN_URL = "https://www.ebay.co.uk/signin"
