/**
 * server.js — CMC Momentum & Whale Radar
 * --------------------------------------
 * Node + Express server. Serves the dashboard (public/) and proxies every
 * CoinMarketCap call server-side, so the API key never reaches the browser.
 *
 * Modes:
 *   LIVE — CMC_API_KEY is set in the environment. All data comes from the
 *          real CoinMarketCap API (see src/cmc.js for the endpoint list).
 *   DEMO — no key configured. The same routes return clearly-labelled
 *          SAMPLE data (src/demo-data.js) so the app can be reviewed
 *          end-to-end without a key. The UI shows a DEMO badge and
 *          /api/status reports mode:"demo".
 *
 * Run:
 *   CMC_API_KEY=your-key npm start        # live mode
 *   npm start                              # demo mode
 *   PORT=8080 npm start
 */

const express = require('express');
const path = require('path');
const cmc = require('./src/cmc');
const demo = require('./src/demo-data');

const app = express();
const PORT = process.env.PORT || 3000;
const MODE = cmc.hasKey() ? 'live' : 'demo';

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Wrap a CMC-or-demo fetch: try live, fall back to demo data on any error. */
async function withFallback(liveFn, demoValue, res, label) {
  if (MODE === 'live') {
    try {
      const data = await liveFn();
      return res.json({ mode: 'live', source: 'coinmarketcap', data });
    } catch (err) {
      console.error(`[live:${label}] ${err.message} — falling back to demo data`);
      return res.json({
        mode: 'demo',
        source: 'sample',
        warning: `Live CMC call failed (${err.message}); showing clearly-labelled sample data.`,
        data: demoValue,
      });
    }
  }
  return res.json({ mode: 'demo', source: 'sample', data: demoValue });
}

/** Volume-spike score (documented, deterministic — see README § "Screener math"). */
function spikeScore(c) {
  const q = c.quote.USD;
  const turnover = q.market_cap > 0 ? q.volume_24h / q.market_cap : 0; // 0..n
  const volChange = q.volume_change_24h || 0;
  // Score = turnover % boosted by 24h volume growth. A coin whose daily
  // volume equals its whole market cap scores ~100 before the boost.
  return turnover * 100 * (1 + Math.max(volChange, -90) / 100);
}

function enrich(listings) {
  return listings.map((c) => {
    const q = c.quote.USD;
    return {
      ...c,
      spike: {
        turnover_pct: q.market_cap > 0 ? +(q.volume_24h / q.market_cap * 100).toFixed(2) : 0,
        score: +spikeScore(c).toFixed(2),
      },
    };
  });
}

function demoListings(limit) {
  return { status: demo.MOVERS.status, data: demo.LISTINGS.slice(0, limit) };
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
      'GET /v1/global-metrics/quotes/latest',
      'GET /v3/fear-and-greed/latest',
      'GET /v1/altcoin-season-index/latest',
      'GET /v1/key/info',
    ],
    refreshSeconds: 15,
    timestamp: new Date().toISOString(),
    note:
      MODE === 'demo'
        ? 'DEMO MODE: set CMC_API_KEY env var for live CoinMarketCap data.'
        : 'LIVE MODE: data from CoinMarketCap API.',
  });
});

/** Top gainers + top losers (24h), from /v1/cryptocurrency/trending/gainers-losers */
app.get('/api/movers', async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 20);
  if (MODE === 'live') {
    try {
      const json = await cmc.getGainersLosers(limit);
      // CMC returns gainers desc by % change; losers = same list sorted asc.
      const sorted = [...json.data].sort(
        (a, b) => b.quote.USD.percent_change_24h - a.quote.USD.percent_change_24h
      );
      return res.json({
        mode: 'live',
        source: 'coinmarketcap',
        credit_count: json.status && json.status.credit_count,
        data: {
          gainers: sorted.slice(0, limit),
          losers: sorted.slice(-limit).reverse(),
        },
      });
    } catch (err) {
      console.error(`[live:movers] ${err.message}`);
      return res.json({ mode: 'demo', source: 'sample', warning: err.message, data: demoMovers(limit) });
    }
  }
  return res.json({ mode: 'demo', source: 'sample', data: demoMovers(limit) });
});

function demoMovers(limit) {
  const sorted = [...demo.LISTINGS].sort(
    (a, b) => b.quote.USD.percent_change_24h - a.quote.USD.percent_change_24h
  );
  return { gainers: sorted.slice(0, limit), losers: sorted.slice(-limit).reverse() };
}

/**
 * Volume-spike screener, from /v3/cryptocurrency/listings/latest.
 * Query params: limit (default 100, max 200), minChange24h, minVolume24h,
 * minTurnover (%), q (symbol/name search).
 */
app.get('/api/screener', async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 100, 10), 200);
  const minChange = parseFloat(req.query.minChange24h) || -Infinity;
  const minVolume = parseFloat(req.query.minVolume24h) || 0;
  const minTurnover = parseFloat(req.query.minTurnover) || 0;
  const q = (req.query.q || '').trim().toLowerCase();

  let raw;
  if (MODE === 'live') {
    try {
      raw = await cmc.getListings(limit, 'market_cap');
    } catch (err) {
      console.error(`[live:screener] ${err.message}`);
      raw = demoListings(limit);
      return res.json({
        mode: 'demo',
        source: 'sample',
        warning: `Live CMC call failed (${err.message}); showing clearly-labelled sample data.`,
        data: filterScreener(raw.data),
      });
    }
  } else {
    raw = demoListings(limit);
  }
  return res.json({
    mode: MODE,
    source: MODE === 'live' ? 'coinmarketcap' : 'sample',
    credit_count: raw.status && raw.status.credit_count,
    data: filterScreener(raw.data),
  });

  function filterScreener(rows) {
    return enrich(rows)
      .filter((c) => {
        const u = c.quote.USD;
        if (u.percent_change_24h < minChange) return false;
        if (u.volume_24h < minVolume) return false;
        if (c.spike.turnover_pct < minTurnover) return false;
        if (q && !(c.symbol.toLowerCase().includes(q) || c.name.toLowerCase().includes(q))) return false;
        return true;
      })
      .sort((a, b) => b.spike.score - a.spike.score);
  }
});

/** New listings, from /v1/cryptocurrency/listings/new */
app.get('/api/new-listings', (req, res) =>
  withFallback(
    () => cmc.getNewListings(20),
    demo.NEW_LISTINGS,
    res,
    'new-listings'
  )
);

/** Market overview: global metrics + fear & greed + altcoin season (one call). */
app.get('/api/overview', async (req, res) => {
  if (MODE === 'live') {
    try {
      const [global, fg, alt] = await Promise.all([
        cmc.getGlobalMetrics(),
        cmc.getFearGreed(),
        cmc.getAltcoinSeason(),
      ]);
      return res.json({
        mode: 'live',
        source: 'coinmarketcap',
        data: { global: global.data, fearGreed: fg.data, altcoinSeason: alt.data },
      });
    } catch (err) {
      console.error(`[live:overview] ${err.message}`);
      return res.json({
        mode: 'demo',
        source: 'sample',
        warning: err.message,
        data: demoOverview(),
      });
    }
  }
  return res.json({ mode: 'demo', source: 'sample', data: demoOverview() });
});

function demoOverview() {
  return {
    global: demo.GLOBAL_METRICS.data,
    fearGreed: demo.FEAR_GREED.data,
    altcoinSeason: demo.ALTCOIN_SEASON.data,
  };
}

/** Watchlist quotes, from /v3/cryptocurrency/quotes/latest?symbol=BTC,ETH,... */
app.get('/api/quotes', async (req, res) => {
  const symbols = (req.query.symbols || '')
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean)
    .slice(0, 20);
  if (symbols.length === 0) return res.status(400).json({ error: 'symbols query param required, e.g. ?symbols=BTC,ETH' });

  if (MODE === 'live') {
    try {
      const json = await cmc.getQuotes(symbols);
      return res.json({ mode: 'live', source: 'coinmarketcap', data: Object.values(json.data) });
    } catch (err) {
      console.error(`[live:quotes] ${err.message}`);
      return res.json({ mode: 'demo', source: 'sample', warning: err.message, data: demoQuotes(symbols) });
    }
  }
  return res.json({ mode: 'demo', source: 'sample', data: demoQuotes(symbols) });
});

function demoQuotes(symbols) {
  return demo.LISTINGS.filter((c) => symbols.includes(c.symbol));
}

/** Plan + credit usage, from /v1/key/info — proof that the key works. */
app.get('/api/key-info', (req, res) =>
  withFallback(() => cmc.getKeyInfo(), demo.KEY_INFO, res, 'key-info')
);

/** CSV export of the current screener view. */
app.get('/api/export.csv', async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 100, 10), 200);
  let rows;
  if (MODE === 'live') {
    try {
      const raw = await cmc.getListings(limit, 'market_cap');
      rows = enrich(raw.data).sort((a, b) => b.spike.score - a.spike.score);
    } catch (err) {
      rows = enrich(demo.LISTINGS.slice(0, limit)).sort((a, b) => b.spike.score - a.spike.score);
    }
  } else {
    rows = enrich(demo.LISTINGS.slice(0, limit)).sort((a, b) => b.spike.score - a.spike.score);
  }
  const header = 'rank,symbol,name,price_usd,market_cap_usd,volume_24h_usd,volume_change_24h_pct,turnover_pct,spike_score,change_1h_pct,change_24h_pct,change_7d_pct\n';
  const lines = rows.map((c) => {
    const u = c.quote.USD;
    return [
      c.cmc_rank, c.symbol, `"${c.name.replace(/"/g, '""')}"`,
      u.price, u.market_cap, u.volume_24h, u.volume_change_24h,
      c.spike.turnover_pct, c.spike.score,
      u.percent_change_1h, u.percent_change_24h, u.percent_change_7d,
    ].join(',');
  });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="cmc-momentum-whale-radar.csv"');
  res.send(header + lines.join('\n'));
});

app.get('/health', (req, res) => res.json({ ok: true, mode: MODE, time: new Date().toISOString() }));

// SPA fallback
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.listen(PORT, () => {
  console.log(`\n  CMC Momentum & Whale Radar — http://localhost:${PORT}`);
  console.log(`  Mode: ${MODE.toUpperCase()}${MODE === 'demo' ? ' (set CMC_API_KEY for live CoinMarketCap data)' : ' (CoinMarketCap API)'}`);
  console.log(`  Refresh: every 15s | Endpoints: /api/status /api/movers /api/screener /api/new-listings /api/overview /api/quotes /api/key-info /api/export.csv\n`);
});
