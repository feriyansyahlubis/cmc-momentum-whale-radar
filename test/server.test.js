/**
 * server.test.js — end-to-end smoke test: boot the real server on an
 * ephemeral port in demo-only mode (CMC_KEYLESS=off, no key, no network)
 * and assert every /api/* route answers 200 with the demo contract.
 * Run: npm test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');

const PORT = 34567;
const BASE = `http://127.0.0.1:${PORT}`;

let child;

async function waitUp(timeoutMs = 15000) {
  const started = Date.now();
  for (;;) {
    try {
      const res = await fetch(`${BASE}/health`);
      if (res.ok) return;
    } catch { /* not up yet */ }
    if (Date.now() - started > timeoutMs) throw new Error('server did not come up');
    await new Promise((r) => setTimeout(r, 200));
  }
}

test.before(async () => {
  child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT: String(PORT), CMC_KEYLESS: 'off' },
    stdio: 'pipe',
  });
  child.stdout.on('data', () => {});
  child.stderr.on('data', () => {});
  await waitUp();
});

test.after(() => {
  if (child && !child.killed) child.kill('SIGTERM');
});

async function getJSON(p) {
  const res = await fetch(BASE + p);
  return { status: res.status, headers: res.headers, json: await res.json().catch(() => null) };
}

test('health + status: server up, demo mode without a key', async () => {
  const h = await getJSON('/health');
  assert.equal(h.status, 200);
  assert.equal(h.json.ok, true);
  assert.equal(h.json.mode, 'demo'); // CMC_KEYLESS=off + no key
  const s = await getJSON('/api/status');
  assert.equal(s.status, 200);
  assert.equal(s.json.mode, 'demo');
  assert.equal(s.json.hasKey, false);
  assert.ok(Array.isArray(s.json.endpoints) && s.json.endpoints.length === 10);
  assert.ok(Array.isArray(s.json.keylessEndpoints) && s.json.keylessEndpoints.length === 4);
  assert.ok(Array.isArray(s.json.publicFeeds) && s.json.publicFeeds.length === 2);
});

test('all data routes answer 200 in demo mode with sample data', async () => {
  for (const p of ['/api/overview', '/api/movers', '/api/screener', '/api/whale', '/api/new-listings', '/api/key-info', '/api/usage', '/api/trending', '/api/whale-flows', '/api/smart-money']) {
    const r = await getJSON(p);
    assert.equal(r.status, 200, p);
    assert.equal(r.json.mode, 'demo', p);
  }
  const ov = await getJSON('/api/overview');
  assert.ok(ov.json.data.global && ov.json.data.fearGreed && ov.json.data.altcoinSeason);
  const sc = await getJSON('/api/screener?limit=10');
  assert.ok(Array.isArray(sc.json.data) && sc.json.data.length > 0);
  assert.equal(typeof sc.json.data[0].spike.score, 'number');
  assert.equal(typeof sc.json.data[0].momentum, 'number');
  assert.equal(typeof sc.json.data[0].signal.label, 'string');
  assert.equal(typeof sc.json.data[0].flow.level, 'string');
  const wh = await getJSON('/api/whale');
  assert.ok(Array.isArray(wh.json.data));
  const mv = await getJSON('/api/movers?limit=5');
  assert.ok(Array.isArray(mv.json.data.gainers) && Array.isArray(mv.json.data.losers));
  const tr = await getJSON('/api/trending?limit=5');
  assert.ok(Array.isArray(tr.json.data.trending) && Array.isArray(tr.json.data.mostVisited));
  const wf = await getJSON('/api/whale-flows');
  assert.equal(typeof wf.json.data.bias, 'string');
  assert.ok(Array.isArray(wf.json.data.exchanges));
  const sm = await getJSON('/api/smart-money');
  assert.ok(Array.isArray(sm.json.data.signals));
});

test('screener sort=momentum orders by momentum desc; filters work', async () => {
  const r = await getJSON('/api/screener?limit=100&sort=momentum');
  assert.equal(r.status, 200);
  const ms = r.json.data.map((c) => c.momentum);
  assert.deepEqual(ms, [...ms].sort((a, b) => b - a));
  const q = await getJSON('/api/screener?q=bitcoin');
  assert.ok(q.json.data.every((c) => /bitcoin/i.test(c.symbol + c.name)));
});

test('compare: 2 symbols OK, 1 symbol is a 400', async () => {
  const ok = await getJSON('/api/compare?symbols=BTC,ETH');
  assert.equal(ok.status, 200);
  assert.equal(ok.json.data.length, 2);
  assert.ok(ok.json.data.every((c) => typeof c.momentum === 'number'));
  const bad = await getJSON('/api/compare?symbols=BTC');
  assert.equal(bad.status, 400);
});

test('quotes: missing symbols is a 400; with symbols returns demo rows', async () => {
  const bad = await getJSON('/api/quotes');
  assert.equal(bad.status, 400);
  const ok = await getJSON('/api/quotes?symbols=BTC,ETH');
  assert.equal(ok.status, 200);
  assert.equal(ok.json.mode, 'demo');
});

test('CSV export returns a header + rows', async () => {
  const res = await fetch(`${BASE}/api/export.csv?limit=5`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/csv/);
  const text = await res.text();
  const lines = text.trim().split('\n');
  assert.ok(lines[0].includes('momentum_score'), 'CSV has momentum_score column');
  assert.ok(lines[0].includes('signal_label'), 'CSV has signal_label column');
  assert.ok(lines[0].includes('flow_level'), 'CSV has flow_level column');
  assert.ok(lines.length >= 2);
});

test('usage log records the demo fallbacks (no secrets)', async () => {
  const u = await getJSON('/api/usage');
  assert.equal(u.status, 200);
  assert.ok(Array.isArray(u.json.calls));
  const text = JSON.stringify(u.json);
  assert.ok(!/CMC_API_KEY/.test(text));
});

test('dashboard HTML loads', async () => {
  const res = await fetch(`${BASE}/`);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.ok(html.includes('CMC Momentum &amp; Whale Radar'));
  assert.ok(html.includes('id="whaleTbl"') && html.includes('id="cmpTbl"') && html.includes('id="usageTbl"'));
});
