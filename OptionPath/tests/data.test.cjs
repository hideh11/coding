const test = require('node:test');
const assert = require('node:assert/strict');
const data = require('../web/data.js');
const now = Date.parse('2026-12-21T06:00:00Z');
const cfg = { symbol: 'AAPL', strike: 300, expiry: '2027-01-15', type: 'call', now };
// Synthetic test quotes only. No downloaded market snapshots are distributed.

test('Completed EOD dates exclude a future New York session and handle DST', () => {
  assert.equal(data.completedSessionDate(now), '2026-12-20');
  assert.equal(data.completedSessionDate(Date.parse('2026-06-15T20:30:00Z')), '2026-06-14');
  assert.equal(data.completedSessionDate(Date.parse('2026-06-15T21:01:00Z')), '2026-06-15');
  assert.equal(data.selectSnapshot({ AAPL: ['2026-12-18', '2026-12-21'] }, 'AAPL', now), '2026-12-18');
  assert.throws(() => data.selectSnapshot({ AAPL: ['2026-12-21'] }, 'AAPL', now, '2026-12-21'), /완료되지/);
});

test('Archive parser chooses exact contract and never substitutes model-smoothed prices or missing IV', () => {
  const rows = [{ ticker: 'AAPL', date: '2026-12-18', expiration: '2027-01-15', strike: 300, type: 'call', bid: 30, ask: 32, implied_volatility: null, last: 29, theoretical_mark: 200, smoothed_mark: 150 }];
  const result = data.parseArchiveOptions(rows, cfg, '2026-12-18');
  assert.equal(result.premium, 31);
  assert.equal(result.volatility, null);
  assert.throws(() => data.parseArchiveOptions(rows, { ...cfg, strike: 305 }, '2026-12-18'), /데이터가 없습니다/);
});

test('Missing/crossed bid ask is never silently converted into a fabricated midpoint', () => {
  const rows = [{ ticker: 'AAPL', date: '2026-12-18', expiration: '2027-01-15', strike: 300, type: 'call', bid: 10, ask: 5, last: null, implied_volatility: 0.3 }];
  assert.equal(data.parseArchiveOptions(rows, cfg, '2026-12-18').premium, null);
  assert.throws(() => data.parseArchiveSpot([], '2026-12-18'), /확인할 수 없습니다/);
  assert.throws(() => data.parseArchiveSpot([{ close: 310 }], '2026-12-18', now), /기준 날짜/);
  assert.throws(() => data.parseArchiveSpot([{ close: 310, timestamp: '2027-01-01 12:00 AM' }], '2026-12-18', now), /기준 날짜/);
  assert.equal(data.parseArchiveSpot([{ close: 310, timestamp: '2026-12-19 12:00 AM' }], '2026-12-18', now).spot, 310);
  assert.throws(() => data.parseArchiveSpot([{ close: 310, timestamp: '2026-12-22 12:00 AM' }], '2026-12-21', now), /완료되지/);
});

test('MarketData keeps actual quote time, underlying, IV units, expiry epoch and contract identity', () => {
  const payload = { s: 'ok', optionSymbol: ['AAPL270115C00300000'], underlying: ['AAPL'], side: ['call'], strike: [300], updated: [1797541200], bid: [10], ask: [12], underlyingPrice: [310], iv: [0.2], expiration: [1800046800] };
  const result = data.parseMarketOption(payload, cfg);
  assert.equal(result.volatility, 0.2);
  assert.equal(result.premium, 11);
  assert.equal(result.observedUnderlying, 310);
  assert.equal(result.ivAsOf, '2026-12-17T21:00:00.000Z');
  assert.throws(() => data.parseMarketOption({ ...payload, updated: [9999999999] }, cfg), /미래/);
  assert.throws(() => data.parseMarketOption(payload, { ...cfg, strike: 310 }), /일치하지/);
  assert.throws(() => data.parseMarketOption({ ...payload, expiration: [1800133200] }, cfg), /만기/);
  assert.throws(() => data.parseMarketOption({ ...payload, underlying: ['SPY'] }, cfg), /기초자산/);
});

test('Date validation rejects normalization surprises and OCC uses thousandth strike units', () => {
  assert.throws(() => data.validateDate('2027-02-29'), /존재하지/);
  assert.equal(data.optionSymbol('AAPL', '2027-01-15', 'put', 302.5), 'AAPL270115P00302500');
  assert.throws(() => data.optionSymbol('AAPL', '2027-01-15', 'put', 302.5555), /소수/);
});

test('Archive selects a completed snapshot and adjusted stock data never become an automatic actual price', async () => {
  const urls = [];
  const result = await data.load({ ...cfg, provider: 'archive', transport: async url => {
    urls.push(url);
    if (url.includes('list=date')) return { AAPL: ['2026-12-18', '2026-12-21'] };
    if (url.includes('stock-data')) throw new Error('404');
    return [{ ticker: 'AAPL', date: '2026-12-18', expiration: '2027-01-15', strike: 300, type: 'call', bid: 30, ask: 32, implied_volatility: 0.3 }];
  } });
  assert.equal(result.spot, null);
  assert.equal(result.snapshotDate, '2026-12-18');
  assert(urls.some(url => url.includes('date=2026-12-18')));
  assert.equal(result.volatility, 0.3);
  assert(!urls.some(url => url.includes('stock-data')));
});

test('A failed or invalid option quote preserves a successful observed stock quote', async () => {
  for (const missing of [true, false]) {
    const result = await data.load({ ...cfg, provider: 'marketdata', transport: async url => {
      if (url.includes('options')) {
        if (missing) throw new Error('HTTP 404');
        return { s: 'ok', optionSymbol: ['WRONG'], iv: [0.2] };
      }
      return { s: 'ok', symbol: ['AAPL'], last: [312], updated: [1797627663] };
    } });
    assert.equal(result.spot, 312);
    assert.equal(result.volatility, null);
    assert.equal(result.ivAsOf, null);
    assert(result.messages.some(m => m.includes('옵션 조회 실패')));
  }
});

test('MarketData no-key support is explicitly AAPL only and source times stay separate', async () => {
  await assert.rejects(data.load({ ...cfg, symbol: 'SPY', provider: 'marketdata' }), /AAPL만/);
  const result = await data.load({ ...cfg, provider: 'marketdata', transport: async url => url.includes('options') ?
    { s: 'ok', optionSymbol: ['AAPL270115C00300000'], underlying: ['AAPL'], side: ['call'], strike: [300], updated: [1797541200], bid: [10], ask: [12], underlyingPrice: [310], iv: [0.3], expiration: [1800046800] } :
    { s: 'ok', symbol: ['AAPL'], last: [312], updated: [1797627663] } });
  assert.equal(result.spot, 312);
  assert.notEqual(result.spotAsOf, result.ivAsOf);
  assert(result.messages.some(m => m.includes('기준 시각이 다릅니다')));
});

test('Treasury transport accepts only the exact documented XML request and never sends a token', async () => {
  const originalFetch = global.fetch;
  let sent;
  global.fetch = async (url, options) => {
    sent = { url, options };
    return { ok: true, text: async () => '<feed />' };
  };
  const url = 'https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve&field_tdr_date_value=2026';
  try {
    assert.deepEqual(await data.request(url, 'SYNTHETIC_TEST_TOKEN'), { text: '<feed />' });
    assert.equal(sent.options.headers.Authorization, undefined);
    assert.equal(sent.options.credentials, 'omit');
    for (const invalid of [url + '&extra=1', url + '&data=daily_treasury_yield_curve', url.replace('2026', 'all'), url.replace('/pages/xml', '/pages/other'), url.replace('home.treasury.gov', 'home.treasury.gov.example.com'), url.replace('https:', 'http:')]) {
      await assert.rejects(data.request(invalid), /허용되지/);
    }
  } finally { global.fetch = originalFetch; }
});
