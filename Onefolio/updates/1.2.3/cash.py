"""Onefolio 1.2.3: account cash in TUS and TKR. Preserve the USD broker limit."""
def patch(s):
    def sub(old,new):
        nonlocal s
        if s.count(old)!=1: raise ValueError((old,s.count(old)))
        s=s.replace(old,new)
    start=s.index('async function dw(e,a,t)')
    end=s.index('async function sv(',start)
    previous=s[start:end]
    block=previous.replace('let[n,u]=await Promise.allSettled([','''const aggregate123=r&&option119,day123=r?mt():null;
 const funds123=code=>t("/uapi/overseas-futureoption/v1/trading/inquire-deposit","OTFM1411R",{...ca(e),CRCY_CD:code,INQR_DT:day123});
 let[n,u,usd123,won123]=await Promise.allSettled([''')
    block=block.replace('r?t("/uapi/overseas-futureoption/v1/trading/inquire-deposit","OTFM1411R",{...ca(e),CRCY_CD:l.currency,INQR_DT:mt()})','r?funds123(l.currency)')
    block=block.replace('CTX_AREA_NK200:""})]);if((cashOnly119||n.status==="rejected")&&u.status==="rejected")','''CTX_AREA_NK200:""}),
 ...aggregate123?[funds123("TUS"),funds123("TKR")]:[]]);
 if((cashOnly119||n.status==="rejected")&&u.status==="rejected"&&(!aggregate123||(usd123.status==="rejected"&&won123.status==="rejected")))''')
    i=block.index('   // Use only the cash balance')
    j=block.index('brokerLimit119:m',i)
    block=block[:i]+'''   // Currency-specific USD remains the broker limit only. The two aggregate
   // balances are alternate denominations of the same cash, never additive.
   const parse123=raw=>{
     const text=String(raw??"").trim();
     return /^[+-]?(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)(?:[.][0-9]+)?$/.test(text)?Da(text.replaceAll(",","")):null;
   };
   const read123=(result,code)=>{
     if(result.status!=="fulfilled")return null;
     const row=da(result.value?.output)??{};
     const cur=String(row.crcy_cd??"").trim();
     if(cur&&cur!==code&&cur!==(code==="TUS"?"USD":"KRW"))return null;
     return parse123(row.fm_dnca_rmnd)
   };
   const cash=r?read123(usd123,"TUS"):parse123(c.dnca_cash);
   const won=r?read123(won123,"TKR"):null;
   const amount=cash===null?null:Math.max(0,cash);
   return {amount,cash,...r?{cashWon123:won===null?null:Math.max(0,won)}:{},'''+block[j:]
    sub(previous,block)
    sub('["option-us","option-kr"].includes(f.kind)?"주문가능금액 · 현금 기준":"주문가능금액"',
        'f.kind==="option-us"?"주문가능금액 · 원화 포함":f.kind==="option-kr"?"주문가능금액 · 현금 기준":"주문가능금액"')
    sub('ma.data.currency==="KRW"?"\\uC6D0":"USD"}`:""]})]})]}),',
        '''ma.data.currency==="KRW"?"원":"USD"}`:""]}),
        ma?.data?.cashBasis119&&f.kind==="option-us"&&o.jsx("small",{className:"cash-total123",style:{color:"#b7c6df",fontSize:"12px",lineHeight:1.5,whiteSpace:"normal",overflowWrap:"anywhere"},
        children:ma.data.cashWon123==null?"원화 환산 미확인":money118(ma.data.cashWon123,"KRW")+"원"})]})]}),''')
    sub('ma.data.amount==null?"예수금 조회 불가 · ":"","증권사 한도 "', 'ma.data.amount==null?(f.kind==="option-us"?"달러 환산 미확인 · ":"예수금 조회 불가 · "):"","증권사 한도 "')
    return s
