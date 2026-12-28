"""KIS OTFM1411R. Keep TKR deposits separate from individual currency balances."""

PICK = r''' function deposit143(output){
   // TKR is a consolidated account. A KRW component is not interchangeable
   // with TKR and must never be added to that aggregate.
   const rows=bn(output).filter(r=>r&&typeof r==="object");
   const unit=r=>String(r.crcy_cd??"").trim().toUpperCase();
   const totals=rows.filter(r=>unit(r)==="TKR");
   if(totals.length===1)return {...totals[0],crcy_cd:"TKR"};
   if(!totals.length&&rows.length===1&&!unit(rows[0]))return rows[0];
   return {};
 }
'''

RECONCILE = r'''  const hasFutures=positions.some(d=>d.kind==="future-us"&&d.quantity!==0);
  const hasOptions=positions.some(d=>d.kind==="option-us"&&d.quantity!==0);
  const pnl=decimal139(r.fm_fuop_evlu_pfls_amt);
  const reported=decimal139(r.fm_opt_icld_asst_evlu_amt),option=decimal139(r.fm_opt_evlu_amt);
  // KIS HTS 2710. Match the broker's original marks before any UI repricing.
  // D+1 already incorporates cleared P/L, option premiums and commissions.
  // Only subtract a separately specified debt if the statement verifies it.
  function reconcile143(value){
    if(!Number.isFinite(value)||reported===null||(hasOptions&&option===null)||
       (hasFutures&&pnl===null)||(!hasOptions&&option!==null&&option!==0))return null;
    const gross=value+(hasFutures?pnl:0)+(option??0);
    if(due>0&&Math.abs(gross-due-reported)<=1&&Math.abs(gross-due-reported)<Math.abs(gross-reported))return -due;
    return Math.abs(gross-reported)<=1?0:null;
  }
  const source=next!==null?"next":reconcile143(flows)!==null?"flows":reconcile143(today)!==null?"today":"unknown";
  const candidate=source==="next"?next:source==="flows"?flows:source==="today"?today:null;
  const adjustment=reconcile143(candidate);
  const cashKRW=candidate===null?null:candidate+(adjustment??0);
  return {cashKRW,ledger140:{type:"future",today,next,premium,closed,fee,due,source,candidate,adjustment,pnl}};
}
'''

def patch(s):
    def once(old,new):
        nonlocal s
        if s.count(old)!=1:
            raise ValueError("Missing derivative anchor "+old[:72])
        s=s.replace(old,new,1)
    once('async function fw(e,a){\n', 'async function fw(e,a){\n'+PICK)
    once('r=da(t.output),us132=positions132','r=deposit143(t.output),us132=positions132')
    once('if(unit&&unit!=="TKR"&&unit!=="KRW")return {cashKRW:null};',
         'if(unit&&unit.toUpperCase()!=="TKR")return {cashKRW:null};')
    i=s.index('  const hasFutures=positions.some(',s.index('function futuresCash140('))
    j=s.index('\n}',i)+3
    return s[:i]+RECONCILE+s[j:]
