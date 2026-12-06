/**
 * scoring.js — pure, dependency-free scoring math for the screener.
 *
 * All formulas are documented in the README ("Screener math") and shown in
 * the UI. No black box: every score can be recomputed from the CMC fields.
 *
 *   spikeScore(c)     — volume-spike score (turnover % boosted by 24h
 *                       volume growth). The original radar signal.
 *   momentumScore(c, universe)
 *                     — composite Momentum Score 0–100: percentile ranks of
 *                       1h / 24h / 7d % change and 24h volume change inside
 *                       the fetched universe, weighted 15/35/30/20.
 *                       Percentiles make the score comparable across days:
 *                       50 = the median coin of this fetch, 90+ = top decile.
 *   enrich(listings)  — attach { spike, momentum } to each CMC listing row.
 */

function usd(c) {
  return (c && c.quote && c.quote.USD) || {};
}

/** Volume-spike score (documented, deterministic). */
function spikeScore(c) {
  const q = usd(c);
  const turnover = q.market_cap > 0 ? q.volume_24h / q.market_cap : 0; // 0..n
  const volChange = q.volume_change_24h || 0;
  // Score = turnover % boosted by 24h volume growth. A coin whose daily
  // volume equals its whole market cap scores ~100 before the boost.
  return turnover * 100 * (1 + Math.max(volChange, -90) / 100);
}

function turnoverPct(c) {
  const q = usd(c);
  return q.market_cap > 0 ? +(q.volume_24h / q.market_cap * 100).toFixed(2) : 0;
}

/**
 * Percentile rank of `value` inside a sorted-ascending array (0..100).
 * Uses the "percent of values strictly below" definition, so the median
 * of an even universe lands near 50.
 */
function percentileRank(sortedAsc, value) {
  if (!sortedAsc.length) return 50;
  let below = 0;
  for (const v of sortedAsc) {
    if (v < value) below += 1;
    else break; // sorted: no more values below
  }
  return (below / sortedAsc.length) * 100;
}

function sortedValues(rows, field) {
  return rows
    .map((c) => usd(c)[field])
    .filter((v) => typeof v === 'number' && Number.isFinite(v))
    .sort((a, b) => a - b);
}

/**
 * Composite Momentum Score 0–100 for one coin, ranked against `universe`
 * (the rows of the current fetch — usually top 100 by market cap).
 *
 *   momentum = 0.15 * pct(1h) + 0.35 * pct(24h) + 0.30 * pct(7d)
 *            + 0.20 * pct(volume_change_24h)
 *
 * Each pct() is the coin's percentile rank (0–100) for that field inside
 * the universe. Weights favour the 24h/7d trend; volume change is the
 * confirmation leg. Missing fields count as the universe median (50).
 */
function momentumScore(c, universe) {
  const q = usd(c);
  const fields = [
    ['percent_change_1h', 0.15],
    ['percent_change_24h', 0.35],
    ['percent_change_7d', 0.30],
    ['volume_change_24h', 0.20],
  ];
  let score = 0;
  for (const [field, weight] of fields) {
    const v = q[field];
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      score += 50 * weight; // unknown field = median, never punishes
      continue;
    }
    score += percentileRank(sortedValues(universe, field), v) * weight;
  }
  return +score.toFixed(1);
}

/** Attach spike + momentum to every row. Momentum needs the whole universe. */
function enrich(listings) {
  const rows = Array.isArray(listings) ? listings : [];
  return rows.map((c) => ({
    ...c,
    spike: {
      turnover_pct: turnoverPct(c),
      score: +spikeScore(c).toFixed(2),
    },
    momentum: momentumScore(c, rows),
  }));
}

/** "Whale Flow": biggest absolute money moving — high turnover AND big volume. */
function whaleRows(enriched, { minTurnoverPct = 2, limit = 10 } = {}) {
  return enriched
    .filter((c) => (c.spike?.turnover_pct ?? 0) >= minTurnoverPct)
    .sort((a, b) => usd(b).volume_24h - usd(a).volume_24h)
    .slice(0, limit);
}

module.exports = { spikeScore, turnoverPct, momentumScore, percentileRank, enrich, whaleRows };
