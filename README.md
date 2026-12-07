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
| 🌊 **Volume-Spike Screener** | Coins ranked by a transparent spike score — high 24 h volume vs. market cap + volume growth — plus a **Momentum Score 0–100** (percentile rank of 1h/24h/7d moves + volume change). Filter by min 24 h change, min volume, min turnover, or search; sort by spike / momentum / volume |
| 🐋 **Whale Flow** | Biggest absolute money moving: top coins by 24 h volume among high-turnover coins (turnover ≥ 2%) |
| 🔥 **Trending Now / 👀 Most Visited** | Attention board next to the price board: most-searched and most-viewed coins on CMC (key only; sample fallback) |
| 🐋 **Whale Flows (CEX)** | Net exchange flows 24 h per CEX from DeFiLlama (free, no key) — aggregate bias (accumulation vs distribution) + per-exchange rows; confirmation only, never a standalone signal |
| ⚡ **Smart Money Signals** | Binance Web3 public feed (no key), BSC + Solana — active signals first, with smart-money wallet count, trigger/now price, max gain and exit rate |
| ⚖️ **Compare** | 2–4 assets side by side (price, 24h/7d, volume, turnover, momentum) |
| 🆕 **New Listings Radar** | Freshly listed coins on CMC, with price & 24 h change |
| 🌍 **Market Overview** | Total market cap, 24 h volume, BTC & ETH dominance, **Fear & Greed Index**, **Altcoin Season Index** — each panel labelled with its own data source |
| ⭐ **Watchlist & Alerts** | Add any symbol + a % threshold; get an alert (in-page log) when it moves ≥ threshold in 1 h. Saved in your browser |
| ⬇ **CSV Export** | Download the current screener view as CSV |
| 📡 **Live call log** | Every CMC request this server made (endpoint, mode, HTTP status, credits, ms) — visible in the API Proof panel and at `/api/usage` |

## Data modes — live, keyless, demo (honest labels everywhere)

| Mode | When | What the user sees |
|---|---|---|
| **LIVE** | `CMC_API_KEY` is set | Real CMC data, all 10 endpoints. Badge `● LIVE MODE` |
| **KEYLESS** | No key (default) | **Real CMC data via the official keyless public API** for listings, global-metrics, fear-and-greed, altcoin-season. Endpoints that require a key (movers, new listings, watchlist quotes) fall back to clearly-labelled sample data. Badge `● LIVE · KEYLESS`. Verified live 7 Dec 2026 (see `docs/API_PROOF.md` §6 + `docs/evidence/`) |
| **DEMO** | Keyless disabled (`CMC_KEYLESS=off`) or a call fails | Clearly-labelled sample data, banner + `mode:"demo"` in every response. Nothing is ever presented as live when it isn't. Per-panel sources: the overview labels each panel separately, so a mixed panel says so (`mode:"mixed"`) |

## Screenshots

> Screenshots come from the deployed demo once it is live — deployment is a
> human step (see "Deploy" below). The demo video script is in [`DEMO.md`](DEMO.md).

## Quick start

```bash
git clone https://github.com/feriyansyahlubis/cmc-momentum-whale-radar.git
cd cmc-momentum-whale-radar
npm install
npm start
# open http://localhost:3000
```

Without an API key the app runs in **KEYLESS MODE**: the screener, whale flow,
market overview (listings/global-metrics/fear-greed/altcoin-season) and CSV
export serve **real CoinMarketCap data** from the official keyless public API —
no signup needed. Endpoints that require a key fall back to clearly-labelled
sample data (see "Data modes" above). Set `CMC_KEYLESS=off` to force demo-only
mode.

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
  │              │  /api/* proxy routes        │  X-CMC_PRO_API_KEY header (live)
  │              │  60 s / 5 min in-memory cache       │  or keyless public API (no key)
  │              ▼                             ▼
  │         Demo fallback (src/demo-data.js) when a call fails
  ▼
public/index.html + app.js + styles.css (no framework, no build step)
```

- **The API key never reaches the browser.** All CMC calls go through the
  server-side proxy (`src/cmc.js`); the frontend only calls `/api/*`.
- **Server-side cache + rate budget** keep the dashboard live while staying
  far below the Basic plan's per-minute rate limit (live 1008 errors on
  7 Dec 2026 were fixed by raising the fast TTL from 15 s to 60 s):
  fast endpoints (listings/movers/quotes/new-listings) are cached 60 s,
  global-metrics/trending/key-info 5 min, Fear & Greed / Altcoin Season
  15 min (CMC itself updates them only every 15 minutes). On top of the
  cache, identical concurrent calls are deduped (single-flight), the server
  makes at most 20 CMC calls/min, and a 1008 rate-limit error serves the
  last good value labelled `stale: true` instead of flipping a panel to
  sample data. One visitor now costs ≈ 4 CMC calls/min steady-state
  (≈ 6 with a watchlist + compare active).
- **One dashboard refresh ≈ 6–7 CMC credits at most** (cold cache; see
  `docs/API_PROOF.md`). In keyless mode the same refresh costs **0 of your
  credits** (shared anonymous quota) — but the quota can be exhausted on a
  busy egress IP, in which case that route falls back to labelled sample data.
- **Tests:** `npm test` — unit tests for the scoring math, keyless client
  behaviour (stubbed fetch), and an end-to-end smoke test that boots the real
  server and asserts every `/api/*` route answers 200. No extra dependencies
  (Node's built-in `node:test`).

## Deploy (one click — needs a human with the hosting account)

- **Vercel:** `vercel` in this folder (config in `vercel.json`; set
  `CMC_API_KEY` in the project settings for full live mode — without it the
  deployment still serves real data in keyless mode).
- **Render:** `render.yaml` (set `CMC_API_KEY` in the dashboard for full
  live mode).
- **Any Node host:** `npm install && npm start` (set `PORT` if needed).

## Endpoints used (CoinMarketCap API)

| Endpoint | Used for | Keyless? |
|---|---|---|
| `GET /v1/cryptocurrency/trending/gainers-losers` | Top gainers & losers (24 h) | No — key required |
| `GET /v3/cryptocurrency/listings/latest` | Volume-spike screener + Whale Flow (top 100 by market cap) | **Yes** |
| `GET /v3/cryptocurrency/quotes/latest` | Watchlist quotes by symbol; Compare panel | No — key required |
| `GET /v1/cryptocurrency/listings/new` | New listings radar | No — key required |
| `GET /v1/cryptocurrency/trending/latest` | Trending Now (most-searched coins) | No — key required |
| `GET /v1/cryptocurrency/trending/most-visited` | Most Visited coins | No — key required |
| `GET /v1/global-metrics/quotes/latest` | Total market cap, volume, BTC/ETH dominance | **Yes** |
| `GET /v3/fear-and-greed/latest` | Fear & Greed Index (0–100) | **Yes** |
| `GET /v1/altcoin-season-index/latest` | Altcoin Season Index (0–100) | **Yes** |
| `GET /v1/key/info` | Plan + credit usage (shown in the API Proof panel) | No — key required |

Base URL: `https://pro-api.coinmarketcap.com` · Auth: `X-CMC_PRO_API_KEY` header.
Full proof — code snippet + real response shapes + credit math — is in
[`docs/API_PROOF.md`](docs/API_PROOF.md).

### Public feeds (no key)

| Feed | Used for |
|---|---|
| `GET https://api.llama.fi/cexs` (DeFiLlama) | Whale Flows — net CEX inflows 24 h per exchange |
| `POST https://web3.binance.com/bapi/defi/v1/public/wallet-direct/buw/wallet/web/signal/smart-money/ai` (Binance Web3 public) | Smart Money Signals (BSC + Solana) |

## Screener math (transparent, no black box)

```
turnover%   = volume_24h / market_cap × 100
spike score = turnover% × (1 + volume_change_24h% / 100)   [volume growth floored at -90%]
```

A coin whose daily volume equals its whole market cap scores ~100 before the
volume-growth boost. High turnover + rising volume is the classic footprint
of whales / momentum moving in — that's what the screener surfaces, sorted
highest score first. The formula is implemented in `src/scoring.js`
(`spikeScore`) and shown in the UI.

```
momentum (0–100) = 0.15 × pct(1h) + 0.35 × pct(24h) + 0.30 × pct(7d)
                 + 0.20 × pct(volume_change_24h)
```

`pct(field)` is the coin's percentile rank (0–100) for that field inside the
fetched universe (usually top 100 by market cap): 50 = the median coin of
this fetch, 90+ = top decile. Percentiles make the score comparable across
days — a raw "+8% in 24h" means little without knowing what the rest of the
market did. Missing fields count as the median (50), never as zero. The
weights favour the 24h/7d trend; volume change is the confirmation leg.
Implemented in `src/scoring.js` (`momentumScore`), unit-tested in
`test/scoring.test.js`.

**Whale Flow:** top 10 coins by absolute `volume_24h` among rows with
turnover ≥ 2% — the biggest money actually moving, not just the biggest
percentage movers. Implemented in `src/scoring.js` (`whaleRows`).

## Momentum, signals & whale flow (how the grades work)

- **Percentile momentum (0–100)** — see the formula above (`src/scoring.js`).
- **`signalGrade` (4-factor rule, `src/signal-grade.js`):** a coin scores one
  confirming factor for each of 1h > 0, 24h > 0, 7d > 0, volume change 24h > 0.
  Direction: `buy` when ≥ 3 factors are up and 24h is positive; `sell` when
  ≤ 1 factor is up and 24h is negative; otherwise `neutral`. Status is
  `active` while the 1h move agrees with the 24h move, `fading` when it
  diverges (the move may already be over). Labels: `▲▲ STRONG` (4/4 buy),
  `▲ BUILDING`, `▼ COOLING`, `▼▼ WEAK` (0/4 sell), `— MIXED`.
- **`flowTier` thresholds (`src/signal-grade.js`):** `Heavy flow` when
  turnover ≥ 100% of market cap with rising volume; `Elevated` ≥ 20%;
  `Normal` ≥ 5%; otherwise `Quiet`. A label, not a signal.
- **CEX inflow interpretation (Whale Flows panel, DeFiLlama `/cexs`):**
  positive net flow = net deposits into exchanges (sell pressure);
  negative = net withdrawals (accumulation bias). Whale flow is
  **confirmation only** — it never by itself produces a buy/sell call.
- **Smart-money signals (Binance Web3 public feed):** active signals first;
  a high `exitRate` means smart money has already left — the opportunity
  may have passed. Not financial advice.

## API routes (this server)

| Route | Description |
|---|---|
| `GET /api/status` | Mode (live/keyless/demo), endpoints in use |
| `GET /api/usage` | Live CMC call log (endpoint, mode, HTTP, credits, ms) |
| `GET /api/overview` | Global metrics + Fear & Greed + Altcoin Season (per-part sources) |
| `GET /api/movers?limit=10` | `{ gainers[], losers[] }` |
| `GET /api/screener?limit=100&minChange24h=&minVolume24h=&minTurnover=&q=&sort=spike\|momentum\|volume` | Ranked volume-spike list (rows carry `spike` + `momentum`) |
| `GET /api/whale?limit=10&minTurnover=2` | Whale Flow — top coins by absolute volume among high-turnover coins |
| `GET /api/compare?symbols=BTC,ETH,SOL` | 2–4 assets side by side (with `spike` + `momentum`) |
| `GET /api/new-listings` | New listings |
| `GET /api/trending?limit=10` | Trending Now + Most Visited (`{ trending[], mostVisited[] }`) |
| `GET /api/whale-flows` | Net CEX flows 24 h (DeFiLlama) — aggregate bias + per-exchange rows |
| `GET /api/smart-money` | Smart-money signals, BSC + Solana (Binance Web3 public) |
| `GET /api/quotes?symbols=BTC,ETH` | Watchlist quotes |
| `GET /api/key-info` | Plan + credit usage |
| `GET /api/export.csv?limit=100` | CSV download of the screener |
| `GET /health` | Health check |

Every `/api/*` response includes `"mode": "live" | "keyless" | "mixed" | "demo"` and
`"source": "coinmarketcap" | "coinmarketcap-keyless" | "sample" | "mixed"`.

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
- **Keyless quota is shared and opaque.** The keyless public API works without
  a key, but the anonymous quota is per-egress-IP and its size is not
  documented — on a busy shared IP it returns 1022 ("limit for anonymous
  access") for some endpoints while others still work. The app handles this
  per-route (fallback to labelled sample data), but a documented quota or a
  `Retry-After` header would make keyless deployments predictable.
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
├── server.js            # Express server + /api/* proxy + routes
├── src/
│   ├── cmc.js           # CMC client (key / keyless / demo, 60 s / 5 min cache, 20/min budget, call log, 10 endpoints)
│   ├── scoring.js       # Pure scoring math (spike, momentum 0–100, whale flow) — unit-tested
│   ├── signal-grade.js  # Signal grade (4-factor) + flow tier — unit-tested
│   ├── whale.js         # DeFiLlama /cexs net CEX flows (no key)
│   ├── smart-money.js   # Binance Web3 public smart-money feed (no key)
│   └── demo-data.js     # Clearly-labelled SAMPLE data (demo fallback only)
├── test/                # node:test suite — `npm test` (scoring, keyless client, server smoke)
│   └── verify-skill-application.mjs  # 12 checks for the signal/whale/smart-money modules
├── public/
│   ├── index.html       # Dashboard
│   ├── app.js           # Fetch, 15 s refresh, watchlist/alerts (localStorage), CSV, compare
│   └── styles.css       # Dark theme, no framework
├── docs/
│   ├── API_PROOF.md     # Code snippet + real response shapes + credit math + keyless evidence
│   └── evidence/        # Recorded real CMC responses (keyless, no key involved)
├── submission/
│   └── SUBMISSION.md    # DoraHacks submission text (description, endpoints, checklist)
├── DEMO.md              # 2–3 min demo video script / storyboard
├── .env.example         # CMC_API_KEY template (never commit a real key)
├── vercel.json          # One-click Vercel deploy
├── render.yaml          # One-click Render deploy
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

MIT — see `LICENSE`. Code is original work built for this hackathon, 7–9 Dec 2026.
