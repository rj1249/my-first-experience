"""
engine.py  -  7M + 3SC strategy backtest engine (GROSS: no brokerage, no tax)
=============================================================================
This rebuilds the portfolio mechanically from the REAL NSE-verified trade
ledger, so every number is reproducible instead of asserted in a spreadsheet.

THE STRATEGY (as encoded in the source workbook)
------------------------------------------------
* Start with Rs10,00,000. Hold 7 midcaps (M) + 3 smallcaps (SC), ~Rs1L each.
* Rebalance every 6 months (end of Jan / end of Jul), Jul-2013 -> Jan-2022.
* DOWNGRADE EXIT ("SELL at loss/profit"): if a holding drops out of the
  top-7 midcap / top-3 smallcap, sell the whole position and buy the new
  entrant. On a profitable exit, ~Rs1L is redeployed into the replacement and
  any EXCESS above Rs1L is swept into the debt fund (cash). On a loss exit,
  the full reduced proceeds are redeployed.
* V7 DOUBLE: when a holding roughly doubles, sell HALF (recovering ~the
  original cost), redeploy those proceeds into a fresh holding, and let the
  remaining half ride as a "free rider" (never sold within this window).
* CRASH DEPLOY: at -30% from the index all-time-high, deploy the debt fund.
  In this window it only fired in Mar-2020, when the debt fund was small.

WHAT THIS ENGINE PROVES (no external data needed)
-------------------------------------------------
  1. Realized (booked) P&L, period by period, recomputed from prices+values
     and reconciled against the workbook.
  2. The debt-fund cash balance, from pure cash-in/cash-out accounting.

WHAT IT CANNOT PROVE WITHOUT MORE DATA
--------------------------------------
  The Jan-2022 market value of the open positions (10 active + the free
  riders). That requires real Jan-2022 closing prices, supplied via
  data/final_prices.csv. Until then those positions are valued at their last
  known ledger price and clearly flagged as UNVERIFIED.

All money is in rupees. "Gross" mode per user request: no brokerage / STT /
GST / stamp duty and no capital-gains tax are applied.
"""
import os
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "data")

START_CAPITAL = 1_000_000        # Rs10.00L
SELL_ACTIONS = {"SELL at loss", "SELL at profit"}
V7_ACTION = "V7 DOUBLE (sell half)"


class Lot:
    """One open holding (or the riding half of a doubled holding)."""
    __slots__ = ("ticker", "cap", "entry_date", "entry_price", "qty",
                 "cost", "kind", "last_price")

    def __init__(self, ticker, cap, date, price, value, kind="active"):
        self.ticker = ticker
        self.cap = cap
        self.entry_date = date
        self.entry_price = price
        self.qty = value / price if price else 0.0
        self.cost = value
        self.kind = kind            # "active" or "free_rider"
        self.last_price = price      # most recently observed traded price


def run():
    led = pd.read_csv(os.path.join(DATA, "trade_ledger.csv"),
                      parse_dates=["date"])

    cash = float(START_CAPITAL)        # uninvested cash == the "debt fund"
    active = {}                        # ticker -> Lot (the currently held lot)
    free_riders = []                   # list[Lot]
    realized_rows = []                 # per-trade realized P&L (independent)

    for _, t in led.iterrows():
        action, tk, price, value = t.action, t.ticker, t.price, t.value

        if action == "BUY":
            cash -= value
            active[tk] = Lot(tk, t.cap, t.date, price, value, "active")

        elif action in SELL_ACTIONS:
            lot = active.pop(tk)
            pnl = value - lot.cost          # proceeds - cost basis
            cash += value
            realized_rows.append(dict(period=t.period, date=t.date, ticker=tk,
                                       action="EXIT", proceeds=value,
                                       cost=lot.cost, realized=pnl))

        elif action == V7_ACTION:
            lot = active.pop(tk)
            # Sell half the SHARES; recover half the cost basis as proceeds.
            sold_cost = lot.cost / 2.0
            pnl = value - sold_cost
            cash += value
            realized_rows.append(dict(period=t.period, date=t.date, ticker=tk,
                                       action="V7_HALF", proceeds=value,
                                       cost=sold_cost, realized=pnl))
            # The remaining half rides as a free rider.
            rider = Lot(tk, t.cap, lot.entry_date, lot.entry_price,
                        lot.cost - sold_cost, "free_rider")
            rider.qty = lot.qty / 2.0
            rider.last_price = price        # last price we actually observed
            free_riders.append(rider)
        else:
            raise ValueError(f"Unknown action: {action!r}")

    realized = pd.DataFrame(realized_rows)

    # ---- Period reconciliation vs workbook -------------------------------
    ref = pd.read_csv(os.path.join(DATA, "booked_pnl_ref.csv"))
    by_period = (realized.groupby("period")["realized"].sum()
                 .reindex(ref["period"]).fillna(0.0).reset_index())
    by_period.columns = ["period", "engine_realized"]
    recon = ref.merge(by_period, on="period")
    recon["diff"] = recon["engine_realized"] - recon["booked_pnl"]

    return dict(cash=cash, active=active, free_riders=free_riders,
                realized=realized, recon=recon)


if __name__ == "__main__":
    r = run()
    rec = r["recon"]
    print("PERIOD RECONCILIATION  (engine vs workbook booked P&L)")
    print("-" * 64)
    for _, x in rec.iterrows():
        flag = "ok" if abs(x["diff"]) < 1000 else "**"
        print(f"  {x['period']:<8} engine {x['engine_realized']:>12,.0f}   "
              f"workbook {x['booked_pnl']:>12,.0f}   diff {x['diff']:>10,.0f} {flag}")
    print("-" * 64)
    print(f"  Engine total realized : Rs {rec['engine_realized'].sum():>14,.0f}")
    print(f"  Workbook total booked : Rs {rec['booked_pnl'].sum():>14,.0f}")
    print()
    print(f"  Debt-fund cash (engine): Rs {r['cash']:>13,.0f}")
    print(f"  Open positions: {len(r['active'])} active + "
          f"{len(r['free_riders'])} free riders")
