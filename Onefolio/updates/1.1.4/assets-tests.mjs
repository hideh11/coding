import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const js=readFileSync(process.argv[2],'utf8');
const code=js.slice(js.indexOf('function onefolioAssetFull('),js.indexOf('const assetBusy='));
const add=new Function(code+';return onefolioAssetAppend')();
const rows=[{accountId:'b',totalKRW:0,currency:'KRW'},{accountId:'a',totalKRW:200}];
const state={accounts:['a','b','c'].map(id=>({id,name:id,environment:id==='c'?'paper':'real'})),vault:{},snapshots:[],watchlist:['TEST']};
const s=add(state,rows,1,'1');
assert.equal(s.snapshots.length,1);
assert.equal(s.snapshots[0].totalKRW,200);
assert.equal(s.snapshots[0].accounts.length,2);
assert.equal(s.watchlist,state.watchlist);
assert.equal(add(s,rows,30000,'2'),s);
assert.equal(add(s,rows,300001,'3').snapshots.length,2);
assert.equal(add(s,[rows[0],{...rows[1],totalKRW:220}],20,'4').snapshots.length,2);
for(const r of [[],rows.slice(0,1),[rows[0],rows[0]],...['partial','totalKRW','currency','accountId'].map((k,i)=>[rows[0],{...rows[1],[k]:[true,null,'USD','c'][i]}])]){
  assert.equal(add(s,r,400001,'5'),s);
}
for(const full of [{...s,snapshots:Array(2000).fill(s.snapshots[0])},{...s,padding:'x'.repeat(900000)}]){
  assert.equal(add(full,rows,400001,'6'),full);
}
assert(!js.includes('onClick:()=>fo(!0)'));
console.log('PASS auto snapshots, complete live set, deduplication, partial and stale rejection, storage caps');
