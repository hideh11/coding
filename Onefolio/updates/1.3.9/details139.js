 o.jsxs("details",{className:"deposit139",children:[
   o.jsx("summary",{children:"예수금 "+(Number.isFinite(Xh)?re(Xh)+"원":"미확인")}),
   Zt.map((a,index)=>{
     const row=Mn.find(d=>d.accountId===a.id),stale=row?.cached129||row?.stale133;
     const detail=!stale&&row?.cashDetail139;
     const name=a.name||("계좌 "+(index+1));
     const label=a.broker==="toss"?"예수금 미제공":stale?"재조회 필요":
        Number.isFinite(row?.cashKRW)?re(row.cashKRW)+"원":"미확인";
     return o.jsxs("div",{children:[
       o.jsxs("div",{children:[o.jsx("span",{children:name}),o.jsx("strong",{children:label})]}),
       detail&&o.jsx("small",{children:[
         Number.isFinite(detail.krw)?re(detail.krw)+" KRW":"원화 미확인",
         ...detail.values.filter(d=>d.code==="USD"||d.amount!==0).map(d=>re(d.amount,d.code)+" "+d.code)
       ].join(" · ")}),
       row?.cashSeparate139&&o.jsx("small",{children:"총액은 주식 평가액만 반영"})
     ]},a.id)
   })
 ]}),
