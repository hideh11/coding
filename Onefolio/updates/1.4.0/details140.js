 o.jsxs("details",{className:"deposit139",children:[
   o.jsx("summary",{children:"결제 반영 현금 "+(Number.isFinite(Xh)?re(Xh)+"원":"미확인")}),
   Zt.map((a,index)=>{
     const row=Mn.find(d=>d.accountId===a.id),stale=row?.cached129||row?.stale133;
     const detail=!stale&&row?.cashDetail139,book=!stale&&row?.ledger140;
     const name=a.name||("계좌 "+(index+1)),cash=verifiedCash140(row);
     const display=v=>Number.isFinite(v)?re(v)+"원":"미확인";
     const label=a.broker==="toss"?"예수금 미제공":stale?"재조회 필요":display(cash);
     const amounts=(items)=>items.filter(([k,v])=>Number.isFinite(v)).map(([k,v])=>k+" "+display(v)).join(" · ");
     return o.jsxs("div",{children:[
       o.jsxs("div",{children:[o.jsx("span",{children:name}),o.jsx("strong",{children:label})]}),
       detail&&o.jsx("small",{children:[
         Number.isFinite(detail.krw)?re(detail.krw)+" KRW":"원화 미확인",
         ...detail.values.filter(d=>d.code==="USD"||d.amount!==0).map(d=>re(d.amount,d.code)+" "+d.code)
       ].join(" · ")}),
       book?.type==="future"&&o.jsx("small",{children:"당일 예수금 "+display(book.today)+" · D+1 예수금 "+display(book.next)}),
       book?.type==="future"&&o.jsx("small",{children:amounts([["옵션 매매대금",book.premium],["청산손익",book.closed],["수수료",book.fee],["미수금",book.due]])}),
       book?.type==="future"&&book.source==="flows"&&o.jsx("small",{children:"예수금과 당일 거래내역으로 계산"}),
       book?.type==="stock"&&!!(book.sell||book.buy)&&o.jsx("small",{children:amounts([["미결제 매수",book.buy],["미결제 매도",book.sell]])}),
       book?.usingWon&&o.jsx("small",{children:"주식 구성은 총액과 같은 시점의 원화 평가액 기준"}),
       row?.cashSeparate139?o.jsx("small",{children:"총액은 주식 평가액만 반영"}):
       !stale&&row&&cash===null&&a.broker!=="toss"&&o.jsx("small",{children:"결제 반영 현금을 확인할 수 없어 합계에서 제외했습니다."})
     ]},a.id)
   })
 ]}),
