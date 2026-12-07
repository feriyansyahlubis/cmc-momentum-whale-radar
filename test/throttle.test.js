/**
 * throttle.test.js — rate-limit / caching behaviour of src/cmc.js, with a
 * stubbed fetch (no network, no key). Proves the 7 Dec 2026 fix for live
 * CMC error 1008 ("You've exceeded your API Key's HTTP request rate
 * limit"):
 *   (1) concurrent identical calls share one fetch (single-flight dedupe);
 *   (2) a per-minute call budget refuses further fetches past the budget
 *       without touching the network;
 *   (3) after a 1008, an expired-but-recent value is served and flagged
 *       stale instead of flipping the panel to sample data;
 *   (4) without any prior success a 1008 still throws (demo fallback);
 *   (5) a 1008 arms a cooldown: other endpoints are refused without a
 *       fetch until it lapses;
 *   (6) fast cache entries really expire after the configured TTL.
 * Run: npm test
 */
const test = require('node:test');
const assert = require('node:assert/strict');

const realFetch = global.fetch;
const CMC_PATH = require.resolve('../src/cmc');

const ENV_KEYS = [
  'CMC_TTL_FAST_MS',
  'CMC_TTL_MED_MS',
  'CMC_TTL_SLOW_MS',
  'CMC_STALE_MAX_MS',
  'CMC_MAX_CALLS_PER_MIN',
  'CMC_RATE_LIMIT_COOLDOWN_MS',
  'CMC_MIN_CALL_GAP_MS',
];

function listingsPayload() {
  return {
    status: { timestamp: '2026-12-07T00:00:00.000Z', error_code: 0, error_message: null, elapsed: 5, credit_count: 1 },
    data: [
      { id: 1, name: 'Bitcoin', symbol: 'BTC', cmc_rank: 1, quote: { USD: { price: 46543.11, volume_24h: 1000, volume_change_24h: 5, percent_change_1h: 0.1, percent_change_24h: 1.2, percent_change_7d: 3.4, market_cap: 900000 } } },
    ],
  };
}

function okJson(json) {
  return { ok: true, status: 200, json: async () => json };
}

function error1008() {
  return okJson({
    status: { timestamp: '2026-12-07T00:00:00.000Z', error_code: 1008, error_message: "You've exceeded your API Key's HTTP request rate limit. Rate limits reset every minute.", elapsed: 1, credit_count: 0 },
  });
}

/**
 * Fresh-require src/cmc with the given env overrides and stubbed fetch.
 * Returns { cmc, calls } plus a cleanup() restoring env + fetch.
 * Tests in this file run sequentially, so one live stub at a time is fine.
 */
function freshCmc(envOverrides, fetchHandler) {
  const saved = {};
  for (const k of ENV_KEYS) saved[k] = process.env[k];
  for (const [k, v] of Object.entries(envOverrides)) process.env[k] = String(v);
  // No pacing in tests: the 200 ms gap would only slow the suite down.
  if (process.env.CMC_MIN_CALL_GAP_MS === undefined) process.env.CMC_MIN_CALL_GAP_MS = '0';
  const calls = [];
  global.fetch = async (url, opts) => {
    calls.push(String(url));
    return fetchHandler(String(url), opts, calls.length);
  };
  delete require.cache[CMC_PATH];
  const cmc = require('../src/cmc');
  return {
    cmc,
    calls,
    cleanup() {
      for (const k of ENV_KEYS) {
        if (saved[k] === undefined) delete process.env[k];
        else process.env[k] = saved[k];
      }
      delete require.cache[CMC_PATH];
      global.fetch = realFetch;
    },
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('dedupe: 5 concurrent identical getListings share one fetch', async () => {
  const { cmc, calls, cleanup } = freshCmc({}, () => okJson(listingsPayload()));
  try {
    const results = await Promise.all([
      cmc.getListings(1),
      cmc.getListings(1),
      cmc.getListings(1),
      cmc.getListings(1),
      cmc.getListings(1),
    ]);
    assert.equal(calls.length, 1);
    assert.ok(results.every((r) => r.data[0].symbol === 'BTC'));
  } finally {
    cleanup();
  }
});

test('budget: third distinct endpoint in a minute is refused without a fetch', async () => {
  const { cmc, calls, cleanup } = freshCmc({ CMC_MAX_CALLS_PER_MIN: 2 }, () => okJson(listingsPayload()));
  try {
    await cmc.getListings(1); // fetch 1
    await cmc.getGlobalMetrics(); // fetch 2 (different cache key)
    await assert.rejects(() => cmc.getFearGreed(), /budget exhausted/);
    assert.equal(calls.length, 2, 'no third network call was made');
  } finally {
    cleanup();
  }
});

test('stale on 1008: expired entry is served and flagged stale', async () => {
  const { cmc, calls, cleanup } = freshCmc(
    { CMC_TTL_FAST_MS: 50, CMC_STALE_MAX_MS: 600000 },
    (_url, _opts, n) => (n === 1 ? okJson(listingsPayload()) : error1008())
  );
  try {
    const first = await cmc.getListings(1);
    assert.equal(cmc.isStale(first), false);
    await sleep(70); // past the 50 ms TTL, inside the 10 min stale window
    const second = await cmc.getListings(1);
    assert.equal(second.data[0].symbol, 'BTC');
    assert.equal(cmc.isStale(second), true, 'served from the stale cache');
    assert.equal(calls.length, 2, 'the retry really hit CMC and got 1008');
  } finally {
    cleanup();
  }
});

test('no stale without a prior success: first-call 1008 still throws', async () => {
  const { cmc, cleanup } = freshCmc({}, () => error1008());
  try {
    await assert.rejects(() => cmc.getListings(1), /1008/);
  } finally {
    cleanup();
  }
});

test('cooldown: after a 1008, a different endpoint is refused without a fetch', async () => {
  const { cmc, calls, cleanup } = freshCmc(
    { CMC_TTL_FAST_MS: 50, CMC_STALE_MAX_MS: 600000 },
    (_url, _opts, n) => (n === 1 ? okJson(listingsPayload()) : error1008())
  );
  try {
    await cmc.getListings(1); // fetch 1, OK
    await sleep(70);
    const stale = await cmc.getListings(1); // fetch 2 -> 1008, arms cooldown
    assert.equal(cmc.isStale(stale), true);
    await assert.rejects(() => cmc.getGlobalMetrics(), /cooldown/);
    assert.equal(calls.length, 2, 'no fetch during the cooldown');
  } finally {
    cleanup();
  }
});

test('stale on 1008 works for slow TTLs too (fear & greed)', async () => {
  const { cmc, calls, cleanup } = freshCmc(
    { CMC_TTL_SLOW_MS: 50, CMC_STALE_MAX_MS: 600000 },
    (_url, _opts, n) => (n === 1 ? okJson({ status: { error_code: 0, credit_count: 1 }, data: { value: 4, value_classification: 'Extreme Fear' } }) : error1008())
  );
  try {
    const first = await cmc.getFearGreed();
    assert.equal(first.data.value, 4);
    assert.equal(cmc.isStale(first), false);
    await sleep(70); // past the 50 ms TTL, inside the stale window measured from expiry
    const second = await cmc.getFearGreed();
    assert.equal(second.data.value, 4);
    assert.equal(cmc.isStale(second), true, 'slow endpoint must serve stale too');
    assert.equal(calls.length, 2, 'the retry really hit CMC and got 1008');
  } finally {
    cleanup();
  }
});

test('TTL: fast entries expire after the configured TTL', async () => {
  const { cmc, calls, cleanup } = freshCmc({ CMC_TTL_FAST_MS: 50 }, () => okJson(listingsPayload()));
  try {
    await cmc.getListings(1);
    await sleep(70);
    await cmc.getListings(1);
    assert.equal(calls.length, 2, 'second call re-fetched after TTL expiry');
  } finally {
    cleanup();
  }
});
