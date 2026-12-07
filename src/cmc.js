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
 * THREE DATA MODES (see README):
 *   LIVE    — CMC_API_KEY is set. Full Pro API, all 10 endpoints.
 *   KEYLESS — no key. CMC's official keyless public API
 *             (https://pro-api.coinmarketcap.com/public-api/...) serves REAL
 *             live data for a subset of endpoints, on a shared anonymous
 *             quota. Endpoints that require a key fall back to labelled
 *             sample data (never presented as live).
 *   DEMO    — per-route fallback when neither live nor keyless can serve a
 *             route: clearly-labelled sample data from src/demo-data.js.
 *
 * Keyless availability was verified live 7 Dec 2026 (see docs/API_PROOF.md
 * §6 + docs/evidence/): listings/latest and altcoin-season-index return
 * real data with error_code 0 and no key; global-metrics and fear-and-greed
 * accept anonymous calls but share a quota that can be exhausted (error
 * 1022 on a busy egress IP); gainers-losers, listings/new and quotes/latest
 * require a key (error 1005) and are NOT keyless.
 *
 * Endpoints used by this app (all GET):
 *   /v1/cryptocurrency/trending/gainers-losers  — top gainers & losers (24h) [key only]
 *   /v3/cryptocurrency/listings/latest          — ranked listings (screener source) [keyless OK]
 *   /v3/cryptocurrency/quotes/latest            — quotes for watchlist symbols [key only]
 *   /v1/cryptocurrency/listings/new             — newly listed cryptocurrencies [key only]
 *   /v1/cryptocurrency/trending/latest          — trending now (most-searched) [key only]
 *   /v1/cryptocurrency/trending/most-visited    — most-visited coins [key only]
 *   /v1/global-metrics/quotes/latest            — total market cap, BTC/ETH dominance [keyless OK]
 *   /v3/fear-and-greed/latest                   — Fear & Greed Index (0-100) [keyless OK]
 *   /v1/altcoin-season-index/latest             — Altcoin Season Index (0-100) [keyless OK]
 *   /v1/key/info                                — plan + credit usage (proof of call) [key only]
 */

const CMC_BASE = 'https://pro-api.coinmarketcap.com';
const CMC_KEYLESS_BASE = 'https://pro-api.coinmarketcap.com/public-api';

const API_KEY = process.env.CMC_API_KEY || '';
// Set CMC_KEYLESS=off to disable the keyless tier (demo-only without a key).
const KEYLESS_ENABLED = (process.env.CMC_KEYLESS || 'on').toLowerCase() !== 'off';

function hasKey() {
  return Boolean(API_KEY);
}

function mode() {
  if (hasKey()) return 'live';
  return KEYLESS_ENABLED ? 'keyless' : 'demo';
}

// ---------------------------------------------------------------------------
// Live call log — every CMC request this process makes, newest last.
// Exposed via GET /api/usage (no secrets: the key is never logged).
// ---------------------------------------------------------------------------
const callLog = []; // { time, endpoint, mode, httpStatus, creditCount, ms, error? }
const CALL_LOG_MAX = 50;

function logCall(entry) {
  callLog.push({ time: new Date().toISOString(), ...entry });
  if (callLog.length > CALL_LOG_MAX) callLog.splice(0, callLog.length - CALL_LOG_MAX);
}

function getCallLog() {
  return [...callLog].reverse(); // newest first
}

// ---------------------------------------------------------------------------
// Rate limiting + pacing (added 7 Dec 2026 after live 1008 errors).
//
// The Basic plan's per-minute rate limit is low enough that ONE dashboard
// visitor already cost ~15 CMC calls/min with the old 15 s TTLs (movers 4 +
// listings 4 + new-listings 4 + global 1 + trending 2 per minute; ~23/min
// with a watchlist + compare active). Two concurrent visitors — or a cold
// Netlify container + a curl burst — pushed it over the limit (error 1008),
// and with no backoff every 15 s refresh retried into the same wall.
//
// Three layers keep this process under ~20 calls/min with margin:
//   1. Longer TTLs (below): a single visitor now costs ~4 calls/min.
//   2. A token budget: at most RATE_BUDGET_PER_MIN real CMC calls per
//      rolling minute per process; past the budget, callers get stale data
//      (or the demo fallback) instead of another CMC request.
//   3. A cooldown: after any 1008 (or HTTP 429) no CMC call is attempted
//      for RATE_LIMIT_COOLDOWN_MS; stale data is served instead.
// A 200 ms minimum gap between call starts also smooths cold-start bursts
// (a fresh container fires ~9 calls at once on first dashboard load).
// All four knobs are env-overridable (see below) for tests/ops.
// ---------------------------------------------------------------------------
function envInt(name, fallback) {
  const v = parseInt(process.env[name], 10);
  return Number.isFinite(v) && v >= 0 ? v : fallback;
}

const RATE_BUDGET_PER_MIN = envInt('CMC_MAX_CALLS_PER_MIN', 20);
const RATE_LIMIT_COOLDOWN_MS = envInt('CMC_RATE_LIMIT_COOLDOWN_MS', 30 * 1000);
const MIN_CALL_GAP_MS = envInt('CMC_MIN_CALL_GAP_MS', 200);

const callStarts = []; // ms timestamps of CMC calls started in the last 60 s
let rateLimitedUntil = 0; // ms epoch; no CMC calls while Date.now() < this

function acquireBudget() {
  const now = Date.now();
  if (now < rateLimitedUntil) {
    const err = new Error(
      `CMC rate-limit cooldown active until ${new Date(rateLimitedUntil).toISOString()}; serving stale/demo data`
    );
    err.code = 'RATE_LIMITED';
    throw err;
  }
  while (callStarts.length && callStarts[0] <= now - 60000) callStarts.shift();
  if (callStarts.length >= RATE_BUDGET_PER_MIN) {
    const err = new Error(
      `CMC call budget exhausted (${RATE_BUDGET_PER_MIN}/min); serving stale/demo data`
    );
    err.code = 'RATE_BUDGET';
    throw err;
  }
  callStarts.push(now);
}

function noteRateLimit() {
  rateLimitedUntil = Date.now() + RATE_LIMIT_COOLDOWN_MS;
}

// Serialises only the START of each CMC call (fetches still run
// concurrently): consecutive calls begin at least MIN_CALL_GAP_MS apart.
let lastCallStart = 0;
let slotChain = Promise.resolve();

function waitForSlot() {
  const task = slotChain.then(async () => {
    const wait = Math.max(0, lastCallStart + MIN_CALL_GAP_MS - Date.now());
    lastCallStart = Date.now() + wait;
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  });
  slotChain = task.catch(() => {});
  return task;
}

function cmcError(json, res) {
  const st = (json && json.status) || {};
  // CMC v3 endpoints return error_code as the STRING '0' on success
  // (v1 returns the number 0). Number() normalises both; a real error
  // code (e.g. 1006, 1022) survives, 0/'0'/missing falls back to HTTP.
  const code = Number(st.error_code) || res.status;
  const msg = st.error_message
    ? `CMC error ${code}: ${st.error_message}`
    : `CMC request failed (error_code ${code}, HTTP ${res.status})`;
  const err = new Error(msg);
  err.code = code;
  err.httpStatus = res.status;
  return err;
}

// True only when CMC reports a real error. The v3 endpoints return
// error_code as the string '0' on success, which is truthy in JS —
// a bare truthiness check throws on every successful v3 response.
function statusHasError(json) {
  const code = json && json.status ? json.status.error_code : undefined;
  return code !== undefined && code !== null && code !== '' && Number(code) !== 0;
}

// CMC v3 endpoints return `quote` as an ARRAY of per-currency objects
// ([{symbol:'USD', price, ...}]) while v1 returns {USD: {...}}.
// The whole dashboard reads c.quote.USD, so normalise once, here,
// for every v3 response (listings + quotes), keyed or listed alike.
function normalizeV3(json) {
  const data = json && json.data;
  const items = Array.isArray(data)
    ? data
    : data && typeof data === 'object'
      ? Object.values(data)
      : [];
  for (const item of items) {
    if (item && Array.isArray(item.quote)) {
      const bySymbol = {};
      for (const q of item.quote) {
        if (q && q.symbol) bySymbol[q.symbol] = q;
      }
      item.quote = bySymbol;
    }
  }
}

/**
 * Raw CMC call with a key. Returns the parsed JSON exactly as CMC returns
 * it (status + data envelope). Throws on non-2xx so callers can fall back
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
  const started = Date.now();
  await waitForSlot();
  acquireBudget();
  const res = await fetch(url.toString(), {
    method: 'GET',
    headers: {
      'X-CMC_PRO_API_KEY': API_KEY,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(10000),
  });
  const json = await res.json().catch(() => null);
  if (json) normalizeV3(json);
  if (res.status === 429 || Number(json?.status?.error_code) === 1008) noteRateLimit();
  logCall({
    endpoint: path,
    mode: 'live',
    httpStatus: res.status,
    creditCount: json?.status?.credit_count ?? null,
    ms: Date.now() - started,
    error: !res.ok || !json || statusHasError(json)
      ? (json?.status?.error_message || `HTTP ${res.status}`)
      : undefined,
  });
  if (!res.ok || !json || statusHasError(json)) throw cmcError(json, res);
  return json;
}

/**
 * Raw CMC call WITHOUT a key, via the official keyless public API.
 * Same response envelope as the Pro API. Throws on any CMC error
 * (e.g. 1022 anonymous quota exhausted) so callers fall back to demo data.
 */
async function cmcGetKeyless(path, params = {}) {
  if (!KEYLESS_ENABLED) {
    const err = new Error('Keyless mode disabled (CMC_KEYLESS=off)');
    err.code = 'KEYLESS_OFF';
    throw err;
  }
  const url = new URL(CMC_KEYLESS_BASE + path);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }
  const started = Date.now();
  await waitForSlot();
  acquireBudget();
  const res = await fetch(url.toString(), {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(10000),
  });
  const json = await res.json().catch(() => null);
  if (json) normalizeV3(json);
  if (res.status === 429 || Number(json?.status?.error_code) === 1008) noteRateLimit();
  logCall({
    endpoint: path,
    mode: 'keyless',
    httpStatus: res.status,
    creditCount: json?.status?.credit_count ?? null,
    ms: Date.now() - started,
    error: !res.ok || !json || statusHasError(json)
      ? (json?.status?.error_message || `HTTP ${res.status}`)
      : undefined,
  });
  if (!res.ok || !json || statusHasError(json)) throw cmcError(json, res);
  return json;
}

// ---------------------------------------------------------------------------
// In-memory cache with single-flight dedupe + stale-on-error.
//
// TTLs (raised 7 Dec 2026 after live 1008 rate-limit errors — the old
// 15 s fast TTL expired exactly on every 15 s dashboard refresh, so every
// cycle re-fetched everything):
//   FAST 60 s  — listings / movers / quotes / new-listings (CMC "latest"
//                data itself refreshes every 15 s, so 60 s costs at most
//                45 s of extra staleness on fast-moving panels)
//   MED  5 min — global metrics / trending / most-visited / key-info
//                (24 h stats and plan/usage barely move minute to minute)
//   SLOW 15 min — fear & greed / altcoin season (CMC updates them 15-minutely)
// One visitor now costs ~4 CMC calls/min steady-state (~6 with a watchlist
// + compare active), down from ~15 (~23) — plus the 20/min budget above,
// so even 3 concurrent visitors stay under the Basic per-minute limit.
//
// Single-flight: concurrent identical requests share one in-flight fetch
// instead of each hitting CMC (a dashboard refresh fires screener + whale
// + several panels in the same instant).
//
// Stale-on-error: when a fetch fails (1008 rate limit, 5xx, network,
// budget exhausted) AND a previous good value exists (kept up to
// STALE_MAX_MS past expiry), the stale value is served instead of failing
// — the route stays live and labels the response stale (see isStale())
// rather than flipping the panel to labelled sample data. Only a key that
// never succeeded throws, so routes still fall back to demo on first load.
// ---------------------------------------------------------------------------
const cache = new Map(); // key -> { expiresAt, staleUntil, value }
const inflight = new Map(); // key -> Promise<value>
const staleMarks = new WeakMap(); // value object -> true (served stale this time)

/** True when this value object was served from the stale cache. */
function isStale(value) {
  return staleMarks.get(value) === true;
}

function cached(key, ttlMs, fn) {
  const hit = cache.get(key);
  const now = Date.now();
  if (hit && hit.expiresAt > now) {
    staleMarks.delete(hit.value);
    return Promise.resolve(hit.value);
  }
  const running = inflight.get(key);
  if (running) return running;
  const p = Promise.resolve()
    .then(fn)
    .then(
      (value) => {
        cache.set(key, {
          expiresAt: Date.now() + ttlMs,
          // Stale window runs from EXPIRY, not from fetch time — otherwise
          // a slow endpoint (TTL 15 min) could never serve stale inside a
          // 10 min window. Stale is servable for STALE_MAX_MS past expiry.
          staleUntil: Date.now() + ttlMs + STALE_MAX_MS,
          value,
        });
        staleMarks.delete(value);
        return value;
      },
      (err) => {
        if (hit && Date.now() < hit.staleUntil) {
          staleMarks.set(hit.value, true);
          return hit.value;
        }
        throw err;
      }
    );
  inflight.set(key, p);
  // Detach cleanup from the returned promise so a rejection here cannot
  // surface as an unhandled rejection (callers handle p itself).
  p.then(
    () => { if (inflight.get(key) === p) inflight.delete(key); },
    () => { if (inflight.get(key) === p) inflight.delete(key); }
  );
  return p;
}

const TTL_FAST = envInt('CMC_TTL_FAST_MS', 60 * 1000); // listings / movers / quotes
const TTL_SLOW = envInt('CMC_TTL_SLOW_MS', 15 * 60 * 1000); // fear & greed / altcoin season
const TTL_MED = envInt('CMC_TTL_MED_MS', 5 * 60 * 1000); // global metrics
const STALE_MAX_MS = envInt('CMC_STALE_MAX_MS', 10 * 60 * 1000); // serve stale up to 10 min past expiry

/**
 * Pick the transport for one endpoint: keyed call when a key exists,
 * keyless call when the endpoint supports it, otherwise throw NO_KEYLESS
 * (the route falls back to labelled sample data).
 */
function transport(path, params, keylessOk) {
  if (hasKey()) return cmcGet(path, params);
  if (keylessOk) return cmcGetKeyless(path, params);
  const err = new Error(`CMC endpoint ${path} requires an API key (not available keyless)`);
  err.code = 'NO_KEYLESS';
  throw err;
}

function getGainersLosers(limit = 10) {
  return cached(`movers:${limit}`, TTL_FAST, () =>
    transport('/v1/cryptocurrency/trending/gainers-losers', {
      start: 1,
      limit,
      sort_dir: 'desc',
    }, false)
  );
}

function getListings(limit = 100, sort = 'market_cap') {
  return cached(`listings:${limit}:${sort}`, TTL_FAST, () =>
    transport('/v3/cryptocurrency/listings/latest', {
      start: 1,
      limit,
      sort,
      sort_dir: 'desc',
      convert: 'USD',
    }, true)
  );
}

// Canonical CMC ids for the coins this app compares / watchlists.
// CMC v3 quotes/latest?symbol=... returns EVERY token sharing a symbol
// (28 rows for BTC,ETH,SOL alone), so "one row per symbol" is ambiguous:
// the old code took the LAST row per symbol, which was a meme token
// (BTC -> "Big Titty Coin" id 42691, ETH -> "Bridged ETH" id 39555,
// SOL -> "Solidify" id 29905, price null) while reporting mode "live".
// Querying by id returns exactly one coin per id, so known symbols are
// always resolved by id. Every id below was verified live 7 Dec 2026
// (listings/latest top 200 + cryptocurrency/map) — note the demo file's
// ids for ZEC/XLM/SUI/PENGU/ASTER/PUMP/LDO/VIRTUAL/M were stale/wrong
// and are NOT used here. TON is deliberately absent: CMC now lists
// Toncoin (id 11419) under the symbol GRAM, so no TON id can satisfy
// the symbol-keyed contract; TON falls through to the fallback below.
const SYMBOL_TO_CMC_ID = {
  BTC: 1, ETH: 1027, USDT: 825, BNB: 1839, SOL: 5426, XRP: 52,
  USDC: 3408, ZEC: 1437, DOGE: 74, TRX: 1958, ADA: 2010, XLM: 512,
  UNI: 7083, LINK: 1975, NEAR: 6535, SUI: 20947, CRO: 3635, AAVE: 7278,
  PENGU: 34466, ASTER: 36341, PUMP: 36507, MYX: 36410, ZORA: 35931,
  ATOM: 3794, DOT: 6636, LDO: 8000, VIRTUAL: 29420, M: 35491,
};

// From a symbol-query response (all tokens sharing the requested symbols),
// keep exactly one coin per symbol: the largest market cap. That is the
// canonical coin (Bitcoin among BTC tickers, Ethereum among ETH, ...).
// Used only for symbols with no known CMC id above.
function pickCanonicalBySymbol(items) {
  const best = new Map(); // symbol -> coin
  for (const c of items) {
    if (!c || !c.symbol) continue;
    const prev = best.get(c.symbol);
    const mcap = c.quote && c.quote.USD ? c.quote.USD.market_cap || 0 : 0;
    const prevMcap = prev && prev.quote && prev.quote.USD ? prev.quote.USD.market_cap || 0 : 0;
    if (!prev || mcap > prevMcap) best.set(c.symbol, c);
  }
  return [...best.values()];
}

function getQuotes(symbols) {
  const upper = symbols.map((s) => String(s).toUpperCase());
  const key = upper.slice().sort().join(',');
  return cached(`quotes:${key}`, TTL_FAST, async () => {
    const known = upper.filter((s) => SYMBOL_TO_CMC_ID[s]);
    const unknown = upper.filter((s) => !SYMBOL_TO_CMC_ID[s]);
    const rows = [];
    // CMC accepts id OR symbol per call, never mixed — so known symbols go
    // out as one id-based call (exact), unknown ones as a symbol call.
    if (known.length) {
      const json = await transport('/v3/cryptocurrency/quotes/latest', {
        id: known.map((s) => SYMBOL_TO_CMC_ID[s]).join(','),
        convert: 'USD',
      }, false);
      rows.push(...Object.values(json.data));
    }
    if (unknown.length) {
      const json = await transport('/v3/cryptocurrency/quotes/latest', {
        symbol: unknown.join(','),
        convert: 'USD',
      }, false);
      rows.push(...pickCanonicalBySymbol(Object.values(json.data)));
    }
    // One row per requested symbol, in requested order. Callers
    // (server.js /api/compare + /api/quotes) read Object.values(json.data),
    // which for this array is exactly these rows.
    const bySymbol = new Map(rows.map((c) => [c.symbol, c]));
    return {
      status: { error_code: '0' },
      data: upper.map((s) => bySymbol.get(s)).filter(Boolean),
    };
  });
}

function getNewListings(limit = 20) {
  return cached(`new:${limit}`, TTL_FAST, () =>
    transport('/v1/cryptocurrency/listings/new', { start: 1, limit, sort_dir: 'desc' }, false)
  );
}

/**
 * Trending now (crypto-market-rank technique: a second, attention-based
 * rank board next to the price-based movers board). Same coin shape as
 * listings/latest, so the UI reuses the mover row renderer.
 * Key-only until verified keyless (see note above).
 */
function getTrending(limit = 10) {
  return cached(`trending:${limit}`, TTL_MED, () =>
    transport('/v1/cryptocurrency/trending/latest', { start: 1, limit, sort_dir: 'desc' }, false)
  );
}

function getMostVisited(limit = 10) {
  return cached(`mostvisited:${limit}`, TTL_MED, () =>
    transport('/v1/cryptocurrency/trending/most-visited', { start: 1, limit }, false)
  );
}

function getGlobalMetrics() {
  return cached('global', TTL_MED, () =>
    transport('/v1/global-metrics/quotes/latest', { convert: 'USD' }, true)
  );
}

function getFearGreed() {
  return cached('feargreed', TTL_SLOW, () => transport('/v3/fear-and-greed/latest', {}, true));
}

function getAltcoinSeason() {
  return cached('altseason', TTL_SLOW, () =>
    transport('/v1/altcoin-season-index/latest', {}, true)
  );
}

function getKeyInfo() {
  return cached('keyinfo', TTL_MED, () => transport('/v1/key/info', {}, false));
}

module.exports = {
  hasKey,
  mode,
  cmcGet,
  cmcGetKeyless,
  getCallLog,
  isStale,
  TTL_FAST,
  TTL_MED,
  TTL_SLOW,
  RATE_BUDGET_PER_MIN,
  getGainersLosers,
  getListings,
  getQuotes,
  getNewListings,
  getTrending,
  getMostVisited,
  getGlobalMetrics,
  getFearGreed,
  getAltcoinSeason,
  getKeyInfo,
};
