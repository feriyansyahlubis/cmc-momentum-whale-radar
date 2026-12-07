/**
 * signal-grade.js — per-coin signal grade + whale-flow tier.
 *
 * Pure functions (no I/O, no network); unit-tested in
 * test/verify-skill-application.mjs. Complements src/scoring.js (spike +
 * momentum scores) — this file adds the trading-signal / whale-flow
 * judgement layer on top of those scores:
 *
 *   - trading-signal skill: a signal is only actionable while ACTIVE;
 *     quality rises with the number of confirming factors (the analogue
 *     of `smartMoneyCount`) and falls when smart money has already
 *     exited (the analogue of `exitRate` — here: 1h momentum diverging
 *     from the 24h move, i.e. the move may already be over).
 *   - arkham-whale-flows skill: whale flow is CONFIRMATION only, never a
 *     standalone trigger. The flow tier below just labels how heavy the
 *     turnover footprint is; it never by itself produces a buy/sell call.
 *
 * Nothing here is financial advice. Grades are descriptive rankings of
 * public market data.
 */

/**
 * Signal grade for one coin, from CMC quote data only.
 *
 * Confirming factors (0..4): 1h > 0, 24h > 0, 7d > 0, volume_change_24h > 0.
 *
 * direction: 'buy'  = >=3 factors up and 24h positive
 *            'sell' = <=1 factor up and 24h negative
 *            otherwise 'neutral'
 * status: 'active' while 1h agrees with 24h (momentum intact);
 *         'fading' when 1h diverges from 24h.
 */
function signalGrade(c) {
  const q = (c && c.quote && c.quote.USD) || {};
  const ch1h = q.percent_change_1h || 0;
  const ch24h = q.percent_change_24h || 0;
  const ch7d = q.percent_change_7d || 0;
  const volChg = q.volume_change_24h || 0;
  const factors =
    (ch1h > 0 ? 1 : 0) + (ch24h > 0 ? 1 : 0) + (ch7d > 0 ? 1 : 0) + (volChg > 0 ? 1 : 0);
  const direction = factors >= 3 && ch24h > 0 ? 'buy' : factors <= 1 && ch24h < 0 ? 'sell' : 'neutral';
  const status = (ch1h >= 0) === (ch24h >= 0) ? 'active' : 'fading';
  const label =
    direction === 'buy' && factors === 4 ? '▲▲ STRONG' :
    direction === 'buy' ? '▲ BUILDING' :
    direction === 'sell' && factors === 0 ? '▼▼ WEAK' :
    direction === 'sell' ? '▼ COOLING' : '— MIXED';
  return { direction, factors, status, label: status === 'fading' ? `${label} · fading` : label };
}

/**
 * Whale-flow tier from turnover % + 24h volume growth (per-coin footprint).
 * Turnover >=100% of market cap in a day with rising volume is the classic
 * heavy-flow footprint; tiers below are progressively quieter.
 * A label, not a signal — see the arkham-whale-flows rule above.
 */
function flowTier(turnoverPct, volChange24h) {
  if (turnoverPct >= 100 && (volChange24h || 0) > 0) return { level: 'heavy', label: '🔥 Heavy flow' };
  if (turnoverPct >= 20) return { level: 'elevated', label: 'Elevated' };
  if (turnoverPct >= 5) return { level: 'normal', label: 'Normal' };
  return { level: 'quiet', label: 'Quiet' };
}

module.exports = { signalGrade, flowTier };
