// A display-only position. Order navigation always receives an original
// account position, never the combined share count or the aggregate cost.
function ticker1513(row){
 return String(row.symbol||row.instrument?.symbol||"").trim().toUpperCase();
}
function stockMeta1513(row){
 return [row.currency||row.instrument?.currency,row.count1513>1?"계좌 "+row.count1513+"개":"",
   row.stale1513?"이전 잔고 포함":""].filter(Boolean).join(" · ");
}
function total1513(parts,read){
 let total=0;
 for(const part of parts){
   const value=read(part.row);
   if(!Number.isFinite(value))return null;
   total+=value;
 }
 return Number.isFinite(total)?total:null;
}
function combine1513(parts,key,preferred){
 const order=parts.find(p=>p.row.accountId===preferred)||parts.find(p=>!p.stale)||parts[0];
 const target=order.row;
 const result={...target,key1513:key,count1513:parts.length,order1513:target,stale1513:parts.some(p=>p.stale)};
 if(parts.length===1)return result;
 const quantity=total1513(parts,d=>d.quantity);
 const basis=d=>Number.isFinite(d.averagePrice)&&d.averagePrice>0?d.averagePrice*Math.abs(d.quantity):null;
 const cost=total1513(parts,basis);
 const marketValue=total1513(parts,d=>d.valuationUnavailable?null:d.marketValue);
 const profit=total1513(parts,d=>{
   if(d.valuationUnavailable)return null;
   if(Number.isFinite(d.profit))return d.profit;
   const paid=basis(d);
   return Number.isFinite(paid)&&Number.isFinite(d.marketValue)&&d.marketValue>=0&&d.quantity>0&&d.side!=="short"?
     d.marketValue-paid:null;
 });
 // A mixed snapshot can contain different quotes. Keep the latest usable
 // quote and retain the individual broker values when summing money.
 let quote=null;
 for(const p of parts){
   if(p.row.valuationUnavailable||!Number.isFinite(p.row.price)||p.row.price<=0)continue;
   if(!quote||(!p.stale&&quote.stale)||(p.stale===quote.stale&&p.at>quote.at))quote=p;
 }
 const avg=quantity&&cost!=null?cost/Math.abs(quantity):null;
 return {...result,quantity,averagePrice:Number.isFinite(avg)?avg:null,
   marketValue,profit,price:quote?.row.price??null,fillBasis143:parts.some(p=>p.row.fillBasis143)};
}
function holdings1513(balances,accounts,preferred){
 const accountById=new Map(accounts.map(a=>[a.id,a]));
 const seenBalances=new Set(balances.filter(b=>b.holdings?.length).map(b=>b.accountId));
 // Share the order ticket's account identity rules for repeated connections.
 const stockIds=new Set(stockAccounts153(accounts.filter(a=>seenBalances.has(a.id)),preferred).map(a=>a.id));
 const ordered=[],groups=new Map();
 for(const b of balances){
   const account=accountById.get(b.accountId);
   const derivative=b.allocationType==="derivative"||["03","08"].includes(account?.productCode);
   for(const raw of b.holdings||[]){
     const row={...raw,accountId:b.accountId};
     if(!row.kind&&!row.instrument?.kind&&derivative)row.unresolvedDerivative=true;
     if(one114Class(row)!=="주식"||derivative){ordered.push({single:row});continue}
     const stock=holdingStock151(row,[]);
     if(!stock||!account?.id||!Number.isFinite(row.quantity)||!row.quantity){
       ordered.push({single:row});continue;
     }
     if(!stockIds.has(account.id)&&PL(account,stock.kind))continue;
     const direction=row.side==="short"||row.quantity<0?"short":"long";
     const key=JSON.stringify(["equity",account.environment,stock.kind,stock.currency,stock.symbol,direction,Math.sign(row.quantity)]);
     if(!groups.has(key)){
       const group={key,parts:[],ids:new Set()};
       groups.set(key,group);ordered.push(group);
     }
     const group=groups.get(key);
     const stale=!!(b.cached129||b.stale133||b.estimated127||b.missing129);
     const at=[raw.quoteAsOf,raw.at129,b.asOf].map(t=>typeof t==="number"?t:Date.parse(t)).find(Number.isFinite)??0;
     const item={row:{...row,symbol:stock.symbol,kind:stock.kind,currency:stock.currency},stale,at};
     if(group.ids.has(account.id)){
       // Duplicate snapshots from the same account are not additional shares.
       const i=group.parts.findIndex(p=>p.row.accountId===account.id),old=group.parts[i];
       if((!stale&&old.stale)||(stale===old.stale&&at>old.at))group.parts[i]=item;
     }else{group.ids.add(account.id);group.parts.push(item)}
   }
 }
 return ordered.map(p=>p.single||combine1513(p.parts,p.key,preferred));
}
