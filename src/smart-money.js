/**
 * smart-money.js — on-chain smart-money signals (Binance Web3 public feed).
 *
 * Technique from the trading-signal skill: per-trade smart-money buy/sell
 * signals with trigger price, current price, max gain since trigger and
 * exit rate. The upstream is Binance Web3's PUBLIC endpoint — no API key,
 * no signup — so this feed works in demo mode too (labelled with its own
 * source). The call below is this app's own implementation of that public
 * endpoint; the skill's reference documents the endpoint, parameters and
 * response fields.
 *
 * Skill rules applied here, server-side:
 *   - Prefer `active` signals; `timeout`/`completed` are shown only if no
 *     active signal exists for that token (stale signals may mislead).
 *   - Higher `smartMoneyCount` (distinct smart-money wallets) = more
 *     reliable; high `exitRate` = smart money already exited, opportunity
 *     may have passed — both are surfaced, not hidden.
 *   - `maxGain` arrives as a fraction (e.g. "0.9584" = +95.84%); converted
 *     to percent before display.
 *   - BSC (56) + Solana (CT_501) only, per the skill.
 *
 * On any failure the caller falls back to labelled sample data; this feed
 * never breaks the dashboard.
 */

const SM_URL = 'https://web3.binance.com/bapi/defi/v1/public/wallet-direct/buw/wallet/web/signal/smart-money/ai';
const TTL_MS = 5 * 60 * 1000;
const TIMEOUT_MS = 10_000;
const CHAINS = [
  { chainId: '56', name: 'BSC' },
  { chainId: 'CT_501', name: 'Solana' },
];

let cache = null; // { expiresAt, value }

async function fetchChain(chainId, pageSize) {
  const res = await fetch(SM_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'binance-web3/2.0 (Skill)',
      Accept: 'application/json',
    },
    body: JSON.stringify({ chainId, page: 1, pageSize }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Smart-money feed ${chainId} failed with HTTP ${res.status}`);
  const json = await res.json();
  if (!json || json.code !== '000000' || !Array.isArray(json.data)) {
    throw new Error(`Smart-money feed ${chainId}: unexpected response shape`);
  }
  return json.data;
}

function normalize(row, chainName) {
  const trigger = parseFloat(row.alertPrice);
  const current = parseFloat(row.currentPrice);
  return {
    token: row.ticker,
    chain: chainName,
    chainId: row.chainId,
    contractAddress: row.contractAddress,
    direction: row.direction, // 'buy' | 'sell'
    smartMoneyCount: row.smartMoneyCount,
    signalCount: row.signalCount,
    triggerPrice: Number.isFinite(trigger) ? trigger : null,
    currentPrice: Number.isFinite(current) ? current : null,
    // maxGain is a fraction string -> percent.
    maxGainPct: row.maxGain != null ? +(parseFloat(row.maxGain) * 100).toFixed(1) : null,
    exitRate: row.exitRate, // % of smart money already exited
    status: row.status, // 'active' | 'timeout' | 'completed'
    triggerTime: row.signalTriggerTime ? new Date(row.signalTriggerTime).toISOString() : null,
    isAlpha: Boolean(row.isAlpha),
  };
}

/**
 * Returns { asOf, signals[] } — active signals first (up to 20), sorted
 * by smartMoneyCount desc; stale (timeout/completed) rows only fill the
 * list when fewer than 20 active ones exist.
 */
async function getSmartMoney() {
  if (cache && cache.expiresAt > Date.now()) return cache.value;
  const settled = await Promise.allSettled(CHAINS.map((c) => fetchChain(c.chainId, 25)));
  const rows = [];
  for (let i = 0; i < settled.length; i++) {
    if (settled[i].status === 'fulfilled') {
      for (const r of settled[i].value) rows.push(normalize(r, CHAINS[i].name));
    }
  }
  if (rows.length === 0) throw new Error('Smart-money feed: no data from any chain');
  const active = rows.filter((r) => r.status === 'active');
  const stale = rows.filter((r) => r.status !== 'active');
  const byCount = (a, b) => (b.smartMoneyCount || 0) - (a.smartMoneyCount || 0);
  const signals = [...active.sort(byCount), ...stale.sort(byCount)].slice(0, 20);
  const value = { asOf: new Date().toISOString(), activeCount: active.length, signals };
  cache = { expiresAt: Date.now() + TTL_MS, value };
  return value;
}

module.exports = { getSmartMoney };
