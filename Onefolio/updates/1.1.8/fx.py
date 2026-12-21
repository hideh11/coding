"""Onefolio KIS USD/KRW ingestion for 1.1.8."""
HELPERS = '''
function one118FxNumber(value){
  const raw=String(value??"").trim();
  if(!/^(?:\\d+|\\d{1,3}(?:,\\d{3})+)(?:\\.\\d+)?$/.test(raw))return null;
  const number=Number(raw.replaceAll(",",""));
  return Number.isFinite(number)&&number>0?number:null;
}
function one118StockFx(result){
  for(const item of qs(result.output1)){
    if(String(item?.buy_crcy_cd).trim()!=="USD")continue;
    const rate=one118FxNumber(item.bass_exrt);
    if(rate!==null)return rate;
  }
  for(const item of qs(result.output2)){
    if(String(item?.crcy_cd).trim()!=="USD")continue;
    const rate=one118FxNumber(item.frst_bltn_exrt);
    if(rate!==null)return rate;
  }
  return null;
}
// The derivatives deposit endpoint only supplies amounts. Fetch the USD
// daily conversion rate from a KIS US quote, never the security's price.
async function one118QuoteFx(account,request){
  const env=account.environment==="paper"?"paper":"live";
  const previous=one118QuoteFx[env];
  const age=Date.now()-previous?.at;
  if(age>=0&&age<30000)return previous.rate;
  let timer;
  try{
    const data=await Promise.race([
      request("/uapi/overseas-price/v1/quotations/price-detail","HHDFS76200200",{AUTH:"",EXCD:"NAS",SYMB:"TSLA"}),
      new Promise(resolve=>{timer=setTimeout(()=>resolve(null),4000)})
    ]);
    const row=ft(data?.output);
    if(String(row?.curr).trim()!=="USD")return null;
    const rate=one118FxNumber(row.t_rate);
    if(rate!==null)one118QuoteFx[env]={at:Date.now(),rate};
    return rate;
  }catch{return null}finally{clearTimeout(timer)}
}
'''

def patch(s):
    changes=[
        ('function one115Parts(row){',HELPERS+'function one115Parts(row){'),
        ('cashKRW:qe(ft(l.result.output2).dnca_tot_amt)','usdKrw118:null,cashKRW:qe(ft(l.result.output2).dnca_tot_amt)'),
        ('cashKRW:qe(f.tot_dncl_amt)','usdKrw118:one118StockFx(c)??await one118QuoteFx(e,a),cashKRW:qe(f.tot_dncl_amt)'),
        ('cashKRW:Da(i.dnca_cash)','usdKrw118:await one118QuoteFx(e,a),cashKRW:Da(i.dnca_cash)'),
        ('cashKRW:Da(r.fm_dnca_rmnd)','usdKrw118:await one118QuoteFx(e,a),cashKRW:Da(r.fm_dnca_rmnd)'),
    ]
    for old,new in changes:
        if s.count(old)!=1:
            raise ValueError((old,s.count(old)))
        s=s.replace(old,new)
    return s
