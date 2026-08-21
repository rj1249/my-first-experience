// Fetches daily OHLCV history for NSE symbols from Yahoo Finance's public
// chart endpoint (no API key required; the same endpoint the `yfinance`
// Python library uses). Results are cached in memory for CACHE_TTL_MS so a
// re-scan within that window doesn't re-hit the network for every symbol.

const CACHE_TTL_MS = 15 * 60 * 1000;
const cache = new Map();

function chartUrl(symbol, range = '1y', interval = '1d') {
  return `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}`;
}

async function fetchChart(symbol, { demo = false } = {}) {
  const cacheKey = `${symbol}:${demo ? 'demo' : 'live'}`;
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) return cached.data;

  const data = demo ? demoChart(symbol) : await fetchLiveChart(symbol);
  cache.set(cacheKey, { ts: Date.now(), data });
  return data;
}

async function fetchLiveChart(symbol) {
  const res = await fetch(chartUrl(symbol), {
    headers: { 'User-Agent': 'Mozilla/5.0 (momentum-screener)' },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Yahoo Finance returned HTTP ${res.status} for ${symbol}`);
  const json = await res.json();
  const result = json && json.chart && json.chart.result && json.chart.result[0];
  if (!result || !result.timestamp) throw new Error(`No chart data for ${symbol}`);

  const ts = result.timestamp;
  const q = result.indicators.quote[0];
  const dates = [], open = [], high = [], low = [], close = [], volume = [];
  for (let i = 0; i < ts.length; i++) {
    if (q.close[i] == null || q.high[i] == null || q.low[i] == null || q.volume[i] == null) continue;
    dates.push(new Date(ts[i] * 1000));
    open.push(q.open[i]);
    high.push(q.high[i]);
    low.push(q.low[i]);
    close.push(q.close[i]);
    volume.push(q.volume[i]);
  }
  if (close.length < 60) throw new Error(`Not enough history for ${symbol} (${close.length} bars)`);
  return { dates, open, high, low, close, volume };
}

// Deterministic synthetic OHLCV so the app can be exercised without network
// access. Seeded by symbol name so the same symbol always looks the same.
// Clearly a stand-in for real data — never used unless demo mode is on.
function demoChart(symbol) {
  const seed = hashString(symbol);
  const rand = mulberry32(seed);
  const bars = 260;
  const drift = ((seed % 100) / 100 - 0.4) * 0.0025; // some symbols trend up, some down/flat
  const vol = 0.012 + (seed % 7) * 0.003;

  let price = 200 + (seed % 3000);
  const dates = [], open = [], high = [], low = [], close = [], volume = [];
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  for (let i = 0; i < bars; i++) {
    const changePct = drift + (rand() - 0.5) * vol * 2;
    const o = price;
    price = Math.max(1, price * (1 + changePct));
    const c = price;
    const h = Math.max(o, c) * (1 + rand() * vol * 0.5);
    const l = Math.min(o, c) * (1 - rand() * vol * 0.5);
    const baseVol = 200000 + (seed % 500000);
    const v = Math.round(baseVol * (0.5 + rand()) * (i > bars - 6 ? 1 + rand() * 1.2 : 1));

    dates.push(new Date(now - (bars - i) * dayMs));
    open.push(o);
    high.push(h);
    low.push(l);
    close.push(c);
    volume.push(v);
  }
  return { dates, open, high, low, close, volume };
}

function hashString(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (Math.imul(31, h) + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NIFTY50_SYMBOL = '^NSEI'; // chartUrl() encodeURIComponent()s this for us

module.exports = { fetchChart, NIFTY50_SYMBOL };
