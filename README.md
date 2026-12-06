# CMC Momentum & Whale Radar 🌊

> **Live crypto momentum screener powered by the CoinMarketCap API.**
> Answers in 5 seconds: *which coins are moving right now — and why.*
>
> Built for **Build with CMC: API Hackathon, Round 2** (DoraHacks × CoinMarketCap)
> · Track: **Markets & Trading Tools** · Hashtag: **#BuildwithCMC**

![status](https://img.shields.io/badge/CMC%20API-live%20%7C%20demo-blue)
![license](https://img.shields.io/badge/license-MIT-green)
![node](https://img.shields.io/badge/node-%3E%3D18-brightgreen)

## What it does

A single-page dashboard that refreshes every **15 seconds** (CMC "latest"
prices update every 15 s since Nov 2026):

| Feature | What you see |
|---|---|
| 🚀 **Top Gainers / 📉 Top Losers** | Top 10 movers of the last 24 h, live |
| 🌊 **Volume-Spike Screener** | Coins ranked by a transparent spike score — high 24 h volume vs. market cap + volume growth. Filter by min 24 h change, min volume, min turnover, or search |
| 🆕 **New Listings Radar** | Freshly listed coins on CMC, with price & 24 h change |
| 🌍 **Market Overview** | Total market cap, 24 h volume, BTC & ETH dominance, **Fear & Greed Index**, **Altcoin Season Index** |
| ⭐ **Watchlist & Alerts** | Add any symbol + a % threshold; get an alert (in-page log) when it moves ≥ threshold in 1 h. Saved in your browser |
| ⬇ **CSV Export** | Download the current screener view as CSV |

## Screenshots

> Screenshots are taken from the deployed demo. (To be added after deploy —
> see [`DEMO.md`](DEMO.md) for the 2–3 min demo video script.)

- Dashboard overview (live mode)
- Volume-spike screener with filters + CSV export
- Watchlist alert firing on a 1 h move

## Quick start

```bash
git clone https://github.com/feriyansyahlubis/cmc-momentum-whale-radar.git
cd cmc-momentum-whale-radar
npm install
npm start
# open http://localhost:3000
```

Without an API key the app runs in **DEMO MODE**: the same UI, the same
screener math, but with clearly-labelled sample data (banner + `mode:"demo"`
in every API response). Nothing is presented as live when it isn't.

## Live mode (real CoinMarketCap data)

1. Get a free API key at **https://coinmarketcap.com/api/** — no credit card,
   no approval queue. The free Basic tier (15,000 credits/month) is enough
   for development.
2. During the hackathon, registering at DoraHacks upgrades the key to the
   **Startup tier free for the event** (450,000 credits/month).
3. Run with the key in the environment (never in code, never committed):

```bash
cp .env.example .env   # then put your key in .env
npm start
# or: CMC_API_KEY=your-key npm start
```

The dashboard badge switches to **● LIVE MODE** and every panel shows real
CMC data. Verify with:

```bash
curl -s http://localhost:3000/api/status
curl -s http://localhost:3000/api/key-info   # plan + credits used/left
```

## How it works (architecture)

```
Browser ──► Express server (server.js) ──► CoinMarketCap API
  │              │  /api/* proxy routes        │  X-CMC_PRO_API_KEY header
  │              │  15 s in-memory cache       │  (env var, server-side only)
  │              ▼                             ▼
  │         Demo fallback (src/demo-data.js) when no key / on API error
  ▼
public/index.html + app.js + styles.css (no framework, no build step)
```

- **The API key never reaches the browser.** All CMC calls go through the
  server-side proxy (`src/cmc.js`); the frontend only calls `/api/*`.
- **15-second cache** per endpoint keeps the dashboard live while staying far
  below rate limits. Fear & Greed / Altcoin Season are cached 15 minutes
  because CMC itself updates them only every 15 minutes.
- **One dashboard refresh ≈ 6–7 CMC credits** (see `docs/API_PROOF.md`).

## Endpoints used (CoinMarketCap API)

| Endpoint | Used for |
|---|---|
| `GET /v1/cryptocurrency/trending/gainers-losers` | Top gainers & losers (24 h) |
| `GET /v3/cryptocurrency/listings/latest` | Volume-spike screener (top 100 by market cap) |
| `GET /v3/cryptocurrency/quotes/latest` | Watchlist quotes by symbol |
| `GET /v1/cryptocurrency/listings/new` | New listings radar |
| `GET /v1/global-metrics/quotes/latest` | Total market cap, volume, BTC/ETH dominance |
| `GET /v3/fear-and-greed/latest` | Fear & Greed Index (0–100) |
| `GET /v1/altcoin-season-index/latest` | Altcoin Season Index (0–100) |
| `GET /v1/key/info` | Plan + credit usage (shown in the API Proof panel) |

Base URL: `https://pro-api.coinmarketcap.com` · Auth: `X-CMC_PRO_API_KEY` header.
Full proof — code snippet + real response shapes + credit math — is in
[`docs/API_PROOF.md`](docs/API_PROOF.md).

## Screener math (transparent, no black box)

```
turnover%   = volume_24h / market_cap × 100
spike score = turnover% × (1 + volume_change_24h% / 100)   [volume growth floored at -90%]
```

A coin whose daily volume equals its whole market cap scores ~100 before the
volume-growth boost. High turnover + rising volume is the classic footprint
of whales / momentum moving in — that's what the screener surfaces, sorted
highest score first. The formula is implemented in `server.js` (`spikeScore`)
and shown in the UI.

## API routes (this server)

| Route | Description |
|---|---|
| `GET /api/status` | Mode (live/demo), endpoints in use |
| `GET /api/overview` | Global metrics + Fear & Greed + Altcoin Season |
| `GET /api/movers?limit=10` | `{ gainers[], losers[] }` |
| `GET /api/screener?limit=100&minChange24h=&minVolume24h=&minTurnover=&q=` | Ranked volume-spike list |
| `GET /api/new-listings` | New listings |
| `GET /api/quotes?symbols=BTC,ETH` | Watchlist quotes |
| `GET /api/key-info` | Plan + credit usage |
| `GET /api/export.csv?limit=100` | CSV download of the screener |
| `GET /health` | Health check |

Every `/api/*` response includes `"mode": "live" | "demo"` and
`"source": "coinmarketcap" | "sample"`.

## What the API made possible — and where it limited us

*(Required feedback for the hackathon; honest notes from building this.)*

**Made possible:**
- One `listings/latest` call (1 credit per 100 coins) powers the whole
  screener — price, volume, volume change, 1 h/24 h/7 d moves, market cap in
  a single response. Excellent credit economy.
- `trending/gainers-losers` is exactly the "what's moving" feed a screener
  needs — no manual sorting over thousands of coins.
- Fear & Greed and Altcoin Season on the free Basic plan is generous; they
  give the dashboard its market-regime context for 2 credits per 15 min.
- 15-second "latest" freshness (since Nov 2026) makes a genuinely live
  dashboard possible on a polling architecture — no WebSocket needed.

**Limitations / friction:**
- **No average-volume field.** A true "volume spike vs. 7-day average"
  needs `quotes/historical` or OHLCV per coin — expensive at screener scale
  (one call per coin). We approximate with turnover (volume/market cap) +
  24 h volume change instead; the formula is documented, but a native
  `volume_7d_average` field on listings would make spike detection exact.
- **No WebSocket on the free/hackathon tiers for this use case** (REST-only
  in practice for us) — 15 s polling is fine, but push would cut credits.
- **Gainers-losers returns a single sorted list**, not separate gainers and
  losers arrays — trivial to split client-side, but a `direction` parameter
  would be cleaner.
- **New-listings has no "added in the last N hours" filter** — the app shows
  the latest 20 and relies on `date_added` for recency.
- Docs list both `/v1` and `/v3` variants of quotes/listings; the version
  differences (e.g. v3 quote as list vs. dict in some guides) cost a
  verification round. A single canonical version per endpoint in the docs
  would help.

## Project structure

```
cmc-momentum-whale-radar/
├── server.js            # Express server + /api/* proxy + screener math + CSV
├── src/
│   ├── cmc.js           # CMC client (key from env, 15 s cache, 8 endpoints)
│   └── demo-data.js     # Clearly-labelled SAMPLE data (demo mode only)
├── public/
│   ├── index.html       # Dashboard
│   ├── app.js           # Fetch, 15 s refresh, watchlist/alerts (localStorage), CSV
│   └── styles.css       # Dark theme, no framework
├── docs/
│   └── API_PROOF.md     # Code snippet + real response shapes + credit math
├── DEMO.md              # 2–3 min demo video script / storyboard
├── .env.example         # CMC_API_KEY template (never commit a real key)
└── package.json         # Node >= 18, only dependency: express
```

## Security

- The CMC API key is read **only** from the `CMC_API_KEY` environment
  variable. It is never hard-coded, never sent to the browser, never logged.
- `.env` is git-ignored. Rotate a key immediately if it ever leaks.
- No user accounts, no wallet connection, no payments, no personal data
  stored server-side. Watchlist/alerts live only in the visitor's browser
  (`localStorage`).

## License

MIT — see `LICENSE` (to be added on first release if needed; code is original
work built for this hackathon, 7–9 Dec 2026).
