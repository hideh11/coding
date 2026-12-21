"""KIS derivative order history and explicit price-only, remaining-quantity revisions."""
ROWS=r'''
function derivativeCompleted124(x){
 const raw=String(x??"").trim().replace(/[ .:T-]/g,"");
 if(!/^20\d{12}(?:\d{1,6})?$/.test(raw))return null;
 const date=raw.slice(0,4)+"-"+raw.slice(4,6)+"-"+raw.slice(6,8);
 const time=raw.slice(8,10)+":"+raw.slice(10,12)+":"+raw.slice(12,14);
 const stamp=date+"T"+time,ms=Date.parse(stamp+"Z");
 return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,19)===stamp?date+" "+time:null
}
function derivativeOrder124(row,us){
 const field=x=>String(x??"").trim();
 const qty=x=>/^\d+(?:\.0+)?$/.test(field(x))&&Number.isSafeInteger(+x)?+x:null;
 const quantity=qty(us?row.fm_ord_qty:row.ord_qty);
 const filled=qty(us?row.fm_ccld_qty:row.tot_ccld_qty);
 const left=qty(us?row.fm_ord_rmn_qty:row.qty);
 const price=X(us?row.fm_ord_pric:row.ord_idx);
 const id=field(row.odno),symbol=field(us?row.ovrs_futr_fx_pdno:row.pdno);
 const date=field(row.ord_dt),dir=field(row.sll_buy_dvsn_cd);
 const reject=us?!!field(row.rjct_rson_name):X(row.rjct_qty)>0;
 const canceled=us?field(row.rvse_cncl_dvsn_cd)==="02":/취소/.test(row.trad_dvsn_name||"");
 const valid=quantity>0&&filled!=null&&left!=null&&filled+left<=quantity;
 const done=!reject&&!canceled&&valid&&filled===quantity;
 const pending=valid&&!reject&&!canceled&&left>0;
 const status=reject?"거부":canceled?"취소":done?"체결":pending?(filled?"부분체결":"미체결"):valid?"취소":"상태 미확인";
 const allowed=pending&&/^\d{1,20}$/.test(id)&&!!symbol&&/^20\d{6}$/.test(date)&&["01","02"].includes(dir);
 const limit=us?/^0?1$/.test(field(row.pric_dvsn_cd))&&/^0*$/.test(field(row.cplx_ord_dvsn_cd))&&field(row.ecis_rsvn_ord_yn)!=="Y":
   field(row.nmpr_type_cd)==="01"&&field(row.sprd_item_yn)!=="Y";
 const kind=us?(/[CP]\d+(?:\.\d+)?$/i.test(symbol)?"option-us":"future-us"):(/옵션|콜옵|풋옵/.test(row.prdt_name||"")||/^[23]/.test(symbol)?"option-kr":"future-kr");
 return {id,symbol,...us?{}:{name:row.prdt_name},side:dir==="01"?"sell":"buy",quantity:quantity??0,filledQuantity:filled??0,price,status,
   remaining124:pending?left:0,canCancel124:allowed,canRevise124:allowed&&limit&&price>0,priceOnly124:true,
   createdAt:us?uv(row.rcit_dtl_dtime||date):uv(date,row.ord_tmd,"+09:00"),
   completed124:done?derivativeCompleted124(row.ccld_dtl_dtime||(row.ccld_dt&&row.ccld_tmd?row.ccld_dt+row.ccld_tmd:null)):null,
   cancelInfo:{ordDate:date,kind,...us?{}:{session:"day"}}}
}
'''
ACTION=r'''
async function hw(e,a,t){
 const order=a.order,change=a.revision124,revise=change!==undefined,us=e.productCode==="08";
 if(!us&&e.productCode!=="03"||!order?.canCancel124||!Number.isSafeInteger(order.remaining124)||order.remaining124<=0||order.remaining124>order.quantity-order.filledQuantity||order.symbol!==a.instrument?.symbol||
    !/^\d{1,20}$/.test(order.id)||!/^20\d{6}$/.test(order.cancelInfo?.ordDate??""))throw new Error("미체결 주문 정보를 다시 확인해 주세요.");
 if(us&&e.environment==="paper")throw new Error("해외 파생 모의주문은 지원되지 않습니다.");
 if(!us&&order.cancelInfo.ordDate!==mt())throw new Error("국내 원주문 일자가 변경되었습니다. 다시 조회해 주세요.");
 if(revise){
   if(!order.canRevise124||!Number.isSafeInteger(change?.quantity)||change.quantity!==order.remaining124||
      !(change.price>0)||!Number.isFinite(change.price)||change.price>1e9||change.price===order.price)
       throw new Error("파생상품은 미체결 잔량의 지정가만 변경할 수 있습니다.");
   const item=hh(a);
   const master=await td(order.symbol,item.kind);
   if(!master||master.symbol!==order.symbol||master.kind!==item.kind||master.currency!==(us?"USD":"KRW")||
      item.kind.endsWith("us")!==us)throw new Error("공식 파생상품 정보를 확인하지 못했습니다.");
   const tick=master.tickSize*(Number.isFinite(master.tickIncreaseThreshold)&&change.price>=master.tickIncreaseThreshold&&master.tickIncreaseMultiplier>0?master.tickIncreaseMultiplier:1);
   if(us&&!(tick>0))throw new Error("공식 호가단위를 확인하지 못했습니다.");
   if(tick>0&&Math.abs(change.price/tick-Math.round(change.price/tick))>1e-5)throw new Error("호가단위 "+tick+"에 맞는 가격을 입력해 주세요.");
 }
 let result;
 if(us){
   result=await t("/uapi/overseas-futureoption/v1/trading/order-rvsecncl",revise?"OTFM3002U":"OTFM3003U",
     {...ca(e),ORGN_ORD_DT:order.cancelInfo.ordDate,ORGN_ODNO:order.id,FM_LIMIT_ORD_PRIC:revise?String(change.price):"",
      FM_STOP_ORD_PRIC:"",FM_LQD_LMT_ORD_PRIC:"",FM_LQD_STOP_ORD_PRIC:"",FM_HDGE_ORD_SCRN_YN:"N",FM_MKPR_CVSN_YN:revise?"":"N"},"POST");
 }else{
   const night=order.cancelInfo.session==="night";
   result=await t("/uapi/domestic-futureoption/v1/trading/order-rvsecncl",e.environment==="paper"?"VTTO1103U":night?"TTTN1103U":"TTTO1103U",
     {...ca(e),ORD_PRCS_DVSN_CD:"02",RVSE_CNCL_DVSN_CD:revise?"01":"02",ORGN_ODNO:order.id,ORD_QTY:"0",
      UNIT_PRICE:revise?String(change.price):"0",NMPR_TYPE_CD:"01",KRX_NMPR_CNDT_CD:"0",RMN_QTY_YN:"Y",ORD_DVSN_CD:"01",FUOP_ITEM_DVSN_CD:""},"POST");
 }
 const out=da(result.output)??{};
 return {id:String(out.ODNO||out.odno||order.id),originalOrderId:order.id,status:(revise?"정정":"취소")+" 접수 · 주문내역 확인 필요"}
}
'''
def patch(s):
    a=s.index("async function mw(e,a,t)")
    b=s.index("return bn(r.output1).map(n=>",a)
    c=s.index('}let l=await t("/uapi/overseas-futureoption/v1/trading/inquire-daily-order"',b)
    d=s.index("return bn(l.output).map(r=>",c)
    end=s.index("async function pw(e,a,t)",d)
    f=s.index("async function hw(e,a,t)",end)
    g=s.index('var gw="https://openapi.tossinvest.com"',f)
    return (s[:a]+ROWS+s[a:b]+"return bn(r.output1).map(row=>derivativeOrder124(row,false))"+s[c:d]+
        "return bn(l.output).map(row=>derivativeOrder124(row,true))}"+s[end:f]+ACTION+s[g:])
