# DEMO.md — Demo video script (2–3.5 minutes)

> **For the human recording the demo.** The app is NOT recorded by an agent.
> Record a screen capture of the running app (live mode if a CMC API key is
> configured, otherwise demo mode — say so on camera), follow this script,
> keep it under 3:30. Suggested tool: OBS / QuickTime / browser screen
> record, 1080p, with the dashboard at full width.
>
> Before recording: `npm install && CMC_API_KEY=<key> npm start` (or plain
> `npm start` for demo mode), open http://localhost:3000, wait for one full
> refresh cycle so every panel is populated.

## Storyboard

| Time | On screen | Say / do (narration) |
|---|---|---|
| 0:00–0:15 | Dashboard full view, LIVE badge visible (or LIVE · KEYLESS in keyless mode) | "This is CMC Momentum and Whale Radar — a live crypto screener built on the CoinMarketCap API for the Build with CMC hackathon. Everything here refreshes every 15 seconds, straight from CMC — and it works even without an API key, through CMC's keyless public API." |
| 0:15–0:45 | Scroll to Market Overview cards | "Top: the market at a glance — total market cap, 24-hour volume, Bitcoin and Ethereum dominance, plus the Fear and Greed Index and the Altcoin Season Index — all from CMC's global-metrics and fear-and-greed endpoints. Each panel names its own data source, so you always know what is live and what is sample." |
| 0:45–1:15 | Gainers / Losers panels | "Here are the top gainers and losers of the last 24 hours, from the trending gainers-losers endpoint. This is the 'what is moving right now' view." |
| 1:15–1:50 | Volume-Spike Screener; type a filter (e.g. min 24h change 5%), click Apply; switch Sort to Momentum | "The core feature: the volume-spike screener. It ranks coins by spike score — 24-hour volume versus market cap, boosted by volume growth. That's the footprint of whales moving in. The Momentum column is a 0-to-100 percentile score across 1-hour, 24-hour and 7-day moves, so a coin is ranked against the whole market, not in isolation. I can filter by minimum move, volume, turnover, or search a coin — and export the whole view as CSV." Click **Export CSV**, show the downloaded file briefly. |
| 1:50–2:05 | Whale Flow + Compare panels | "Whale Flow shows the biggest absolute money moving. And Compare puts two to four coins side by side — here BTC, ETH and SOL." Type `BTC,ETH,SOL`, click **Compare**. |
| 2:05–2:45 | Trending Now / Most Visited, Whale Flows (CEX), Smart Money panels; screener Signal + Flow columns | "Three new panels. Trending Now is the attention board — what people are searching and viewing on CMC — next to the price movers. Whale Flows reads net exchange flows from DeFiLlama: a negative aggregate means whales are pulling coins off exchanges, an accumulation bias — confirmation only, never a trade call by itself. Smart Money shows Binance Web3 signals, active first — and the exit rate tells you whether smart money already left. Back in the screener, every row now carries a Signal grade — the four confirming factors — and a Flow tier, so you can see at a glance which spike is backed by real flow." |
| 2:45–3:00 | New Listings panel, then Watchlist: add `BTC`, threshold 2% | "New listings radar — fresh coins on CMC. And the watchlist: I add BTC with a 2 percent alert. When it moves that much in an hour, it lands in the alert log." |
| 3:00–3:20 | Scroll to API Proof panel; show the live call log; open a terminal, run `curl -s localhost:3000/api/key-info` | "Proof it's really the CMC API: the API Proof panel lists all ten endpoints, and this live call log shows every request the server made — endpoint, mode, HTTP status, credits. The key-info call shows the plan and credits used. The key itself never leaves the server — the browser only talks to our proxy." |
| 3:20–3:35 | Back to full dashboard; show the 15 s countdown ticking and a refresh | "That's it — a screener that answers in five seconds which coins are moving and why. Repo and README are on GitHub, link in the submission. Thanks — #BuildwithCMC." |

## Shot list (check before upload)

- [ ] LIVE badge (or LIVE · KEYLESS in keyless mode) visible in the first 5 seconds
      (in keyless/demo mode, say clearly on camera which mode it is and that the
      same code path serves live data once a key is set).
- [ ] At least one visible auto-refresh (countdown hits 0, "Updated …" time changes).
- [ ] CSV export click + the downloaded file shown.
- [ ] Whale Flow + Compare (`BTC,ETH,SOL`) shown briefly.
- [ ] Watchlist add + (if possible) an alert entry in the log.
- [ ] API Proof panel: live call log visible; terminal `curl` to `/api/key-info`
      showing plan/credits (blur the key — the endpoint never returns it, so it
      is safe to show).
- [ ] Total length 2:00–3:35. No background music needed; clean narration.

## After recording

1. Upload to YouTube (unlisted is fine) or X video.
2. Post on X from **@outler99** with: the DoraHacks submission link + the
   demo video + hashtag **#BuildwithCMC**.
3. Paste the X post URL into the DoraHacks submission form (required).
4. Submit on DoraHacks no later than **9 Dec 2026, ~21:00 WIB**
   (deadline: 9 Dec 23:59 UTC = 10 Dec 06:59 WIB).
