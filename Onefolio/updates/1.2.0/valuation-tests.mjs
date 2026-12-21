import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const src=readFileSync(process.argv[2],'utf8');
function part(a,b){const i=src.indexOf(a),j=src.indexOf(b,i);assert(i>=0&&j>i);return src.slice(i,j)}
const f=new Function(part('var $p=e=>','var ot=new Map')+part('function fxRate118(','function one114Holdings(')+part('function onefolioAssetFull(','const assetBusy=')+part('function one115Parts(','async function tw(')+'return {marked118,return118,onefolioAssetAppend}')();
const opt={kind:'option-us',currency:'USD',side:'long',quantity:2,multiplier:50,averagePrice:10,ask:15,bid:9,last:8,marketValue:1000,profit:0};
const row={accountId:'demo',method118:'value',currency:'KRW',usdKrw118:1300,brokerOptions118:1300000,exOptions118:10000,totalKRW:1310000,cashKRW:9000,allocationType:'derivative',holdings:[opt,{kind:'future-us',marketValue:0,profit:1000}]};
const marked=(basis,changes={},item={})=>f.marked118([{...row,holdings:[{...opt,...item}],...changes}],basis)[0];
const mid=f.marked118([row],'mid')[0];
assert.equal(mid.totalKRW,1570000);
assert.equal(mid.holdings[0].marketValue,1200);
assert.equal(mid.holdings[1].profit,1000);
assert.equal(f.return118(mid.holdings[0]),' (+20.00%)');
assert.equal(marked('ask').totalKRW,1960000);
assert.equal(marked('last').totalKRW,1050000);
assert.equal(marked('last',{},{last:0}).totalKRW,10000);
assert.equal(row.totalKRW,1310000);
const short=marked('last',{brokerOptions118:-1300000,totalKRW:-1290000},{side:'short',quantity:-2});
assert.equal(short.totalKRW,-1030000);
assert.equal(f.return118(short.holdings[0]),' (+20.00%)');
const kr=marked('mid',{method118:'pnl',brokerOptions118:0,usdKrw118:null},{currency:'KRW'});
assert.equal(kr.totalKRW,1310200);
for(const r of [marked('mid',{usdKrw118:null}),marked('mid',{},{bid:null}),marked('ask',{},{multiplier:0}),marked('last',{brokerOptions118:null}),marked('last',{partial:true}),marked('last',{},{valuationUnavailable:true})]){
 assert.equal(r.totalKRW,null);assert.equal(r.partial,true)
}
const state={accounts:[{id:'demo',name:'demo',environment:'real'}],vault:{},snapshots:[]};
const saved=f.onefolioAssetAppend(state,[mid],100,'a');
assert.deepEqual(saved.snapshots[0].accounts[0].parts,{cash:9000,stocks:0,derivatives:1561000});
assert.equal(f.onefolioAssetAppend(saved,[marked('mid',{usdKrw118:null})],200,'b'),saved);
assert.equal(f.return118({kind:'stock-us',quantity:4,averagePrice:5,profit:-1}),' (-5.00%)');
assert.equal(f.return118({...opt,averagePrice:0}),'');
console.log('PASS option marks, cash, P/L, shorts, missing fields and snapshots');
