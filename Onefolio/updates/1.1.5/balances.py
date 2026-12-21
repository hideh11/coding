"""Split verified KIS KRW balances without counting collateral or notional twice.

Field reference: koreainvestment/open-trading-api, examples_llm/
domestic_stock/inquire_balance, overseas_stock/inquire_present_balance,
domestic_futureoption/inquire_balance, overseas_futureoption/inquire_deposit.
"""
HELPERS = r"""
function one115StockValue(domestic,positions,balances){
  if(!Number.isFinite(domestic))return null;
  let total=domestic;
  for(const item of positions){
    const qty=qe(item.cblc_qty13);
    if(qty===0)continue;
    if(qty===null||item.buy_crcy_cd!=="USD")return null;
    const value=av(item);
    const last=qe(item.ovrs_now_pric1);
    if(last>0&&Number.isFinite(value)&&Math.abs(last*qty-value)>Math.max(0.05,Math.abs(last*qty)*0.03))return null;
    const primary=qe(item.bass_exrt);
    const rate=primary>0?primary:qe(balances.find(x=>x.crcy_cd==="USD")?.frst_bltn_exrt);
    if(!Number.isFinite(value)||!(rate>0))return null;
    total+=value*rate;
  }
  return Number.isFinite(total)?Math.round(total):null;
}
function one115Parts(row){
  if(!row||row.partial||row.currency!=="KRW"||!Number.isFinite(row.totalKRW))return null;
  const total=row.totalKRW;
  if(row.allocationType==="equity"){
    const stocks=row.stockValueKRW;
    if(!Number.isFinite(stocks)||!Number.isFinite(total-stocks))return null;
    return {derivatives:0,stocks,cash:total-stocks};
  }
  if(row.allocationType==="derivative"){
    const cash=row.cashKRW;
    if(!Number.isFinite(cash)||!Number.isFinite(total-cash))return null;
    return {derivatives:total-cash,stocks:0,cash};
  }
  return null;
}
"""
def patch(s):
    def sub(old,new):
        nonlocal s
        if s.count(old)!=1:
            raise ValueError('Unexpected balance anchor: '+old)
        s=s.replace(old,new)
    sub('async function tw(e,a){',HELPERS+'async function tw(e,a){')
    sub('totalKRW:h,cashKRW:qe(f.tot_dncl_amt),holdings:r',
        'totalKRW:h,cashKRW:qe(f.tot_dncl_amt),allocationType:"equity",stockValueKRW:one115StockValue(s.KRW.marketValue,qs(c.output1),qs(c.output2)),holdings:r')
    sub('cashKRW:Da(i.dnca_cash),holdings:m',
        'cashKRW:Da(i.dnca_cash),allocationType:Da(i.dnca_sbst)||Da(i.frcr_dncl_amt)?null:"derivative",holdings:m')
    sub('cashKRW:Da(r.fm_dnca_rmnd),holdings:s',
        'cashKRW:Da(r.fm_dnca_rmnd),allocationType:r.crcy_cd&&!["TKR","KRW"].includes(String(r.crcy_cd).trim())?null:"derivative",holdings:s')
    return s
