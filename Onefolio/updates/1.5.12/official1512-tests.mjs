// Run with Node 22+ and the signed APK's extracted assets/www/app.js.
// All inputs are synthetic. The checks do not contact any provider or broker.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source=readFileSync(process.argv[2],'utf8');
const start=source.indexOf('const zone145=');
const stop=source.indexOf('function closeTime145(',start);
const entry=source.indexOf('function officialJobs1512(');
const end=source.indexOf('\n}',entry);
assert(start>=0&&stop>start&&entry>=0&&end>entry);
const jobs=new Function(source.slice(start,stop)+'\n'+source.slice(entry,end+2)+';return officialJobs1512;')();
const all=jobs('2026-12-30');
const byId=Object.fromEntries(all.map(j=>[j.id,j]));
assert.equal(all.length,5);
assert.deepEqual(Object.keys(byId).sort(),['bea','bls','eiaGas','eiaOil','fed']);
assert.equal(new Set(all.map(j=>j.url)).size,5);
for(const j of all){
  const url=new URL(j.url);
  assert.equal(url.protocol,'https:');
  assert(['www.bls.gov','www.bea.gov','www.federalreserve.gov','www.eia.gov','ir.eia.gov'].includes(url.hostname));
  assert.throws(()=>j.parse('<html>Unavailable</html>'));
  assert.throws(()=>j.parse(''));
}
const ics=(...rows)=>['BEGIN:VCALENDAR','VERSION:2.0',...rows,'END:VCALENDAR'].join('\r\n');
const event=(title,when,extra=[])=>['BEGIN:VEVENT','SUMMARY:'+title,'DTSTART'+when,...extra,'END:VEVENT'].join('\r\n');
const testTime=(row,code,date,time,stamp)=>{
  assert(row);
  assert.equal(row[1],date);
  assert.equal(row[2],time);
  assert.equal(row[5],Date.parse(stamp));
  assert.equal(row[6],row[5]);
  assert.equal(row[7].code,code);
  assert.match(row[4],/^https:\/\//);
};
const ny=';TZID=US-Eastern:';
const releases=ics(
  event('Consumer Price Index',ny+'20270112T083000',['UID:CPI','SEQUENCE:1']),
  event('Consumer Price Index',ny+'20270113T083000',['UID:CPI','SEQUENCE:2']),
  event('State Job Openings and Labor Turnover',ny+'20270225T100000'),
  event('Employment Situation of Veterans',ny+'20270225T100000'),
  event('State Employment and Unemployment (Monthly)',ny+'20270225T100000'),
  event('Producer Price Index',ny+'20270114T083000'),
  event('Employment Situation',ny+'20270702T083000'),
  event('Job Openings and Labor Turnover Survey',ny+'20270706T100000'),
  event('Employment Situation',ny+'20270931T083000'),
  event('Consumer Price Index',ny+'20270730T083000',['STATUS:CANCELLED']),
  event('Employment Situation',';TZID=Asia/Seoul:20270207T010000'),
  event('Consumer Price Index',ny+'20270713T083000',['UID:July','SEQUENCE:2','STATUS:CANCELLED']),
  event('Consumer Price Index',ny+'20270714T083000',['UID:July','SEQUENCE:1'])
);
const bls=byId.bls.parse('\uFEFF'+releases);
assert.equal(bls.length,4);
testTime(bls[0],'CPI','2027-01-13','08:30','2027-01-13T13:30Z');
testTime(bls[1],'PPI','2027-01-14','08:30','2027-01-14T13:30Z');
testTime(bls[2],'NFP','2027-07-02','08:30','2027-07-02T12:30Z');
testTime(bls[3],'JOLTS','2027-07-06','10:00','2027-07-06T14:00Z');
assert.throws(()=>byId.bls.parse(releases.replace('END:VCALENDAR','')));
const bea=byId.bea.parse(ics(
  event('Personal Income and Outlays\\, December 2026',';VALUE=DATE-TIME:20270128T133000Z'),
  event('GDP (Advance Estimate)\\, 4th Quarter and Year 2026',':20270128T133000Z'),
  event('GDP by County and Personal Income by County\\, 2026',':20270503T133000Z'),
  event('Gross Domestic Product by State',':20270503T133000Z'),
  event('GDP (Third Estimate)\\, Industries\\, Corporate Profits\\, State GDP\\\r\n , and State Personal Income\\, 1st Quarter 2027',':20270625T123000Z')
));
assert.equal(bea.length,3);
testTime(bea[0],'PCE','2027-01-28','08:30','2027-01-28T13:30Z');
assert.match(bea[0][3],/26년 12월/);
assert.match(bea[1][3],/속보치.*26년 4분기/);
assert.match(bea[2][3],/확정치.*27년 1분기/);
testTime(bea[2],'GDP','2027-06-25','08:30','2027-06-25T12:30Z');
const meeting=(name,date,note='')=>'<div class="row fomc-meeting"><div class="fomc-meeting__month"><strong>'+
  name+'</strong></div><div class="fomc-meeting__date">'+date+'</div><div>'+note+'</div></div>';
const fed=byId.fed.parse('<h4>2026 FOMC Meetings</h4>'+meeting('Apr/May','30-1*','(Released May 22, 2026)')+
  '<h4>2027 FOMC Meetings</h4>'+meeting('April','22 (notation vote)')+meeting('June','8-9*')+
  meeting('October','26-27','Monetary Policy Strategy Meeting')+
  '<p>A two-day meeting is scheduled for January 25-26, 2028.</p>');
assert.equal(fed.length,4);
testTime(fed[0],'FOMC','2026-05-01','14:00','2026-05-01T18:00Z');
testTime(fed[1],'MINUTES','2026-05-22','14:00','2026-05-22T18:00Z');
testTime(fed[2],'FOMC','2027-06-09','14:00','2027-06-09T18:00Z');
testTime(fed[3],'FOMC','2028-01-26','14:00','2028-01-26T19:00Z');
const standard=day=>'The standard release time and day of the week will be at 10:30 a.m. eastern time on '+day;
const table=body=>'<table><tr>'+body+'</tr></table>';
const oilInput=standard('Wednesday')+table('<th>September 3, 2027</th><td>September 9, 2027</td><td>Thursday</td><td>12:00 p.m.</td>');
const gasInput=standard('Thursdays')+table('<td>November 24, 2027 - <b>(Updated)</b></td><td>Wednesday</td><td><span>12:00 p.m.</span></td>');
const oil=byId.eiaOil.parse(oilInput),gas=byId.eiaGas.parse(gasInput);
testTime(oil.find(r=>r[1]==='2027-09-09'),'OIL','2027-09-09','12:00','2027-09-09T16:00Z');
testTime(oil.find(r=>r[1]==='2027-09-15'),'OIL','2027-09-15','10:30','2027-09-15T14:30Z');
testTime(gas.find(r=>r[1]==='2027-11-24'),'GAS','2027-11-24','12:00','2027-11-24T17:00Z');
assert(!oil.some(r=>r[1]==='2027-09-08'));
assert(!gas.some(r=>r[1]==='2027-11-25'));
assert.throws(()=>byId.eiaGas.parse(oilInput));
assert.throws(()=>byId.eiaOil.parse(gasInput));
const january=Object.fromEntries(jobs('2027-01-01').map(j=>[j.id,j]));
const december=january.bls.parse(ics(event('Employment Situation',ny+'20261204T083000'),event('Employment Situation',ny+'20261106T083000')));
assert.equal(december.length,1);
testTime(december[0],'NFP','2026-12-04','08:30','2026-12-04T13:30Z');
console.log('PASS agency calendars, ICS reschedules, ET offsets, national reports, FOMC, EIA exceptions and bad payload rejection');
