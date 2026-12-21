from pathlib import Path
def patch(s):
    def sub(a,b):
        nonlocal s
        assert s.count(a)==1,(a,s.count(a))
        s=s.replace(a,b)
    def block(a,b,new):
        nonlocal s
        i=s.index(a)
        s=s[:i]+new+s[s.index(b,i):]
    sub('function ih(){',Path(__file__).with_name('orders.js').read_text()+'function ih(){')
    block('async function rL(e,a,t,l){','var Nu=[','''async function rL(d,instrument,credentials,token,revision124){
      if(!can124(d,!!revision124)||instrument.symbol!==d.symbol)throw Error("주문 상태를 확인해 주세요.");
      return Ru("/api/cancellations",{method:"POST",body:JSON.stringify({
        credentials,token,instrument,orderId:d.id,expectedCreatedAt:d.createdAt,expectedOrdDate:d.cancelInfo?.ordDate,
        expectedQty124:d.quantity,expectedFilled124:d.filledQuantity,expectedLeft124:left124(d),expectedPrice124:d.price,
        expectedSide124:d.side,requestId:crypto.randomUUID(),revision124,confirmation:revision124?"revise":"cancel"
      })})
    }''')
    sub('confirmation:_.literal("cancel")','''expectedQty124:_.number().int().positive(),expectedFilled124:_.number().int().nonnegative(),
      expectedLeft124:_.number().int().positive(),expectedPrice124:_.number().finite(),expectedSide124:_.enum(["buy","sell"]),
      revision124:_.object({price:_.number().finite().positive().max(1e9),quantity:_.number().int().positive().max(1e6)}).strict().optional(),
      confirmation:_.enum(["cancel","revise"])''')
    sub('let m=await Ad({operation:"cancel",broker:', '''if((i.confirmation==="revise")!==!!i.revision124)throw new Fe("정정 요청을 확인하세요.");
      const action124=i.revision124?"정정":"취소";
      let m=await Ad({operation:i.confirmation,revision:i.revision124,remaining:i.expectedLeft124,broker:''')
    block('let f=Array.isArray(p.data)?p.data.find(', 'await e("intentPrepare",{id:i.requestId', 'let f=guard124(i,Array.isArray(p.data)?p.data:[]);')
    sub('params:{order:f,instrument:i.instrument,clientOrderId:i.requestId}', 'params:{order:f,instrument:i.instrument,clientOrderId:i.requestId,...i.revision124?{revision124:i.revision124}:{}}')
    a=s.index('let f=guard124(')
    b=s.index('return ua(v)}return ua({error:',a)
    import re
    part=re.sub(r'\\u([a-fA-F0-9]{4})',lambda m:chr(int(m[1],16)),s[a:b])
    s=s[:a]+part.replace('이미 전송한 취소 요청','이미 전송한 정정·취소 요청').replace('"취소 응답','action124+" 응답')+s[b:]
    sub('Mv=Sd(c,Uh,e==="stock-options"?Dn:void 0),W=xd(c,m,Uh,e==="stock-options"?Dn:void 0)', 'Mv=e==="orders"?c:Sd(c,Uh,e==="stock-options"?Dn:void 0),W=e==="orders"?(c.find(row=>row.id===m)??c[0]):xd(c,m,Uh,e==="stock-options"?Dn:void 0)')
    block('let fi=async()=>{let d=ee.current;', 'let Tt=d=>', '''const timers124=A.useRef([]);
    const latest124=A.useRef(null);latest124.current={fo,c};
    const stop124=()=>{timers124.current.forEach(clearTimeout);timers124.current=[]};
    A.useEffect(()=>stop124,[c]);
    const receipts124=A.useRef(new Map());
    A.useEffect(()=>{receipts124.current.clear()},[c]);
    function fi(receipt,inst,account){
      if(receipt?.id&&account?.broker==="kis"&&account.productCode==="01"&&inst?.kind.startsWith("stock-")){
        const key=JSON.stringify([account.id,receipt.id,inst.symbol,receipt.side]);
        receipts124.current.set(key,Date.now())
      }
      stop124();
      for(const ms of [0,4000,15000,45000,120000]){
        timers124.current.push(setTimeout(()=>{
          if(document.hidden||latest124.current?.c!==c||!c.length)return;
          latest124.current.fo();
          if(ms&&receipt?.id&&account?.broker==="kis"&&account.productCode==="01"&&inst?.kind.startsWith("stock-")){
            const key=JSON.stringify([account.id,receipt.id,inst.symbol,receipt.side]),start=receipts124.current.get(key);
            if(!start||receipts124.current.has("done:"+key))return;
            At("orders",{instrument:inst},account).then(rows=>{
              if(latest124.current?.c!==c||!Array.isArray(rows)||receipts124.current.get(key)!==start)return;
              const matches=rows.filter(d=>d.id===receipt.id&&d.symbol===inst.symbol&&d.side===receipt.side&&d.quantity===receipt.quantity&&Math.abs(Date.parse(d.createdAt)-start)<180000);
              const filled=matches[0];
              if(matches.length!==1||filled.filledQuantity!==filled.quantity||filled.quantity<=0)return;
              const record=id124(filled)+key;
              if(!receipts124.current.has(record))receipts124.current.set(record,clock124(Date.now()));
              receipts124.current.set("done:"+key,true)
            }).catch(()=>{})
          }
        },ms))
      }
    }
    const previous124=A.useRef(e);
    A.useEffect(()=>{
      if(previous124.current!==e&&["dashboard","assets"].includes(e)&&c.length)fo();
      previous124.current=e;
      function resume(){if(!document.hidden&&c.length)fo()}
      document.addEventListener?.("visibilitychange",resume);
      return ()=>document.removeEventListener?.("visibilitychange",resume)
    },[e,c,m]);
    ''')
    sub('x===ee.current&&fi()}ja(null)','x===ee.current&&fi(b.data,pe.draft.instrument,d)}ja(null)')
    block('Pv=async d=>{if(!W){','zv=async()=>{','''Pv=async(d,revision)=>{
      const epoch=ee.current;
      if(!W||!can124(d,!!revision))throw Error("계좌와 미체결 수량을 확인하세요.");
      const inst=await inst124(d,W);
      if(ee.current!==epoch)throw Error("계좌 변경으로 요청 중단");
      try{
        const result=await rL(d,inst,W,Ea.current.get(W.id),revision);
        if(ee.current===epoch&&result.token)ii(W.id,result.token);
        return result.data
      }finally{if(epoch===ee.current){Ud(i=>i+1);fi()}}
    },''')
    block('e==="orders"&&(0,o.jsxs)(o.Fragment,','e==="settings"&&(0,o.jsxs)("div",{className:"settings-layout"', '''e==="orders"&&o.jsx(Orders124,{account:W,read:At,mutate:Pv,refresh:fi,receipts:receipts124.current,selector:pi,epoch:ee},W?.id||"none"),''')
    return s
