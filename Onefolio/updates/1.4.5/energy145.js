// Parse EIA weekly DNav tables as text. Never mount the response or fetch subresources.
function inventory145(type,html){
 if((type!=="oil"&&type!=="gas")||typeof html!=="string"||html.length>524288)return null;
 const text=html.replace(/<!--[\s\S]*?-->/g,"").replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,"")
   .replace(/&(?:nbsp|#160|#xa0);/gi," ").replace(/\s+/g," ");
 const all=(s,re)=>Array.from(s.matchAll(re),m=>m[1].trim());
 const day=86400000;
 function date(y,m,d){
   const value=Date.UTC(+y,+m-1,+d),v=new Date(value);
   return v.getUTCFullYear()===+y&&v.getUTCMonth()===+m-1&&v.getUTCDate()===+d?value:NaN;
 }
 const releases=all(text,/<td\b[^>]*>\s*Release Date:\s*(\d{1,2}\/\d{1,2}\/20\d\d)\s*<\/td>/gi);
 if(releases.length!==1)return null;
 const [m,d,y]=releases[0].split("/"),release=date(y,m,d);
 const points=[];
 function add(stamp,value){
   if(!Number.isFinite(stamp)||new Date(stamp).getUTCDay()!==5||
     !/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(value))return false;
   const level=Number(value.replace(/,/g,""));
   if(!Number.isSafeInteger(level))return false;
   points.push({stamp,level});return true
 }
 if(type==="oil"){
   if(!/<td\b[^>]*\bclass=["']TitleUnit["'][^>]*>\s*\(Thousand Barrels\)\s*<\/td>/i.test(text))return null;
   const headers=all(text,/<th\b[^>]*\bclass=["']Series5["'][^>]*>([^<]*)<\/th>/gi);
   // Only WCESTUS1, excluding the SPR. Ignore totals and other petroleum products.
   const rows=text.split(/<tr\b[^>]*\bclass=["']DataRow["'][^>]*>/i).slice(1)
     .filter(r=>/[?&](?:amp;)?s=WCESTUS1&(?:amp;)?f=W["']/i.test(r));
   if(rows.length!==1||headers.length!==6)return null;
   const row=rows[0];
   if(!/>\s*Commercial Crude Oil \(Excl\. Lease Stock\)\s*<\/td>/i.test(row))return null;
   const values=all(row,/<td\b[^>]*\bclass=["'](?:DataB|Current2)["'][^>]*>([^<]*)<\/td>/gi);
   if(values.length!==headers.length||!/<td\b[^>]*\bclass=["']Current2["'][^>]*>[^<]*<\/td>\s*<td\b[^>]*\bclass=["']DataHist["']/i.test(row))return null;
   for(let i=4;i<6;i++){
     const parts=/^(\d\d)\/(\d\d)\/(\d\d)$/.exec(headers[i]);
     if(!parts||!add(date(2000+Number(parts[3]),parts[1],parts[2]),values[i]))return null
   }
 }else{
   if(!/<title>\s*Lower 48 States Natural Gas Working Underground Storage \(Billion Cubic Feet\)\s*<\/title>/i.test(text)||
      !/\/NW2_EPG0_SWO_R48_BCFw\.xls["']/i.test(text))return null;
   const rows=text.split(/<tr\b[^>]*>/i).filter(r=>/\bclass=["']B6["']/i.test(r));
   if(!rows.length)return null;
   const months="jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
   for(const row of rows.slice(-2)){
     const cells=Array.from(row.matchAll(/<td\b[^>]*\bclass=["']B([653])["'][^>]*>([^<]*)<\/td>/gi));
     if(cells.map(c=>c[1]).join("")!=="65353535353")return null;
     const month=/^(20\d\d)-([A-Za-z]{3})$/.exec(cells[0][2].trim());
     if(!month)return null;
     let empty=false;
     for(let i=1;i<cells.length;i+=2){
       const when=cells[i][2].trim(),value=cells[i+1][2].trim();
       if(!when&&!value){empty=true;continue}
       const parts=/^(\d\d)\/(\d\d)$/.exec(when);
       if(empty||!parts||months[Number(parts[1])-1]!==month[2].toLowerCase()||
         !add(date(month[1],parts[1],parts[2]),value))return null
     }
   }
 }
 const n=points.length;
 if(n<2||!Number.isFinite(release))return null;
 const last=points[n-1],prev=points[n-2];
 if(last.stamp-prev.stamp!==7*day||release-last.stamp<4*day||release-last.stamp>10*day)return null;
 return {date:new Date(last.stamp).toISOString().slice(0,10),level:last.level,change:last.level-prev.level}
}
// inventory145 end
