# Accuracy Report — 7M + 3SC Backtest (Gross, Jul-2013 → Jan-2022)

This is the honest answer to *"is the backtest real / accurate?"* Every number
below was recomputed by `engine.py` from the real trade ledger, not copied from
the spreadsheet. Mode is **gross** (no costs, no tax) so it reconciles directly
against the original workbook.

## 1. What checks out ✅

**The realized (booked) trading profit is real and reconciles.** Recomputing
the P&L of all 122 trades period-by-period matches the workbook within rounding
noise (the source rounds every figure to "K"/"L"):

| | Engine | Workbook |
|---|---:|---:|
| Total realized booked P&L | **Rs 8,22,030** | Rs 8,20,770 |

Every individual period agrees to within ~Rs1,300 — i.e. pure rounding. The
sequence of buys, downgrade exits, and V7 half-sells is internally consistent.
The 10 active holdings and 17 free riders the engine ends with **exactly match**
the workbook's Jan-2022 holdings row.

## 2. What does NOT check out ❌

**The Rs1.70L "debt fund" is not supported by the cash flows.** Pure
cash accounting — `start − Σbuys + Σsells` — leaves **≈ Rs0**, because every
sale's proceeds were fully redeployed into the next buy. The workbook adds a
separate Rs1.70L debt fund on top, which double-counts roughly **3.8%** of the
headline total.

## 3. The big one: 59% of the result is unverified 🔍

Decomposing the claimed Rs44.76L:

| Component | Amount | Status |
|---|---:|---|
| Starting capital | Rs 10,00,000 | given |
| Realized booked P&L | Rs 8,22,030 | **verified** |
| = Invested book value | **Rs 18,22,030** | **verified** (7.31% CAGR) |
| Unrealized appreciation of open holdings | ~Rs 26,53,970 | **UNVERIFIED** |
| Claimed total | Rs 44,76,000 | 19.29% CAGR |

So **~Rs26.5L (59%) of the headline is unrealized mark-to-market on the 27 open
positions.** That number lives or dies on the **Jan-2022 closing prices**, which
are not in the data. The strategy's *verified* outcome so far is Rs10L → Rs18.2L
(**7.31% CAGR**); everything above that is an assertion about where open
positions were trading, not a booked result.

This is almost certainly the source of the "feels not real" instinct: a backtest
that books winners as "free riders" and never sells them will show most of its
"return" as paper gains whose value you have to take on faith.

## 4. Corporate actions make a naive valuation wrong

The free-rider list shows entry-vs-last-seen prices that look like crashes but
are actually **stock splits / bonus issues**:

| Stock | Entry | "Last seen" | Reality |
|---|---:|---:|---|
| BAJFINANCE | 10,372.65 | 2,697.90 | split + bonus, not a fall |
| JSWSTEEL | 1,675.20 | 736.95 | split |
| DIXON | 7,633.70 | 4,304.60 | split |

Any valuation that multiplies model share-counts by raw quoted prices will be
wrong unless the prices and quantities are **split/bonus-adjusted**. That is why
`final_prices.csv` asks for a Jan-2022 **value** per holding rather than a raw
price — so you supply the adjusted figure straight from your NSE files.

## 5. Methodology caveats (beyond this gross run)

Even with real prices filled in, two structural biases would remain — worth
stating so the backtest is honest:

- **Survivorship / look-ahead in selection.** The specific 7+3 stocks each
  period were chosen from index membership; if that choice used any hindsight
  (e.g. knowing BAJFINANCE/EICHERMOT/DIVISLAB became multibaggers), the result is
  optimistic versus a mechanical rule applied point-in-time.
- **No costs or taxes (this run).** Brokerage, STT, GST, stamp duty and
  LTCG/STCG tax all reduce real returns. They were intentionally excluded here
  to reconcile the arithmetic first; add them next for a true net result.

## Bottom line

- The **trading arithmetic is sound** (realized Rs8.22L reconciles). 👍
- The **debt fund (Rs1.70L) is overstated** — cash flows leave ~Rs0. 👎
- The **headline 19.29% CAGR is unproven**: 59% of it is unrealized open-position
  value needing real split-adjusted Jan-2022 prices. Fill
  `data/final_prices.csv` and re-run to turn it into a verified number.
- **Verified-to-date result: Rs10L → Rs18.2L, 7.31% CAGR (gross).**
