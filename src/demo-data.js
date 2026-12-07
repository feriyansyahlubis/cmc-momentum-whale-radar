/**
 * demo-data.js — SAMPLE data used ONLY when no CMC_API_KEY is configured.
 *
 * ⚠️  DEMO MODE: every value below is illustrative sample data, NOT real
 * market data. It mirrors the exact shape of real CoinMarketCap responses
 * (same fields, same nesting) so the UI, screener math and CSV export can
 * be reviewed end-to-end without an API key. The dashboard always shows a
 * prominent "DEMO MODE — sample data" badge when this data is in use, and
 * /api/status reports { "mode": "demo" }.
 *
 * With a real key set (CMC_API_KEY env var) this file is never used.
 */

function quote(price, vol24h, ch1h, ch24h, ch7d, mcap, dominance = 0) {
  return {
    USD: {
      price,
      volume_24h: vol24h,
      volume_change_24h: +(ch24h * 0.6).toFixed(2),
      percent_change_1h: ch1h,
      percent_change_24h: ch24h,
      percent_change_7d: ch7d,
      percent_change_30d: +(ch7d * 1.8).toFixed(2),
      market_cap: mcap,
      market_cap_dominance: dominance,
      fully_diluted_market_cap: mcap * 1.15,
      last_updated: '2026-12-07T02:00:00.000Z',
    },
  };
}

function coin(id, name, symbol, rank, price, vol24h, ch1h, ch24h, ch7d, mcap, dominance = 0) {
  return {
    id,
    name,
    symbol,
    slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    cmc_rank: rank,
    num_market_pairs: 100 + rank * 7,
    circulating_supply: Math.round(mcap / price),
    total_supply: Math.round((mcap / price) * 1.1),
    max_supply: null,
    infinite_supply: true,
    last_updated: '2026-12-07T02:00:00.000Z',
    date_added: '2013-04-28T00:00:00.000Z',
    tags: ['sample'],
    quote: quote(price, vol24h, ch1h, ch24h, ch7d, mcap, dominance),
  };
}

// Sample snapshot of the top market (illustrative values, Dec 2026 style).
const LISTINGS = [
  coin(1, 'Bitcoin', 'BTC', 1, 87432.1, 48200000000, 0.42, 1.85, 6.4, 1748000000000, 58.2),
  coin(1027, 'Ethereum', 'ETH', 2, 3120.55, 21400000000, 0.31, 2.4, 8.1, 376000000000, 12.5),
  coin(825, 'Tether USDt', 'USDT', 3, 1.0, 68100000000, 0.0, 0.01, -0.02, 178000000000, 5.9),
  coin(1839, 'BNB', 'BNB', 4, 902.4, 1980000000, -0.2, 0.9, 3.2, 125000000000, 4.2),
  coin(5426, 'Solana', 'SOL', 5, 142.8, 4200000000, 0.85, 4.6, 11.3, 78000000000, 2.6),
  coin(52, 'XRP', 'XRP', 6, 2.14, 3100000000, 0.5, 3.1, 7.8, 129000000000, 4.3),
  coin(3408, 'USDC', 'USDC', 7, 1.0, 9200000000, 0.0, 0.0, 0.01, 76000000000, 2.5),
  coin(5805, 'Zcash', 'ZEC', 8, 388.2, 1480000000, 2.1, 9.4, 22.6, 6400000000, 0.21),
  coin(74, 'Dogecoin', 'DOGE', 9, 0.1682, 1900000000, 1.2, 5.8, 9.4, 25200000000, 0.84),
  coin(1958, 'TRON', 'TRX', 10, 0.271, 980000000, -0.1, 0.7, 2.1, 23400000000, 0.78),
  coin(2010, 'Cardano', 'ADA', 11, 0.482, 720000000, 0.4, 2.2, 5.5, 17200000000, 0.57),
  coin(4030, 'Stellar', 'XLM', 12, 0.301, 410000000, 0.9, 6.9, 14.2, 9400000000, 0.31),
  coin(7083, 'Uniswap', 'UNI', 13, 8.94, 260000000, 1.4, 7.7, 12.9, 5600000000, 0.19),
  coin(1975, 'Chainlink', 'LINK', 14, 14.82, 620000000, 0.7, 3.9, 8.8, 9800000000, 0.33),
  coin(6535, 'Near Protocol', 'NEAR', 15, 2.31, 180000000, 1.1, 8.4, 16.1, 2900000000, 0.1),
  coin(3957, 'Sui', 'SUI', 16, 1.86, 540000000, 1.9, 11.2, 19.7, 6500000000, 0.22),
  coin(3635, 'Cronos', 'CRO', 17, 0.142, 95000000, 0.3, 4.4, 6.6, 4700000000, 0.16),
  coin(7278, 'Aave', 'AAVE', 18, 268.5, 310000000, 2.4, 12.8, 24.3, 4100000000, 0.14),
  coin(24478, 'Pudgy Penguins', 'PENGU', 19, 0.0214, 420000000, 3.1, 18.6, 31.5, 1300000000, 0.04),
  coin(29210, 'Aster', 'ASTER', 20, 0.94, 880000000, 4.2, 24.1, 41.2, 1500000000, 0.05),
  coin(30171, 'Pump.fun', 'PUMP', 21, 0.00412, 390000000, -1.2, -6.4, -12.8, 1400000000, 0.05),
  coin(31572, 'MYX Finance', 'MYX', 22, 8.12, 210000000, 5.6, 31.4, 58.9, 900000000, 0.03),
  coin(28782, 'Zora', 'ZORA', 23, 0.062, 150000000, 2.8, 15.9, 27.4, 620000000, 0.02),
  coin(11419, 'Toncoin', 'TON', 24, 1.94, 120000000, -0.4, -2.1, -4.6, 4900000000, 0.16),
  coin(3794, 'Cosmos', 'ATOM', 25, 4.12, 98000000, 0.2, 1.4, 3.9, 1900000000, 0.06),
  coin(6636, 'Polkadot', 'DOT', 26, 2.68, 140000000, -0.6, -3.2, -7.1, 4100000000, 0.14),
  coin(4172, 'Lido DAO', 'LDO', 27, 1.08, 76000000, 0.9, 5.1, 9.9, 980000000, 0.03),
  coin(25028, 'Virtuals Protocol', 'VIRTUAL', 28, 1.42, 190000000, 3.4, 19.8, 36.2, 930000000, 0.03),
  coin(29263, 'MemeCore', 'M', 29, 1.08, 260000000, 6.1, 28.7, 52.4, 1100000000, 0.04),
  coin(31165, 'Linea', 'LINEA', 30, 0.0188, 88000000, -2.2, -9.8, -18.4, 540000000, 0.02),
];

const byChange24h = [...LISTINGS].sort(
  (a, b) => b.quote.USD.percent_change_24h - a.quote.USD.percent_change_24h
);

const MOVERS = {
  status: {
    timestamp: '2026-12-07T02:00:00.000Z',
    error_code: 0,
    error_message: null,
    elapsed: 3,
    credit_count: 1,
    notice: 'DEMO MODE — sample data',
  },
  data: byChange24h.slice(0, 10), // gainers (desc); losers = tail reversed, computed server-side
};

const NEW_LISTINGS = {
  status: { timestamp: '2026-12-07T02:00:00.000Z', error_code: 0, error_message: null, elapsed: 2, credit_count: 1, notice: 'DEMO MODE — sample data' },
  data: [
    coin(33101, 'Aurora Dawn', 'AURD', 312, 0.84, 12400000, 8.4, 42.6, 0, 21000000),
    coin(33102, 'Kite AI', 'KITE', 428, 0.112, 9800000, 3.1, 18.9, 0, 34000000),
    coin(33103, 'Noodle Chain', 'NOODLE', 512, 0.0044, 6100000, -2.4, -11.2, 0, 8800000),
    coin(33104, 'VoltFi', 'VOLT', 587, 0.62, 15300000, 5.2, 27.4, 0, 15200000),
    coin(33105, 'Palm Protocol', 'PALM', 640, 0.091, 4200000, 1.1, 9.6, 0, 6100000),
    coin(33106, 'HexaBet', 'HEXA', 701, 0.23, 7800000, -4.1, -19.8, 0, 9200000),
  ].map((c) => ({ ...c, date_added: '2026-12-06T10:00:00.000Z' })),
};

const GLOBAL_METRICS = {
  status: { timestamp: '2026-12-07T02:00:00.000Z', error_code: 0, error_message: null, elapsed: 2, credit_count: 1, notice: 'DEMO MODE — sample data' },
  data: {
    active_cryptocurrencies: 10412,
    total_cryptocurrencies: 16880,
    active_market_pairs: 64210,
    active_exchanges: 782,
    total_exchanges: 812,
    eth_dominance: 12.5,
    btc_dominance: 58.2,
    eth_dominance_yesterday: 12.4,
    btc_dominance_yesterday: 58.0,
    btc_dominance_24h_percentage_change: 0.34,
    eth_dominance_24h_percentage_change: 0.81,
    defi_volume_24h: 8200000000,
    defi_volume_24h_reported: 8200000000,
    defi_market_cap: 112000000000,
    defi_24h_percentage_change: 3.4,
    stablecoin_volume_24h: 98400000000,
    stablecoin_volume_24h_reported: 98400000000,
    stablecoin_market_cap: 312000000000,
    stablecoin_24h_percentage_change: 0.2,
    derivatives_volume_24h: 214000000000,
    derivatives_volume_24h_reported: 214000000000,
    derivatives_24h_percentage_change: 5.1,
    total_market_cap: { USD: 3005000000000 },
    total_volume_24h: { USD: 142000000000 },
    total_volume_24h_reported: { USD: 142000000000 },
    altcoin_volume_24h: 93800000000,
    altcoin_volume_24h_reported: 93800000000,
    altcoin_market_cap: 1257000000000,
    altcoin_24h_percentage_change: 2.9,
    total_market_cap_yesterday: 2950000000000,
    total_volume_24h_yesterday: 131000000000,
    total_market_cap_yesterday_percentage_change: 1.86,
    total_volume_24h_yesterday_percentage_change: 8.4,
    last_updated: '2026-12-07T02:00:00.000Z',
    quote: {
      USD: {
        total_market_cap: 3005000000000,
        total_volume_24h: 142000000000,
        total_volume_24h_reported: 142000000000,
        altcoin_volume_24h: 93800000000,
        altcoin_volume_24h_reported: 93800000000,
        altcoin_market_cap: 1257000000000,
        altcoin_24h_percentage_change: 2.9,
        total_market_cap_yesterday_percentage_change: 1.86,
        total_volume_24h_yesterday_percentage_change: 8.4,
        last_updated: '2026-12-07T02:00:00.000Z',
      },
    },
  },
};

const FEAR_GREED = {
  status: { timestamp: '2026-12-07T02:00:00.000Z', error_code: 0, error_message: null, elapsed: 2, credit_count: 1, notice: 'DEMO MODE — sample data' },
  data: {
    value: 62,
    value_classification: 'Greed',
    timestamp: '2026-12-07T02:00:00.000Z',
    update_time: '2026-12-07T02:00:00.000Z',
  },
};

const ALTCOIN_SEASON = {
  status: { timestamp: '2026-12-07T02:00:00.000Z', error_code: 0, error_message: null, elapsed: 2, credit_count: 1, notice: 'DEMO MODE — sample data' },
  data: { index: 58, timestamp: '2026-12-07T02:00:00.000Z' },
};

const KEY_INFO = {
  status: { timestamp: '2026-12-07T02:00:00.000Z', error_code: 0, error_message: null, elapsed: 2, credit_count: 0, notice: 'DEMO MODE — no key configured' },
  data: {
    plan: {
      name: 'DEMO (no key)',
      credit_limit_monthly: 0,
      credit_limit_monthly_reset: 'N/A',
      rate_limit: 0,
    },
    usage: {
      current_minute: { requests_made: 0, requests_left: 0 },
      current_day: { credits_used: 0 },
      current_month: { credits_used: 0, credits_left: 0 },
    },
  },
};

// Trending / most-visited samples: reuse LISTINGS rows (same CMC coin shape).
const bySymbol = Object.fromEntries(LISTINGS.map((c) => [c.symbol, c]));
const TRENDING = {
  status: { timestamp: '2026-12-07T02:00:00.000Z', error_code: 0, error_message: null, elapsed: 2, credit_count: 1, notice: 'DEMO MODE — sample data' },
  data: ['ASTER', 'MYX', 'M', 'VIRTUAL', 'ZORA', 'PENGU', 'SUI', 'ZEC', 'AAVE', 'NEAR'].map((s) => bySymbol[s]).filter(Boolean),
};
const MOST_VISITED = {
  status: TRENDING.status,
  data: ['BTC', 'ETH', 'SOL', 'XRP', 'ZEC', 'DOGE', 'BNB', 'ASTER', 'SUI', 'LINK'].map((s) => bySymbol[s]).filter(Boolean),
};

// Whale-flows sample: mirrors src/whale.js output shape (DeFiLlama /cexs).
// Binance figure below is the real value observed 7 Dec 2026 (~-$14.47B);
// the rest are illustrative samples.
const WHALE_FLOWS = {
  asOf: '2026-12-07T02:00:00.000Z',
  totalInflows24h: -14750000000,
  bias: 'ACCUMULATION',
  biasStrength: 'strong',
  exchanges: [
    { name: 'Binance', inflows_24h: -14471095294, currentTvl: 81464553092, spotVolume: 9035870921, interpretation: 'accumulation' },
    { name: 'Coinbase', inflows_24h: 412000000, currentTvl: 32100000000, spotVolume: 2100000000, interpretation: 'sell-pressure' },
    { name: 'OKX', inflows_24h: -380000000, currentTvl: 19800000000, spotVolume: 1700000000, interpretation: 'accumulation' },
    { name: 'Bybit', inflows_24h: 210000000, currentTvl: 12400000000, spotVolume: 1500000000, interpretation: 'sell-pressure' },
    { name: 'Kraken', inflows_24h: -95000000, currentTvl: 9800000000, spotVolume: 640000000, interpretation: 'accumulation' },
    { name: 'Bitfinex', inflows_24h: 61000000, currentTvl: 5100000000, spotVolume: 320000000, interpretation: 'sell-pressure' },
    { name: 'Upbit', inflows_24h: -48000000, currentTvl: 4300000000, spotVolume: 510000000, interpretation: 'accumulation' },
    { name: 'HTX', inflows_24h: 35000000, currentTvl: 3900000000, spotVolume: 410000000, interpretation: 'sell-pressure' },
  ],
  note: 'DEMO MODE — sample data. Net CEX flow (DeFiLlama, 24h). Positive = net deposits into exchanges (sell pressure); negative = net withdrawals (accumulation bias). Whale flow is confirmation only — not a standalone signal.',
};

// Smart-money sample: mirrors src/smart-money.js normalize() output.
const SMART_MONEY = {
  asOf: '2026-12-07T02:00:00.000Z',
  activeCount: 1,
  signals: [
    { token: 'ASTER', chain: 'BSC', chainId: '56', contractAddress: '0x0000000000000000000000000000000000000000', direction: 'buy', smartMoneyCount: 12, signalCount: 5, triggerPrice: 0.82, currentPrice: 0.94, maxGainPct: 14.6, exitRate: 22, status: 'active', triggerTime: '2026-12-07T00:30:00.000Z', isAlpha: false },
    { token: 'MYX', chain: 'BSC', chainId: '56', contractAddress: '0x0000000000000000000000000000000000000000', direction: 'buy', smartMoneyCount: 9, signalCount: 3, triggerPrice: 7.40, currentPrice: 8.12, maxGainPct: 9.7, exitRate: 61, status: 'timeout', triggerTime: '2026-12-06T22:10:00.000Z', isAlpha: false },
    { token: 'PUMP', chain: 'Solana', chainId: 'CT_501', contractAddress: '0x0000000000000000000000000000000000000000', direction: 'sell', smartMoneyCount: 7, signalCount: 2, triggerPrice: 0.0044, currentPrice: 0.00412, maxGainPct: 6.4, exitRate: 45, status: 'active', triggerTime: '2026-12-07T01:05:00.000Z', isAlpha: false },
  ],
};

module.exports = {
  LISTINGS,
  MOVERS,
  NEW_LISTINGS,
  GLOBAL_METRICS,
  FEAR_GREED,
  ALTCOIN_SEASON,
  KEY_INFO,
  TRENDING,
  MOST_VISITED,
  WHALE_FLOWS,
  SMART_MONEY,
};
