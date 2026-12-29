// Offline chart display checks against the installed WebView application.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=readFileSync(process.argv[2],'utf8');
globalThis.window=globalThis;
globalThis.location=new URL('https://onefolio.invalid/');
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.fetch=async()=>assert.fail('Unexpected network access');
const prefix=src.split('yv();var Sv=')[0];
assert(prefix.length<src.length);
const api=new Function(prefix+'yv();globalThis.c159={seoul159,label159,tick159,series141,local141,stamp148,status159,Tl};})();return c159')();
const {seoul159:convert,label159:label,tick159:tick,status159:status}=api;
const ny='America/New_York';
for(const [t,expected] of [
 ['2026-12-28T20:00','2026-12-29T10:00'],
 ['2026-12-29T00:15','2026-12-29T14:15'],
 ['2026-12-29T04:38','2026-12-29T18:38'],
 ['2026-12-29T08:58','2026-12-29T22:58'],
 ['2026-03-06T09:30','2026-03-06T23:30'],
 ['2026-03-09T09:30','2026-03-09T22:30'],
 ['2026-10-30T09:30','2026-10-30T22:30'],
 ['2026-11-02T09:30','2026-11-02T23:30'],
 ['2026-12-31T10:00','2027-01-01T00:00'],
 ['2028-02-28T16:00','2028-02-29T06:00']
]){
  assert.equal(convert(t,ny),expected);
  assert.equal(tick(t,ny,true),expected.slice(11));
  assert.equal(tick(t,ny,false),expected.slice(5,10).replace('-','.'));
  assert.equal(label(t,ny,true),expected.replaceAll('-','.').replace('T',' '));
  assert.equal(convert(t,'Asia/Seoul'),t);
}
assert.equal(convert('2026-12-29T08:58','America/Chicago'),'2026-12-29T23:58');
assert.equal(convert('2026-07-07T09:00','Europe/Berlin'),'2026-07-07T16:00');
assert.equal(convert('2026-12-29T08:58','Asia/Tokyo'),'2026-12-29T08:58');
assert.equal(label('2026-03-08T02:30',ny),'—');
assert.equal(label('2026-12-29',ny),'12.29');
assert.equal(api.stamp148(Date.parse('2026-12-31T15:01:00Z')),'01/01 00:01');
assert.equal(api.Tl('2026-12-31T15:01:00Z'),'00:01:00');
const item={kind:'stock-us',symbol:'DEMO',currency:'USD'};
const samples=['2026-12-29T13:58:00Z','2026-12-29T22:58:00+09:00','2026-12-29T08:58'];
for(const time of samples){
 const candle={open:11,high:12,low:9,close:10,volume:115,time};
 const [bar]=api.series141([candle],item,'1m');
 assert.equal(label(bar.time,ny),'12.29 22:58');
 assert.deepEqual(bar,{...candle,time:'2026-12-29T08:58'});
}
for(const provider of ['toss','kis','public']){
 assert.equal(status({provider,sessions:{day:30,pre:60}}),null);
 assert.equal(status({provider,partial:true,loading:true}),null);
 assert.match(status({provider,partial:true}).props.children,/일부 수신/);
 assert.match(status({provider,stale:true}).props.children,/갱신 실패/);
}
assert.match(status({provider:'empty'}).props.children,/수신 실패/);
console.log('PASS Seoul clocks, venue keys, day rollover, US daylight saving, dates, quote seconds, dashboard, partial and stale states');
