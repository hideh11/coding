// Chart keys and day filters are in venue time. Only the rendered labels
// use Seoul time. A calendar date identifies a trading day, not an instant.
function seoul159(stamp,zone){
 if(typeof stamp!=="string"||stamp.length<=10||zone==="Asia/Seoul"||!zone)return stamp;
 if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(stamp))return stamp;
 const wall=Date.parse(stamp+"Z");
 if(!Number.isFinite(wall))return stamp;
 // Match the venue wall clock using the offset at the actual instant.
 // Re-evaluate across a change in daylight saving time. The device zone
 // plays no role, even on a Korean date boundary.
 let instant=wall;
 for(let i=0;i<3;i++){
   const observed=local141(zone,instant);
   if(observed===stamp)return local141("Asia/Seoul",instant);
   const diff=wall-Date.parse(observed+"Z");
   if(!Number.isFinite(diff))break;
   instant+=diff;
 }
 // No wall-clock match (for example the skipped hour in spring).
 return "";
}
function label159(stamp,zone,full=false){
 const t=seoul159(stamp,zone);
 return t?Gu(t,full):"—";
}
function tick159(stamp,zone,clock){
 const t=seoul159(stamp,zone);
 if(!t)return "—";
 return clock&&t.length>10?t.slice(11,16):t.slice(5,10).replace("-",".");
}
function status159(data){
 const label=data.stale?"차트 갱신 실패":data.provider==="empty"?"차트 수신 실패":
   data.partial&&!data.loading?"차트 일부 수신":"";
 return label?o.jsx("div",{className:"chartNotice159",role:"status",children:label}):null;
}
