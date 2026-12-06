/**
 * cmc.js — CoinMarketCap API client (server-side only).
 *
 * The API key is NEVER exposed to the browser. It is read from the
 * CMC_API_KEY environment variable and sent only as the
 * `X-CMC_PRO_API_KEY` header from this server.
 *
 * Base URL: https://pro-api.coinmarketcap.com
 * Docs: https://coinmarketcap.com/api/documentation/v1/
 *
 * Endpoints used by this app (all GET):
 *   /v1/cryptocurrency/trending/gainers-losers  — top gainers & losers (24h)
 *   /v3/cryptocurrency/listings/latest          — ranked listings (screener source)
 *   /v3/cryptocurrency/quotes/latest            — quotes for watchlist symbols
 *   /v1/cryptocurrency/listings/new             — newly listed cryptocurrencies
 *   /v1/global-metrics/quotes/latest            — total market cap, BTC/ETH dominance
 *   /v3/fear-and-greed/latest                   — Fear & Greed Index (0-100)
 *   /v1/altcoin-season-index/latest             — Altcoin Season Index (0-100)
 *   /v1/key/info                                — plan + credit usage (proof of call)
 */

const CMC_BASE = 'https://pro-api.coinmarketcap.com';

const API_KEY = process.env.CMC_API_KEY || '';

function hasKey() {
  return Boolean(API_KEY);
}

/**
 * Raw CMC call. Returns the parsed JSON exactly as CMC returns it
 * (status + data envelope). Throws on non-2xx so callers can fall back
 * to demo data and surface the real error message.
 */
async function cmcGet(path, params = {}) {
  if (!hasKey()) {
    const err = new Error('CMC_API_KEY is not set');
    err.code = 'NO_API_KEY';
    throw err;
  }
  const url = new URL(CMC_BASE + path);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }
  const res = await fetch(url.toString(), {
    method: 'GET',
    headers: {
      'X-CMC_PRO_API_KEY': API_KEY,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(15000),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json) {
    const msg =
      (json && json.status && json.status.error_message) ||
      `CMC request failed with HTTP ${res.status}`;
    const err = new Error(msg);
    err.code = (json && json.status && json.status.error_code) || res.status;
    err.httpStatus = res.status;
    throw err;
  }
  return json;
}

// ---------------------------------------------------------------------------
// Tiny in-memory cache. CMC "latest" prices refresh every 15s (since Nov 2026),
// so a 15s TTL keeps the dashboard live while staying far below the
// Basic plan rate limit (50 req/min) and credit budget.
// Fear & Greed / Altcoin Season update every 15 minutes -> 15 min TTL.
// ---------------------------------------------------------------------------
const cache = new Map(); // key -> { expiresAt, value }

function cached(key, ttlMs, fn) {
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return Promise.resolve(hit.value);
  return fn().then((value) => {
    cache.set(key, { expiresAt: Date.now() + ttlMs, value });
    return value;
  });
}

const TTL_FAST = 15 * 1000; // listings / movers / quotes
const TTL_SLOW = 15 * 60 * 1000; // fear & greed / altcoin season
const TTL_MED = 60 * 1000; // global metrics

function getGainersLosers(limit = 10) {
  return cached(`movers:${limit}`, TTL_FAST, () =>
    cmcGet('/v1/cryptocurrency/trending/gainers-losers', {
      start: 1,
      limit,
      sort_dir: 'desc',
    })
  );
}

function getListings(limit = 100, sort = 'market_cap') {
  return cached(`listings:${limit}:${sort}`, TTL_FAST, () =>
    cmcGet('/v3/cryptocurrency/listings/latest', {
      start: 1,
      limit,
      sort,
      sort_dir: 'desc',
      convert: 'USD',
    })
  );
}

function getQuotes(symbols) {
  const key = symbols.slice().sort().join(',');
  return cached(`quotes:${key}`, TTL_FAST, () =>
    cmcGet('/v3/cryptocurrency/quotes/latest', { symbol: key, convert: 'USD' })
  );
}

function getNewListings(limit = 20) {
  return cached(`new:${limit}`, TTL_FAST, () =>
    cmcGet('/v1/cryptocurrency/listings/new', { start: 1, limit, sort_dir: 'desc' })
  );
}

function getGlobalMetrics() {
  return cached('global', TTL_MED, () =>
    cmcGet('/v1/global-metrics/quotes/latest', { convert: 'USD' })
  );
}

function getFearGreed() {
  return cached('feargreed', TTL_SLOW, () => cmcGet('/v3/fear-and-greed/latest'));
}

function getAltcoinSeason() {
  return cached('altseason', TTL_SLOW, () => cmcGet('/v1/altcoin-season-index/latest'));
}

function getKeyInfo() {
  return cached('keyinfo', TTL_MED, () => cmcGet('/v1/key/info'));
}

module.exports = {
  hasKey,
  cmcGet,
  getGainersLosers,
  getListings,
  getQuotes,
  getNewListings,
  getGlobalMetrics,
  getFearGreed,
  getAltcoinSeason,
  getKeyInfo,
};
