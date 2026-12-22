"""Use confirmed open contracts for allocation. Never change orderable cash."""
def patch(s):
 def change(a,b):
  nonlocal s
  assert s.count(a)==1,(a,s.count(a))
  s=s.replace(a,b)
 change('async function fw(e,a){',r'''async function fw(e,a){
 function positions132(source,key){
   const rows=bn(source);
   const quantity=row=>{
     const raw=row?.[key];
     if(typeof raw!=="number"&&typeof raw!=="string")return null;
     if(!/^[+-]?\d+(?:\.0+)?$/.test(String(raw).trim()))return null;
     const n=Number(raw);
     return Number.isSafeInteger(n)?n:null
   };
   const unknown=(!Array.isArray(source)&&!rows.length)||rows.some(r=>quantity(r)===null);
   return {unknown,open:rows.filter(r=>quantity(r)!==null&&quantity(r)!==0)}
 }
 ''')
 change('i=da(c.output2),m=bn(c.output1).map(p=>','i=da(c.output2),kr132=positions132(c.output1,"cblc_qty"),m=kr132.open.map(p=>')
 change('partial:c.__more||Da(i.prsm_dpast_amt','partial:kr132.unknown||!!c.__more||Da(i.prsm_dpast_amt')
 change('note:c.__more?', 'note:kr132.unknown?"국내 미결제 계약 수량 미확인":c.__more?')
 change('r=da(t.output),n=bn(l.output),u=n.some(', 'r=da(t.output),us132=positions132(l.output,"fm_ustl_qty"),n=us132.open,u=n.some(')
 change('partial:Da(r.fm_opt_icld_asst_evlu_amt)==null||l.__more||u,note:', 'partial:us132.unknown||!!t.__more||Da(r.fm_opt_icld_asst_evlu_amt)==null||!!l.__more||u,note:us132.unknown?"해외 미결제 계약 수량 미확인":')
 change('if(row.allocationType==="derivative"){\n    const cash=row.cashKRW;', '''if(row.allocationType==="derivative"){
    if(!Array.isArray(row.holdings)||row.holdings.some(d=>!Number.isFinite(d?.quantity)))return null;
    if(!row.holdings.some(d=>d.quantity!==0)){
      if(row.brokerOptions118)return null;
      return {derivatives:0,stocks:0,cash:total}
    }
    const cash=row.cashKRW;''')
 change('const holdings=(row.holdings??[]).map(d=>{\n     const selected=', '''const holdings=(row.holdings??[]).filter(d=>row.allocationType!=="derivative"||d.quantity!==0).map(d=>{
     const selected=''')
 change('const options=holdings.filter(isOption118);','''if(row.allocationType==="derivative"&&!Array.isArray(row.holdings))
      return {...row,holdings,partial:true,note:"미결제 계약 미확인"};
   const options=holdings.filter(isOption118);''')
 change('assetLabels115=["파생상품","주식","현금"]','assetLabels115=["파생상품","주식","현금·정산분"]')
 change("총평가금액(KRW),파생상품(KRW),주식(KRW),현금(KRW),파생상품(%),주식(%),현금(%)","총평가금액(KRW),파생상품(KRW),주식(KRW),현금·정산분(KRW),파생상품(%),주식(%),현금·정산분(%)")
 return s
