// Pure technical-indicator math. All functions take/return plain arrays
// aligned to the input (leading entries are `null` until enough data exists)
// so callers can always read the "current" value from the last index.

function sma(values, period) {
  const out = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

function ema(values, period) {
  const out = new Array(values.length).fill(null);
  const k = 2 / (period + 1);
  let seed = null;
  let seedSum = 0;
  for (let i = 0; i < values.length; i++) {
    if (i < period - 1) continue;
    if (i === period - 1) {
      for (let j = i - period + 1; j <= i; j++) seedSum += values[j];
      seed = seedSum / period;
      out[i] = seed;
      continue;
    }
    out[i] = values[i] * k + out[i - 1] * (1 - k);
  }
  return out;
}

// Wilder's RSI
function rsi(closes, period = 14) {
  const out = new Array(closes.length).fill(null);
  if (closes.length <= period) return out;

  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const change = closes[i] - closes[i - 1];
    if (change > 0) gainSum += change;
    else lossSum -= change;
  }
  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;
  out[period] = rsiFromAverages(avgGain, avgLoss);

  for (let i = period + 1; i < closes.length; i++) {
    const change = closes[i] - closes[i - 1];
    const gain = change > 0 ? change : 0;
    const loss = change < 0 ? -change : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    out[i] = rsiFromAverages(avgGain, avgLoss);
  }
  return out;
}

function rsiFromAverages(avgGain, avgLoss) {
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

// Wilder's ATR
function atr(highs, lows, closes, period = 14) {
  const out = new Array(closes.length).fill(null);
  const trueRanges = new Array(closes.length).fill(null);
  for (let i = 0; i < closes.length; i++) {
    if (i === 0) {
      trueRanges[i] = highs[i] - lows[i];
      continue;
    }
    trueRanges[i] = Math.max(
      highs[i] - lows[i],
      Math.abs(highs[i] - closes[i - 1]),
      Math.abs(lows[i] - closes[i - 1])
    );
  }

  if (closes.length <= period) return out;
  let sum = 0;
  for (let i = 1; i <= period; i++) sum += trueRanges[i];
  let prevAtr = sum / period;
  out[period] = prevAtr;
  for (let i = period + 1; i < closes.length; i++) {
    prevAtr = (prevAtr * (period - 1) + trueRanges[i]) / period;
    out[i] = prevAtr;
  }
  return out;
}

// Percent rate-of-change vs `period` bars ago, evaluated at the last index.
function rocLast(closes, period) {
  const n = closes.length;
  if (n <= period) return null;
  const base = closes[n - 1 - period];
  if (!base) return null;
  return ((closes[n - 1] - base) / base) * 100;
}

function rollingMax(values, period, endExclusiveOffset = 0) {
  const end = values.length - 1 - endExclusiveOffset;
  const start = Math.max(0, end - period + 1);
  if (end < 0 || start > end) return null;
  let max = -Infinity;
  for (let i = start; i <= end; i++) max = Math.max(max, values[i]);
  return max;
}

function rollingMin(values, period, endExclusiveOffset = 0) {
  const end = values.length - 1 - endExclusiveOffset;
  const start = Math.max(0, end - period + 1);
  if (end < 0 || start > end) return null;
  let min = Infinity;
  for (let i = start; i <= end; i++) min = Math.min(min, values[i]);
  return min;
}

function avgLast(values, period) {
  const n = values.length;
  if (n < period) return null;
  let sum = 0;
  for (let i = n - period; i < n; i++) sum += values[i];
  return sum / period;
}

module.exports = { sma, ema, rsi, atr, rocLast, rollingMax, rollingMin, avgLast };
