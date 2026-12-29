// node toss156-tests.mjs /path/to/patched/assets/www/app.js
// Run the patched switch and the application's parsers with only synthetic GET results.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const app = readFileSync(process.argv[2], "utf8");
const start = app.indexOf('case"candles":{let i=l.instrument,m=i?.kind==="index"');
const end = app.indexOf('case"symbols"', start);
const stop = app.indexOf("yv();var Sv=");
assert.ok(start > 0 && end > start && stop > end);
const branch = app.slice(start, end);
assert.ok(branch.includes("tossRead156(l,n)"));
globalThis.window = globalThis;
globalThis.location = new URL("https://onefolio.invalid/");
globalThis.addEventListener = globalThis.removeEventListener = () => {};
globalThis.fetch = async () => assert.fail("network disabled");
new Function(app.slice(0, stop) +
  'yv();globalThis.readChart=async(l,n)=>{let c;const a=tn();switch("candles"){' +
  branch + '}return c;};})();')();
const read = globalThis.readChart;
const us = {kind:"stock-us",symbol:"DEMO"};
const kr = {kind:"stock-kr",symbol:"000000"};
const minute = {instrument:us,chart156:true,interval:"1m",count:200};
const dayEnd = "2026-12-29T17:59:00+09:00";
const preEnd = "2026-12-29T04:01:00-05:00";
const bar = (timestamp, extra = {}) => ({
  timestamp,openPrice:"12.5",highPrice:"13.25",lowPrice:"12",closePrice:"13",
  volume:"50",currency:"USD",...extra
});
const row = {time:dayEnd,open:12.5,high:13.25,low:12,close:13,volume:50};
const requests = [];
const get = data => async (...args) => {
  requests.push(args);
  return data;
};
const first = await read(minute, get({
  candles:[bar(preEnd),bar(dayEnd),bar("2026-12-29T08:59:00Z")],nextBefore:dayEnd
}));
assert.deepEqual(requests.pop(),["/api/v1/candles",
  {symbol:us.symbol,interval:"1m",count:"200",adjusted:"true"}]);
assert.deepEqual(first, {rows:[row,{...row,time:preEnd}],nextBefore:dayEnd});
const earlier = "2026-12-29T17:58:00.123+09:00";
const second = await read({...minute,before:first.nextBefore}, get({
  candles:[bar(preEnd),bar(dayEnd),bar(earlier,{volume:"0"})],nextBefore:earlier
}));
const [, query] = requests.pop();
assert.equal(query.before, dayEnd);
assert.match(new URLSearchParams(query).toString(),/before=.*%2B09%3A00/);
assert.deepEqual(second,{rows:[{...row,time:earlier,volume:0},row],nextBefore:earlier});
for (const nextBefore of [null,undefined,"bad","2026-12-29T08:59:00Z",preEnd]) {
  const last = await read({...minute,before:dayEnd},get({candles:[bar(dayEnd)],nextBefore}));
  assert.equal(last.nextBefore,null);
}
assert.deepEqual(await read(minute,get({candles:[],nextBefore:dayEnd})),{rows:[],nextBefore:null});
for (const [instrument,currency,time] of [
  [kr,"KRW","2026-12-29T00:00:00+09:00"],[us,"USD","2026-12-29T00:00:00-05:00"]
]) {
  const daily = await read({...minute,instrument,interval:"1d"},get({candles:[bar(time,{currency})]}));
  assert.deepEqual(daily,{rows:[{...row,time}],nextBefore:null});
  assert.deepEqual(requests.pop(),["/api/v1/candles",
    {symbol:instrument.symbol,interval:"1d",count:"200",adjusted:"true"}]);
}
for (const bad of [{timestamp:"2026-02-30T01:01:00Z"},{timestamp:"2026-12-29T08:59:00"},
  {lowPrice:"14"},{highPrice:"11"},{currency:"KRW"},{openPrice:null},{volume:"-1"},{volume:""}]) {
  await assert.rejects(read(minute,get({candles:[bar(dayEnd,bad)]})));
  const mixed = await read(minute,get({candles:[bar(dayEnd,bad),bar(preEnd)]}));
  assert.deepEqual(mixed.rows,[{...row,time:preEnd}]);
}
const noCalls = requests.length;
for (const bad of [{...minute,before:"invalid"},{...minute,count:201},{...minute,interval:"5m"},
  {...minute,instrument:{...us,symbol:"../"}},{...minute,instrument:{...us,kind:"option-us"}}]) {
  await assert.rejects(read(bad,get({})));
}
assert.equal(requests.length,noCalls);
await assert.rejects(read(minute,async()=>{throw new Error("429");}),/429/);
// Legacy calls and index candles must still receive a simple array.
assert.deepEqual(await read({instrument:us,interval:"1m"},get({candles:[bar(dayEnd)]})),[row]);
assert.deepEqual(requests.pop(),["/api/v1/candles",
  {symbol:us.symbol,interval:"1m",count:"100",adjusted:"true"}]);
assert.deepEqual(await read({...minute,instrument:{kind:"index",symbol:"KOSPI"}},
  get({candles:[bar(dayEnd)]})),[row]);
assert.deepEqual(requests.pop(),["/api/v1/market-indicators/KOSPI/candles",
  {interval:"1m",count:"200",adjusted:"true"}]);
console.log("PASS Toss chart dispatcher, fixtures only, network disabled");
