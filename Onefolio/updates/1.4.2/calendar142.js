// CME Globex ES/NQ. A session is keyed by the Chicago date on which it ends.
// Zero suppresses that session, including the previous evening. Other entries
// are minutes past midnight CT. Re-check announced exceptions each release.
const special142={
 "2026-01-01":0,"2026-01-19":720,"2026-02-16":720,"2026-04-03":495,
 "2026-05-25":720,"2026-06-19":720,"2026-07-03":720,"2026-09-07":720,
 "2026-11-26":720,"2026-11-27":735,"2026-12-24":735,"2026-12-25":0,
 "2027-01-01":0,"2027-01-18":720,"2027-02-15":720,"2027-03-26":0,
 "2027-05-31":720,"2027-06-18":720,"2027-07-05":720,"2027-09-06":720,
 "2027-11-25":720,"2027-11-26":735,"2027-12-24":0,"2027-12-31":960
};
const day142=86400000;
function goodFriday142(y){
 // Gregorian Easter minus two calendar days, represented as a civil date.
 const floor=Math.floor,a=y%19,b=floor(y/100),c=y%100;
 const d=floor(b/4),e=b%4,f=floor((b+8)/25),g=floor((b-f+1)/3);
 const h=(19*a+b-d-g+15)%30,i=floor(c/4),k=c%4;
 const l=(32+2*e+2*i-h-k)%7,m=floor((a+11*h+22*l)/451);
 const n=h+l-7*m+114;
 return Date.UTC(y,floor(n/31)-1,n%31+1)-2*day142
}
function closeMinutes142(civil){
 const d=new Date(civil),weekday=d.getUTCDay(),date=d.getUTCDate(),month=d.getUTCMonth()+1,y=d.getUTCFullYear();
 if(weekday===6||weekday===0)return 0;
 const special=special142[d.toISOString().slice(0,10)];
 if(special!==undefined)return special;
 // Provisional recurring pattern beyond the published calendar, not NYSE holidays.
 const observed=(m,n)=>month===m&&(date===n||weekday===5&&date===n-1||weekday===1&&date===n+1);
 if(month===1&&(date===1||date===2&&weekday===1)||observed(12,25)||civil===goodFriday142(y))return 0;
 if(weekday===1&&(((month===1||month===2)&&date>=15&&date<=21)||month===5&&date>=25||month===9&&date<=7)
    ||observed(6,19)||observed(7,4)||month===11&&weekday===4&&date>=22&&date<=28)return 720;
 if(month===11&&weekday===5&&date>=23&&date<=29||month===12&&date===24)return 735;
 return 960
}
let chicagoClock142;
function chicago142(local){
 // All session boundaries fall outside the DST gap and overlap. Ask the device's
 // IANA time-zone database separately for each boundary, including Sundays.
 chicagoClock142??=new Intl.DateTimeFormat("en-US",{timeZone:"America/Chicago",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
 const fields={};
 for(const p of chicagoClock142.formatToParts(new Date(local)))if(p.type!=="literal")fields[p.type]=Number(p.value);
 const wall=Date.UTC(fields.year,fields.month-1,fields.day,fields.hour%24,fields.minute);
 return local+(local-wall)
}
let cached142=null;
function market142(now=Date.now()){
 if(cached142&&cached142.from<=now&&now<(cached142.until||cached142.nextOpen))return cached142;
 const today=Math.floor(now/day142)*day142;
 let from=-Infinity,until=0;
 for(let i=-8;i<=10;i++){
  const civil=today+i*day142,mins=closeMinutes142(civil);
  if(!mins)continue;
  const open=chicago142(civil-day142+17*3600000);
  if(open>now)return cached142={from,until,nextOpen:open};
  const close=chicago142(civil+mins*60000);
  if(now<close){from=open;until=close}
  else {from=close;until=0}
 }
 throw Error("거래 일정을 계산하지 못했습니다.")
}
function reopen142(ms){
 const str=new Date(ms+9*3600000).toISOString();
 return str.slice(5,10).replace("-","/")+" "+str.slice(11,16)+" (한국시간)"
}
