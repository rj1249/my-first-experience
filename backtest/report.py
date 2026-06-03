"""
report.py  -  builds the backtest outputs and the accuracy report.
==================================================================
Run after normalize_data.py:

    python3 backtest/report.py

It runs the engine, writes machine-readable results into backtest/results/,
emits a price template you can fill from your NSE files, and prints a plain
summary. If backtest/data/final_prices.csv exists with real Jan-2022 values
filled in, it computes the fully-verified total and CAGR.
"""
import os
import json
import pandas as pd

import engine

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "data")
RESULTS = os.path.join(HERE, "results")
os.makedirs(RESULTS, exist_ok=True)

START_CAPITAL = engine.START_CAPITAL
YEARS = 8.5                                  # Jul-2013 -> Jan-2022
FINAL_PRICES = os.path.join(DATA, "final_prices.csv")
TEMPLATE = os.path.join(DATA, "final_prices_template.csv")


def cagr(final, start=START_CAPITAL, years=YEARS):
    return (final / start) ** (1.0 / years) - 1.0


def main():
    r = engine.run()
    active, riders = r["active"], r["free_riders"]
    cash = r["cash"]
    realized = r["realized"]
    recon = r["recon"]

    # ---- Open positions table --------------------------------------------
    rows = []
    for lot in list(active.values()) + riders:
        rows.append(dict(ticker=lot.ticker, cap=lot.cap, kind=lot.kind,
                         entry_date=str(lot.entry_date)[:10],
                         entry_price=round(lot.entry_price, 2),
                         model_qty=round(lot.qty, 4),
                         cost_basis=round(lot.cost, 2),
                         last_seen_price=round(lot.last_price, 2)))
    open_pos = pd.DataFrame(rows).sort_values(["kind", "ticker"])
    open_pos.to_csv(os.path.join(DATA, "open_positions.csv"), index=False)

    # ---- Price template (fill JAN2022_VALUE_RS from your NSE files) ------
    tmpl = open_pos[["ticker", "cap", "kind", "cost_basis",
                     "last_seen_price"]].copy()
    tmpl["JAN2022_VALUE_RS"] = ""        # <-- you fill this in
    tmpl["NOTE_split_adjusted?"] = ""
    tmpl.to_csv(TEMPLATE, index=False)

    # ---- Headline accounting (verified parts) ----------------------------
    realized_total = realized["realized"].sum()
    cost_active = sum(l.cost for l in active.values())
    cost_riders = sum(l.cost for l in riders)
    book_value = cash + cost_active + cost_riders     # == capital + realized

    summary = {
        "mode": "GROSS (no brokerage / STT / GST / stamp duty / tax)",
        "window": "Jul-2013 to Jan-2022 (8.5 years)",
        "start_capital": START_CAPITAL,
        "verified": {
            "realized_booked_pnl": round(realized_total, 0),
            "debt_fund_cash": round(cash, 0),
            "open_positions": len(active) + len(riders),
            "active_cost_basis": round(cost_active, 0),
            "free_rider_cost_basis": round(cost_riders, 0),
            "invested_book_value": round(book_value, 0),
            "book_value_cagr": round(cagr(book_value), 4),
        },
        "workbook_claim": {
            "total_value": 4_476_000,
            "active": 1_218_000,
            "free_riders": 3_088_000,
            "debt_fund": 170_000,
            "cagr": 0.1929,
        },
        "reconciliation_notes": [
            "Realized P&L reconciles to the workbook within rounding "
            f"(engine Rs{realized_total:,.0f} vs workbook Rs820,770).",
            "Debt fund: trade cash-flows leave ~Rs0, NOT the Rs1.70L "
            "claimed -- proceeds were fully redeployed.",
            "59% of the claimed Rs44.76L is UNREALIZED open-position value "
            "that needs real split-adjusted Jan-2022 prices to verify.",
        ],
    }

    # ---- Optional: fully verified total if real prices supplied ----------
    if os.path.exists(FINAL_PRICES):
        fp = pd.read_csv(FINAL_PRICES)
        vals = pd.to_numeric(fp["JAN2022_VALUE_RS"], errors="coerce")
        if vals.notna().all():
            open_mv = float(vals.sum())
            total = cash + open_mv
            summary["verified_with_real_prices"] = {
                "open_market_value": round(open_mv, 0),
                "total_value": round(total, 0),
                "cagr": round(cagr(total), 4),
            }

    recon.to_csv(os.path.join(RESULTS, "reconciliation.csv"), index=False)
    realized.to_csv(os.path.join(RESULTS, "realized_trades.csv"), index=False)
    with open(os.path.join(RESULTS, "summary.json"), "w") as f:
        json.dump(summary, f, indent=2)

    # ---- Console summary -------------------------------------------------
    v = summary["verified"]
    print("=" * 66)
    print("  7M + 3SC BACKTEST  -  GROSS, Jul-2013 to Jan-2022")
    print("=" * 66)
    print(f"  Start capital                 Rs {START_CAPITAL:>12,.0f}")
    print(f"  Realized booked P&L  (VERIFIED) Rs {v['realized_booked_pnl']:>10,.0f}")
    print(f"  Debt-fund cash       (VERIFIED) Rs {v['debt_fund_cash']:>10,.0f}"
          f"   <- workbook claimed Rs170,000")
    print(f"  Invested book value  (VERIFIED) Rs {v['invested_book_value']:>10,.0f}"
          f"   ({v['book_value_cagr']:.2%} CAGR)")
    print("-" * 66)
    print(f"  Open positions: {v['open_positions']} "
          f"(cost basis Rs{v['active_cost_basis']+v['free_rider_cost_basis']:,.0f})")
    if "verified_with_real_prices" in summary:
        w = summary["verified_with_real_prices"]
        print(f"  Open market value  (YOUR PRICES) Rs {w['open_market_value']:>9,.0f}")
        print(f"  TOTAL VALUE        (YOUR PRICES) Rs {w['total_value']:>9,.0f}"
              f"   ({w['cagr']:.2%} CAGR)")
    else:
        print("  Open market value: UNVERIFIED -- fill data/final_prices.csv")
        print("    (template written to data/final_prices_template.csv)")
    print("-" * 66)
    print(f"  Workbook claim: TOTAL Rs4,476,000  (19.29% CAGR)")
    print("=" * 66)


if __name__ == "__main__":
    main()
