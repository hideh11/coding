// HHDFO55020200 uses Korean calendar dates, including early Saturday for
// Friday CME trades (KIS OESU24 C5600 sample, 20240824 024037). This is NOT
// the US exchange date or the date on which the chart request completed.
function tickTime154(row,meta){
  const day=String(row.data_date??"").trim(),time=String(row.data_time??"").trim();
  if(!/^20\d{6}$/.test(day)||!/^([01]\d|2[0-3])[0-5]\d[0-5]\d$/.test(time))return null;
  const civil=Date.UTC(+day.slice(0,4),+day.slice(4,6)-1,+day.slice(6),
                       +time.slice(0,2),+time.slice(2,4),+time.slice(4));
  if(new Date(civil).toISOString().slice(0,10).replaceAll("-","")!==day)return null;
  let offset;
  for(const value of [meta.utc_offset,meta.time_zone,row.utc_offset,row.time_zone]){
    const zone=String(value??"").trim();
    if(!zone)continue;
    const part=/^([+-])(0\d|1[0-4]):?([0-5]\d)$/.exec(zone);
    const minutes=zone==="Asia/Seoul"||zone==="KST"?540:zone==="UTC"||zone==="Z"?0:
      part?(part[1]==="-"?-1:1)*(+part[2]*60+Number(part[3])):NaN;
    if(!Number.isFinite(minutes)||Math.abs(minutes)>840||offset!=null&&minutes!==offset)return null;
    offset=minutes;
  }
  return civil-(offset??540)*60000;
}

// Read-only execution observations for the index model. Neither this stream
// nor its prices are used for option display, portfolio marking or orders.
async function tickRequest154(item,account,send){
  if(!volumeAccess152(account)||item?.kind!=="option-us"||item.exchange!=="CME"||
     item.currency!=="USD"||item.optionUnderlyingType!=="future"||item.optionType!=="call"||
     !["ES","NQ"].includes(item.underlying))throw Error("해외옵션 체결 조회 불가");
  const listing=listing148,epoch=tn(),scale=optionScale148(item);
  const front=listing.front.get(item.underlying),contract=listing.options.get(item.symbol);
  const expiry=listing.chains.get(front)?.find(row=>row.instrument===contract)?.expiryMs;
  const current=()=>epoch===tn()&&listing===listing148&&listing.session===market142().from&&
    Date.now()<expiry&&scale===optionScale148(item);
  if(!front||!Number.isFinite(expiry)||!Number.isFinite(scale)||scale<=0||
     item.expiry!==contract.expiry||!current())throw Error("최근월 옵션 확인 불가");
  const payload=await send("/uapi/overseas-futureoption/v1/quotations/opt-tick-ccnl","HHDFO55020200",
    {SRS_CD:contract.symbol,EXCH_CD:contract.exchange,QRY_CNT:"40",START_DATE_TIME:"",
     CLOSE_DATE_TIME:"",QRY_TP:"Q",QRY_GAP:"",INDEX_KEY:""});
  if(!current())return null;
  const meta=Array.isArray(payload?.output1)?payload.output1[0]:payload?.output1;
  const rows=payload?.output2;
  if(!meta||!Array.isArray(rows)||!rows.length||rows.length>40||
     (meta.last_n_cnt!=null&&Number(meta.last_n_cnt)!==1))return null;
  const now=Date.now(),ymd=local141("America/Chicago",expiry).slice(0,10).replaceAll("-","");
  for(const line of [meta,...rows]){
    if(!line||typeof line!=="object")return null;
    identity151(contract,line);
    if(line.expr_date&&String(line.expr_date).trim().replaceAll("-","")!==ymd)return null;
  }
  let latest=null;
  for(const row of rows){
    const observedMs=tickTime154(row,meta);
    if(observedMs==null||observedMs>now||now-observedMs>7*day142||
       observedMs>=expiry||!market142(observedMs).until)continue;
    const trade=level151(row.last_price,row.last_qntt,scale);
    if(!Number.isSafeInteger(trade?.quantity))continue;
    // The API emits oldest to newest. For trades in the same second, use
    // the final row. Never take a price and timestamp from separate rows.
    if(!latest||observedMs>=latest.observedMs)latest={symbol:contract.symbol,observedMs,tradePrice:trade.price};
  }
  return latest;
}
