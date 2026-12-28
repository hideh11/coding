// Run against the packaged app.js. Add --legacy only to reproduce the 1.4.2 bug.
// All balances, symbols, prices and trades are synthetic. No live account or network.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(process.argv[2],"utf8");
const legacy=process.argv.includes("--legacy");
const bootstrap=source.indexOf("yv();var Sv=");
assert.ok(bootstrap>0,"The application bootstrap changed");
globalThis.location=new URL("https://onefolio.local/");
globalThis.window=globalThis;
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.fetch=()=>assert.fail("Network access disabled");
new Function(source.slice(0,bootstrap)+
  "yv();globalThis.combined={tw,marked118,equity129,one115Parts,sumCash140,parts115,futuresCash140};})();")();
const {tw,marked118,equity129,one115Parts,sumCash140,parts115,futuresCash140}=globalThis.combined;
const account={id:"synthetic-stock",accountNumber:"00000000",productCode:"01",environment:"real"};
const accounts=[account,{id:"synthetic-option"}];
const option={symbol:"TESTOPT",kind:"option-us",currency:"USD",quantity:1,
    side:"long",multiplier:10,averagePrice:6,ask:9,bid:7,last:7};
const derivatives={accountId:accounts[1].id,allocationType:"derivative",method118:"value",
  currency:"KRW",usdKrw118:1200,holdings:[option],brokerOptions118:96000,exOptions118:26000,
  totalKRW:122000,...futuresCash140({crcy_cd:"TKR",fm_nxdy_dncl_amt:"26000",
    fm_opt_icld_asst_evlu_amt:"122000",fm_opt_evlu_amt:"96000"},[option])};

function security(symbol,settled,buy,sell){
  const current=settled+buy-sell;
  return {pdno:symbol,buy_crcy_cd:"USD",ovrs_excg_cd:"NASD",cblc_qty13:String(settled),
    thdt_buy_ccld_qty1:String(buy),thdt_sll_ccld_qty1:String(sell),ccld_qty_smtl1:String(current),
    avg_unpr3:"99.23",frcr_pchs_amt:String(99.23*current),ovrs_now_pric1:"100",
    frcr_evlu_amt2:String(100*current),bass_exrt:"1200"};
}
const cases=[
  {label:"additional buy and new purchase",rows:[security("ABC",1,1,0),security("XYZ",0,1,0)],
    holdings:[["ABC",2],["XYZ",1]],cash:17500,total:377500,stocks:360000,sell:0},
  {label:"partial sale and liquidation",rows:[security("ABC",3,0,1),security("XYZ",1,0,1)],
    holdings:[["ABC",2]],cash:257500,total:497500,stocks:240000,sell:240000}
];
async function readAccount({rows,total,sell},foreignCash="10"){
  const requests=[];
  const balance=await tw(account,async (path,tr,params,method="GET")=>{
    requests.push([method,tr,params.WCRC_FRCR_DVSN_CD]);
    if(tr==="TTTC8434R")return {output1:[],output2:[{dnca_tot_amt:"5500",evlu_amt_smtl_amt:"0"}]};
    if(tr==="CTRP6504R"){
      const factor=params.WCRC_FRCR_DVSN_CD==="01"?1200:1;
      return {output1:rows.map(r=>({...r,frcr_evlu_amt2:String(Number(r.frcr_evlu_amt2)*factor)})),
        output2:[{crcy_cd:"USD",frcr_dncl_amt_2:foreignCash,frst_bltn_exrt:"1200"}],
        output3:{tot_asst_amt:String(total),ustl_buy_amt_smtl:"0",ustl_sll_amt_smtl:String(sell)}};
    }
    if(tr==="TTTS3012R")return {output1:rows.filter(r=>Number(r.cblc_qty13)>0).map(r=>({
      ovrs_pdno:r.pdno,tr_crcy_cd:"USD",ovrs_cblc_qty:r.cblc_qty13,
      now_pric2:"100",ovrs_stck_evlu_amt:String(Number(r.cblc_qty13)*100)}))};
    throw Error("Unexpected request "+path);
  });
  assert.ok(requests.every(([method])=>method==="GET"));
  assert.deepEqual(requests.map(([,tr,mode])=>tr+(mode||"")).sort(),
    ["CTRP6504R01","CTRP6504R02","TTTC8434R","TTTS3012R"]);
  return balance;
}
function positions(row){return row.holdings.map(d=>[d.symbol,d.quantity])}
for(const spec of cases){
  const raw=await readAccount(spec);
  const [opt,stock]=marked118([derivatives,raw],"mid");
  const estimated=equity129({...raw,partial:true,totalKRW:null},1200);
  assert.equal(stock.totalKRW,spec.total);
  assert.deepEqual(one115Parts(opt),{derivatives:96000,stocks:0,cash:26000});
  if(legacy){
    const settled=spec.rows.filter(r=>Number(r.cblc_qty13)>0).map(r=>[r.pdno,Number(r.cblc_qty13)]);
    assert.deepEqual(positions(stock),settled);
    assert.notDeepEqual(positions(stock),spec.holdings);
    assert.equal(stock.holdings[0].averagePrice,null);
    assert.equal(stock.holdings[0].profit,null);
    // Old purchases invalidate the cash check. On a sale the stale quantity
    // and stale cash can even sum to the correct total, hiding both errors.
    assert.equal(stock.cashKRW,17500);
    assert.deepEqual(one115Parts(stock),{derivatives:0,
      stocks:spec.sell?480000:120000,cash:spec.sell?17500:null});
    assert.equal(sumCash140(accounts,[opt,stock]),spec.sell?43500:null);
    assert.equal(estimated.totalKRW,spec.sell?497500:120000);
    assert.notEqual(estimated.stockValueKRW,spec.stocks);
    console.log("REPRODUCED 1.4.2:",spec.label,positions(stock),one115Parts(stock));
    continue;
  }
  assert.equal(stock.partial,false);
  assert.equal(stock.cashKRW,spec.cash);
  assert.deepEqual(one115Parts(stock),{derivatives:0,stocks:spec.stocks,cash:spec.cash});
  const fallback=marked118([{...raw,partial:true,totalKRW:null}],"last")[0];
  for(const view of [stock,estimated,fallback]){
    assert.deepEqual(positions(view),spec.holdings,spec.label);
    assert.equal(view.stockValueKRW,spec.stocks);
    assert.equal(view.totalKRW,spec.total);
    for(const d of view.holdings){
      assert.equal(d.averagePrice,99.23);
      assert.equal(d.price,100);
      assert.equal(d.marketValue,d.quantity*100);
      assert.ok(Number.isFinite(d.profit)&&Math.abs(d.profit-d.quantity*0.77)<1e-8);
    }
    assert.equal(sumCash140([account],[view]),spec.cash);
    assert.equal(sumCash140(accounts,[opt,view]),spec.cash+26000);
  }
  const point={source:"live",direct139:true,totalKRW:stock.totalKRW+opt.totalKRW,
    accounts:[stock,opt].map(row=>({id:row.accountId,totalKRW:row.totalKRW,parts:one115Parts(row)}))};
  assert.deepEqual(parts115(point),[96000,spec.stocks,spec.cash+26000]);
  assert.equal(sumCash140(accounts,[stock]),null);
  console.log("PASS",spec.label,positions(stock),one115Parts(stock));
}
const unknown=await readAccount(cases[0],"");
assert.equal(unknown.cashKRW,null,"Missing FX cash may not be inferred from the account total");
assert.equal(sumCash140(accounts,[derivatives,unknown]),null);
console.log("PASS no fabricated cash from incomplete deposits");
