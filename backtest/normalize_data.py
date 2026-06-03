"""
normalize_data.py
=================
Reads the original NSE-verified workbook (source_7M_3SC_VERIFIED_Jan2022.xlsx)
and writes clean, numeric, machine-readable CSVs that the backtest engine
consumes. Run once whenever the source workbook changes.

Why this step exists
--------------------
The source workbook stores prices as text like "Rs1,246.30" and amounts as
"Rs1.00L" / "Rs91.68K". A trustworthy backtest cannot run on strings, so we
parse everything into real numbers here, in ONE place, with explicit rules.

Outputs (in backtest/data/):
  trade_ledger.csv        - one row per trade, numeric price + value
  booked_pnl_ref.csv      - per-period realized P&L as stated in the workbook
  holdings.csv            - the 10 active holdings at each rebalance date
  crash_deploy.csv        - the drawdown / crash-deploy audit table
"""
import os
import re
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "data")
SRC = os.path.join(DATA, "source_7M_3SC_VERIFIED_Jan2022.xlsx")

LAKH = 100_000
THOUSAND = 1_000


def parse_money(text):
    """'Rs1,246.30' -> 1246.30 ; 'Rs91.68K' -> 91680 ; 'Rs1.00L' -> 100000."""
    if text is None or (isinstance(text, float) and pd.isna(text)):
        return None
    s = str(text).strip().replace("Rs", "").replace(",", "").strip()
    if s == "" or s == "nan":
        return None
    mult = 1.0
    if s[-1] in ("L", "l"):
        mult, s = LAKH, s[:-1]
    elif s[-1] in ("K", "k"):
        mult, s = THOUSAND, s[:-1]
    try:
        return round(float(s) * mult, 2)
    except ValueError:
        return None


def main():
    xls = pd.ExcelFile(SRC)

    # ---- Trade ledger -----------------------------------------------------
    led = pd.read_excel(SRC, "Manual Verification Checklist", header=2)
    led = led[led["#"].apply(lambda x: str(x).strip().isdigit())].copy()
    led["trade_no"] = led["#"].astype(int)
    led["date"] = pd.to_datetime(led["Date"], format="%d-%b-%Y")
    led["price"] = led["Buy/Sell Price"].apply(parse_money)
    led["value"] = led["Value"].apply(parse_money)
    led = led.rename(columns={
        "Period": "period", "Action": "action", "Stock": "ticker", "Type": "cap"
    })
    out = led[["trade_no", "period", "date", "action", "ticker", "cap",
               "price", "value"]].sort_values("trade_no")
    out.to_csv(os.path.join(DATA, "trade_ledger.csv"), index=False)
    print(f"trade_ledger.csv      {len(out)} trades")

    # ---- Booked P&L reference --------------------------------------------
    pnl = pd.read_excel(SRC, "Booked P&L Per Period", header=1)
    pnl = pnl[pnl["Period"].notna() & (pnl["Period"] != "TOTAL")].copy()
    pnl["booked_pnl"] = pnl["Booked P&L"].apply(parse_money)
    pnl["cumulative"] = pnl["Cumulative"].apply(parse_money)
    pnl = pnl.rename(columns={"Period": "period", "# Sold": "num_sold"})
    pnl[["period", "booked_pnl", "num_sold", "cumulative"]].to_csv(
        os.path.join(DATA, "booked_pnl_ref.csv"), index=False)
    print(f"booked_pnl_ref.csv    {len(pnl)} periods")

    # ---- Holdings ---------------------------------------------------------
    hold = pd.read_excel(SRC, "Holdings Each Period", header=1)
    hold = hold[hold["Period"].notna()].copy()
    hold = hold.rename(columns={"Period": "period", "Date": "date"})
    hold.to_csv(os.path.join(DATA, "holdings.csv"), index=False)
    print(f"holdings.csv          {len(hold)} periods")

    # ---- Crash deploy -----------------------------------------------------
    crash = pd.read_excel(SRC, "Crash Deploy Proof", header=1)
    crash = crash[crash["Month"].notna()].copy()
    crash.to_csv(os.path.join(DATA, "crash_deploy.csv"), index=False)
    print(f"crash_deploy.csv      {len(crash)} rows")


if __name__ == "__main__":
    main()
