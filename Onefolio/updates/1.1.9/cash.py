"""Use actual cash in the selected option account and currency. No order mutation."""
def patch(s):
    def sub(old,new):
        nonlocal s
        if s.count(old)!=1: raise ValueError((old,s.count(old)))
        s=s.replace(old,new)

    # Only the option buying-power inquiry can omit a limit price. When no
    # price is set we query deposits alone, never a synthetic price or order.
    sub('BL=_.object({instrument:Rs,price:_.number().finite().positive().max(1e9),side:_.enum(["buy","sell"]).optional()}).strict()',
        'BL=_.object({instrument:Rs,price:_.number().finite().positive().max(1e9).nullable(),side:_.enum(["buy","sell"]).optional()}).strict().refine(x=>x.price!==null||["option-us","option-kr"].includes(x.instrument.kind))')
    i=s.index('if(e.action==="buyingPower"){let a=e.params;')
    j=s.index('if(e.action==="placeOrder")',i)
    old=s[i:j]
    sub(old,old.replace('if(typeof a.price!="number"||!Number.isFinite(a.price)||a.price<=0||a.price>1e9)',
        'if(!(a.price===null&&["option-us","option-kr"].includes(a.instrument.kind))&&(typeof a.price!="number"||!Number.isFinite(a.price)||a.price<=0||a.price>1e9))'))
    sub('let d=++zd.current,x=so;if(!["trading"', 'let d=++zd.current,x=so,price119=Number.isFinite(Number(wt))&&Number(wt)>0&&Number(wt)<=1e9?Number(wt):null;if(!["trading"')
    sub('!vn(W,f)||!Number.isFinite(Number(wt))||Number(wt)<=0){oo(null)', '!vn(W,f)||(price119===null&&!["option-us","option-kr"].includes(f.kind))){oo(null)')
    sub('At("buyingPower",{instrument:f,price:Number(wt),side:Fd},W)','At("buyingPower",{instrument:f,price:price119,side:Fd},W)')
    sub('async function dw(e,a,t){let l=hh(a),r=l.kind.endsWith("us");',
        '''async function dw(e,a,t){let l=hh(a),r=l.kind.endsWith("us");
 const option119=["option-us","option-kr"].includes(l.kind),cashOnly119=option119&&a.price===null;
 if(option119&&(r?l.currency!=="USD":l.currency!=="KRW"))throw new Error("옵션 결제 통화를 확인해 주세요.");''')
    i=s.index('async function dw(e,a,t)')
    j=s.index('async function sv(',i)
    old=s[i:j]
    new=old.replace('if(!Number.isFinite(a.price)||a.price<=0)','if(!cashOnly119&&(!Number.isFinite(a.price)||a.price<=0))')
    new=new.replace('Promise.allSettled([r?t(', 'Promise.allSettled([cashOnly119?Promise.resolve({output:{}}):r?t(')
    new=new.replace('if(n.status==="rejected"&&u.status==="rejected")','if((cashOnly119||n.status==="rejected")&&u.status==="rejected")')
    new=new.replace('f=>f.crcy_cd&&f.crcy_cd!==l.currency','f=>f.crcy_cd&&String(f.crcy_cd).trim()!==l.currency')
    new=new.replace('return{amount:m,currency:l.currency,asOf:Ml()', '''if(option119){
   // Use only the cash balance of this account and settlement currency.
   const raw=r?c.fm_dnca_rmnd:c.dnca_cash;
   const text=String(raw??"").trim();
   const cash=/^[+-]?(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)(?:[.][0-9]+)?$/.test(text)?Da(text.replaceAll(",","")):null;
   const amount=cash===null?null:Math.max(0,cash);
   return {amount,cash,brokerLimit119:m,cashBasis119:true,currency:l.currency,asOf:Ml(),
     ...i!==null&&i>=0?{quantity:i}:{},note:cash===null?"예수금 조회 불가":"현금 기준"};
 }
 return{amount:m,currency:l.currency,asOf:Ml()''')
    sub(old,new)
    sub(r'className:"buying-power-summary",children:[(0,o.jsx)("span",{children:"\uC8FC\uBB38\uAC00\uB2A5\uAE08\uC561"})',
        'className:"buying-power-summary",children:[(0,o.jsx)("span",{children:["option-us","option-kr"].includes(f.kind)?"주문가능금액 · 현금 기준":"주문가능금액"})')
    sub('ma?.data?.quantity!=null&&(0,o.jsxs)("p",{className:"micro-note",children:[',
        '''ma?.data?.cashBasis119&&o.jsxs("p",{className:"micro-note",style:{overflowWrap:"anywhere",color:"#a5adc6"},children:[
           ma.data.amount==null?"예수금 조회 불가 · ":"","증권사 한도 ",re(ma.data.brokerLimit119,ma.data.currency),
           ma.data.brokerLimit119!=null?(ma.data.currency==="KRW"?" 원":" USD"):""]}),
           ma?.data?.quantity!=null&&(0,o.jsxs)("p",{className:"micro-note",children:[ma.data.cashBasis119?"증권사 ":"",''')
    return s
