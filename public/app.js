/**
 * app.js — dashboard logic for CMC Momentum & Whale Radar.
 * Talks ONLY to this server's /api/* proxy routes (never to CMC directly,
 * so the API key stays server-side). Auto-refreshes every 15 seconds.
 */

const REFRESH_SECONDS = 15;

const $ = (id) => document.getElementById(id);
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
  n == null ? '—' : '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: n < 1 ? 4 : digits });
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
  state.mode = mode;
  const badge = $('modeBadge');
  badge.textContent = mode === 'live' ? '● LIVE MODE' : 'DEMO MODE';
  badge.className = 'badge ' + mode;
  $('demoBanner').hidden = mode !== 'demo';
  $('liveBanner').hidden = mode !== 'live';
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
    const { mode, data, warning } = await getJSON('/api/overview');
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
    const altIdx = alt.index ?? alt.value ?? 0;
    $('altValue').textContent = `${altIdx} — ${altIdx >= 75 ? 'Altcoin Season' : altIdx < 25 ? 'Bitcoin Season' : 'Neutral'}`;
    $('altBar').style.width = `${altIdx}%`;
    $('altMarker').style.left = `calc(${altIdx}% - 1px)`;
    $('altLabel').textContent = '≥75 Altcoin Season · <25 Bitcoin Season';
    $('overviewSrc').textContent = mode === 'live' ? '(CoinMarketCap API)' : '(sample data)';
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
    });
    const { mode, data, warning } = await getJSON('/api/screener?' + params);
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
        <td><button class="btn small" data-watch="${esc(c.symbol)}" ${watched ? 'disabled' : ''}>${watched ? '✓ Watching' : '+ Watch'}</button></td></tr>`;
    }).join('') || '<tr><td colspan="11" class="muted">No coins match these filters.</td></tr>';
    $('screenerCount').textContent = `${data.length} coins match · sorted by spike score (desc) · source: ${mode === 'live' ? 'CoinMarketCap /v3/cryptocurrency/listings/latest' : 'sample data'}`;
  } catch (e) { console.error('screener', e); }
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
  const header = 'rank,symbol,name,price_usd,market_cap_usd,volume_24h_usd,volume_change_24h_pct,turnover_pct,spike_score,change_1h_pct,change_24h_pct,change_7d_pct';
  const lines = state.screener.map((c) => {
    const q = c.quote.USD;
    return [c.cmc_rank, c.symbol, `"${c.name.replace(/"/g, '""')}"`, q.price, q.market_cap, q.volume_24h, q.volume_change_24h, c.spike.turnover_pct, c.spike.score, q.percent_change_1h, q.percent_change_24h, q.percent_change_7d].join(',');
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
  await Promise.all([loadOverview(), loadMovers(), loadScreener(), loadNewListings(), loadWatchlist()]);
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
