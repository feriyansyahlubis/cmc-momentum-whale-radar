# SUBMISSION — CMC Momentum & Whale Radar (DoraHacks)

> Paste-ready text for the DoraHacks submission form. Track: **Markets and Trading Tools**.
> Repo: https://github.com/feriyansyahlubis/cmc-momentum-whale-radar
> Demo: _(paste the deployed link once live — Vercel/Render, see README § Deploy)_
> Demo video: _(paste the video link once recorded — script in DEMO.md)_
> X post: _(paste the @outler99 post URL with #BuildwithCMC — required by the form)_

## Project description (for the form)

**CMC Momentum & Whale Radar** — a live crypto screener that answers in 5 seconds
which coins are moving right now, and why. Top gainers/losers (24h), a volume-spike
screener with a transparent spike score plus a Momentum Score 0–100 (percentile rank
of 1h/24h/7d moves + volume change against the whole fetched market), a Whale Flow
panel (biggest absolute money moving among high-turnover coins), a 2–4 asset
comparison, a new-listings radar, market overview (total cap, volume, BTC/ETH
dominance, Fear & Greed, Altcoin Season), watchlist with 1h-move alerts, and CSV
export. Everything refreshes every 15 seconds.

It works in three honest modes: **live** (API key), **keyless** (real CMC data via
the official keyless public API — no key or signup needed for the screener,
overview and whale flow), and **demo** (clearly-labelled sample data when a route
cannot be served). Every number names its source; the in-app API Proof panel
shows a live log of every CMC request (endpoint, mode, HTTP status, credits).
The API key never leaves the server — all CMC calls go through a server-side proxy.

## Endpoints used (named explicitly)

- `GET /v1/cryptocurrency/trending/gainers-losers` — top gainers & losers
- `GET /v3/cryptocurrency/listings/latest` — screener + Whale Flow universe
- `GET /v3/cryptocurrency/quotes/latest` — watchlist quotes + Compare
- `GET /v1/cryptocurrency/listings/new` — new listings radar
- `GET /v1/global-metrics/quotes/latest` — total cap, volume, BTC/ETH dominance
- `GET /v3/fear-and-greed/latest` — Fear & Greed Index
- `GET /v1/altcoin-season-index/latest` — Altcoin Season Index
- `GET /v1/key/info` — plan + credit usage (API Proof panel)

Keyless-capable (verified 7 Dec 2026, evidence in `docs/evidence/`): listings,
global-metrics, fear-and-greed, altcoin-season. Key-only: gainers-losers,
listings/new, quotes/latest, key/info.

## Evidence of a real API call

- Code: `src/cmc.js` (`cmcGet` / `cmcGetKeyless`) + `server.js` routes.
- Recorded real responses: `docs/evidence/altcoin-season-keyless-2026-12-07.json`
  (altcoin_index 64, error_code 0) and `docs/evidence/listings-keyless-2026-12-07.json`
  (BTC $46,543.11, error_code 0, credit_count 1) — fetched keyless, no key involved.
- Live proof in the app: API Proof panel + `GET /api/usage` (live call log).
- Full write-up: `docs/API_PROOF.md` (code snippet, response shapes, credit math).

## What the API made possible — and where it limited us

Made possible: one `listings/latest` call (1 credit per 100 coins) powers the
whole screener; `trending/gainers-losers` is exactly the "what's moving" feed a
screener needs; Fear & Greed and Altcoin Season on the free Basic plan give the
dashboard its market-regime context; 15-second "latest" freshness makes a
genuinely live dashboard possible on polling; the keyless public API lets the
demo serve real data with no key at all.

Limitations: no average-volume field (true "spike vs 7-day average" needs
per-coin history — we approximate with turnover + 24h volume change, formula
documented); the keyless anonymous quota is shared per egress IP, undocumented
in size, and returns 1022 when exhausted (handled per-route with labelled
fallback); no WebSocket on the free/hackathon tiers (15s polling instead);
gainers-losers returns one sorted list, not separate gainers/losers arrays.

## Submission checklist

- [x] Public GitHub repo
- [x] `npm test` passes (scoring unit tests + keyless client tests + server smoke test)
- [x] All `/api/*` routes answer 200 (verified via curl in demo + keyless mode)
- [x] No secret committed (key only via `CMC_API_KEY` env var; `.env` git-ignored)
- [x] Endpoints named explicitly (README + this file + in-app panel)
- [x] Real API call evidence (code + recorded responses + live call log)
- [x] API feedback notes (above + README)
- [ ] Deployed demo link (human: Vercel/Render — `vercel.json` + `render.yaml` ready)
- [ ] Demo video 2–3 min (human: script in `DEMO.md`)
- [ ] X post from @outler99 with submission link + video + #BuildwithCMC (human)
- [ ] Submit on DoraHacks no later than 9 Dec 2026 ~21:00 WIB
