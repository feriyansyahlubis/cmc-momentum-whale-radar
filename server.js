/**
 * server.js — CMC Momentum & Whale Radar
 * --------------------------------------
 * Node + Express server. Serves the dashboard (public/) and proxies every
 * CoinMarketCap call server-side, so the API key never reaches the browser.
 *
 * Modes (per response, field "mode"):
 *   LIVE    — CMC_API_KEY is set in the environment. All data comes from the
 *             real CoinMarketCap API (see src/cmc.js for the endpoint list).
 *   KEYLESS — no key. CMC's official keyless public API serves REAL live
 *             data for listings/global-metrics/fear-greed/altcoin-season.
 *             Endpoints that require a key fall back to labelled sample data.
 *   DEMO    — neither live nor keyless could serve this route: the same
 *             routes return clearly-labelled SAMPLE data (src/demo-data.js)
 *             so the app can be reviewed end-to-end without a key. The UI
 *             shows a DEMO badge and /api/* reports mode:"demo".
 *
 * Run:
 *   CMC_API_KEY=your-key npm start        # live mode
 *   npm start                              # keyless mode (real CMC data where possible)
 *   CMC_KEYLESS=off npm start              # demo-only mode (no keyless calls)
 *   PORT=8080 npm start
 */

const express = require('express');
const path = require('path');
const cmc = require('./src/cmc');
const demo = require('./src/demo-data');
const scoring = require('./src/scoring');
const { signalGrade, flowTier } = require('./src/signal-grade');
const whale = require('./src/whale');
const smartMoney = require('./src/smart-money');

const app = express();
const PORT = process.env.PORT || 3000;
const MODE = cmc.mode(); // 'live' | 'keyless' (server-wide default; per-route may fall back to 'demo')

app.use(express.json());
// Static files + SPA fallback only when run as a standalone server
// (node server.js / npm start). When required by a serverless function
// (Netlify Functions), the platform serves public/ from the publish
// directory and the fallback must not answer HTML for unmatched /api/*.
if (require.main === module) {
  app.use(express.static(path.join(__dirname, 'public')));
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Wrap a CMC-or-demo fetch: try live/keyless, fall back to demo data on any
 * error. The response always says which mode actually served the data.
 * When the live fetch fails but a stale cached value exists, cmc serves it
 * instead of throwing — the response then carries stale:true (data is real,
 * just older than the TTL), never silently presented as fresh.
 */
async function withFallback(liveFn, demoValue, res, label) {
  try {
    const data = await liveFn();
    return res.json({ mode: MODE, source: MODE === 'live' ? 'coinmarketcap' : 'coinmarketcap-keyless', ...(cmc.isStale(data) ? { stale: true } : {}), data });
  } catch (err) {
    console.error(`[${MODE}:${label}] ${err.message} — falling back to demo data`);
    return res.json({
      mode: 'demo',
      source: 'sample',
      warning: `Live CMC call failed (${err.message}); showing clearly-labelled sample data.`,
      data: demoValue,
    });
  }
}

function demoListings(limit) {
  return { status: demo.MOVERS.status, data: demo.LISTINGS.slice(0, limit) };
}

// Spread into a route response when its CMC payload was served from the
// stale cache (real data, older than the TTL) — e.g. during a 1008
// rate-limit cooldown. Omitted when the data is fresh.
function staleFlag(raw) {
  return cmc.isStale(raw) ? { stale: true } : {};
}

function demoMovers(limit) {
  const sorted = [...demo.LISTINGS].sort(
    (a, b) => b.quote.USD.percent_change_24h - a.quote.USD.percent_change_24h
  );
  return { gainers: sorted.slice(0, limit), losers: sorted.slice(-limit).reverse() };
}

function demoOverview() {
  return {
    global: demo.GLOBAL_METRICS.data,
    fearGreed: demo.FEAR_GREED.data,
    altcoinSeason: demo.ALTCOIN_SEASON.data,
  };
}

function demoQuotes(symbols) {
  return demo.LISTINGS.filter((c) => symbols.includes(c.symbol));
}

// ---------------------------------------------------------------------------
// API routes (all under /api — the browser never talks to CMC directly)
// ---------------------------------------------------------------------------

app.get('/api/status', (req, res) => {
  res.json({
    mode: MODE,
    hasKey: cmc.hasKey(),
    endpoints: [
      'GET /v1/cryptocurrency/trending/gainers-losers',
      'GET /v3/cryptocurrency/listings/latest',
      'GET /v3/cryptocurrency/quotes/latest',
      'GET /v1/cryptocurrency/listings/new',
      'GET /v1/cryptocurrency/trending/latest',
      'GET /v1/cryptocurrency/trending/most-visited',
      'GET /v1/global-metrics/quotes/latest',
      'GET /v3/fear-and-greed/latest',
      'GET /v1/altcoin-season-index/latest',
      'GET /v1/key/info',
    ],
    publicFeeds: [
      'GET https://api.llama.fi/cexs (DeFiLlama, no key)',
      'POST https://web3.binance.com/bapi/defi/v1/public/wallet-direct/buw/wallet/web/signal/smart-money/ai (Binance Web3 public, no key)',
    ],
    keylessEndpoints: [
      'GET /v3/cryptocurrency/listings/latest',
      'GET /v1/global-metrics/quotes/latest',
      'GET /v3/fear-and-greed/latest',
      'GET /v1/altcoin-season-index/latest',
    ],
    refreshSeconds: 15,
    dataTtlSeconds: { fast: cmc.TTL_FAST / 1000, medium: cmc.TTL_MED / 1000, slow: cmc.TTL_SLOW / 1000 },
    rateBudgetPerMinute: cmc.RATE_BUDGET_PER_MIN,
    timestamp: new Date().toISOString(),
    note:
      MODE === 'live'
        ? 'LIVE MODE: data from CoinMarketCap API (key).'
        : MODE === 'keyless'
          ? 'KEYLESS MODE: real CoinMarketCap data via the official keyless public API where available; key-only endpoints fall back to labelled sample data. Set CMC_API_KEY for full live mode.'
          : 'DEMO MODE: set CMC_API_KEY env var for live CoinMarketCap data.',
  });
});

/** Live CMC call log — proof the server really talks to CMC (no secrets). */
app.get('/api/usage', (req, res) => {
  res.json({ mode: MODE, source: 'server', calls: cmc.getCallLog() });
});

/** Top gainers + top losers (24h), from /v1/cryptocurrency/trending/gainers-losers (key only). */
app.get('/api/movers', async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 20);
  try {
    const json = await cmc.getGainersLosers(limit);
    // CMC returns gainers desc by % change; losers = same list sorted asc.
    const sorted = [...json.data].sort(
      (a, b) => b.quote.USD.percent_change_24h - a.quote.USD.percent_change_24h
    );
    return res.json({
      mode: MODE,
      source: MODE === 'live' ? 'coinmarketcap' : 'coinmarketcap-keyless',
      credit_count: json.status && json.status.credit_count,
      ...staleFlag(json),
      data: {
        gainers: sorted.slice(0, limit),
        losers: sorted.slice(-limit).reverse(),
      },
    });
  } catch (err) {
    console.error(`[${MODE}:movers] ${err.message}`);
    return res.json({ mode: 'demo', source: 'sample', warning: err.message, data: demoMovers(limit) });
  }
});

/**
 * Volume-spike screener, from /v3/cryptocurrency/listings/latest (keyless OK).
 * Query params: limit (default 100, max 200), minChange24h, minVolume24h,
 * minTurnover (%), q (symbol/name search), sort=spike|momentum|volume.
 * Every row carries spike {turnover_pct, score} and momentum (0-100).
 */
app.get('/api/screener', async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 100, 10), 200);
  const minChange = parseFloat(req.query.minChange24h) || -Infinity;
  const minVolume = parseFloat(req.query.minVolume24h) || 0;
  const minTurnover = parseFloat(req.query.minTurnover) || 0;
  const q = (req.query.q || '').trim().toLowerCase();
  const sort = (req.query.sort || 'spike').toLowerCase();

  let raw;
  let servedMode = MODE;
  let warning;
  try {
    raw = await cmc.getListings(limit, 'market_cap');
  } catch (err) {
    console.error(`[${MODE}:screener] ${err.message}`);
    raw = demoListings(limit);
    servedMode = 'demo';
    warning = `Live CMC call failed (${err.message}); showing clearly-labelled sample data.`;
  }
  const rows = filterScreener(raw.data);
  return res.json({
    mode: servedMode,
    source: servedMode === 'live' ? 'coinmarketcap' : servedMode === 'keyless' ? 'coinmarketcap-keyless' : 'sample',
    credit_count: raw.status && raw.status.credit_count,
    ...(warning ? { warning } : {}),
    ...staleFlag(raw),
    data: rows,
  });

  function filterScreener(listings) {
    const enriched = scoring.enrich(listings)
      .map((c) => ({
        ...c,
        signal: signalGrade(c),
        flow: flowTier(c.spike.turnover_pct, c.quote.USD.volume_change_24h),
      }))
      .filter((c) => {
      const u = c.quote.USD;
      if (u.percent_change_24h < minChange) return false;
      if (u.volume_24h < minVolume) return false;
      if (c.spike.turnover_pct < minTurnover) return false;
      if (q && !(c.symbol.toLowerCase().includes(q) || c.name.toLowerCase().includes(q))) return false;
      return true;
    });
    if (sort === 'momentum') return enriched.sort((a, b) => b.momentum - a.momentum);
    if (sort === 'volume') return enriched.sort((a, b) => b.quote.USD.volume_24h - a.quote.USD.volume_24h);
    return enriched.sort((a, b) => b.spike.score - a.spike.score);
  }
});

/**
 * Whale Flow — the biggest absolute money moving: top coins by 24h volume
 * among those whose turnover (volume/market cap) clears a threshold.
 * Default minTurnover 2% — a coin whose daily volume is >= 2% of its whole
 * market cap is seeing serious flow, not just noise.
 */
app.get('/api/whale', async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 20);
  const minTurnover = parseFloat(req.query.minTurnover) || 2;
  let raw;
  let servedMode = MODE;
  let warning;
  try {
    raw = await cmc.getListings(100, 'market_cap');
  } catch (err) {
    console.error(`[${MODE}:whale] ${err.message}`);
    raw = demoListings(100);
    servedMode = 'demo';
    warning = `Live CMC call failed (${err.message}); showing clearly-labelled sample data.`;
  }
  return res.json({
    mode: servedMode,
    source: servedMode === 'live' ? 'coinmarketcap' : servedMode === 'keyless' ? 'coinmarketcap-keyless' : 'sample',
    credit_count: raw.status && raw.status.credit_count,
    ...(warning ? { warning } : {}),
    ...staleFlag(raw),
    data: scoring.whaleRows(scoring.enrich(raw.data), { minTurnoverPct: minTurnover, limit }),
  });
});

/**
 * Compare 2–4 assets side by side, from /v3/cryptocurrency/quotes/latest
 * (key only; demo sample otherwise). Each row carries spike + momentum
 * computed against the compared set itself.
 */
app.get('/api/compare', async (req, res) => {
  const symbols = (req.query.symbols || '')
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean)
    .slice(0, 4);
  if (symbols.length < 2) {
    return res.status(400).json({ error: 'symbols query param required with 2-4 symbols, e.g. ?symbols=BTC,ETH,SOL' });
  }
  let rows;
  let servedMode = MODE;
  let warning;
  let json;
  try {
    json = await cmc.getQuotes(symbols);
    rows = Object.values(json.data);
  } catch (err) {
    console.error(`[${MODE}:compare] ${err.message}`);
    rows = demoQuotes(symbols);
    servedMode = 'demo';
    warning = `Live CMC call failed (${err.message}); showing clearly-labelled sample data.`;
  }
  // Keep requested order; drop symbols CMC/demo did not return.
  const bySymbol = Object.fromEntries(rows.map((c) => [c.symbol, c]));
  const ordered = symbols.map((s) => bySymbol[s]).filter(Boolean);
  return res.json({
    mode: servedMode,
    source: servedMode === 'live' ? 'coinmarketcap' : servedMode === 'keyless' ? 'coinmarketcap-keyless' : 'sample',
    ...(warning ? { warning } : {}),
    ...(json ? staleFlag(json) : {}),
    data: scoring.enrich(ordered).map((c) => ({
      ...c,
      signal: signalGrade(c),
      flow: flowTier(c.spike.turnover_pct, c.quote.USD.volume_change_24h),
    })),
  });
});

/** New listings, from /v1/cryptocurrency/listings/new (key only). */
app.get('/api/new-listings', (req, res) =>
  withFallback(
    () => cmc.getNewListings(20),
    demo.NEW_LISTINGS,
    res,
    'new-listings'
  )
);

/** Trending now + most-visited, from /v1/cryptocurrency/trending/* (key only). */
app.get('/api/trending', async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 20);
  try {
    const [trending, mostVisited] = await Promise.all([
      cmc.getTrending(limit),
      cmc.getMostVisited(limit),
    ]);
    return res.json({
      mode: MODE,
      source: MODE === 'live' ? 'coinmarketcap' : 'coinmarketcap-keyless',
      credit_count: (trending.status?.credit_count || 0) + (mostVisited.status?.credit_count || 0),
      ...(cmc.isStale(trending) || cmc.isStale(mostVisited) ? { stale: true } : {}),
      data: { trending: trending.data, mostVisited: mostVisited.data },
    });
  } catch (err) {
    console.error(`[${MODE}:trending] ${err.message}`);
    return res.json({ mode: 'demo', source: 'sample', warning: err.message, data: { trending: demo.TRENDING.data, mostVisited: demo.MOST_VISITED.data } });
  }
});

/**
 * Whale Flows — net CEX flows 24h (DeFiLlama, FREE public API, no key).
 * Works in every mode; labelled with its own source. On fetch failure,
 * falls back to labelled sample data. Interpretation (arkham-whale-flows
 * skill): net deposits = sell pressure, net withdrawals = accumulation
 * bias; flow is confirmation only, never a standalone signal.
 */
app.get('/api/whale-flows', async (req, res) => {
  try {
    const data = await whale.getWhaleFlows();
    return res.json({ mode: MODE, source: 'defillama', data });
  } catch (err) {
    console.error(`[whale-flows] ${err.message}`);
    return res.json({ mode: 'demo', source: 'sample', warning: `DeFiLlama feed failed (${err.message}); showing clearly-labelled sample data.`, data: demo.WHALE_FLOWS });
  }
});

/**
 * Smart-money signals — Binance Web3 public feed (no key), BSC + Solana.
 * Active signals first; stale ones only fill the list and stay labelled.
 * On failure, labelled sample data (never presented as live).
 */
app.get('/api/smart-money', async (req, res) => {
  try {
    const data = await smartMoney.getSmartMoney();
    return res.json({ mode: MODE, source: 'binance-web3-public', data });
  } catch (err) {
    console.error(`[smart-money] ${err.message}`);
    return res.json({ mode: 'demo', source: 'sample', warning: `Smart-money feed failed (${err.message}); showing clearly-labelled sample data.`, data: demo.SMART_MONEY });
  }
});

/**
 * Market overview: global metrics + fear & greed + altcoin season.
 * Each of the three is fetched INDEPENDENTLY: in keyless mode one endpoint
 * can hit the shared anonymous quota (1022) while the others still return
 * real data. Each part is labelled with its own source, and the response
 * mode is 'live' | 'keyless' | 'mixed' | 'demo' accordingly — never a
 * blanket claim when only part of the panel is live.
 */
app.get('/api/overview', async (req, res) => {
  const parts = await Promise.all([
    part('global', () => cmc.getGlobalMetrics(), demo.GLOBAL_METRICS.data),
    part('fearGreed', () => cmc.getFearGreed(), demo.FEAR_GREED.data),
    part('altcoinSeason', () => cmc.getAltcoinSeason(), demo.ALTCOIN_SEASON.data),
  ]);
  const data = {};
  const sources = {};
  const staleParts = [];
  let realParts = 0;
  for (const p of parts) {
    data[p.key] = p.data;
    sources[p.key] = p.source;
    if (p.stale) staleParts.push(p.key);
    if (p.source !== 'sample') realParts += 1;
  }
  const mode =
    realParts === 3 ? MODE : realParts === 0 ? 'demo' : 'mixed';
  return res.json({
    mode,
    source: realParts === 3 ? (MODE === 'live' ? 'coinmarketcap' : 'coinmarketcap-keyless') : realParts === 0 ? 'sample' : 'mixed',
    sources,
    ...(staleParts.length ? { stale: true, staleParts } : {}),
    ...(realParts > 0 && realParts < 3
      ? { warning: 'Some overview panels fell back to labelled sample data (keyless quota or key-only endpoint).' }
      : {}),
    data,
  });

  async function part(key, liveFn, demoValue) {
    try {
      const json = await liveFn();
      return { key, data: json.data, source: MODE === 'live' ? 'coinmarketcap' : 'coinmarketcap-keyless', stale: cmc.isStale(json) };
    } catch (err) {
      console.error(`[${MODE}:overview:${key}] ${err.message}`);
      return { key, data: demoValue, source: 'sample' };
    }
  }
});

/** Watchlist quotes, from /v3/cryptocurrency/quotes/latest?symbol=BTC,ETH,... (key only). */
app.get('/api/quotes', async (req, res) => {
  const symbols = (req.query.symbols || '')
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean)
    .slice(0, 20);
  if (symbols.length === 0) return res.status(400).json({ error: 'symbols query param required, e.g. ?symbols=BTC,ETH' });

  try {
    const json = await cmc.getQuotes(symbols);
    return res.json({ mode: MODE, source: MODE === 'live' ? 'coinmarketcap' : 'coinmarketcap-keyless', ...staleFlag(json), data: Object.values(json.data) });
  } catch (err) {
    console.error(`[${MODE}:quotes] ${err.message}`);
    return res.json({ mode: 'demo', source: 'sample', warning: err.message, data: demoQuotes(symbols) });
  }
});

/** Plan + credit usage, from /v1/key/info — proof that the key works (key only). */
app.get('/api/key-info', (req, res) =>
  withFallback(() => cmc.getKeyInfo(), demo.KEY_INFO, res, 'key-info')
);

/** CSV export of the current screener view. */
app.get('/api/export.csv', async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 100, 10), 200);
  let rows;
  const withGrades = (list) =>
    scoring.enrich(list).map((c) => ({
      ...c,
      signal: signalGrade(c),
      flow: flowTier(c.spike.turnover_pct, c.quote.USD.volume_change_24h),
    }));
  try {
    const raw = await cmc.getListings(limit, 'market_cap');
    rows = withGrades(raw.data).sort((a, b) => b.spike.score - a.spike.score);
  } catch (err) {
    rows = withGrades(demo.LISTINGS.slice(0, limit)).sort((a, b) => b.spike.score - a.spike.score);
  }
  const header = 'rank,symbol,name,price_usd,market_cap_usd,volume_24h_usd,volume_change_24h_pct,turnover_pct,spike_score,momentum_score,signal_label,signal_direction,signal_factors,signal_status,flow_level,change_1h_pct,change_24h_pct,change_7d_pct\n';
  const lines = rows.map((c) => {
    const u = c.quote.USD;
    return [
      c.cmc_rank, c.symbol, `"${c.name.replace(/"/g, '""')}"`,
      u.price, u.market_cap, u.volume_24h, u.volume_change_24h,
      c.spike.turnover_pct, c.spike.score, c.momentum,
      c.signal.label, c.signal.direction, c.signal.factors, c.signal.status, c.flow.level,
      u.percent_change_1h, u.percent_change_24h, u.percent_change_7d,
    ].join(',');
  });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="cmc-momentum-whale-radar.csv"');
  res.send(header + lines.join('\n'));
});

app.get('/health', (req, res) => res.json({ ok: true, mode: MODE, time: new Date().toISOString() }));

// SPA fallback (standalone server only — see note above)
if (require.main === module) {
  app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
}

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`\n  CMC Momentum & Whale Radar — http://localhost:${PORT}`);
    console.log(`  Mode: ${MODE.toUpperCase()}${MODE === 'live' ? ' (CoinMarketCap API, key)' : MODE === 'keyless' ? ' (CoinMarketCap keyless public API where available; sample data where a key is required)' : ' (set CMC_API_KEY for live CoinMarketCap data)'}`);
    console.log(`  Refresh: every 15s | Endpoints: /api/status /api/usage /api/movers /api/screener /api/whale /api/compare /api/new-listings /api/trending /api/whale-flows /api/smart-money /api/overview /api/quotes /api/key-info /api/export.csv\n`);
  });
}

module.exports = app;
