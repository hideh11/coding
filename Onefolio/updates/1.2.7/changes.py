from pathlib import Path
def patch(s):
 def change(a,b):
  nonlocal s
  assert s.count(a)==1,(a,s.count(a))
  s=s.replace(a,b)
 change('function marked118(rows,basis){',Path(__file__).with_name('estimate.js').read_text()+'''
function marked118(rows,basis){
 const live=rows.filter(r=>!r.estimated127);
 return rows.map(r=>{
   const value=markRow127([r],r.estimated127?"last":basis,fxRate118(live)??r.usdKrw118)[0];
   if(!r.estimated127&&!value.holdings.some(d=>d.usedLast127))return value;
   const stamp=r.estimated127?" · 잔고 "+new Date(r.asOf).toLocaleString("ko-KR"):"";
   return {...value,estimated127:true,partial:true,note:(value.totalKRW==null?"일부 평가 불가":"최종 체결가 기준 추정")+stamp}
 })
}
function markRow127(rows,basis,fx){''')
 change(' const fx=fxRate118(rows);\n return rows.map(row=>',' return rows.map(row=>')
 change('const v=LL(d,["last","mid","ask"].includes(basis)?basis:"last");','''const selected=["last","mid","ask"].includes(basis)?basis:"last";
     let v=LL(d,selected);
     if(isOption118(d)&&!d.valuationUnavailable&&v.price==null){
       const last=Number.isFinite(d.last)?d.last:d.balancePrice127>0?d.balancePrice127:d.cachedLast127;
       if(Number.isFinite(last)&&last>0)v={...LL({...d,last},"last"),usedLast127:true}
     }''')
 change('price:X(c.fm_now_pric),marketValue:', 'price:X(c.fm_now_pric),balancePrice127:Da(c.fm_now_pric),marketValue:')
 change('FID_INPUT_ISCD:s.symbol}),t("/uapi/domestic-futureoption/v1/quotations/inquire-asking-price"', 'FID_INPUT_ISCD:s.symbol}).catch(()=>({})),t("/uapi/domestic-futureoption/v1/quotations/inquire-asking-price"')
 change('FID_INPUT_ISCD:s.symbol})]),p=da(i.output1)','FID_INPUT_ISCD:s.symbol}).catch(()=>({}))]),p=da(i.output1)')
 change('buy_crcy_cd:"USD",cblc_qty13:qty,avg_unpr3:', 'ovrs_excg_cd:row.ovrs_excg_cd,buy_crcy_cd:"USD",cblc_qty13:qty,avg_unpr3:')
 change('r.push({symbol:row.pdno,name:row.prdt_name','r.push({symbol:row.pdno,exchange:row.ovrs_excg_cd||row.item_lnkg_excg_cd,name:row.prdt_name')
 change('const assetBusy=(0,A.useRef)(null);','''const assetBusy=(0,A.useRef)(null);
const session127=A.useRef(null);
if(session127.current?.owner!==c)session127.current=null;''')
 change('let B=b.filter(de=>de.status==="fulfilled").map(de=>de.value);k(B);','''const previous=session127.current?.owner===c?session127.current.rows:[];
let B=await recover127(Zt,b,previous,At,()=>x===ee.current);
if(x!==ee.current){Le(false);return}
session127.current={owner:c,rows:B};k(B);''')
 change('rate118=fxRate118(C)', 'rate118=fxRate118(C.filter(r=>!r.estimated127))??fxRate118(C)')
 change('Mn=marked118(C,Vd),Gd=', 'Mn=marked118(C,Vd),estimate127=Mn.some(d=>d.estimated127&&Number.isFinite(d.totalKRW)),Gd=')
 change('className:"portfolio-label",children:[Gd?', 'className:"portfolio-label",children:[estimate127?"평가금액 · 추정 포함":Gd?')
 change('children:Gd?"일부 자산 제외":null','children:estimate127?"최종 체결가 기준 추정 포함":Gd?"일부 자산 제외":null')
 change('Gd?"확인된 평가금액 · 일부 자산 제외"', 'estimate127?"평가금액 · 추정 포함":Gd?"확인된 평가금액 · 일부 자산 제외"')
 change('children:d.maskedAccount})]}),(0,o.jsxs)("div",{children:[(0,o.jsxs)("strong",{children:[re(b)', 'children:Mn.find(r=>r.accountId===d.id)?.estimated127?d.maskedAccount+" · 추정":d.maskedAccount})]}),(0,o.jsxs)("div",{children:[(0,o.jsxs)("strong",{children:[re(b)')
 change('children:one114Meta(d,undefined,true)', 'children:one114Meta(d,undefined,true)+(d.estimated127||d.usedLast127?" · 추정":"")')
 change('if(!row || row.partial || !Number.isFinite(row.totalKRW)', 'if(!row || row.partial || row.estimated127 || !Number.isFinite(row.totalKRW)')
 return s
