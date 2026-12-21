"""Toss Securities OpenAPI v1.2.32, OrderModifyRequest, OrderStatus, OrderExecution."""
ORDER=r'''
function tossTime124(value){
 if(typeof value!=="string"||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(value))return null;
 const t=Date.parse(value);
 return Number.isFinite(t)?new Date(t+32400000).toISOString().slice(0,19).replace("T"," ")+" KST":null
}
function Lw(e){
 const id=String(e.orderId??""),symbol=String(e.symbol??""),status=String(e.status);
 const quantity=Ce(e.quantity??0,"주문수량"),filledQuantity=Ce(e.execution?.filledQuantity??0,"체결수량"),price=Ce(e.price??0,"주문가격");
 const currency=e.currency,kr=currency==="KRW",kind=kr?"stock-kr":"stock-us",exchange=kr?"KRX":"US";
 const known=(kr||currency==="USD")&&/^[A-Za-z0-9.-]{1,32}$/.test(symbol)&&/^[A-Za-z0-9_-]{1,200}$/.test(id)&&["BUY","SELL"].includes(e.side);
 const instrument124=known?{kind,exchange,currency,symbol,name:symbol,broker:"toss",verified:true}:null;
 const open=["PENDING","PARTIAL_FILLED"].includes(status);
 const remaining124=open&&filledQuantity>=0?Math.max(0,quantity-filledQuantity):0;
 const canCancel124=known&&open&&remaining124>0;
 const canRevise124=canCancel124&&e.orderType==="LIMIT"&&price>0&&Number.isSafeInteger(remaining124)
   &&(status==="PENDING"?filledQuantity===0:filledQuantity>0);
 const completed124=tossTime124(status==="FILLED"?e.execution?.filledAt:status==="CANCELED"?e.canceledAt:null);
 return {id,symbol,side:e.side==="SELL"?"sell":"buy",quantity,filledQuantity,price,status,createdAt:String(e.orderedAt),
  remaining124,canCancel124,canRevise124,priceOnly124:!kr,completed124,instrument124,currency,
  cancelInfo:{orderId:id,kind,exchange}}
}
'''
REVISE=r'''
 if(!i.canCancel124||!i.instrument124||i.symbol!==Yu(l.instrument)||i.instrument124.kind!==l.instrument.kind||i.instrument124.currency!==l.instrument.currency)throw new Error("토스증권 미체결 종목과 잔량을 확인해 주세요.");
 if(l.revision124!==undefined){
   const quantity=l.revision124?.quantity,price=l.revision124?.price,kr=i.instrument124.kind==="stock-kr";
   if(!i.canRevise124||!Number.isSafeInteger(quantity)||quantity<=0||quantity>1e6||quantity>i.remaining124||(!kr&&quantity!==i.remaining124))throw new Error("토스증권 정정 가능 잔량을 확인해 주세요.");
   if(!(price>0&&Number.isFinite(price)&&price<=1e9)||Number(price.toFixed(kr?0:price<1?4:2))!==price)
      throw new Error("토스증권 지정가 단위를 확인해 주세요.");
   if(price===i.price&&quantity===i.remaining124)throw new Error("정정할 값을 변경해 주세요.");
   const body={orderType:"LIMIT",price:String(price),confirmHighValueOrder:false,...kr?{quantity:String(quantity)}:{}};
   const response=await n(`/api/v1/orders/${encodeURIComponent(i.id)}/modify`,void 0,body,true);
   if(!response?.orderId)throw new Error("정정 응답을 확인하지 못했습니다. 토스증권 주문내역을 확인해 주세요.");
   c={...i,id:String(response.orderId),canRevise124:false,canCancel124:false,status:"정정 요청 접수 · 주문내역 확인 필요"};
   break
 }
'''
def patch(s):
    i=s.index('function Lw(e){')
    j=s.index('function vw(e,a)',i)
    s=s[:i]+ORDER+s[j:]
    i=s.index('async function hv(e){')
    j=s.index('async function yh(e)',i)
    block=s[i:j]
    target='if(!(await n(`/api/v1/orders/${encodeURIComponent(i.id)}/cancel`'
    assert block.count(target)==1
    block=block.replace(target,REVISE+target)
    start=block.index('h=0;if(f!==0){let T=await n("/api/v1/exchange-rate"')
    end=block.index('let v=pt(i.items,',start)
    block=block[:start]+'''h=0;if(f!==0){
      try{
        const rate=await n("/api/v1/exchange-rate",{baseCurrency:"USD",quoteCurrency:"KRW"});
        const x=Ce(rate.midRate,"환율");
        h=x>0?x:null
      }catch{Xa(a);h=null}
    }'''+block[end:]
    block=block.replace('totalKRW:p+f*h,','totalKRW:h===null?null:p+f*h,')
    block=block.replace('partial:!0,note:`','partial:!0,note:h===null?"환율 조회 불가 · 종목별 잔고만 표시합니다.":`')
    return s[:i]+block+s[j:]
