# eBay Flipping Sourcing Tool

Finds Vinted items worth flipping on eBay, but **only surfaces ones where
profit is verified against real eBay Sold data before you buy anything**.
It never guesses a selling price and never trusts an active/asking-price
listing as proof of demand.

Runs locally on your machine (not in a hosted session) because logging in
to Vinted/eBay requires a real, visible browser window that you interact
with directly.

## 0. Login & access requirements

- **Vinted account required** — you need to be logged in to search/view
  full listings. Log in at: https://www.vinted.co.uk/login
- **eBay account required** — Sold listing history is largely hidden from
  logged-out users, and this tool only ever uses Sold/Completed listings
  (never active ones). Log in at: https://www.ebay.co.uk/login
- **Some data will be limited or wrong without both logins.** The tool
  will tell you plainly when a result is based on incomplete data.
- **You are never asked for a password by this tool.** Login opens a real
  browser window to the site's own login page; you log in by hand
  (including 2FA/CAPTCHA), and the tool saves the resulting session
  cookies to `~/.sourcing_tool/*_state.json` for reuse. That file is
  gitignored — never commit it, and treat it like a password.

## Setup

```bash
pip install -r requirements.txt
playwright install chromium

python -m sourcing_tool.cli setup     # checks account/login status
python -m sourcing_tool.cli login vinted
python -m sourcing_tool.cli login ebay
```

Each `login` command opens a Chromium window. Log in normally, then come
back to the terminal and press Enter. Re-run login if searches start
coming back empty or logged-out (sessions expire).

## Running a search

```bash
python -m sourcing_tool.cli search \
  --terms jellycat "vintage levi jacket" "designer scarf" \
  --max-items 10 \
  --out sourcing_report.md
```

Omit `--terms` to use the built-in list of high-demand categories
(collectibles, Jellycats, vintage, designer, tech) in
`sourcing_tool/config.py` — edit that list freely.

This is slow by design: for every Vinted result it opens the full listing
to read the description (looking for damage/wear/uncertainty keywords) and
then runs a separate eBay Sold search to check real comps. Use `--fast` to
skip the per-listing description check if you want speed over accuracy —
not recommended, since that's exactly the check that catches "flip this"
items with a hidden flaw.

## How results are classified

| Risk label | Meaning |
|---|---|
| **Verified** | 5+ eBay sold comps in the last 30 days, profit margin ≥25% on total spend, and no unresolved condition/description flags. |
| **Uncertain – few sales** | Fewer than 5 sold comps in 30 days. Shown for reference only — the spec here is explicit that under 5 sales isn't enough to trust a price, so these are never recommended. |
| **Research manually first** | Enough sales data exists, but something needs a human: unclear/flagged condition, unreadable price, or the margin is below 25%. |

**None of this replaces checking it yourself.** Every item in the report
includes the exact Vinted URL and the exact eBay Sold search URL used, plus
the search terms, so you can click through and verify before spending
money. Treat "Verified" as "worth your time to double-check", not "buy now".

## Profit assumptions (fixed, per the brief)

- eBay fee: 12.8% of selling price
- Vinted fee: 5% of your buy price
- Royal Mail postage: £3 if confirmed small/light, **£5 by default** if
  packaging size/fragility is unconfirmed (conservative on purpose —
  overestimating cost is safer than an "certain" profit evaporating)
- Cleaning cost: £1–2, only added if the item is flagged as needing it
- Profit margin is measured against your total spend (buy price + Vinted
  fee + postage + cleaning), not just the buy price, so the 25% threshold
  reflects real cash-at-risk

If an item needs special packaging you haven't confirmed, the report's
postage assumption may be wrong — check before buying.

## Known limitations

- Vinted and eBay are JS-heavy sites with markup that changes over time
  and anti-bot measures. This tool is written to fail closed (return
  nothing / flag "couldn't verify") rather than silently guessing, but if
  a search returns zero results, check the site's layout hasn't changed
  before assuming there's nothing to find.
- Automated scraping may be against Vinted's/eBay's Terms of Service.
  This is intended for light, personal-use research on your own logged-in
  session — not high-volume or commercial scraping. Use your own judgement
  and don't hammer either site.
- eBay's UK "Sold" search sorting/date parsing depends on their current
  page text format ("Sold DD Mon YYYY"); if eBay changes that wording the
  30-day filter will under-count rather than over-count (it fails closed).

## Tests

```bash
pytest tests/
```

Covers the profit math and the Verified/Uncertain/Research-manually
classification logic — the parts that don't require a live browser/login.
