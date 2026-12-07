/**
 * verify-skill-application.mjs — verification for the skill-application work.
 *
 * Run:  node test/verify-skill-application.mjs
 * Exit 0 = all checks pass. Any failure prints FAIL and exits 1.
 *
 * Covers ONLY what this task added (no edits to the parallel team's
 * in-flight files):
 *   A. Unit tests — src/signal-grade.js (pure functions, fixed inputs)
 *   B. Live tests — src/whale.js (DeFiLlama public API) and
 *      src/smart-money.js (Binance Web3 public feed), both keyless
 *   C. Load sanity — the parallel team's src/scoring.js + src/cmc.js and
 *      src/demo-data.js still load, and scoring.enrich() works on demo rows
 *
 * Per verification-before-completion: nothing in SKILL-APPLICATION.md is
 * claimed without this script passing fresh.
 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = new URL('..', import.meta.url).pathname;

let pass = 0;
function check(name, fn) {
  try {
    fn();
    pass += 1;
    console.log(`  PASS ${name}`);
  } catch (e) {
    console.log(`  FAIL ${name}: ${e.message}`);
    process.exitCode = 1;
  }
}
async function checkAsync(name, fn) {
  try {
    await fn();
    pass += 1;
    console.log(`  PASS ${name}`);
  } catch (e) {
    console.log(`  FAIL ${name}: ${e.message}`);
    process.exitCode = 1;
  }
}

const q = (ch1h, ch24h, ch7d, volChg) => ({
  quote: { USD: { percent_change_1h: ch1h, percent_change_24h: ch24h, percent_change_7d: ch7d, volume_change_24h: volChg, price: 1, volume_24h: 100, market_cap: 1000 } },
});

console.log('A. signal-grade unit tests');
const { signalGrade, flowTier } = require(`${root}src/signal-grade.js`);
check('all-green coin -> buy / 4 factors / active / STRONG', () => {
  const g = signalGrade(q(2, 10, 25, 40));
  assert.equal(g.direction, 'buy');
  assert.equal(g.factors, 4);
  assert.equal(g.status, 'active');
  assert.equal(g.label, '▲▲ STRONG');
});
check('3 factors up -> buy / BUILDING', () => {
  const g = signalGrade(q(-0.5, 8, 15, 30));
  assert.equal(g.direction, 'buy');
  assert.equal(g.factors, 3);
  assert.equal(g.status, 'fading'); // 1h disagrees with 24h
  assert.match(g.label, /fading/);
});
check('all-red coin -> sell / 0 factors / WEAK', () => {
  const g = signalGrade(q(-1, -6, -12, -20));
  assert.equal(g.direction, 'sell');
  assert.equal(g.factors, 0);
  assert.equal(g.status, 'active');
  assert.equal(g.label, '▼▼ WEAK');
});
check('mixed coin -> neutral / MIXED', () => {
  const g = signalGrade(q(1, -2, 5, -10));
  assert.equal(g.direction, 'neutral');
  assert.equal(g.factors, 2);
});
check('1h divergence marks fading (exit analogue)', () => {
  const g = signalGrade(q(-3, 12, 30, 80));
  assert.equal(g.direction, 'buy');
  assert.equal(g.status, 'fading');
});
check('flowTier heavy/elevated/normal/quiet boundaries', () => {
  assert.equal(flowTier(150, 25).level, 'heavy');
  assert.equal(flowTier(150, -5).level, 'elevated'); // heavy needs rising volume
  assert.equal(flowTier(50, 0).level, 'elevated');
  assert.equal(flowTier(10, 0).level, 'normal');
  assert.equal(flowTier(2, 0).level, 'quiet');
  assert.equal(flowTier(0, 0).level, 'quiet');
});

console.log('B. live public-feed tests (keyless, no CMC key needed)');
const { getWhaleFlows } = require(`${root}src/whale.js`);
await checkAsync('DeFiLlama /cexs returns top-8 CEX + aggregate bias', async () => {
  const w = await getWhaleFlows();
  assert.equal(typeof w.totalInflows24h, 'number');
  assert.ok(['ACCUMULATION', 'DISTRIBUTION', 'NEUTRAL'].includes(w.bias));
  assert.ok(['strong', 'moderate', 'mild'].includes(w.biasStrength));
  assert.equal(w.exchanges.length, 8);
  assert.equal(w.exchanges[0].name, 'Binance');
  assert.equal(typeof w.exchanges[0].inflows_24h, 'number');
  assert.ok(['sell-pressure', 'accumulation'].includes(w.exchanges[0].interpretation));
  console.log(`       (live: totalInflows24h=$${(w.totalInflows24h / 1e9).toFixed(2)}B, bias=${w.bias}/${w.biasStrength}, Binance=${(w.exchanges[0].inflows_24h / 1e9).toFixed(2)}B)`);
});
const { getSmartMoney } = require(`${root}src/smart-money.js`);
await checkAsync('Binance smart-money feed returns active-first signals', async () => {
  const s = await getSmartMoney();
  assert.ok(Array.isArray(s.signals) && s.signals.length > 0);
  assert.ok(s.signals.length <= 20);
  const first = s.signals[0];
  assert.ok(['buy', 'sell'].includes(first.direction));
  assert.equal(typeof first.smartMoneyCount, 'number');
  assert.equal(typeof first.exitRate, 'number');
  assert.ok(['active', 'timeout', 'completed'].includes(first.status));
  assert.ok(s.activeCount >= 0);
  // Active signals must come before stale ones.
  const firstStale = s.signals.findIndex((r) => r.status !== 'active');
  const lastActive = s.signals.map((r) => r.status).lastIndexOf('active');
  assert.ok(firstStale === -1 || lastActive < firstStale, 'stale signal before an active one');
  console.log(`       (live: ${s.signals.length} signals, ${s.activeCount} active, top=${first.token} ${first.direction} x${first.smartMoneyCount} wallets, exitRate=${first.exitRate}%)`);
});

console.log('C. load sanity (parallel team files, read-only)');
check('src/cmc.js loads (parallel-team keyless version)', () => {
  const cmc = require(`${root}src/cmc.js`);
  assert.equal(typeof cmc.getListings, 'function');
  assert.equal(typeof cmc.mode, 'function');
});
check('src/scoring.js enrich() attaches spike + momentum to demo rows', () => {
  const scoring = require(`${root}src/scoring.js`);
  const demo = require(`${root}src/demo-data.js`);
  const rows = scoring.enrich(demo.LISTINGS.slice(0, 10));
  assert.equal(rows.length, 10);
  assert.equal(typeof rows[0].spike.score, 'number');
  assert.ok(rows[0].momentum >= 0 && rows[0].momentum <= 100);
});
check('src/demo-data.js loads', () => {
  const demo = require(`${root}src/demo-data.js`);
  assert.ok(demo.LISTINGS.length >= 20);
});
check('signalGrade composes with scoring.enrich output rows', () => {
  const scoring = require(`${root}src/scoring.js`);
  const demo = require(`${root}src/demo-data.js`);
  const rows = scoring.enrich(demo.LISTINGS.slice(0, 10));
  for (const r of rows) {
    const g = signalGrade(r);
    assert.ok(['buy', 'sell', 'neutral'].includes(g.direction));
    assert.ok(['active', 'fading'].includes(g.status));
    const f = flowTier(r.spike.turnover_pct, r.quote.USD.volume_change_24h);
    assert.ok(['heavy', 'elevated', 'normal', 'quiet'].includes(f.level));
  }
});

console.log(`\n${pass} checks passed${process.exitCode ? ' — WITH FAILURES (see above)' : ''}`);
