import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(process.argv[2],"utf8"), calls=[];
globalThis.window=globalThis;
globalThis.location=new URL("https://onefolio.local/");
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.fetch=()=>assert.fail("Unintercepted network request");
globalThis.OnefolioAndroid={request(id,payload){
 const x=JSON.parse(payload);
 if(x.action==="http")calls.push(x);
 const data={status:200,headers:{},bodyBase64:Buffer.from("sample").toString("base64")};
 queueMicrotask(()=>window.__onefolioNativeResult(id,{ok:true,data}));
}};
new Function(source.split("yv();var Sv=")[0]+
 "yv();globalThis.outputs={publicRead145,publicText145,publicURLs145,rssSearch145,marketEvents145,kst138,mergeNews145};})();")();
const {publicRead145:allowed,publicText145:read,publicURLs145:urls,rssSearch145:url,marketEvents145:events,kst138:kst,mergeNews145:merge}=outputs;
const energy=events().filter(r=>r[0]==="energy");
assert.equal(energy.length,108);
for(const type of ["oil","gas"])assert.equal(energy.filter(r=>r[7].type===type).length,54);
const release=(type,date)=>energy.find(r=>r[7].type===type&&r[1]===date);
for(const [type,date,stamp] of [
 ["oil","2026-12-30","2026-12-31T00:30"],["gas","2026-12-23","2026-12-24T02:00"],
 ["oil","2027-01-21","2027-01-22T02:00"],["oil","2027-02-18","2027-02-19T02:00"],
 ["oil","2027-03-10","2027-03-11T00:30"],["oil","2027-03-17","2027-03-17T23:30"],
 ["oil","2027-06-03","2027-06-04T01:00"],["oil","2027-07-08","2027-07-09T01:00"],
 ["oil","2027-09-09","2027-09-10T01:00"],["oil","2027-10-14","2027-10-15T01:00"],
 ["gas","2027-11-04","2027-11-04T23:30"],["gas","2027-11-10","2027-11-11T02:00"],
 ["gas","2027-11-24","2027-11-25T02:00"]
])assert.equal(kst(release(type,date)[5]),stamp);
assert.equal(release("oil","2027-07-07"),undefined);
assert.equal(release("gas","2027-11-25"),undefined);
const ko=url(" ibm ","ko",7),en=url("ibm","en",30);
assert.equal(new URL(ko).searchParams.get("q"),"IBM when:7d");
assert.equal(new URL(en).searchParams.get("q"),"IBM stock when:30d");
for(const s of [ko,en,...Object.values(urls),url("원유재고","en",1),url("BRK.B","en",1),url("황금 & 화학!","ko",7)]){
 assert(allowed(s)); const before=calls.length;
 assert.deepEqual(await Promise.all([read(s),read(s)]),["sample","sample"]);
 assert.equal(await read(s),"sample");assert.equal(calls.length,before+1);
 assert.equal(await read(s,true),"sample");assert.equal(calls.length,before+2);
}
for(const r of calls){
 assert.equal(r.method,"GET");assert.deepEqual(r.headers,{});
 assert(!("body" in r));assert(allowed(r.url));
}
const count=calls.length;
for(const target of [ko.replace("https:","http:"),en.replace("google.com","google.com.invalid"),
 ko.replace("rss/search","articles"),urls.oil+"?debug=1",ko+"&extra=other",urls.gas+"#test"]){
 assert(!allowed(target));
 await assert.rejects(fetch(target));
}
for(const opts of [{method:"PUT"},{body:"test"},{headers:{Authorization:"sample"}},{headers:{accept:"application/xml"}}]){
 await assert.rejects(fetch(ko,opts));
}
assert.equal(calls.length,count);
const rows=merge([{title:"ABC!",link:"u",at:1},{title:"Abc",link:"url",at:3},{title:"Second",link:"uri",at:2},{title:"New title",link:"url?a=2",at:1}]);
assert.deepEqual(rows.map(r=>r.at),[3,2]);
console.log("PASS",events().length,"calendar rows, EIA holiday and DST shifts, scoped GET, no headers, cache, ticker queries and deduplication");
