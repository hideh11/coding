"""KIS overseas futures reads only. KIS examples_user/overseas_futureoption:
daily_ccnl (HHDFC55020100), inquire_price, inquire_asking_price.
The option series use a different request contract.
"""
def patch(s):
    def replace(old,new):
        nonlocal s
        assert s.count(old)==1,old
        s=s.replace(old,new)
    replace('async function dv(e){','''let onefolioMarketQueue=Promise.resolve(),onefolioMarketLast=-Infinity;
function onefolioMarketSlot(generation){
  const next=onefolioMarketQueue.then(async()=>{
    Xa(generation);
    const delay=onefolioMarketLast+180-performance.now();
    if(delay>0)await new Promise(done=>setTimeout(done,Math.ceil(delay)));
    Xa(generation);onefolioMarketLast=performance.now();
  });
  onefolioMarketQueue=next.catch(()=>{});
  return next;
}
async function dv(e){''')
    replace('refreshed=false)=>{if(Xa(a)','refreshed=false,marketRetry=false)=>{if(Xa(a)')
    replace('const sentToken=r;let v;try{v=await fetch(h,',r'''
      const quoteLabel=f==="GET"&&i.startsWith("/uapi/overseas-futureoption/v1/quotations/")&&
        ({HHDFC55010000:"선물 현재가",HHDFC86000000:"선물 호가",HHDFC55020100:"선물 일봉"})[m];
      if(quoteLabel){await onefolioMarketSlot(a);Xa(a)}
      const sentToken=r;let v;try{v=await fetch(h,''')
    replace('sw(e));Xa(a);return n(i,m,p,f,true)','sw(e));Xa(a);return n(i,m,p,f,true,marketRetry)')
    replace('throw new Error(uw(L,v.status,t,sentToken.accessToken));',r'''
      if(quoteLabel&&!marketRetry&&(L.msg_cd==="EGW00201"||(!L.msg_cd&&[429,500,502,503,504].includes(v.status)))){
        await new Promise(done=>setTimeout(done,1100));Xa(a);
        return n(i,m,p,f,refreshed,true);
      }
      throw new Error((quoteLabel?quoteLabel+" · ":"")+uw(L,v.status,t,sentToken.accessToken));''')
    replace('let i=await a(`/uapi/overseas-futureoption/v1/quotations/${s?"opt-daily-ccnl":"daily-ccnl"}`,s?"HHDFO55020100":"HHDFC55020100",{SRS_CD:n.symbol,EXCH_CD:n.exchange,QRY_CNT:String(Math.min(100,Number(l.count)||100)),START_DATE_TIME:"",CLOSE_DATE_TIME:"",QRY_TP:"Q",QRY_GAP:"1",INDEX_KEY:""});return bn(i.output2).filter(m=>m.data_date',r'''
let i;
if(s){
  i=await a("/uapi/overseas-futureoption/v1/quotations/opt-daily-ccnl","HHDFO55020100",{SRS_CD:n.symbol,EXCH_CD:n.exchange,QRY_CNT:String(Math.min(100,Number(l.count)||100)),START_DATE_TIME:"",CLOSE_DATE_TIME:"",QRY_TP:"Q",QRY_GAP:"1",INDEX_KEY:""});
}else{
  const maxCount=Math.max(1,Math.min(100,Math.floor(Number(l.count)||100))),rows=new Map(),keys=new Set(),endDate=mt();
  let key="";
  for(let page=0;page<3&&rows.size<maxCount;page++){
    const part=await a("/uapi/overseas-futureoption/v1/quotations/daily-ccnl","HHDFC55020100",{
      SRS_CD:n.symbol.trim(),EXCH_CD:n.exchange,START_DATE_TIME:"",CLOSE_DATE_TIME:endDate,
      QRY_TP:key?"P":"Q",QRY_CNT:String(Math.min(40,maxCount-rows.size)),QRY_GAP:"",INDEX_KEY:key
    });
    const before=rows.size;
    for(const bar of bn(part.output2)){
      if(/^\d{8}$/.test(String(bar.data_date))&&Da(bar.last_price)!=null)rows.set(String(bar.data_date),bar);
    }
    key=String(da(part.output1)?.index_key??"");
    if(rows.size===before||!key.trim()||keys.has(key))break;
    keys.add(key);
  }
  i={output2:[...rows.values()].sort((a,b)=>String(b.data_date).localeCompare(String(a.data_date))).slice(0,maxCount)};
}
return bn(i.output2).filter(m=>m.data_date''')
    return s
