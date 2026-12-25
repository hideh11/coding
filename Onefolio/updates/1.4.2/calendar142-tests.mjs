import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const s=readFileSync(process.argv[2],"utf8");
const start=s.indexOf("const special142="),end=s.indexOf("function ih(){",start);
assert(start>0 && end>start);
const {market142:session,reopen142:label}=Function(s.slice(start,end)+";return {market142,reopen142}")();
const time=Date.parse;
function gap(from,to) {
 const a=time(from),b=time(to);
 assert(a<b);
 assert.equal(session(a-1).until,a,'close '+from);
 assert.equal(session(a-1).nextOpen,b,'successor '+from);
 for(const x of [a,a+1,Math.floor((a+b)/2),b-1]) {
   assert.deepEqual(session(x),{from:a,until:0,nextOpen:b},new Date(x).toISOString());
 }
 assert.equal(session(b).from,b);
 assert(session(b).until>b);
}
// Independent timestamps in KST, including both changes in the Chicago UTC offset.
const intervals=[
 ["2026-12-25T03:15+09:00","2026-12-28T08:00+09:00"],
 ["2027-01-01T07:00+09:00","2027-01-04T08:00+09:00"],
 ["2027-01-05T07:00+09:00","2027-01-05T08:00+09:00"],
 ["2027-01-09T07:00+09:00","2027-01-11T08:00+09:00"],
 ["2027-01-19T03:00+09:00","2027-01-19T08:00+09:00"],
 ["2027-02-16T03:00+09:00","2027-02-16T08:00+09:00"],
 ["2027-03-13T07:00+09:00","2027-03-15T07:00+09:00"],
 ["2027-03-26T06:00+09:00","2027-03-29T07:00+09:00"],
 ["2027-06-01T02:00+09:00","2027-06-01T07:00+09:00"],
 ["2027-06-19T02:00+09:00","2027-06-21T07:00+09:00"],
 ["2027-07-03T06:00+09:00","2027-07-05T07:00+09:00"],
 ["2027-07-06T02:00+09:00","2027-07-06T07:00+09:00"],
 ["2027-07-07T06:00+09:00","2027-07-07T07:00+09:00"],
 ["2027-09-07T02:00+09:00","2027-09-07T07:00+09:00"],
 ["2027-11-06T06:00+09:00","2027-11-08T08:00+09:00"],
 ["2027-11-26T03:00+09:00","2027-11-26T08:00+09:00"],
 ["2027-11-27T03:15+09:00","2027-11-29T08:00+09:00"],
 ["2027-12-24T07:00+09:00","2027-12-27T08:00+09:00"],
 ["2028-01-01T07:00+09:00","2028-01-03T08:00+09:00"],
 ["2028-01-18T03:00+09:00","2028-01-18T08:00+09:00"],
 ["2028-04-14T06:00+09:00","2028-04-17T07:00+09:00"],
 ["2026-04-03T22:15+09:00","2026-04-06T07:00+09:00"]
];
for (const [from,to] of intervals) gap(from,to);
for (const [from,to] of intervals.toReversed()) gap(from,to);
assert.equal(label(session(time('2026-12-25T00:00Z')).nextOpen),'12/28 08:00 (한국시간)');
assert(session(time('2027-10-11T18:59Z')).until>0);
assert(session(time('2027-11-11T21:20Z')).until>0);
assert(session(time('2027-02-04T21:20Z')).until>0);
console.log('PASS 22 CME schedule boundaries, DST, reduced sessions, full holidays, 2028 rules and KST display');
