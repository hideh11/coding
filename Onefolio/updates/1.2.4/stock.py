"""KIS stock history and broker-native amendments. No automatic retry or replacement."""
HISTORY=r'''
function time124(date,time){
 const d=String(date??"").trim(),t=String(time??"").trim();
 if(!/^\d{8}$/.test(d)||!/^([01]\d|2[0-3])[0-5]\d[0-5]\d$/.test(t)||t==="000000")return null;
 const iso=d.slice(0,4)+"-"+d.slice(4,6)+"-"+d.slice(6);
 if(!Number.isFinite(Date.parse(iso))||new Date(iso).toISOString().slice(0,10)!==iso)return null;
 return iso+" "+t.slice(0,2)+":"+t.slice(2,4)+":"+t.slice(4)
}
function lv(e,a=!1){
 const str=x=>String(x??"").trim();
 const number=x=>str(x)!==""&&Number.isFinite(Number(x))?Number(x):null;
 const qty=number(a?e.ft_ord_qty:e.ord_qty),fills=number(a?e.ft_ccld_qty:e.tot_ccld_qty);
 const quantity=qty??0,filledQuantity=fills??0,price=J(a?e.ft_ord_unpr3:e.ord_unpr);
 const id=str(e.odno),symbol=str(e.pdno),orderDate=str(e.ord_dt),side=str(e.sll_buy_dvsn_cd);
 const kind=a?"stock-us":"stock-kr";
 const exchange=a?str(e.ovrs_excg_cd).toUpperCase():str(e.excg_id_dvsn_cd||e.excg_id_dvsn_Cd||"KRX").toUpperCase();
 const orgNo=str(e.ord_gno_brno)||str(e.ord_orgno);
 const state=str(e.prcs_stat_name);
 const denied=J(e.rjct_qty)>0||!!str(e.rjct_rson).replace(/^0+$/,"")||/거부|거절/.test(state);
 const cancelled=e.cncl_yn==="Y"||str(e.rvse_cncl_dvsn)==="02"||/취소/.test(str(e.rvse_cncl_dvsn_name)+state);
 const complete=quantity>0&&filledQuantity===quantity&&!denied&&!cancelled;
 const left=number(a?e.nccs_qty:e.rmn_qty);
 const remaining124=complete||denied||cancelled?0:Math.max(0,Math.min(quantity-filledQuantity,left??quantity-filledQuantity));
 const eligible=!!id&&!!symbol&&/^\d{8}$/.test(orderDate)&&["01","02"].includes(side)&&
   Number.isSafeInteger(qty)&&Number.isSafeInteger(fills)&&fills>=0&&
   Number.isSafeInteger(left)&&left>0&&left===remaining124&&
   !/만료|실효|취소|정정중/.test(state)&&
   (a?["NASD","NYSE","AMEX"].includes(exchange):!!orgNo&&["KRX","NXT","SOR"].includes(exchange));
 const status=denied?"거부":cancelled?"취소":complete?"체결":remaining124===0?(J(e.cnc_cfrm_qty)>0?"취소":"종료"):filledQuantity>0?"부분체결":"접수";
 // Never manufacture the execution time from order submission, receipt or device time.
 const completed124=complete?time124(e.ccld_dt,e.ccld_tmd):null;
 const notice124=complete&&!a?time124(orderDate,e.infm_tmd):null;
 const domesticAt=a?time124(e.dmst_ord_dt,e.thco_ord_tmd):null;
 return {id,symbol,name:e.prdt_name||symbol,side:side==="01"?"sell":"buy",quantity,filledQuantity,price,status,
   createdAt:domesticAt?domesticAt.replace(" ","T")+"+09:00":fh(orderDate,e.ord_tmd),completed124,notice124,
   canCancel124:eligible,canRevise124:eligible&&price>0&&(a||str(e.ord_dvsn_cd)==="00"),priceOnly124:true,remaining124,
   cancelInfo:{orgnOdno:id,orgNo,exchange,orderDate,ordDate:orderDate,kind}}
}
'''
MUTATE=r'''
async function nw(e,a,t){
 const o=a.order,i=a.instrument,rev=a.revision124,amend=rev!==undefined;
 if(!i||!o?.id||o.symbol!==i.symbol||!["stock-us","stock-kr"].includes(i.kind)||i.kind!==o.cancelInfo?.kind||e.productCode!=="01")throw new Error("주식 원주문과 계좌·종목을 확인해 주세요.");
 const us=i.kind==="stock-us",info=o.cancelInfo,ex=info.exchange,left=o.remaining124,base=ju(e);
 if(!o.canCancel124||!Number.isSafeInteger(left)||left<=0||left>o.quantity-o.filledQuantity||info.orgnOdno!==o.id||!["buy","sell"].includes(o.side))throw new Error("미체결 잔량을 다시 확인해 주세요.");
 if(us?Dl(i,"order")!==ex:!info.orgNo||!["KRX","NXT","SOR"].includes(ex))throw new Error("원주문의 거래소 정보를 확인해 주세요.");
 if(amend){
   if(!rev||!o.canRevise124||rev.quantity!==left||!Number.isFinite(rev.price)||rev.price<=0||rev.price>1e9||rev.price===o.price)throw new Error("미체결 잔량 전부의 새 지정가를 확인해 주세요.");
   const unit=us?(rev.price<1?10000:100):1;
   if(Math.round(rev.price*unit)<1||Math.abs(rev.price*unit-Math.round(rev.price*unit))>1e-7)throw new Error("지정가 소수 자릿수를 확인해 주세요.");
 }
 // The official real-account eligibility endpoints are not offered in simulation.
 if(e.environment==="real"){
   const list=us?
    await mh(t,"/uapi/overseas-stock/v1/trading/inquire-nccs","TTTS3018R",{...base,OVRS_EXCG_CD:ex,SORT_SQN:"DS",CTX_AREA_FK200:"",CTX_AREA_NK200:""},"output",200):
    await mh(t,"/uapi/domestic-stock/v1/trading/inquire-psbl-rvsecncl","TTTC0084R",{...base,INQR_DVSN_1:"0",INQR_DVSN_2:"0",CTX_AREA_FK100:"",CTX_AREA_NK100:""},"output",100);
   const trim=x=>String(x??"").trim();
   const found=list.rows.filter(x=>trim(x.odno)===o.id&&trim(x.pdno)===o.symbol&&trim(x.sll_buy_dvsn_cd)===(o.side==="sell"?"01":"02")&&
      (us?trim(x.ord_dt)===info.orderDate&&trim(x.ovrs_excg_cd)===ex:info.orderDate===Us()&&trim(x.ord_gno_brno)===info.orgNo&&(!trim(x.excg_id_dvsn_cd)||trim(x.excg_id_dvsn_cd)===ex)));
   const row=found[0];
   if(list.partial||found.length!==1||Number(us?row.nccs_qty:row.psbl_qty)!==left||
      Number(us?row.ft_ord_qty:row.ord_qty)!==o.quantity||Number(us?row.ft_ccld_qty:row.tot_ccld_qty)!==o.filledQuantity||
      Number(us?row.ft_ord_unpr3:row.ord_unpr)!==o.price)throw new Error("증권사 정정·취소 가능 주문이 달라졌습니다. 내역을 새로 조회해 주세요.");
 }
 const price=amend?String(rev.price):"0";
 const args={...base,ORGN_ODNO:o.id,RVSE_CNCL_DVSN_CD:amend?"01":"02",ORD_QTY:String(left)};
 const response=await t(us?"/uapi/overseas-stock/v1/trading/order-rvsecncl":"/uapi/domestic-stock/v1/trading/order-rvsecncl",br(e,us?"TTTT1004U":"TTTC0013U"),
  us?{...args,OVRS_EXCG_CD:ex,PDNO:i.symbol,OVRS_ORD_UNPR:price,MGCO_APTM_ODNO:"",ORD_SVR_DVSN_CD:"0"}:
  {...args,KRX_FWDG_ORD_ORGNO:info.orgNo,ORD_DVSN:"00",ORD_UNPR:price,QTY_ALL_ORD_YN:"Y",EXCG_ID_DVSN_CD:ex,CNDT_PRIC:""},"POST");
 const out=ft(response.output),id=String(out?.ODNO??out?.odno??"").trim();
 if(!id)throw new Error("주문 접수 번호 미확인. 재전송 전에 주문 내역을 확인해 주세요.");
 return {id,status:amend?"정정 요청 접수":"취소 요청 접수",originalOrderId:o.id}
}
'''
def patch(s):
    a=s.index('function lv(e,a=!1)')
    b=s.index('async function mh(',a)
    s=s[:a]+HISTORY+s[b:]
    a=s.index('async function nw(e,a,t)')
    b=s.index('async function ph(',a)
    s=s[:a]+MUTATE+s[b:]
    a=s.index('async function lw(e,a,t)')
    b=s.index('async function rw(',a)
    old=s[a:b]
    # NASD queries all three US exchanges. Individual rechecks use the exact venue.
    new=old.replace('EXCG_ID_DVSN_CD:"KRX"','EXCG_ID_DVSN_CD:e.environment==="paper"?"KRX":"ALL"')
    new=new.replace('return u.rows.map(s=>lv(s,!0))','return u.rows.map(s=>lv(s,!0)).filter(x=>(!a.instrument||x.symbol===a.instrument.symbol)&&["NASD","NYSE","AMEX"].includes(x.cancelInfo.exchange))')
    new=new.replace('return n.rows.map(u=>lv(u))','return n.rows.map(u=>lv(u)).filter(x=>!a.instrument||x.symbol===a.instrument.symbol)')
    assert new!=old
    return s[:a]+new+s[b:]
