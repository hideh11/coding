// Run with Node and the path to the assembled app.js. All feeds are synthetic.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const minute = 60000, day = 86400000, year = 365 * day;
const open = Date.parse('2026-12-29T14:30Z'); // 09:30 ET
const yesterday = open - day + 390 * minute;
const expiryMs = open + 390 * minute;
const stamp = i => open + i * minute;
const local = i => new Date(stamp(i) - 5 * 60 * minute).toISOString().slice(0,16);
let now = open;
Date.now = () => now;
globalThis.window = globalThis;
globalThis.location = new URL('https://onefolio.local/');
globalThis.addEventListener = globalThis.removeEventListener = () => {};
globalThis.localStorage = {getItem: () => null, setItem(){}, removeItem(){}};
globalThis.fetch = async () => assert.fail('Unexpected network request');
const source = readFileSync(process.argv[2], 'utf8').split('yv();var Sv=')[0];
new Function(source + 'yv();globalThis.api={front148,build150,indexCandles149,indexFutures148,visible141,series141,chartDay149,tradeBase149};})();')();
const {front148:front, build150:build, indexCandles149:bars, indexFutures148:specs} = api;

const rates = {meta:{dataGranularity:'1d'}, timestamp:[(open - 6 * day) / 1000],
               indicators:{quote:[{close:[4.31]}]}};
const rate = -Math.log(1 - .0431 * 91 / 360) * 365 / 91;
const fields = ['open','high','low','close'];
function feed(width, rows, meta={}) {
  const quote = Object.fromEntries(fields.map(key => [key, rows.map(p => p[key])]));
  return {meta:{dataGranularity:width+'m', ...meta},
          timestamp:rows.map(p => p.start / 1000), indicators:{quote:[quote]}};
}
function candle(start, close, open=close-.25, high=Math.max(open,close)+.4, low=Math.min(open,close)-.4) {
  return {start,open,high,low,close};
}
function aggregate(rows) {
  return candle(rows[0].start, rows.at(-1).close, rows[0].open,
                Math.max(...rows.map(r=>r.high)), Math.min(...rows.map(r=>r.low)));
}
function near(actual, expected, label) {
  assert(Math.abs(actual - expected) < 1e-6, label + ': got ' + actual + ', expected ' + expected);
}

for (const root of ['ES','NQ']) {
  const spec = specs.find(s => s.root===root), contract = front(root,open);
  const base = root==='ES' ? 7400 : 28000;
  const shift = root==='ES' ? 9.25 : -16.75;
  const strike = root==='ES' ? 5000 : 20000;
  const cash = Array.from({length:35}, (_,i) => candle(stamp(i), base + 2*i));
  const five = [candle(yesterday-5*minute, base-10)];
  for(let i=0;i<cash.length;i+=5) five.push(aggregate(cash.slice(i,i+5)));
  const cost = (spot,t) => spot * Math.exp((rate-spec.yieldGuess)*(contract.expiryMs-t)/year);
  function option(tradedAt, cashPrice, cashAt, bias=shift) {
    // Far ITM and a few hours to expiry: the normal-CDF tails vanish at
    // double precision. This oracle does not call the app's option model.
    const implied = cost(cashPrice, cashAt) + bias;
    const tradePrice = (implied-strike)*Math.exp(-rate*(expiryMs-tradedAt)/year);
    // A more recent quote must not be substituted for the execution.
    return {symbol:root+'Z26 C'+strike,frontSymbol:contract.symbol,strike,
            expiryMs,observedMs:tradedAt,tradePrice,bid:tradePrice+3,ask:tradePrice+4};
  }
  const trade = option(stamp(2), cash[1].close, stamp(2));
  function calculate(count, opt=trade, live=cash.slice(0,count), meta={}, history=five) {
    now = stamp(count) + 15000;
    const h = feed(5, history.filter(p => p.start + 5*minute <= now));
    return build(spec, contract, h, live && feed(1,live,meta), rates, opt, now);
  }
  function checkBars(data, count, width) {
    const period = width+'m';
    const previous = feed(1,[candle(yesterday-minute,base-10)]);
    const rows = bars(spec,data,previous,period);
    const item = {kind:'index',symbol:contract.symbol,derived149:true,cashDay150:rows.at(-1).time.slice(0,10)};
    const view = api.series141(rows,item,period);
    const dayKey = api.chartDay149(item,'America/New_York');
    const today = api.visible141(view,dayKey,true);
    assert.equal(view.length,today.length+1,'All includes the previous session');
    assert.deepEqual(today.map(row=>row.time),
      Array.from({length:Math.ceil(count/width)},(_,i)=>local(i*width)),
      root+' '+period+' ET session including post-trade bars');
    for (const row of today) {
      assert(fields.every(key=>Number.isFinite(row[key])));
      assert(row.high>=Math.max(row.open,row.close) && row.low<=Math.min(row.open,row.close));
    }
    assert.equal(today.at(-1).close, data.price, period+' latest close and headline agree');
    if(width===1) for (let i=0;i<count;i++) for(const key of fields) {
      near(today[i][key],cost(cash[i][key],stamp(i+1))+shift,root+' '+local(i)+' '+key);
    }
    if(width===5) for(let i=0;i+5<=count;i+=5) {
      // A complete bucket may use the native five-minute OHLC or aggregate
      // one-minute theory candles. The carry adjustment must stay in-bucket.
      const raw = aggregate(cash.slice(i,i+5));
      for(const key of fields) {
        const start = cost(raw[key],stamp(i+1))+shift, end = cost(raw[key],stamp(i+5))+shift;
        const value = today[i/5][key];
        assert(value >= Math.min(start,end)-1e-6 && value <= Math.max(start,end)+1e-6,
          root+' '+local(i)+' 5m '+key);
      }
    }
    if(width===5 && count%5) {
      // Partial five-minute bucket consists of completed one-minute observations.
      const from = count-count%5;
      const parts = cash.slice(from,count).map((row,i) =>
        Object.fromEntries(fields.map(key=>[key,cost(row[key],stamp(from+i+1))+shift])));
      const expected = aggregate(parts);
      for(const key of fields) near(today.at(-1)[key],expected[key],root+' partial 5m '+key);
    }
  }

  for(const count of [5,12,22]) {
    const data = calculate(count);
    near(data.bias,shift,root+' fixed bias after '+count+' minutes');
    assert.equal(data.ms,stamp(count),'The headline follows the latest spot, even after 15 minutes');
    near(data.price,cost(cash[count-1].close,stamp(count))+shift,root+' projected price');
    assert.equal(data.rows.at(-1).price,data.price);
    assert.equal(data.rows.at(-1).ms,data.ms);
    for(const width of [1,5]) checkBars(data,count,width);
    for(const interval of ['30m','60m','1D','1W','1M'])
      assert.equal(bars(spec,data,null,interval).at(-1).close,data.price,interval);
    const valuation = api.tradeBase149({root,underlyingSymbol:contract.symbol,expiryMs},data,now,rate);
    assert.equal(valuation.price,data.price);
    assert.equal(valuation.ms,data.ms);
  }

  const between = option(stamp(2)+30000,cash[1].close,stamp(2));
  const changed = cash.slice(0,12);
  changed[2] = candle(stamp(2),base-120);
  near(calculate(12,between,changed).bias,shift,'Do not look ahead inside a one-minute bar');
  const fallback = option(stamp(7)+10000,cash[4].close,stamp(5));
  const coarse = calculate(15,fallback,null);
  near(coarse.bias,shift,'Use the completed five-minute bar ending before the trade');
  near(coarse.price,cost(cash[14].close,stamp(15))+shift,'Subsequent five-minute movement');
  const atFive = option(stamp(5),cash[4].close,stamp(5));
  const revised = five.slice();
  revised[1] = {...five[1],close:cash[4].close-3};
  near(calculate(12,atFive,cash.slice(0,12),{},revised).bias,shift,
    'When an older 5m feed disagrees, prefer the minute close at the same instant');
  const history = feed(5,five.slice(0,3)), detail = feed(1,cash.slice(0,12));
  const longer = build(spec,contract,history,null,rates,trade,now,detail);
  near(longer.bias,shift,'Match completed minutes from longer history without a live packet');
  assert.equal(longer.ms,stamp(12));
  for(const period of ['1m','5m']) {
    assert.equal(bars(spec,longer,null,period).at(-1).close,longer.price);
  }
  const overnight = option(open-30*minute,base-10,yesterday);
  const preopen = build(spec,contract,feed(5,five.slice(0,1)),null,rates,overnight,open-minute);
  near(preopen.bias,shift,'Before the open use the preceding session close');
  assert.equal(preopen.ms,overnight.observedMs);
  const resumed = calculate(12,overnight);
  near(resumed.bias,shift,'Overnight trade must remain tied to the previous close');
  assert.equal(resumed.ms,stamp(12));
  near(resumed.price,cost(cash[11].close,stamp(12))+shift,'Carry the overnight offset after opening');
  const missing = calculate(12,overnight,cash.slice(0,12),{},five.slice(1));
  near(missing.bias,0,'No later session substitution when the required close is missing');
  const first = option(open+10000,cash[0].open,open);
  near(calculate(12,first).bias,shift,'Opening print before the first completed minute');
  const next = option(stamp(8),cash[7].close,stamp(8),-shift);
  near(calculate(22,next).bias,-shift,'New trade replaces previous bias');
  const {bid,ask,...executionOnly} = trade;
  near(calculate(12,executionOnly).bias,shift,'A valid execution needs no bid or ask');
  const {tradePrice,...quoteOnly} = trade;
  near(calculate(12,quoteOnly).bias,0,'A quote cannot replace a missing execution');

  // Later volatility and rate changes belong to the current calculation only.
  // An option near the money is sensitive to either input in the inversion.
  const sensitive = {...trade,symbol:root+'Z26 C'+base,strike:base,
    expiryMs:expiryMs+6*day,tradePrice:base*.017,bid:base*.0169,ask:base*.0171};
  const initial = calculate(5,sensitive);
  assert(Math.abs(initial.bias)>1,'Valid near-the-money reference');
  const long = five.slice(0,2);
  for(let i=1;i<30;i++) long.push(candle(stamp(5*i),base*(i%2 ? .99 : 1.01)));
  const later = calculate(150,sensitive,cash.slice(0,5),{},long);
  assert(later.vol>initial.vol,'Volatility changed after the trade');
  near(later.bias,initial.bias,'Future volatility cannot change a historical match');
  const jump = {...rates,meta:{...rates.meta,regularMarketTime:stamp(9)/1000,regularMarketPrice:6.3}};
  const rerated = build(spec,contract,feed(5,long),feed(1,cash.slice(0,5)),jump,sensitive,now);
  assert(rerated.rate>initial.rate);
  near(rerated.bias,initial.bias,'Future rates cannot change a historical match');
  const other = front(root==='ES'?'NQ':'ES',open);
  for(const bad of [{frontSymbol:other.symbol},{observedMs:stamp(13)},{tradePrice:0},{tradePrice:NaN}]) {
    const data = calculate(12,{...trade,...bad});
    near(data.bias,0,'Reject unusable trade or mismatched contract');
    near(data.price,cost(cash[11].close,stamp(12)),'Unadjusted fallback keeps latest spot');
  }

  // A live cash tick inside the current minute must reach both charts without
  // using the unfinished feed candle's high, low, or close.
  const tick = stamp(12)+8000, px = base+29;
  const unfinished = [...cash.slice(0,12),candle(stamp(12),base+500)];
  const live = calculate(12,trade,unfinished,{regularMarketTime:tick/1000,regularMarketPrice:px});
  assert.equal(live.ms,tick);
  near(live.bias,shift,'The current cash tick cannot alter a past match');
  near(live.price,cost(px,tick)+shift,'Intraminute cash tick');
  for(const period of ['1m','5m']) {
    const chart = bars(spec,live,null,period);
    assert.equal(chart.at(-1).time,local(period==='1m'?12:10));
    assert.equal(chart.at(-1).close,live.price);
    assert(chart.at(-1).high < live.price + 2);
  }
  // Sometimes the newest tick is available only on the coarser response.
  // A timestamped tick is a valid observation at either chart resolution.
  const coarseTick = feed(5,five.slice(0,3),{regularMarketTime:tick/1000,regularMarketPrice:px});
  const fromHistory = build(spec,contract,coarseTick,feed(1,cash.slice(0,12)),rates,trade,now);
  assert.equal(fromHistory.ms,tick);
  near(fromHistory.price,live.price,'Feed-independent latest observation');
  for(const period of ['1m','5m']) {
    const chart = bars(spec,fromHistory,null,period);
    assert.equal(chart.at(-1).time,local(period==='1m'?12:10));
    assert.equal(chart.at(-1).close,fromHistory.price);
  }
  const future = calculate(12,trade,unfinished,{regularMarketTime:stamp(13)/1000,regularMarketPrice:px});
  assert.equal(future.ms,stamp(12),'A future tick or unfinished bar must not leak into valuation');
  near(future.price,cost(cash[11].close,stamp(12))+shift,'Last valid cash close');
  console.log('PASS',root,'trade time, cash continuation, intraminute tick, OHLC, ET filter, valuation, isolation');
}
