/**
 * scoring.test.js — unit tests for the pure scoring math (src/scoring.js).
 * Run: npm test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { spikeScore, turnoverPct, momentumScore, percentileRank, enrich, whaleRows } = require('../src/scoring');

function coin(symbol, { price = 10, mcap = 1_000_000, vol = 100_000, volChg = 0, ch1h = 0, ch24h = 0, ch7d = 0 } = {}) {
  return {
    symbol, name: symbol, cmc_rank: 1,
    quote: { USD: { price, market_cap: mcap, volume_24h: vol, volume_change_24h: volChg, percent_change_1h: ch1h, percent_change_24h: ch24h, percent_change_7d: ch7d } },
  };
}

test('spikeScore: volume == market cap scores ~100 before the boost', () => {
  const c = coin('X', { mcap: 100, vol: 100, volChg: 0 });
  assert.equal(spikeScore(c), 100);
});

test('spikeScore: volume growth boosts, negative growth floors at -90%', () => {
  assert.equal(spikeScore(coin('A', { mcap: 100, vol: 100, volChg: 50 })), 150);
  assert.ok(Math.abs(spikeScore(coin('B', { mcap: 100, vol: 100, volChg: -100 })) - 10) < 1e-9); // floored at -90%
  assert.equal(spikeScore(coin('C', { mcap: 0, vol: 100 })), 0); // no market cap -> 0
});

test('turnoverPct: volume/market-cap as percent', () => {
  assert.equal(turnoverPct(coin('X', { mcap: 200, vol: 100 })), 50);
  assert.equal(turnoverPct(coin('X', { mcap: 0, vol: 100 })), 0);
});

test('percentileRank: median of an even universe lands near 50', () => {
  assert.equal(percentileRank([1, 2, 3, 4], 2.5), 50);
  assert.equal(percentileRank([1, 2, 3, 4], 4), 75);
  assert.equal(percentileRank([1, 2, 3, 4], 0), 0);
  assert.equal(percentileRank([], 5), 50);
});

test('momentumScore: stays in 0..100 and ranks the strongest coin highest', () => {
  const weak = coin('W', { ch1h: -5, ch24h: -10, ch7d: -20, volChg: -50 });
  const mid = coin('M', { ch1h: 0, ch24h: 0, ch7d: 0, volChg: 0 });
  const strong = coin('S', { ch1h: 5, ch24h: 10, ch7d: 20, volChg: 50 });
  const universe = [weak, mid, strong];
  const sWeak = momentumScore(weak, universe);
  const sMid = momentumScore(mid, universe);
  const sStrong = momentumScore(strong, universe);
  for (const s of [sWeak, sMid, sStrong]) assert.ok(s >= 0 && s <= 100, `score ${s} in range`);
  assert.ok(sWeak < sMid && sMid < sStrong, `${sWeak} < ${sMid} < ${sStrong}`);
  // Missing fields count as median (50): a coin with no 7d data still scores.
  const partial = { symbol: 'P', quote: { USD: { percent_change_24h: 10 } } };
  const sPartial = momentumScore(partial, universe);
  assert.ok(sPartial >= 0 && sPartial <= 100);
});

test('enrich: attaches spike + momentum to every row', () => {
  const rows = enrich([coin('A', { mcap: 100, vol: 50 }), coin('B', { mcap: 100, vol: 10 })]);
  assert.equal(rows.length, 2);
  for (const r of rows) {
    assert.equal(typeof r.spike.score, 'number');
    assert.equal(typeof r.spike.turnover_pct, 'number');
    assert.equal(typeof r.momentum, 'number');
  }
  assert.ok(rows[0].spike.score > rows[1].spike.score);
});

test('whaleRows: filters by turnover, sorts by absolute volume, limits', () => {
  const rows = enrich([
    coin('BIG', { mcap: 1_000_000, vol: 500_000 }), // turnover 50%, vol 500k
    coin('SMALL', { mcap: 10_000, vol: 9_000 }), // turnover 90%, vol 9k
    coin('FLAT', { mcap: 1_000_000, vol: 5_000 }), // turnover 0.5% -> excluded
  ]);
  const whales = whaleRows(rows, { minTurnoverPct: 2, limit: 10 });
  assert.deepEqual(whales.map((w) => w.symbol), ['BIG', 'SMALL']); // absolute volume first
  assert.equal(whaleRows(rows, { minTurnoverPct: 2, limit: 1 }).length, 1);
});
