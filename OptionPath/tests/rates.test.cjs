const test=require('node:test'),assert=require('node:assert/strict');
const R=require('../web/rates.js');
const row=(date,rate)=>`<entry><d:NEW_DATE m:type="Edm.DateTime">${date}T00:00:00</d:NEW_DATE><d:BC_1MONTH m:type="Edm.Double">${rate}</d:BC_1MONTH><d:BC_1YEAR m:type="Edm.Double">4</d:BC_1YEAR></entry>`;
const xml='<feed><title>DailyTreasuryYieldCurveRateData</title>'+row('2026-12-18',5)+row('2026-12-22',10)+'</feed>';
test('Treasury newest completed date, closest tenor and explicit continuous proxy',()=>{const r=R.parse(xml,'2026-12-21',30/365);assert.equal(r.asOf,'2026-12-18');assert.equal(r.quotedPercent,5);assert.ok(Math.abs(r.rate-2*Math.log(1.025))<1e-14);assert.equal(R.parse(xml,'2026-12-21',1).quotedPercent,4);});
test('Treasury no valid historical date and invalid body fail without fake rate',()=>{assert.throws(()=>R.parse(xml,'2025-12-01',1));assert.throws(()=>R.parse('blocked','2026-12-21',1));});
