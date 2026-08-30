"""Command-line entry point.

    python -m sourcing_tool.cli setup
    python -m sourcing_tool.cli login vinted
    python -m sourcing_tool.cli login ebay
    python -m sourcing_tool.cli search --terms jellycat "vintage levi jacket" --out report.md
"""

import argparse
import sys

from sourcing_tool.auth import login_vinted, login_ebay, has_vinted_session, has_ebay_session
from sourcing_tool.pipeline import run_pipeline
from sourcing_tool.report import build_report
from sourcing_tool.config import DEFAULT_SEARCH_TERMS


def cmd_setup(_args) -> None:
    print("Do you have Vinted and eBay accounts? This tool needs both to get reliable data.")
    print(" - Vinted account: required to search/view full listings -- https://www.vinted.co.uk/login")
    print(" - eBay account:   required to see 'Sold' listings reliably -- https://www.ebay.co.uk/signin")
    print()
    print("Tool works best when you're logged into both sites. Keep both tabs open in your")
    print("own browser too, so you can quickly click through and verify anything this tool flags.")
    print()
    print(f"Vinted session saved: {'yes' if has_vinted_session() else 'no -- run: python -m sourcing_tool.cli login vinted'}")
    print(f"eBay session saved:   {'yes' if has_ebay_session() else 'no -- run: python -m sourcing_tool.cli login ebay'}")


def cmd_login(args) -> None:
    if args.site == "vinted":
        login_vinted()
    elif args.site == "ebay":
        login_ebay()


def cmd_search(args) -> None:
    if not has_vinted_session():
        print("No Vinted session found. You'll need to log in to Vinted: https://www.vinted.co.uk/login")
        print("Run: python -m sourcing_tool.cli login vinted")
        sys.exit(1)
    if not has_ebay_session():
        print("No eBay session found. You'll need to log in to eBay: https://www.ebay.co.uk/login")
        print("Some Sold-listing data will be unreliable without it.")
        print("Run: python -m sourcing_tool.cli login ebay")

    terms = args.terms or DEFAULT_SEARCH_TERMS
    print(f"Searching Vinted for: {terms}")
    print("This visits each listing page to check condition/description -- it will take a while.")

    results = run_pipeline(terms, max_items_per_term=args.max_items, deep=not args.fast)
    report = build_report(results)

    with open(args.out, "w") as f:
        f.write(report)

    print(f"\nReport written to {args.out}")
    print("Remember: click through every 'Verified' item's Vinted and eBay links yourself before buying.")


def main() -> None:
    parser = argparse.ArgumentParser(description="eBay flipping sourcing tool (accuracy-first).")
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("setup", help="Check login status and account requirements").set_defaults(func=cmd_setup)

    login_p = sub.add_parser("login", help="Log in to Vinted or eBay (opens a real browser window)")
    login_p.add_argument("site", choices=["vinted", "ebay"])
    login_p.set_defaults(func=cmd_login)

    search_p = sub.add_parser("search", help="Search Vinted, cross-check eBay sold prices, output a report")
    search_p.add_argument("--terms", nargs="+", help="Search terms (default: built-in high-demand categories)")
    search_p.add_argument("--max-items", type=int, default=10, help="Max Vinted listings per search term")
    search_p.add_argument("--fast", action="store_true", help="Skip opening each Vinted listing (less accurate)")
    search_p.add_argument("--out", default="sourcing_report.md", help="Output markdown file path")
    search_p.set_defaults(func=cmd_search)

    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
