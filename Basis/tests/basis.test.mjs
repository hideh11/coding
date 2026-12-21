import test from 'node:test';
import assert from 'node:assert/strict';
import {calculate,contract,lead,selectContract,cmeWindow,DAY,number,choose,parseHistory,readSofr,derivQuote,xyzQuote,oandaQuote,isFresh} from '../dist/model.mjs';
import {connect} from '../dist/feeds.mjs';
import {readFile} from 'node:fs/promises';
const ts=Date.parse('2026-12-21T06:00:00Z');
const p={mode:'carry',rate:4,dividend:1,offset:20};
const c={expiry:ts+90*DAY};
test('90-day carry vs independent fixed basis',()=>{
  assert.equal(calculate(6000,ts,c,p).es,6045);
  assert.equal(calculate(6000,ts,c,{...p,mode:'fixed'}).es,6020);
  assert.equal(calculate(6000,ts,c,{...p,dividend:4}).basis,0);
  assert.equal(calculate(6000,ts,c,{...p,rate:0}).es,5985);
});
test('rounding to the nearest 0.25 point',()=>{
  assert.equal(calculate(6000.124,ts,c,{...p,mode:'fixed'}).es,6020);
  assert.equal(calculate(6000.125,ts,c,{...p,mode:'fixed'}).es,6020.25);
  assert.equal(calculate(6000,ts,c,{...p,mode:'fixed',offset:-20}).es,5980);
});
test('invalid values and expired prices are never estimates',()=>{
  for(const val of [0,undefined,NaN,'',-500,Infinity])assert.equal(calculate(val,ts,c,p),null);
  assert.equal(calculate(6000,c.expiry,c,p),null);
  assert.equal(calculate(6000,ts,c,{...p,rate:NaN}),null);
  assert.ok(Number.isNaN(number('1e9')));assert.ok(Number.isNaN(number('')));
});
test('quarterly session transition and New York daylight saving',()=>{
  assert.equal(lead(ts).id,'ESH27');
  const march=contract(2027,3);
  assert.equal(march.expiry,Date.parse('2027-03-19T13:30:00Z'));
  assert.equal(march.roll,Date.parse('2027-03-14T22:00:00Z'));
  assert.equal(lead(march.roll-1).id,'ESH27');assert.equal(lead(march.roll).id,'ESM27');
  assert.equal(selectContract(march.roll,'ESH27').id,'ESH27');
  assert.equal(selectContract(march.expiry,'ESH27').id,'ESM27');
  assert.equal(contract(2026,6).day,18);
  assert.equal(contract(2026,12).expiry,Date.parse('2026-12-18T14:30:00Z'));
  assert.equal(contract(2028,3).day,17);
});
test('CME typical weekend and maintenance window',()=>{
  for(const t of ['2026-12-18T22:00Z','2026-12-19T06:00Z','2026-12-20T22:59Z','2026-12-21T22:30Z'])assert.equal(cmeWindow(Date.parse(t)),false);
  assert.ok(cmeWindow(Date.parse('2026-12-20T23:00Z')));assert.ok(cmeWindow(ts));
});
test('automatic mode uses only a recent live price, pinned mode never substitutes',()=>{
  const f={deriv:{state:'closed',q:{s:6000,t:ts-5*DAY}},xyz:{state:'live',q:{s:6001,t:ts}}};
  assert.equal(choose('auto',f,ts),'xyz');assert.equal(choose('oanda',f,ts),'oanda');
  f.deriv={state:'live',q:{s:6060,t:ts-1500}};
  assert.equal(choose('auto',f,ts),'deriv');assert.equal(choose('auto',f,ts+19000),'xyz');
  assert.equal(isFresh(f.xyz.q,ts+20000),false);
  assert.equal(isFresh({s:6000,t:ts+6000},ts),false);
});
test('validate provider symbol, mid and timestamp, ignore heartbeats',()=>{
  const raw={instrument:'SPX500_USD',bids:[{price:'6000.3'}],asks:[{price:'6000.7'}],status:'tradeable',time:'2026-12-21T06:00:00.000000000Z'};
  const q=oandaQuote(raw);
  assert.equal(q.s,6000.5);assert.equal(q.t,ts);assert.ok(isFresh(q,ts));
  assert.equal(oandaQuote({...raw,type:'HEARTBEAT'}),null);
  assert.equal(oandaQuote({...raw,instrument:'SPX'}),null);
  assert.equal(oandaQuote({...raw,bids:[{price:'6010'}]}),null);
  assert.equal(isFresh(oandaQuote({...raw,tradeable:false}),ts),false);
  assert.equal(derivQuote({symbol:'OTC_SPC',quote:'6012.5',epoch:ts/1000}).t,ts);
  assert.equal(derivQuote({symbol:'OTHER',quote:'6012.5',epoch:ts/1000}),null);
  assert.equal(xyzQuote({coin:'xyz:SP500',ctx:{oraclePx:'6089',markPx:'7000'}},ts).s,6089);
  assert.equal(xyzQuote({coin:'xyz:SP500',ctx:{markPx:'7000'}},ts),null);
});
test('SOFR effective date and percent units',()=>{
  let d={type:'SOFR',percentRate:4.17,effectiveDate:'2026-12-17'};
  assert.equal(readSofr({refRates:[d]},ts).value,4.17);
  assert.equal(readSofr({refRates:[d]},ts+8*DAY),null);
  assert.equal(readSofr({refRates:[{...d,effectiveDate:'2027-01-01'}]},ts),null);
});
test('history sorts, deduplicates and omits wrong instruments',()=>{
  const bars=parseHistory('deriv',[{epoch:20,close:6100},{epoch:1,close:6200},{epoch:20,close:6300},{epoch:30,close:'broken'}],ts);
  assert.deepEqual(bars.map(b=>b.s),[6200,6300]);
  assert.equal(parseHistory('xyz',[{t:ts,c:'6100',i:'1m',s:'xyz:SP500'}],ts)[0].proxy,true);
  assert.equal(parseHistory('xyz',[{t:ts,c:'6100',i:'1m',s:'xyz:XYZ100'}],ts).length,0);
});
test('one-shot mode clears previous samples',()=>{
  const conn=connect(()=>{});
  conn.start('manual',{s:6100});conn.start('manual',{s:6130});
  assert.equal(conn.records.manual.ticks.length,1);assert.equal(conn.records.manual.q.s,6130);
  conn.close();
});
test('mock OANDA NDJSON streaming, split packet, close, no credential forwarding',async t=>{
  const calls=[];let stream;
  const response=new ReadableStream({start(controller){stream=controller}});
  t.mock.method(globalThis,'fetch',async(url,opt)=>{
    calls.push({url,opt});
    return url.includes('/pricing/stream')?new Response(response):Response.json({candles:[]});
  });
  const conn=connect(()=>{});
  try{
    const sample=JSON.stringify({instrument:'SPX500_USD',time:new Date().toISOString(),bids:[{price:'6000'}],asks:[{price:'6001'}],tradeable:true});
    conn.start('oanda',{id:'test',env:'practice',token:'test-only'});
    const encode=s=>new TextEncoder().encode(s);
    stream.enqueue(encode(sample.slice(0,24)));
    stream.enqueue(encode(sample.slice(24)+'\n{"type":"HEARTBEAT"}\n'));
    await new Promise(r=>setImmediate(r));
    assert.equal(conn.records.oanda.q.s,6000.5);
    assert.equal(conn.records.oanda.ticks.length,1);
    assert.equal(calls.length,2);
    for(const {url,opt} of calls){
      assert.equal(new URL(url).origin.endsWith('.oanda.com'),true);
      assert.ok(!url.includes('test-only'));assert.equal(opt.redirect,'error');
      assert.equal(opt.credentials,'omit');assert.equal(opt.headers.Authorization,'Bearer test-only');
    }
    conn.start('manual',{s:6000});
    assert.equal(calls[0].opt.signal.aborted,true);
    assert.equal(calls[0].opt.headers.Authorization,undefined);
    assert.equal(conn.records.oanda.q,null);
  }finally{conn.close();stream.close()}
});
test('OANDA unauthorized request stops with explicit state',async t=>{
  t.mock.method(globalThis,'fetch',async()=>new Response('',{status:401}));
  const conn=connect(()=>{});
  conn.start('oanda',{id:'test',env:'practice',token:'test-only'});
  await new Promise(r=>setImmediate(r));
  assert.equal(conn.records.oanda.state,'denied');
  assert.equal(conn.records.oanda.q,null);conn.close();
});
test('unique HTML ids, isolated display-only third party widget',async()=>{
  const html=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(ids.length,new Set(ids).size);
  assert.match(html,/script-src 'self'/);
  assert.ok(!html.includes('src="http'));
});
