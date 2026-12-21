const names116=__PRODUCTS__;
function clean116(x){return String(x??"").normalize("NFKC").toUpperCase().replace(/[\s.,&/_-]+/g,"")}
function code116(x){
  const i=x.instrument??x;
  if(i.optionUnderlyingType==="stock"||!["future-us","option-us"].includes(i.kind??x.kind))return "";
  const explicit=String(i.underlying||x.underlying||"").trim().toUpperCase();
  if(explicit)return explicit;
  if((i.kind??x.kind)!=="future-us")return "";
  return /^([A-Z0-9]+)[FGHJKMNQUVXZ]\d{2}$/.exec(String(i.symbol??"").toUpperCase())?.[1]||"";
}
function aliases116(code){
  return Object.prototype.hasOwnProperty.call(names116,code)?names116[code]:[];
}
function product116(x){return aliases116(x.symbol)[0]||x.name||x.symbol}
function match116(item,query){
 const key=clean116(query),root=item.underlying||item.symbol;
 if(!key)return true;
 if(aliases116(key).length)return clean116(root)===key||clean116(item.symbol)===key;
 return [item.symbol,item.name,root,item.exchange,...aliases116(root)].some(a=>clean116(a).includes(key))||
   String(query).trim().split(/\s+/).every(word=>[item.symbol,item.name,root,item.exchange,...aliases116(root)].some(a=>clean116(a).includes(clean116(word))));
}
let lookup116=null;
async function futures116(query){
 const term=clean116(query);
 if(!term||term.length>100)return [];
 if(!lookup116||Date.now()-lookup116.at>=Zp){
   const task=(async()=>{
     const file="ffcode.mst",info=await $c(file),list=[];
     for await(const raw of ed(info.stream,info.expectedBytes)){
       const row=ad(file,raw);
       if(row?.kind==="future-us"&&row.underlying)list.push({...row,masterUpdatedAt:new Date(info.at).toISOString()});
     }
     return list
   })();
   lookup116={at:Date.now(),task};
   task.catch(()=>{if(lookup116?.task===task)lookup116=null})
 }
 const found=(await lookup116.task).filter(row=>match116(row,query));
 const score=row=>clean116(row.symbol)===term?0:clean116(row.underlying)===term?1:
   aliases116(row.underlying).some(x=>clean116(x)===term)?2:clean116(row.symbol).startsWith(term)?3:4;
 return found.sort((a,b)=>score(a)-score(b)||Tk(a,b)).slice(0,40)
}
function short116(raw){
 const date=String(raw??"").replace(/^(20\d{2})(\d\d)(\d\d)?$/,(_,y,m,d)=>y+"-"+m+(d?"-"+d:""));
 if(/^20\d{2}-(0[1-9]|1[0-2])-\d{2}$/.test(date)){
   const value=new Date(date+"T00:00:00Z");
   if(Number.isFinite(value.getTime())&&value.toISOString().slice(0,10)===date)return date.slice(2)
 }
 if(/^20\d{2}-(0[1-9]|1[0-2])$/.test(date))return date.slice(2)+" (월)";
 return ""
}
function one114Title(d){
 const i=d.instrument??d,kind=one114Class(d);
 if(kind==="옵션"||i.kind==="future-us")return String(i.symbol||d.symbol||"—").replace(/\s+/g,"").toUpperCase();
 return d.name||i.name||d.symbol||i.symbol||"—"
}
function one114Meta(d,quote){
 const i=d.instrument??d,code=code116(d),name=aliases116(code)[0]||i.underlying||d.underlying||code||"—";
 const matching=quote?.symbol===i.symbol||!quote?.symbol?quote:null;
 const dates=[matching?.expiry,i.expiry,d.expiry].map(short116);
 const date=dates.find(v=>v.length===8)||dates.find(Boolean)||"—";
 if(i.kind==="future-us")return [name,date].join(", ");
 if(one114Class(d)!=="옵션")return [d.symbol||i.symbol,d.currency||i.currency].filter(Boolean).join(" · ");
 const type=String(i.optionType||d.optionType||"").toUpperCase();
 const cp=type==="CALL"||type==="C"?"C":type==="PUT"||type==="P"?"P":
    /([CP])\d+(?:\.\d+)?$/.exec(String(i.symbol||"").toUpperCase().replace(/\s+/g,""))?.[1]||"";
 const strike=i.strike??d.strike;
 return [name+(cp?" "+cp:""),date,Number.isFinite(strike)?String(strike):"—"].join(", ")
}
