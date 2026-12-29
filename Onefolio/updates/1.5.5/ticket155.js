 const tone=(v,places)=>{
   const n=Number.isFinite(v)?Number(v.toFixed(places)):0;
   return n>0?"positive155":n<0?"negative155":"";
 };
 const metric=(label,value,attr,color="")=>h("div",{"data-holding":attr},
   h("span",null,label),h("strong",{className:color},value));
 const render=group=>{
   const paper=group[0].environment==="paper";
   const {currency,quantity,profit,pct,gaps}=holdingTotals153(stock,group,balances,latest);
   const gain=amount(profit,currency,true);
   const ratio=pct==null?"":Es(Number(pct.toFixed(2))||0)+"%";
   const title=paper?"모의투자":sections.length>1?"실전":"";
   return h("div",{className:"group153",key:group[0].environment},
     title&&h("strong",{className:"env153"},title),
     h("div",{className:"hold153","aria-live":"polite","aria-busy":loading},
       metric("총 보유량",loading?"조회 중…":shares153(quantity),"quantity"),
       metric("평가손익",loading?"조회 중…":gain,"profit",
         loading?"":tone(profit,currency==="KRW"?0:2)),
       !loading&&ratio&&h("small",{"data-holding":"rate",className:tone(pct,2)},ratio)),
     !loading&&gaps.size>0&&h("div",{className:"gap153"},
       quantity==null?"보유량 미확인":"잔고 일부 미확인 · 확인분만 합산"),
     h("div",{className:"cap153"},"계좌별 주문가능금액"),
     h("div",{className:"accounts155",role:"group","aria-label":(title?title+" ":"")+"주문 계좌 선택"},
       group.map(a=>{
         const chosen=a.id===selected;
         const entry=chosen?current?.data:powers?.[a.id];
         const waiting=ready&&(chosen?(!current||current.loading):!Object.hasOwn(powers||{},a.id));
         const money=powerAmount153(entry,currency);
         const text=!ready?"가격 입력 필요":waiting?"조회 중…":amount(money,currency);
         const failed=ready&&!waiting&&money==null;
         const gap=!loading&&gaps.has(a.id);
         const label=label155(group,a);
         return h("button",{key:a.id,type:"button",className:"acct153"+(chosen?" chosen153":""),
           "aria-pressed":chosen,disabled:busy,
           onClick:()=>{if(!chosen&&!busy)selectAccount(a.id)}},
           h("span",{className:"accountName155"},
             h("strong",null,label),
             h("span",{className:"mark155","aria-hidden":"true"},
               chosen&&h("svg",{width:13,height:13,viewBox:"0 0 16 16",fill:"none"},
                 h("path",{d:"M3 8.5 6.4 12 13 4.7",stroke:"currentColor",strokeWidth:2.2,
                   strokeLinecap:"round",strokeLinejoin:"round"})))),
           h("strong",{"data-power":currency,"aria-busy":!!waiting,
              className:!ready||waiting||failed?"muted155":""},text),
           (failed||gap)&&h("small",{className:"state155"},
             failed&&gap?"금액·잔고 미확인":failed?"금액 미확인":"잔고 미확인"));
       })));
 };
 const name=fromHolding&&stock.name&&stock.name!==stock.symbol?stock.name+" · "+stock.symbol:stock.symbol;
 return h("section",{className:"stock153","aria-label":"종목별 보유 현황"},
   h("div",{className:"order-summary-heading"},
     h("strong",{className:fromHolding?"holding-order151":""},name,h("small",null,"계좌 합산")),
     h("button",{className:"icon-button",type:"button","aria-label":"보유량 및 주문가능금액 새로고침",
       onClick:refresh,disabled:loading||!list.length},h(ut,{size:16,className:loading?"spin":""}))),
   sections.length?sections.map(render):h("div",{className:"gap153"},"연결된 주식 계좌가 없습니다."));
}
