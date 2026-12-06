/**
 * keyless.test.js — keyless CMC client behaviour with a stubbed fetch.
 * Proves: (1) a successful keyless response returns real data and is logged
 * as mode "keyless"; (2) a CMC error (e.g. anonymous quota 1022) throws so
 * the route can fall back to labelled demo data; (3) the 15s cache means a
 * second identical call does not hit the network again.
 * Run: npm test
 */
const test = require('node:test');
const assert = require('node:assert/strict');

function listingsPayload() {
  return {
    status: { timestamp: '2026-12-07T00:00:00.000Z', error_code: 0, error_message: null, elapsed: 5, credit_count: 1 },
    data: [
      { id: 1, name: 'Bitcoin', symbol: 'BTC', cmc_rank: 1, quote: { USD: { price: 46543.11, volume_24h: 1000, volume_change_24h: 5, percent_change_1h: 0.1, percent_change_24h: 1.2, percent_change_7d: 3.4, market_cap: 900000 } } },
    ],
  };
}

function installFetch(handler) {
  const calls = [];
  global.fetch = async (url, opts) => {
    calls.push(String(url));
    return handler(String(url), opts);
  };
  return calls;
}

function okJson(json) {
  return { ok: true, status: 200, json: async () => json };
}

test('keyless success: getListings returns data and logs a keyless call', async () => {
  const calls = installFetch(() => okJson(listingsPayload()));
  delete require.cache[require.resolve('../src/cmc')];
  const cmc = require('../src/cmc');
  assert.equal(cmc.mode(), 'keyless'); // no CMC_API_KEY in this process
  const json = await cmc.getListings(1);
  assert.equal(json.data[0].symbol, 'BTC');
  assert.equal(json.data[0].quote.USD.price, 46543.11);
  assert.ok(calls[0].includes('/public-api/v3/cryptocurrency/listings/latest'), calls[0]);
  assert.ok(!calls[0].includes('X-CMC'), 'no key material in a keyless URL');
  const log = cmc.getCallLog();
  assert.equal(log[0].mode, 'keyless');
  assert.equal(log[0].httpStatus, 200);
  assert.equal(log[0].creditCount, 1);
});

test('keyless quota error (1022): the call throws so routes fall back to demo', async () => {
  installFetch(() =>
    okJson({ status: { timestamp: '2026-12-07T00:00:00.000Z', error_code: 1022, error_message: "You've reached the limit for anonymous access.", elapsed: 1, credit_count: 0 } })
  );
  delete require.cache[require.resolve('../src/cmc')];
  const cmc = require('../src/cmc');
  await assert.rejects(() => cmc.getListings(1), /anonymous access/);
  const log = cmc.getCallLog();
  assert.equal(log[0].mode, 'keyless');
  assert.ok(log[0].error, 'error recorded in the call log');
});

test('key-only endpoint without a key: throws NO_KEYLESS (demo fallback)', async () => {
  installFetch(() => okJson(listingsPayload()));
  delete require.cache[require.resolve('../src/cmc')];
  const cmc = require('../src/cmc');
  await assert.rejects(() => cmc.getGainersLosers(5), (e) => e.code === 'NO_KEYLESS');
  await assert.rejects(() => cmc.getQuotes(['BTC']), (e) => e.code === 'NO_KEYLESS');
  await assert.rejects(() => cmc.getKeyInfo(), (e) => e.code === 'NO_KEYLESS');
});

test('cache: a second identical getListings within TTL makes no new fetch', async () => {
  const calls = installFetch(() => okJson(listingsPayload()));
  delete require.cache[require.resolve('../src/cmc')];
  const cmc = require('../src/cmc');
  await cmc.getListings(1);
  await cmc.getListings(1);
  assert.equal(calls.length, 1);
});
