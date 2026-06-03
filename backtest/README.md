# 7M + 3SC Backtest — Reproducible Engine

A clean, scriptable rebuild of the **7 Midcap + 3 Smallcap** rotation strategy
that was originally worked out in `data/source_7M_3SC_VERIFIED_Jan2022.xlsx`.

The goal is **accuracy you can re-run**: instead of trusting numbers typed into
a spreadsheet, every figure here is recomputed from the real NSE-verified trade
ledger by code you can read.

> Mode: **GROSS** — no brokerage / STT / GST / stamp duty and **no capital-gains
> tax**, per request, so the result reconciles against the original workbook
> first. Costs/tax can be layered on later.

## The strategy (rules)

| Rule | Detail |
|------|--------|
| Universe | 7 midcaps (`M`) + 3 smallcaps (`SC`), ~Rs1L each, Rs10L start |
| Rebalance | Every 6 months (end Jan / end Jul), Jul-2013 → Jan-2022 |
| Downgrade exit | If a holding drops out of the top-7 / top-3, sell it all and buy the new entrant. Profit above Rs1L sweeps to the debt fund; losses redeploy the reduced proceeds |
| V7 DOUBLE | When a holding ~doubles, sell **half** (recover ~the cost) and let the other half ride as a **free rider** |
| Crash deploy | At −30% from the index ATH, deploy the debt fund (only fired Mar-2020) |

## How to run

```bash
python3 backtest/normalize_data.py   # xlsx -> clean numeric CSVs
python3 backtest/report.py           # reconcile + build results
```

## Files

```
backtest/
  normalize_data.py   parse the source workbook into numeric CSVs
  engine.py           simulate the portfolio from the trade ledger
  report.py           reconcile vs workbook, build results + price template
  REPORT.md           findings / accuracy assessment (read this)
  data/
    source_*.xlsx     original workbook (preserved)
    trade_ledger.csv  122 trades, numeric price + value   <- the real data
    booked_pnl_ref.csv  per-period realized P&L as stated in the workbook
    holdings.csv      10 active holdings at each rebalance
    crash_deploy.csv  drawdown / crash-deploy audit
    open_positions.csv  the 27 holdings open at Jan-2022 (generated)
    final_prices_template.csv  fill JAN2022_VALUE_RS to finish the valuation
  results/
    reconciliation.csv   engine vs workbook, period by period
    realized_trades.csv  every realized exit with P&L
    summary.json         machine-readable headline numbers
```

## Finishing the valuation (the 59% that needs real prices)

The realized profit (Rs8.22L) is fully verified. The headline depends on the
**market value of 27 open positions at Jan-2022**, which needs split-adjusted
prices. To complete it:

1. Open `data/final_prices_template.csv`.
2. Fill `JAN2022_VALUE_RS` for each holding from your NSE files
   (split/bonus-adjusted — see BAJFINANCE / JSWSTEEL / DIXON notes in REPORT.md).
3. Save it as `data/final_prices.csv` and re-run `report.py`.

The engine will then print the fully-verified TOTAL and CAGR.
