# API Proof — real CoinMarketCap calls used by this app

Every number on the dashboard comes from the CoinMarketCap API through a
server-side proxy (`server.js` → `src/cmc.js`). The browser never sees the
API key: it is read from the `CMC_API_KEY` environment variable and sent
only as the `X-CMC_PRO_API_KEY` header from the server.

Base URL: `https://pro-api.coinmarketcap.com`
Auth header: `X-CMC_PRO_API_KEY: <key from env>`

## 1. The call (src/cmc.js)

```js
const res = await fetch('https://pro-api.coinmarketcap.com/v3/cryptocurrency/listings/latest?limit=100&sort=market_cap&convert=USD', {
  method: 'GET',
  headers: {
    'X-CMC_PRO_API_KEY': process.env.CMC_API_KEY, // server-side only, never in the client
    'Accept': 'application/json',
  },
});
const json = await res.json(); // { status: {...}, data: [...] }
```

The same pattern is used for all 10 endpoints (see README § "Endpoints used").

### `GET /v1/cryptocurrency/trending/latest` + `GET /v1/cryptocurrency/trending/most-visited` (Trending Now / Most Visited)

Same `data[]` item shape as listings/latest (id, name, symbol, cmc_rank,
quote.USD). Both are **key-only** — in keyless/demo mode the route falls
back to labelled sample data. Verify the live `credit_count` via
`/api/usage` with a real key; do not take the number below as measured.

```json
{
  "status": { "timestamp": "...", "error_code": 0, "credit_count": 1 },
  "data": [
    { "id": 29210, "name": "Aster", "symbol": "ASTER", "cmc_rank": 20, "quote": { "USD": { "...": "..." } } }
  ]
}
```

### Public feeds (no key) — Whale Flows + Smart Money

**DeFiLlama `GET https://api.llama.fi/cexs`** — verified live 7 Dec 2026
(no key). Response shape (trimmed): a top-level `cexs` array, one entry
per exchange.

```json
{
  "cexs": [
    { "name": "Binance", "inflows_24h": -14471095294, "currentTvl": 81464553092, "spotVolume": 9035870921 }
  ]
}
```

The module (`src/whale.js`) sums `inflows_24h` across all exchanges for
the aggregate bias and keeps the top 8 by |inflow|.

**Binance Web3 public smart-money feed** — verified live 7 Dec 2026
(no key). POST to
`https://web3.binance.com/bapi/defi/v1/public/wallet-direct/buw/wallet/web/signal/smart-money/ai`
returns signal rows (token, chain, direction, smartMoneyCount, trigger
price, exitRate). At the check, 14 signals were returned, 0 active.

## 2. Real response shapes (from CMC documentation)

### `GET /v3/cryptocurrency/listings/latest` (screener source)

```json
{
  "status": {
    "timestamp": "2026-12-07T02:00:00.000Z",
    "error_code": 0,
    "error_message": null,
    "elapsed": 12,
    "credit_count": 1,
    "notice": null
  },
  "data": [
    {
      "id": 1,
      "name": "Bitcoin",
      "symbol": "BTC",
      "slug": "bitcoin",
      "cmc_rank": 1,
      "num_market_pairs": 12345,
      "circulating_supply": 19980000,
      "total_supply": 19980000,
      "max_supply": 21000000,
      "date_added": "2013-04-28T00:00:00.000Z",
      "quote": {
        "USD": {
          "price": 87432.10,
          "volume_24h": 48200000000,
          "volume_change_24h": 12.4,
          "percent_change_1h": 0.42,
          "percent_change_24h": 1.85,
          "percent_change_7d": 6.40,
          "market_cap": 1748000000000,
          "market_cap_dominance": 58.2,
          "fully_diluted_market_cap": 1836000000000,
          "last_updated": "2026-12-07T02:00:00.000Z"
        }
      }
    }
  ]
}
```

### `GET /v1/cryptocurrency/trending/gainers-losers` (movers)

Same `data[]` item shape as listings/latest, sorted by 24h % change
(descending). The app takes the top N as gainers and the bottom N (reversed)
as losers.

### `GET /v1/global-metrics/quotes/latest` (market overview)

```json
{
  "status": { "timestamp": "...", "error_code": 0, "credit_count": 1 },
  "data": {
    "btc_dominance": 58.2,
    "eth_dominance": 12.5,
    "btc_dominance_24h_percentage_change": 0.34,
    "active_cryptocurrencies": 10412,
    "total_market_cap": { "USD": 3005000000000 },
    "total_volume_24h": { "USD": 142000000000 },
    "quote": {
      "USD": {
        "total_market_cap": 3005000000000,
        "total_volume_24h": 142000000000,
        "total_market_cap_yesterday_percentage_change": 1.86,
        "total_volume_24h_yesterday_percentage_change": 8.4
      }
    }
  }
}
```

### `GET /v3/fear-and-greed/latest`

```json
{
  "status": { "timestamp": "...", "error_code": 0, "credit_count": 1 },
  "data": {
    "value": 62,
    "value_classification": "Greed",
    "timestamp": "2026-12-07T02:00:00.000Z",
    "update_time": "2026-12-07T02:00:00.000Z"
  }
}
```

### `GET /v1/altcoin-season-index/latest`

```json
{
  "status": { "timestamp": "...", "error_code": 0, "credit_count": 1 },
  "data": { "index": 58, "timestamp": "2026-12-07T02:00:00.000Z" }
}
```

### `GET /v1/cryptocurrency/listings/new`

Same `data[]` item shape as listings/latest, plus `date_added` for each
newly listed coin.

### `GET /v3/cryptocurrency/quotes/latest?symbol=BTC,ETH` (watchlist)

```json
{
  "status": { "timestamp": "...", "error_code": 0, "credit_count": 1 },
  "data": {
    "BTC": { "id": 1, "name": "Bitcoin", "symbol": "BTC", "quote": { "USD": { "...": "..." } } },
    "ETH": { "id": 1027, "name": "Ethereum", "symbol": "ETH", "quote": { "USD": { "...": "..." } } }
  }
}
```

### `GET /v1/key/info` (plan + credit usage — shown in the "API Proof" panel)

```json
{
  "status": { "timestamp": "...", "error_code": 0, "credit_count": 0 },
  "data": {
    "plan": { "name": "Startup", "credit_limit_monthly": 450000, "rate_limit": 600 },
    "usage": {
      "current_minute": { "requests_made": 3, "requests_left": 597 },
      "current_day": { "credits_used": 120 },
      "current_month": { "credits_used": 2400, "credits_left": 447600 }
    }
  }
}
```

## 3. How to reproduce a live call yourself

```bash
# 1. Get a free key at https://coinmarketcap.com/api/ (no card needed)
# 2. Run the app with it:
CMC_API_KEY=your-real-key npm start

# 3. Hit the proxy and watch the live data + credit_count come back:
curl -s http://localhost:3000/api/movers | head -c 600
curl -s http://localhost:3000/api/key-info

# 4. Or call CMC directly (same request the server makes):
curl -s "https://pro-api.coinmarketcap.com/v1/cryptocurrency/trending/gainers-losers?start=1&limit=3&sort_dir=desc" \
  -H "X-CMC_PRO_API_KEY: your-real-key"
```

## 4. Credit cost of one dashboard refresh

| Call | Credits |
|---|---|
| listings/latest (limit 100) | 1 |
| trending/gainers-losers | 1 |
| listings/new | 1 |
| global-metrics/quotes/latest | 1 |
| fear-and-greed/latest | 1 |
| altcoin-season-index/latest | 1 |
| quotes/latest (watchlist, only when non-empty) | 1 |
| **Total per cold-cache refresh cycle** | **~6–7** |

With the 60 s fast / 5 min medium server-side cache (raised from 15 s on
7 Dec 2026 after live 1008 rate-limit errors), a single user costs
≈ 4 credits/min steady-state (≈ 6 with a watchlist + compare active) —
far below the free Basic plan (15,000/month) and the hackathon Startup
tier (450,000/month), and below the Basic per-minute rate limit even with
several concurrent visitors (the server also enforces a 20 calls/min
budget, dedupes identical concurrent calls, and serves stale cached data
labelled `stale: true` during a 1008 cooldown instead of retrying into
the limit). Fear & Greed / Altcoin Season are cached for 15 minutes
because CMC itself only updates them every 15 minutes.

## 5. Demo mode

Without `CMC_API_KEY`, the app first tries the **keyless public API** (see §6).
Only when a call cannot be served keyless (key-only endpoint, or anonymous
quota exhausted) do the same routes return `src/demo-data.js` — sample values
in the exact CMC response shape, always labelled `mode: "demo"` in the JSON
and with a visible DEMO banner in the UI. No real CMC response is ever
fabricated or presented as live: the demo data is explicitly marked everywhere
it appears. Set `CMC_KEYLESS=off` to skip keyless entirely (demo-only mode).

## 6. Keyless mode — real CMC data with no key (verified 7 Dec 2026)

CMC's official keyless public API lives under the same host with a
`/public-api` prefix and needs **no key, no signup**:

```bash
curl -s "https://pro-api.coinmarketcap.com/public-api/v1/cryptocurrency/listings/latest?start=1&limit=3&convert=USD"
curl -s "https://pro-api.coinmarketcap.com/public-api/v1/altcoin-season-index/latest"
```

Recorded verbatim responses are in `docs/evidence/` (fetched 7 Dec 2026,
no key involved):

- `altcoin-season-keyless-2026-12-07.json` — `error_code: 0`,
  `altcoin_index: 64`, snapshot `2026-12-06T21:45:21Z`.
- `listings-keyless-2026-12-07.json` — `error_code: 0`, `credit_count: 1`,
  `total_count: 7756`; first row BTC at **$46,543.11**,
  `last_updated: 2026-12-06T21:53:42Z`.

Endpoint-by-endpoint keyless results, tested from this machine on 7 Dec 2026:

| Endpoint | Keyless result |
|---|---|
| `/v3/cryptocurrency/listings/latest` | ✅ Real data, `error_code: 0` |
| `/v1/altcoin-season-index/latest` | ✅ Real data, `error_code: 0` |
| `/v1/global-metrics/quotes/latest` | ⚠️ Accepts anonymous calls, but the shared quota was exhausted at test time (`error_code: 1022`) — works when quota is available; falls back to labelled sample data otherwise |
| `/v3/fear-and-greed/latest` | ⚠️ Same as global-metrics (1022 at test time) |
| `/v1/cryptocurrency/trending/gainers-losers` | ❌ Key required (`error_code: 1005`) |
| `/v1/cryptocurrency/listings/new` | ❌ Key required (`error_code: 1005`) |
| `/v3/cryptocurrency/quotes/latest` | ❌ Key required (`error_code: 1005`) |
| `/v1/key/info` | ❌ Key required (`error_code: 1001`) |

The quota behaviour is per-egress-IP and flaky: `listings/latest` returned
1022 in one probe and real data minutes later from the same machine. That is
why the server treats every route independently — a 1022 on one endpoint
never takes down the others, and the UI labels each panel with its own source
(`coinmarketcap` / `coinmarketcap-keyless` / `sample`). The live call log
(`GET /api/usage`, also shown in the API Proof panel) records every attempt
with its HTTP status and CMC error, so a judge can see exactly what was live
and what fell back.
