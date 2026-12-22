"""Record current estimates with scope metadata without changing trade balances."""
def patch(s):
 def change(a,b,n=1):
  nonlocal s
  assert s.count(a)==n,(a,s.count(a))
  s=s.replace(a,b)
 change('return {...value,estimated127:true,partial:true,note:', 'return {...value,stale133:!!r.estimated127,estimated127:true,partial:true,note:')
 change('brokerTotal129:total,cashKRW:', 'incomplete133:!!(l.partial||morePartial||c?.__more||unknown),brokerTotal129:total,cashKRW:')
 change('function onefolioAssetAppend(state, balances, when, id){','''function recordParts133(row){
  if(!row||row.stale133||row.cached129||row.missing129||row.incomplete133)return null;
  if(!row.estimated127)return one115Parts(row);
  const stock=row.stocks129&&row.allocationType==="equity"&&Number.isFinite(row.stockValueKRW)&&row.holdings?.length;
  const option=row.allocationType==="derivative"&&row.holdings?.some(h=>h.usedLast127);
  if(!stock&&!option)return null;
  return one115Parts({...row,partial:false})
}
function note133(rows){
  if(!rows.some(row=>row?.estimated127))return "";
  const labels=[];
  if(rows.some(r=>r?.stocks129))labels.push("주식 체결가");
  if(rows.some(r=>r?.holdings?.some(h=>h.usedLast127)))labels.push("옵션 체결가");
  if(rows.some(r=>r?.stocks129&&r.cashKRW==null))labels.push("미확인 현금 제외");
  return "추정 포함 · "+labels.join(" · ")
}
function onefolioAssetAppend(state, balances, when, id){''')
 change('if(!row || row.partial || row.estimated127 || !Number.isFinite(row.totalKRW)', 'if(!row || !Number.isFinite(row.totalKRW)')
 change('const parts=one115Parts(row);','const parts=recordParts133(row);')
 change('const previous=state.snapshots[state.snapshots.length-1];','const note=note133(balances);\n  const previous=state.snapshots[state.snapshots.length-1];')
 change('previous?.source==="live" && !previous.partial', 'previous?.source==="live" && (previous.note??"")===note && !previous.partial')
 change('source:"live",accounts,totalKRW,partial:false};','source:"live",accounts,totalKRW,partial:false,...note?{note}:{}};')
 change('function oh({snapshots,height,incomplete})','function oh({snapshots,height,incomplete,reason133})')
 change('const status=incomplete?h("div",{className:"unavailable115",children:rows.at(-1)?.r.estimate129?"추정 포함 · 자동 기록 보류":"일부 자산 미확인 · 현재 기록 보류"}):null;', '''const status=reason133?h("div",{className:"unavailable115",children:reason133}):null;''')
 change('r.estimate129?"현재 추정":r.live125?"현재":"최근 기록"):"과거 기록"', 'r.estimate129?"현재 추정":r.live125?"현재":r.note?.startsWith("추정 포함")?"최근 기록 · 추정":"최근 기록"):r.note?.startsWith("추정 포함")?"과거 기록 · 추정":"과거 기록"')
 change('row.source,row.partial?"일부자산제외":"전체"', 'row.source,row.partial?"일부자산제외":row.note?.includes("미확인 현금 제외")?"미확인 현금 제외":row.note?.startsWith("추정 포함")?"추정 포함":"전체"')
 change('summary125=stockLine125(Mn,rate118,partial125),','''reason133=!Bv||wn?null:assetCapacity?"자동 기록 중단 · 저장 한도 도달":
   Mn.length!==Zt.length||Mn.some(r=>r.cached129||r.stale133)?"계좌 잔고 재조회 필요":
   Mn.some(r=>!recordParts133(r))?"평가 자료 부족 · 다음 조회 시 재시도":null,
 summary125=stockLine125(Mn,rate118,partial125),''')
 change('incomplete:partial125&&!!Bv','incomplete:partial125&&!!Bv,reason133',2)
 return s
