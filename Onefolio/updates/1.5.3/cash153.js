function belongs153(row,wanted){
  if(!row||typeof row!=="object"||Array.isArray(row))return false;
  for(const key of ["CANO","ACNT_PRDT_CD"]){
    for(const name of [key,key.toLowerCase()]){
      const value=String(row[name]??"").trim();
      if(value&&value!==String(wanted[key]??"").trim())return false;
    }
  }
  return true;
}
// Read the no-margin limit only. The cash balance and the selected order
// share the same fields, but an order always uses its own symbol and price.
async function stockPower153(env,params,send,code,price,exchange){
  if(!Number.isFinite(price)||price<=0||price>1e9)throw Error("조회 단가를 확인해 주세요.");
  const us=!!exchange;
  const data=us?
    await send("/uapi/overseas-stock/v1/trading/inquire-psamount",br(env,"TTTS3007R"),
      {...params,OVRS_EXCG_CD:exchange,OVRS_ORD_UNPR:String(price),ITEM_CD:code},"GET"):
    await send("/uapi/domestic-stock/v1/trading/inquire-psbl-order",br(env,"TTTC8908R"),
      {...params,PDNO:code,ORD_UNPR:String(price),ORD_DVSN:"01",CMA_EVLU_AMT_ICLD_YN:"Y",OVRS_ICLD_YN:"N"},"GET");
  const output=qs(data?.output),currency=us?"USD":"KRW";
  if(data?.rt_cd!=null&&String(data.rt_cd).trim()!=="0"||output.length!==1||data?.__more||
      ["M","F"].includes(data?.__tr_cont))throw Error("주문가능금액을 확인할 수 없습니다.");
  const row=output[0];
  if(!row||typeof row!=="object")throw Error("주문가능금액 응답을 확인할 수 없습니다.");
  const check=(key,expected)=>{
    const value=String(row[key]??"").trim().toUpperCase();
    if(value&&value!==String(expected??"").trim().toUpperCase())throw Error("주문가능금액 조회 조건을 확인해 주세요.");
  };
  check("tr_crcy_cd",currency);check("crcy_cd",currency);
  if(!belongs153(row,params))throw Error("조회 계좌를 확인할 수 없습니다.");
  check(us?"item_cd":"pdno",code);
  if(us)check("ovrs_excg_cd",exchange);
  const echo=us?row.ovrs_ord_unpr:row.ord_unpr;
  if(String(echo??"").trim()&&decimal139(echo)!==price&&(us||decimal139(echo)!==0))
    throw Error("응답 단가를 확인해 주세요.");
  const read=raw=>{
    const value=decimal139(raw);
    return value!==null&&value>=0&&value<=Number.MAX_SAFE_INTEGER?value:null;
  };
  // Do not add the foreign limit after conversion, sale proceeds, credit
  // limits, or any of the separate deposit/withdrawal fields.
  const amount=read(us?row.ord_psbl_frcr_amt:row.nrcvb_buy_amt);
  const quantity=read(us?row.ord_psbl_qty:row.nrcvb_buy_qty);
  return {amount,currency,asOf:Kt(),...(quantity===null?{}:{quantity}),
    ...(us?{rate153:one118FxNumber(row.exrt)}:{}),
    note:us?"증권사 주문가능외화금액 기준. 환전 이후 가능금액은 제외합니다.":
      "미수 없는 매수가능금액. 수량은 증권사 시장가 기준 조회이며 실제 지정가 주문 시 달라질 수 있습니다."};
}
async function orderCash153(env,params,send,fx,skip=false){
  // The two KIS balance inquiries require reference instruments. Query
  // amounts with the KIS sample symbols and inputs, never reference quantities.
  const kr=skip?null:await stockPower153(env,params,send,"005930",55000,null).catch(()=>null);
  const us=skip?null:await stockPower153(env,params,send,"QQQ",1.4,"NASD").catch(()=>null);
  const krw=kr?.amount??null,usd=us?.amount??null;
  const rate=one118FxNumber(fx)??us?.rate153??null;
  const converted=usd===0?0:usd!==null&&rate!==null?usd*rate:null;
  const values=usd!==null?[{code:"USD",amount:usd,rate}]:[];
  const pieces=[krw,converted].filter(Number.isFinite);
  const rounded=pieces.length?Math.round(pieces.reduce((x,v)=>x+v,0)):null;
  const cashKRW=Number.isSafeInteger(rounded)?rounded:null;
  return {cashKRW,cashDetail139:{krw,values,aggregate:false,orderable153:true},
    depositPartial143:pieces.length!==2||cashKRW===null,
    ledger140:{type:"stock",source:cashKRW===null?"unknown":"orderable"}};
}
