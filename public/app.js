/**
 * app.js — dashboard logic for CMC Momentum & Whale Radar.
 * Talks ONLY to this server's /api/* proxy routes (never to CMC directly,
 * so the API key stays server-side). Auto-refreshes every 15 seconds.
 */

const REFRESH_SECONDS = 15;

const $ = (sel) => document.querySelector('#' + sel);
const state = {
  mode: 'demo',
  paused: false,
  countdown: REFRESH_SECONDS,
  screener: [], // last screener rows (for CSV export + watch buttons)
  watchlist: JSON.parse(localStorage.getItem('cmc-watchlist') || '[]'), // [{symbol, threshold}]
  alerts: JSON.parse(localStorage.getItem('cmc-alerts') || '[]'),
  alertedKeys: new Set(), // "SYMBOL:YYYY-MM-DD-HH" — one alert per coin per hour
};

// ---------------------------------------------------------------- formatting
const fmtUSD = (n, digits = 2) =>
  n == null ? '—' : '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: Math.max(digits, n < 1 ? 4 : digits), minimumFractionDigits: n < 1 ? 4 : digits });
const fmtBig = (n) =>
  n == null ? '—' : '$' + Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(n);
const fmtPct = (n) =>
  n == null ? '—' : `<span class="${n >= 0 ? 'pos' : 'neg'}">${n >= 0 ? '+' : ''}${n.toFixed(2)}%</span>`;
const fmtTime = (iso) => new Date(iso).toLocaleString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------------------------------------------------------------- data fetch
async function getJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} on ${url}`);
  return res.json();
}

function setMode(mode, warning) {
  // A route can report a *lower* mode than the server default (fallback to
  // demo sample data); never let one route downgrade the global badge below
  // the server mode, except when the server itself is demo. The badge shows
  // the best mode any route achieved this cycle; per-panel sources say more.
  const rank = { live: 3, keyless: 2, mixed: 1, demo: 0 };
  if ((rank[mode] ?? 0) < (rank[state.mode] ?? 0) && state.mode !== 'demo') {
    if (warning) console.warn(warning);
    return;
  }
  state.mode = mode;
  const badge = $('modeBadge');
  const labels = {
    live: '● LIVE MODE',
    keyless: '● LIVE · KEYLESS',
    mixed: '◐ MIXED (part live, part sample)',
    demo: 'DEMO MODE',
  };
  badge.textContent = labels[mode] || mode.toUpperCase();
  badge.className = 'badge ' + mode;
  $('demoBanner').hidden = mode !== 'demo';
  $('liveBanner').hidden = mode !== 'live';
  $('keylessBanner').hidden = !(mode === 'keyless' || mode === 'mixed');
  if (warning) console.warn(warning);
}

async function loadStatus() {
  try {
    const s = await getJSON('/api/status');
    setMode(s.mode);
    $('endpointList').innerHTML = s.endpoints.map((e) => `<li><code>${esc(e)}</code></li>`).join('');
  } catch (e) { console.error(e); }
}

async function loadOverview() {
  try {
    const { mode, data, warning, sources } = await getJSON('/api/overview');
    setMode(mode, warning);
    const g = data.global, fg = data.fearGreed, alt = data.altcoinSeason;
    const q = (g.quote && g.quote.USD) || {};
    $('totalMcap').textContent = fmtBig(q.total_market_cap ?? g.total_market_cap?.USD);
    $('totalMcapChg').innerHTML = `24h ${fmtPct(q.total_market_cap_yesterday_percentage_change)}`;
    $('totalVol').textContent = fmtBig(q.total_volume_24h ?? g.total_volume_24h?.USD);
    $('totalVolChg').innerHTML = `24h ${fmtPct(q.total_volume_24h_yesterday_percentage_change)}`;
    $('btcDom').textContent = `${(g.btc_dominance ?? 0).toFixed(1)}%`;
    $('btcDomChg').innerHTML = `24h ${fmtPct(g.btc_dominance_24h_percentage_change)}`;
    $('ethDom').textContent = `${(g.eth_dominance ?? 0).toFixed(1)}%`;
    $('ethDomChg').innerHTML = `24h ${fmtPct(g.eth_dominance_24h_percentage_change)}`;
    $('fgValue').textContent = `${fg.value} — ${fg.value_classification}`;
    $('fgBar').style.width = `${fg.value}%`;
    $('fgMarker').style.left = `calc(${fg.value}% - 1px)`;
    $('fgLabel').textContent = `0 = Extreme Fear · 100 = Extreme Greed · updated ${fmtTime(fg.update_time || fg.timestamp)}`;
    const altIdx = alt.index ?? alt.altcoin_index ?? alt.value ?? 0;
    $('altValue').textContent = `${altIdx} — ${altIdx >= 75 ? 'Altcoin Season' : altIdx < 25 ? 'Bitcoin Season' : 'Neutral'}`;
    $('altBar').style.width = `${altIdx}%`;
    $('altMarker').style.left = `calc(${altIdx}% - 1px)`;
    $('altLabel').textContent = '≥75 Altcoin Season · <25 Bitcoin Season';
    // Per-part provenance: each overview panel names its own source.
    const srcLabel = (s) => (s === 'coinmarketcap' ? 'CMC API' : s === 'coinmarketcap-keyless' ? 'CMC keyless' : 'sample');
    $('overviewSrc').textContent = sources
      ? `(global: ${srcLabel(sources.global)} · F&G: ${srcLabel(sources.fearGreed)} · alt season: ${srcLabel(sources.altcoinSeason)})`
      : mode === 'live' ? '(CoinMarketCap API)' : mode === 'keyless' ? '(CoinMarketCap keyless)' : '(sample data)';
  } catch (e) { console.error('overview', e); }
}

function moverRow(c, i) {
  const q = c.quote.USD;
  return `<tr><td>${c.cmc_rank ?? i + 1}</td>
    <td><span class="sym">${esc(c.symbol)}</span><span class="name">${esc(c.name)}</span></td>
    <td>${fmtUSD(q.price)}</td><td>${fmtPct(q.percent_change_24h)}</td>
    <td>${fmtPct(q.percent_change_7d)}</td><td>${fmtBig(q.volume_24h)}</td></tr>`;
}

async function loadMovers() {
  try {
    const { mode, data, warning } = await getJSON('/api/movers?limit=10');
    setMode(mode, warning);
    $('gainersTbl tbody').innerHTML = data.gainers.map(moverRow).join('');
    $('losersTbl tbody').innerHTML = data.losers.map(moverRow).join('');
  } catch (e) { console.error('movers', e); }
}

async function loadScreener() {
  try {
    const params = new URLSearchParams({
      limit: 100,
      minChange24h: $('fMinChange').value || 0,
      minVolume24h: $('fMinVolume').value || 0,
      minTurnover: $('fMinTurnover').value || 0,
      q: $('fSearch').value.trim(),
      sort: $('fSort').value || 'spike',
    });
    const { mode, data, warning, source } = await getJSON('/api/screener?' + params);
    setMode(mode, warning);
    state.screener = data;
    $('screenerTbl tbody').innerHTML = data.map((c) => {
      const q = c.quote.USD;
      const watched = state.watchlist.some((w) => w.symbol === c.symbol);
      return `<tr><td>${c.cmc_rank ?? '—'}</td>
        <td><span class="sym">${esc(c.symbol)}</span><span class="name">${esc(c.name)}</span></td>
        <td>${fmtUSD(q.price)}</td><td>${fmtPct(q.percent_change_1h)}</td>
        <td>${fmtPct(q.percent_change_24h)}</td><td>${fmtPct(q.percent_change_7d)}</td>
        <td>${fmtBig(q.volume_24h)}</td><td>${fmtPct(q.volume_change_24h)}</td>
        <td>${c.spike.turnover_pct.toFixed(2)}%</td>
        <td><strong>${c.spike.score.toFixed(1)}</strong></td>
        <td><span class="sig-${c.signal.direction}">${esc(c.signal.label)}</span> <span class="muted small">${c.signal.factors}/4</span></td>
        <td>${esc(c.flow.label)}</td>
        <td><strong>${(c.momentum ?? 50).toFixed(0)}</strong></td>
        <td><button class="btn small" data-watch="${esc(c.symbol)}" ${watched ? 'disabled' : ''}>${watched ? '✓ Watching' : '+ Watch'}</button></td></tr>`;
    }).join('') || '<tr><td colspan="14" class="muted">No coins match these filters.</td></tr>';
    const srcName = source === 'coinmarketcap' ? 'CoinMarketCap /v3/cryptocurrency/listings/latest' : source === 'coinmarketcap-keyless' ? 'CoinMarketCap keyless /v3/cryptocurrency/listings/latest' : 'sample data';
    $('screenerCount').textContent = `${data.length} coins match · sorted by ${$('fSort').value || 'spike'} (desc) · source: ${srcName}`;
  } catch (e) { console.error('screener', e); }
}

async function loadWhale() {
  try {
    const { mode, data, warning, source } = await getJSON('/api/whale?limit=10&minTurnover=2');
    setMode(mode, warning);
    $('whaleTbl tbody').innerHTML = data.map((c) => {
      const q = c.quote.USD;
      return `<tr><td><span class="sym">${esc(c.symbol)}</span><span class="name">${esc(c.name)}</span></td>
        <td>${fmtUSD(q.price)}</td><td>${fmtBig(q.volume_24h)}</td>
        <td>${c.spike.turnover_pct.toFixed(2)}%</td><td><strong>${(c.momentum ?? 50).toFixed(0)}</strong></td></tr>`;
    }).join('') || '<tr><td colspan="5" class="muted">No high-turnover coins right now.</td></tr>';
    $('whaleSrc').textContent = 'source: ' + (source === 'coinmarketcap' ? 'CoinMarketCap API' : source === 'coinmarketcap-keyless' ? 'CoinMarketCap keyless' : 'sample data');
  } catch (e) { console.error('whale', e); }
}

async function loadCompare() {
  const symbols = $('cmpSymbols').value.trim();
  if (!symbols) return;
  try {
    const { mode, data, warning, source } = await getJSON('/api/compare?symbols=' + encodeURIComponent(symbols));
    setMode(mode, warning);
    $('cmpTbl tbody').innerHTML = data.map((c) => {
      const q = c.quote.USD;
      return `<tr><td><span class="sym">${esc(c.symbol)}</span><span class="name">${esc(c.name)}</span></td>
        <td>${fmtUSD(q.price)}</td><td>${fmtPct(q.percent_change_24h)}</td><td>${fmtPct(q.percent_change_7d)}</td>
        <td>${fmtBig(q.volume_24h)}</td><td>${c.spike.turnover_pct.toFixed(2)}%</td>
        <td><strong>${(c.momentum ?? 50).toFixed(0)}</strong></td></tr>`;
    }).join('') || '<tr><td colspan="7" class="muted">No data for those symbols.</td></tr>';
    $('cmpSrc').textContent = 'source: ' + (source === 'coinmarketcap' ? 'CoinMarketCap API' : source === 'coinmarketcap-keyless' ? 'CoinMarketCap keyless' : 'sample data');
  } catch (e) { console.error('compare', e); }
}

async function loadUsage() {
  try {
    const { calls } = await getJSON('/api/usage');
    const rows = (calls || []).slice(0, 10);
    $('usageTbl tbody').innerHTML = rows.length ? rows.map((c) =>
      `<tr><td>${fmtTime(c.time)}</td><td><code>${esc(c.endpoint)}</code></td><td>${esc(c.mode)}</td>
       <td>${c.httpStatus ?? '—'}</td><td>${c.creditCount ?? '—'}</td><td>${c.ms ?? '—'}</td></tr>`
    ).join('') : '<tr><td colspan="6" class="muted">No calls yet.</td></tr>';
  } catch (e) { console.error('usage', e); }
}

async function loadNewListings() {
  try {
    const { mode, data, warning } = await getJSON('/api/new-listings');
    setMode(mode, warning);
    const rows = (data.data || data).slice(0, 10);
    $('newTbl tbody').innerHTML = rows.map((c) => {
      const q = c.quote.USD;
      const added = c.date_added ? new Date(c.date_added).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
      return `<tr><td><span class="sym">${esc(c.symbol)}</span><span class="name">${esc(c.name)}</span></td>
        <td>${fmtUSD(q.price)}</td><td>${fmtPct(q.percent_change_24h)}</td><td>${added}</td></tr>`;
    }).join('');
  } catch (e) { console.error('new-listings', e); }
}

async function loadTrending() {
  try {
    const { mode, data, warning } = await getJSON('/api/trending?limit=10');
    setMode(mode, warning);
    $('trendingTbl tbody').innerHTML = data.trending.map(moverRow).join('');
    $('visitedTbl tbody').innerHTML = data.mostVisited.map(moverRow).join('');
  } catch (e) { console.error('trending', e); }
}

async function loadWhaleFlows() {
  try {
    const { data } = await getJSON('/api/whale-flows');
    const total = data.totalInflows24h;
    $('whaleBias').innerHTML = `Aggregate net CEX flow 24h: <strong>${total >= 0 ? '+' : ''}${fmtBig(total)}</strong> — bias: <strong>${data.bias} (${data.biasStrength})</strong> · ${data.bias === 'ACCUMULATION' ? 'whales pulling coins off exchanges' : data.bias === 'DISTRIBUTION' ? 'whales depositing to exchanges (sell pressure)' : 'no clear lean'}`;
    $('whaleFlowsTbl tbody').innerHTML = data.exchanges.map((c) => `<tr>
      <td><strong>${esc(c.name)}</strong></td>
      <td>${c.inflows_24h >= 0 ? '+' : ''}${fmtBig(c.inflows_24h)}</td>
      <td>${fmtBig(c.currentTvl)}</td>
      <td>${c.interpretation === 'accumulation' ? '🟢 accumulation' : '🔴 sell-pressure'}</td></tr>`).join('');
  } catch (e) { console.error('whale-flows', e); }
}

async function loadSmartMoney() {
  try {
    const { data } = await getJSON('/api/smart-money');
    $('smCount').textContent = `${data.activeCount} active signal${data.activeCount === 1 ? '' : 's'} of ${data.signals.length} shown · updated ${new Date(data.asOf).toLocaleTimeString()}`;
    $('smTbl tbody').innerHTML = data.signals.map((s) => `<tr>
      <td><span class="sym">${esc(s.token)}</span><span class="name">${esc(s.chain)}</span></td>
      <td>${s.direction === 'buy' ? '🟢 BUY' : '🔴 SELL'}</td>
      <td><strong>${s.smartMoneyCount}</strong></td>
      <td>${fmtUSD(s.triggerPrice)}</td><td>${fmtUSD(s.currentPrice)}</td>
      <td>${s.maxGainPct != null ? '+' + s.maxGainPct.toFixed(1) + '%' : '—'}</td>
      <td>${s.exitRate != null ? s.exitRate + '%' : '—'}</td>
      <td>${s.status === 'active' ? '● active' : s.status}</td></tr>`).join('');
  } catch (e) { console.error('smart-money', e); }
}

async function loadKeyInfo() {
  try {
    const { mode, data } = await getJSON('/api/key-info');
    const plan = data.data?.plan || data.plan;
    const usage = data.data?.usage || data.usage;
    $('keyInfo').textContent = mode === 'live'
      ? `Plan: ${plan?.name || '?'} · monthly credit limit: ${(plan?.credit_limit_monthly ?? 0).toLocaleString()} · credits used this month: ${(usage?.current_month?.credits_used ?? 0).toLocaleString()} · credits left: ${(usage?.current_month?.credits_left ?? 0).toLocaleString()}`
      : 'Plan / credit usage: not available in demo mode (no key configured).';
  } catch (e) { console.error('key-info', e); }
}

// ---------------------------------------------------------------- watchlist
function saveWatchlist() { localStorage.setItem('cmc-watchlist', JSON.stringify(state.watchlist)); }
function saveAlerts() { localStorage.setItem('cmc-alerts', JSON.stringify(state.alerts.slice(-50))); }

function renderAlertLog() {
  const log = $('alertLog');
  if (!state.alerts.length) {
    log.innerHTML = '<li class="muted">No alerts yet. Alerts fire when a watched coin moves ≥ your threshold in 1 hour.</li>';
    return;
  }
  log.innerHTML = [...state.alerts].reverse().map((a) =>
    `<li class="${a.hot ? 'hot' : ''}">${esc(a.time)} — <strong>${esc(a.symbol)}</strong> moved <strong>${a.change >= 0 ? '+' : ''}${a.change.toFixed(2)}%</strong> in 1h (threshold ±${a.threshold}%) · price ${fmtUSD(a.price)}</li>`
  ).join('');
}

async function loadWatchlist() {
  const tbody = $('watchTbl tbody');
  if (!state.watchlist.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="muted">Watchlist empty — add a symbol above, or use “+ Watch” in the screener.</td></tr>';
    return;
  }
  try {
    const symbols = state.watchlist.map((w) => w.symbol).join(',');
    const { mode, data, warning } = await getJSON('/api/quotes?symbols=' + encodeURIComponent(symbols));
    setMode(mode, warning);
    const bySymbol = Object.fromEntries(data.map((c) => [c.symbol, c]));
    tbody.innerHTML = state.watchlist.map((w) => {
      const c = bySymbol[w.symbol];
      if (!c) return `<tr><td><span class="sym">${esc(w.symbol)}</span></td><td colspan="4" class="muted">not found</td><td><button class="btn small" data-unwatch="${esc(w.symbol)}">✕</button></td></tr>`;
      const q = c.quote.USD;
      const ch1h = q.percent_change_1h ?? 0;
      const triggered = Math.abs(ch1h) >= w.threshold;
      // Fire an alert at most once per coin per hour.
      const hourKey = `${w.symbol}:${new Date().toISOString().slice(0, 13)}`;
      if (triggered && !state.alertedKeys.has(hourKey)) {
        state.alertedKeys.add(hourKey);
        state.alerts.push({ time: new Date().toLocaleString(), symbol: w.symbol, change: ch1h, threshold: w.threshold, price: q.price, hot: true });
        saveAlerts();
        renderAlertLog();
      }
      return `<tr class="${triggered ? 'flash' : ''}"><td><span class="sym">${esc(c.symbol)}</span><span class="name">${esc(c.name)}</span></td>
        <td>${fmtUSD(q.price)}</td><td>${fmtPct(ch1h)}</td><td>${fmtPct(q.percent_change_24h)}</td>
        <td>±${w.threshold}%</td>
        <td><button class="btn small" data-unwatch="${esc(w.symbol)}">✕</button></td></tr>`;
    }).join('');
  } catch (e) { console.error('watchlist', e); }
}

function addToWatchlist(symbol, threshold) {
  symbol = (symbol || '').trim().toUpperCase();
  if (!symbol) return;
  if (state.watchlist.some((w) => w.symbol === symbol)) return;
  state.watchlist.push({ symbol, threshold: threshold || 2 });
  saveWatchlist();
  loadWatchlist();
  loadScreener();
}

// ---------------------------------------------------------------- CSV export
function exportCSV() {
  if (!state.screener.length) return;
  const header = 'rank,symbol,name,price_usd,market_cap_usd,volume_24h_usd,volume_change_24h_pct,turnover_pct,spike_score,momentum_score,signal_label,signal_direction,signal_factors,signal_status,flow_level,change_1h_pct,change_24h_pct,change_7d_pct';
  const lines = state.screener.map((c) => {
    const q = c.quote.USD;
    return [c.cmc_rank, c.symbol, `"${c.name.replace(/"/g, '""')}"`, q.price, q.market_cap, q.volume_24h, q.volume_change_24h, c.spike.turnover_pct, c.spike.score, c.momentum ?? '', c.signal.label, c.signal.direction, c.signal.factors, c.signal.status, c.flow.level, q.percent_change_1h, q.percent_change_24h, q.percent_change_7d].join(',');
  });
  const blob = new Blob([header + '\n' + lines.join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'cmc-momentum-whale-radar.csv';
  a.click();
  URL.revokeObjectURL(a.href);
}

// ---------------------------------------------------------------- refresh loop
async function refreshAll() {
  await Promise.all([loadOverview(), loadMovers(), loadTrending(), loadWhaleFlows(), loadSmartMoney(), loadScreener(), loadWhale(), loadNewListings(), loadWatchlist(), loadUsage()]);
  $('lastUpdated').textContent = 'Updated ' + new Date().toLocaleTimeString();
  state.countdown = REFRESH_SECONDS;
  $('countdown').textContent = state.countdown;
}

setInterval(() => {
  if (state.paused) return;
  state.countdown -= 1;
  if (state.countdown <= 0) refreshAll();
  else $('countdown').textContent = state.countdown;
}, 1000);

// ---------------------------------------------------------------- events
$('refreshBtn').addEventListener('click', refreshAll);
$('pauseBtn').addEventListener('click', () => {
  state.paused = !state.paused;
  $('pauseBtn').textContent = state.paused ? '▶ Resume' : '⏸ Pause';
});
$('applyFilters').addEventListener('click', loadScreener);
$('fSearch').addEventListener('keydown', (e) => { if (e.key === 'Enter') loadScreener(); });
$('exportBtn').addEventListener('click', exportCSV);
$('cmpBtn').addEventListener('click', loadCompare);
$('cmpSymbols').addEventListener('keydown', (e) => { if (e.key === 'Enter') loadCompare(); });
$('wlAdd').addEventListener('click', () => addToWatchlist($('wlSymbol').value, parseFloat($('wlThreshold').value) || 2));
$('wlSymbol').addEventListener('keydown', (e) => { if (e.key === 'Enter') addToWatchlist($('wlSymbol').value, parseFloat($('wlThreshold').value) || 2); });
$('clearAlerts').addEventListener('click', () => { state.alerts = []; saveAlerts(); renderAlertLog(); });
document.addEventListener('click', (e) => {
  const w = e.target.closest('[data-watch]');
  if (w) addToWatchlist(w.dataset.watch, 2);
  const u = e.target.closest('[data-unwatch]');
  if (u) {
    state.watchlist = state.watchlist.filter((x) => x.symbol !== u.dataset.unwatch);
    saveWatchlist(); loadWatchlist(); loadScreener();
  }
});

// ---------------------------------------------------------------- boot
renderAlertLog();
loadStatus();
loadKeyInfo();
refreshAll();
