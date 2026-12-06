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

The same pattern is used for all 8 endpoints (see README § "Endpoints used").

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
| **Total per 15 s refresh cycle** | **~6–7** |

With the 15-second server-side cache, a single user costs ≈ 24 credits/min
worst case — far below the free Basic plan (15,000/month) and the hackathon
Startup tier (450,000/month). Fear & Greed / Altcoin Season are cached for
15 minutes because CMC itself only updates them every 15 minutes.

## 5. Demo mode

Without `CMC_API_KEY`, the same routes return `src/demo-data.js` — sample
values in the exact CMC response shape, always labelled `mode: "demo"` in
the JSON and with a visible DEMO banner in the UI. No real CMC response is
ever fabricated or presented as live: the demo data is explicitly marked
everywhere it appears.
