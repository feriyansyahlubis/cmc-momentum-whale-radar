/**
 * whale.js — CEX whale-flow feed (DeFiLlama, FREE public API, no key).
 *
 * Technique from the arkham-whale-flows skill: whale flow is read from
 * exchange flows, and it is CONFIRMATION of direction — never a signal
 * on its own. DeFiLlama's /cexs endpoint publishes `inflows_24h` per
 * exchange (88 CEX, no signup, no card — verified 4 Dec 2026 and again
 * 7 Dec 2026 from this VM).
 *
 * Interpretation (skill §3, applied verbatim):
 *   inflows_24h > 0  = net deposits INTO exchanges  → sell pressure
 *                       (whales positioning to sell)
 *   inflows_24h < 0  = net withdrawals FROM exchanges → accumulation bias
 *                       (whales pulling coins into cold storage)
 * The endpoint has NO outflow field, so "accumulation" is read as
 * negative net inflow, and internal hot↔cold transfers of one exchange
 * are not separable — the panel says so.
 *
 * This feed needs NO CMC key, so it works in demo mode too (clearly
 * labelled with its own source, DeFiLlama). On fetch failure the caller
 * falls back to labelled sample data.
 */

const LLAMA_CEXS = 'https://api.llama.fi/cexs';
const TTL_MS = 5 * 60 * 1000; // CEX flows move slowly; 5 min cache is plenty
const TIMEOUT_MS = 10_000;

let cache = null; // { expiresAt, value }

async function fetchCexs() {
  const res = await fetch(LLAMA_CEXS, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`DeFiLlama /cexs failed with HTTP ${res.status}`);
  const json = await res.json();
  if (!json || !Array.isArray(json.cexs)) throw new Error('DeFiLlama /cexs: unexpected response shape');
  return json.cexs;
}

/**
 * Returns { asOf, totalInflows24h, bias, biasStrength, exchanges[] }.
 * exchanges: top 8 by |inflows_24h|, each { name, inflows_24h, currentTvl,
 * spotVolume, interpretation } where interpretation is 'sell-pressure' for
 * net deposits and 'accumulation' for net withdrawals.
 */
async function getWhaleFlows() {
  if (cache && cache.expiresAt > Date.now()) return cache.value;
  const cexs = await fetchCexs();
  const top = [...cexs]
    .filter((c) => typeof c.inflows_24h === 'number')
    .sort((a, b) => Math.abs(b.inflows_24h) - Math.abs(a.inflows_24h))
    .slice(0, 8)
    .map((c) => ({
      name: c.name,
      inflows_24h: c.inflows_24h,
      currentTvl: c.currentTvl,
      spotVolume: c.spotVolume,
      interpretation: c.inflows_24h > 0 ? 'sell-pressure' : 'accumulation',
    }));
  const totalInflows24h = cexs.reduce((s, c) => s + (c.inflows_24h || 0), 0);
  const abs = Math.abs(totalInflows24h);
  const value = {
    asOf: new Date().toISOString(),
    totalInflows24h,
    // Aggregate bias across all tracked CEX (net deposits vs withdrawals).
    bias: totalInflows24h > 0 ? 'DISTRIBUTION' : totalInflows24h < 0 ? 'ACCUMULATION' : 'NEUTRAL',
    biasStrength: abs >= 5e9 ? 'strong' : abs >= 1e9 ? 'moderate' : 'mild',
    exchanges: top,
    note: 'Net CEX flow (DeFiLlama, 24h). Positive = net deposits into exchanges (sell pressure); negative = net withdrawals (accumulation bias). No outflow field exists, so accumulation is read as negative net inflow. Whale flow is confirmation only — not a standalone signal.',
  };
  cache = { expiresAt: Date.now() + TTL_MS, value };
  return value;
}

module.exports = { getWhaleFlows };
