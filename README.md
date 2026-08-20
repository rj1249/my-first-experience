# my-first-experience
this my dream

## India Momentum Stock Screener

A small Express + EJS app that screens NSE mid/small-cap stocks for short-term
(1 week - 1 month) momentum trade setups with a defined stop-loss, target, and
risk:reward ratio.

### Run it

```
npm install
npm start
```

Then open `http://localhost:3000/screener`.

### How it works

- **Universe**: `data/symbols.json` — a curated, editable list of NSE mid/small-cap
  symbols with sector tags. Index constituents drift over time, so update this
  list periodically.
- **Data**: `services/marketData.js` fetches 1-year daily OHLCV for each
  `SYMBOL.NS` from Yahoo Finance's public chart endpoint (no API key needed).
  Results are cached in memory for 15 minutes.
- **Indicators**: `services/indicators.js` — SMA/EMA, Wilder's RSI, Wilder's
  ATR, rate-of-change, rolling highs/lows.
- **Screening logic**: `services/screener.js` applies these rules and only
  flags a "Buy Signal" when *all* of them pass:
  1. **Trend** — price above EMA21, EMA21 above EMA50
  2. **Momentum** — RSI(14) between 55 and 78
  3. **Volume** — 5-day avg volume ≥ 1.5x the 20-day avg (fresh participation)
  4. **Strength** — within 10% of the 52-week high, or a fresh 20-day closing high
  5. **Relative strength** — 1-month return beats the Nifty 50 over the same window
  6. **Risk** — stop-loss (recent swing low, or 1.5x ATR) implies 2-8% risk

  Entry/target/stop and the resulting risk:reward ratio are computed per
  stock; only setups clearing your chosen minimum R:R (default 2:1) show up
  as signals. Everything else that passed 4-5 of 6 rules lands on a
  "watchlist" instead. Suggested holding period (1-2 / 2-3 / 3-4 weeks) is
  derived from the stock's ATR%.

### Demo mode

This sandbox has no outbound internet access, so live Yahoo Finance calls
can't be exercised here — the scan form has a **"Demo data"** checkbox that
swaps in deterministic synthetic OHLCV so you can try the full UI/logic
offline. On your own machine with real internet access, just leave it
unchecked to scan live NSE data.

### Not investment advice

This is a rules-based technical screener for educational use. It doesn't
know about fundamentals, news, F&O bans, circuit filters, or liquidity.
Always use a hard stop-loss and size positions sensibly.
