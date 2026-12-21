// Contract month is independent of an option's expiration date. Keep KIS symbols unchanged.
function series119(i){
 if(i.kind!=="option-us"||i.optionUnderlyingType==="stock")return null;
 const root=String(i.underlying||"").trim().toUpperCase();
 const m=/^([A-Z0-9]+)([FGHJKMNQUVXZ])(\d\d)[CP]\d+(?:\.\d+)?$/.exec(String(i.symbol||"").replace(/\s/g,"").toUpperCase());
 const code=m?.[1]||"",name=String(i.name||"");
 const desc=/\b([1-5])\s*W(?:K|EEK)?\s*[-( ]*\s*(MON|TUE|WED|THU|FRI)/i.exec(name);
 let week=0,day=0;
 if(desc){
   week=+desc[1];day=["","MON","TUE","WED","THU","FRI"].indexOf(desc[2].toUpperCase())
 }else{
   const rule=({ES:["E","EW"],MES:["X","EX"],NQ:["Q","QN"],MNQ:["D","MQ"]})[root];
   if(rule&&code.length===3){
     if(code.startsWith(rule[1])&&/[1-4]$/.test(code)){week=+code[2];day=5}
     else if(root==="ES"&&/^[1-4]ES$/.test(code)){week=+code[0];day=5}
     else if(code[0]===rule[0]&&/[1-5][A-D]$/.test(code)){week=+code[1];day=" ABCD".indexOf(code[2])}
     else if(root==="ES"&&/^[1-5]E[A-D]$/.test(code)){week=+code[0];day=" ABCD".indexOf(code[2])}
   }
   if(root==="GC"&&/^OG[1-5]$/.test(code)){week=+code[2];day=5}
 }
 if(!day)return null;
 const ym=m?"20"+m[3]+"-"+String(1+"FGHJKMNQUVXZ".indexOf(m[2])).padStart(2,"0"):String(i.expiry||"").slice(0,7);
 if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(ym))return null;
 const start=new Date(ym+"-01T00:00:00Z");
 start.setUTCDate(1+(day-start.getUTCDay()+7)%7+7*(week-1));
 const date=start.toISOString().slice(0,10);
 return {date:date.startsWith(ym)?date:"",ym}
}
function weeklyDate119(i,quote){
 const series=series119(i);
 const explicit=iso117(i.expiry);
 const response=quote&&(!quote.symbol||quote.symbol===i.symbol)?iso117(quote.expiry):"";
 const ym=series?.ym||String(i.expiry||"").slice(0,7);
 const fallback=[explicit,response].find(x=>x&&(!ym||x.startsWith(ym)))||"";
 return series?series.date:fallback
}
function dayLabel119(date){
 return date+" ("+"일월화수목금토"[new Date(date+"T00:00:00Z").getUTCDay()]+")"
}
