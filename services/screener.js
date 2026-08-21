const symbols = require('../data/symbols.json');
const { fetchChart, NIFTY50_SYMBOL } = require('./marketData');
const { ema, rsi, atr, rocLast, rollingMax, rollingMin, avgLast } = require('./indicators');

const CONCURRENCY = 5;

// Tunable screening thresholds. Kept in one place so the "how" of the
// strategy is easy to read and adjust.
const RULES = {
  rsiMin: 55,
  rsiMax: 78,
  volumeSpikeMin: 1.5, // last 5-day avg volume vs 20-day avg volume
  nearHighPct: 10, // within X% of 52-week high ...
  breakoutLookback: 20, // ...or a fresh N-day closing high
  riskPctMin: 2, // stop-loss distance too tight = noise stops you out
  riskPctMax: 8, // stop-loss distance too wide = poor short-term R:R
  atrStopMultiple: 1.5,
  swingLowLookback: 10,
  targetLookback: 60,
  targetExcludeRecent: 5,
  targetRiskMultiple: 3,
};

async function mapWithConcurrency(items, limit, fn) {
  const results = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const i = cursor++;
      try {
        results[i] = { ok: true, value: await fn(items[i], i) };
      } catch (err) {
        results[i] = { ok: false, error: err };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

function getSectors() {
  return Array.from(new Set(symbols.map((s) => s.sector))).sort();
}

function evaluateStock(meta, data, niftyRoc1m) {
  const { close, high, low, volume } = data;
  const n = close.length;
  if (n < 60) return null;

  const last = close[n - 1];
  const ema21 = ema(close, 21);
  const ema50 = ema(close, 50);
  const rsiArr = rsi(close, 14);
  const atrArr = atr(high, low, close, 14);

  const lastEma21 = ema21[n - 1];
  const lastEma50 = ema50[n - 1];
  const lastRsi = rsiArr[n - 1];
  const lastAtr = atrArr[n - 1];
  if (lastEma21 == null || lastEma50 == null || lastRsi == null || lastAtr == null) return null;

  const high52w = rollingMax(high, Math.min(252, n));
  const avgVol20 = avgLast(volume, 20);
  const avgVol5 = avgLast(volume, 5);
  const roc1m = rocLast(close, 21);

  // --- Filters ---
  const trendOk = last > lastEma21 && lastEma21 > lastEma50;
  const momentumOk = lastRsi >= RULES.rsiMin && lastRsi <= RULES.rsiMax;

  const volumeRatio = avgVol20 ? avgVol5 / avgVol20 : 0;
  const volumeOk = volumeRatio >= RULES.volumeSpikeMin;

  const nearHigh = high52w ? last >= high52w * (1 - RULES.nearHighPct / 100) : false;
  const freshBreakout = last >= (rollingMax(close, RULES.breakoutLookback, 1) || Infinity);
  const strengthOk = nearHigh || freshBreakout;

  // If the Nifty index fetch failed, don't let a broken index comparison
  // block every stock from ever qualifying — skip this check instead.
  const relStrengthOk = niftyRoc1m != null && roc1m != null ? roc1m > niftyRoc1m : true;

  // --- Risk / reward ---
  const swingLow = rollingMin(low, RULES.swingLowLookback);
  const structuralStop = swingLow != null ? swingLow * 0.99 : null;
  const volStop = last - RULES.atrStopMultiple * lastAtr;
  const stopLoss = structuralStop != null ? Math.max(structuralStop, volStop) : volStop;
  const risk = last - stopLoss;
  const riskPct = (risk / last) * 100;
  const riskOk = risk > 0 && riskPct >= RULES.riskPctMin && riskPct <= RULES.riskPctMax;

  const priorHigh = rollingMax(high, RULES.targetLookback, RULES.targetExcludeRecent);
  const measuredTarget = last + RULES.targetRiskMultiple * risk;
  const target = priorHigh != null && priorHigh > last ? Math.max(priorHigh, measuredTarget) : measuredTarget;
  const reward = target - last;
  const rewardPct = (reward / last) * 100;
  const rr = risk > 0 ? reward / risk : 0;

  const checks = { trendOk, momentumOk, volumeOk, strengthOk, relStrengthOk, riskOk };
  const passedCount = Object.values(checks).filter(Boolean).length;
  const passesAllFilters = passedCount === Object.keys(checks).length;

  const atrPct = (lastAtr / last) * 100;
  const holdingPeriod = atrPct < 2 ? '3-4 weeks' : atrPct < 4 ? '2-3 weeks' : '1-2 weeks';

  const trendScore = clamp(((last - lastEma50) / lastEma50) * 100 * 8, 0, 100);
  const momentumScore = clamp(((lastRsi - 50) / 30) * 100, 0, 100);
  const volumeScore = clamp((volumeRatio - 1) * 100, 0, 100);
  const rsScore = niftyRoc1m != null && roc1m != null ? clamp((roc1m - niftyRoc1m) * 10, 0, 100) : 0;
  const rrScore = clamp(((rr - 2) / 2) * 100, 0, 100);
  const score = Math.round(
    trendScore * 0.25 + momentumScore * 0.2 + volumeScore * 0.2 + rsScore * 0.2 + rrScore * 0.15
  );

  return {
    symbol: meta.symbol,
    name: meta.name,
    sector: meta.sector,
    cap: meta.cap,
    ltp: round2(last),
    rsi: round2(lastRsi),
    atrPct: round2(atrPct),
    volumeRatio: round2(volumeRatio),
    roc1m: roc1m != null ? round2(roc1m) : null,
    niftyRoc1m: niftyRoc1m != null ? round2(niftyRoc1m) : null,
    entry: round2(last),
    stopLoss: round2(stopLoss),
    target: round2(target),
    riskPct: round2(riskPct),
    rewardPct: round2(rewardPct),
    rr: round2(rr),
    holdingPeriod,
    checks,
    passedCount,
    passesAllFilters,
    score,
  };
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}
function round2(v) {
  return Math.round(v * 100) / 100;
}

async function runScreener({ cap = 'all', sector = 'all', minRR = 2, demo = false } = {}) {
  const universe = symbols.filter(
    (s) => (cap === 'all' || s.cap === cap) && (sector === 'all' || s.sector === sector)
  );

  let niftyRoc1m = null;
  try {
    const niftyData = await fetchChart(NIFTY50_SYMBOL, { demo });
    niftyRoc1m = rocLast(niftyData.close, 21);
  } catch (err) {
    niftyRoc1m = null; // relative-strength filter degrades gracefully below
  }

  const results = await mapWithConcurrency(universe, CONCURRENCY, async (meta) => {
    const data = await fetchChart(`${meta.symbol}.NS`, { demo });
    return evaluateStock(meta, data, niftyRoc1m);
  });

  const evaluated = [];
  const errors = [];
  for (const r of results) {
    if (r.ok && r.value) evaluated.push(r.value);
    else if (!r.ok) errors.push(r.error && r.error.message);
  }

  const signals = evaluated
    .filter((e) => e.passesAllFilters && e.rr >= minRR)
    .sort((a, b) => b.score - a.score);

  const watchlist = evaluated
    .filter((e) => !(e.passesAllFilters && e.rr >= minRR) && e.passedCount >= 4)
    .sort((a, b) => b.passedCount - a.passedCount || b.score - a.score)
    .slice(0, 20);

  return {
    scannedAt: new Date(),
    demo,
    niftyRoc1m: niftyRoc1m != null ? round2(niftyRoc1m) : null,
    universeSize: universe.length,
    evaluatedCount: evaluated.length,
    errorCount: errors.length,
    errors: errors.slice(0, 10),
    signals,
    watchlist,
  };
}

module.exports = { runScreener, getSectors, RULES };
