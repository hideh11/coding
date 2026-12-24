"""Apply the direct-deposit display and export changes to the 1.3.8 asset chart."""

SUMMARY = r'''function parts115(record){
  // Older snapshots stored a balancing amount under "cash". Keep only their totals.
  if(record.direct139!==true||record.partial||!Number.isFinite(record.totalKRW)||
     !Array.isArray(record.accounts)||!record.accounts.length)return null;
  const sums=[0,0,0];
  let accountTotal=0;
  for(const a of record.accounts){
    if(!Number.isFinite(a?.totalKRW)||!a.parts)return null;
    accountTotal+=a.totalKRW;
    for(const [i,key] of assetKinds115.entries()){
      const v=a.parts[key];
      // A partial sum of deposits across accounts would understate the balance.
      if((key==="cash"||key==="derivatives")&&v===null){sums[i]=null;continue}
      if(!Number.isFinite(v))return null;
      if(sums[i]!==null)sums[i]+=v;
    }
  }
  if(!sums.every(v=>v===null||Number.isFinite(v)))return null;
  return Math.abs(accountTotal-record.totalKRW)<=.01?sums:null
}
function allocationNotice139(row,p){
  if(row.direct139!==true)return "이전 버전 기록 · 총액만 표시";
  if(!p)return "구성 내역 없음";
  if(p[0]===null)return "예수금 미확인 · 파생상품 순평가액과 현금 합계를 확인할 수 없습니다.";
  if(p[2]===null)return "예수금 미확인 · 현금 합계와 현금 비중 미표시";
  if(Math.abs(p[0]+p[1]+p[2]-row.totalKRW)>1)
    return row.totalKRW>0?"항목 합계와 총액이 다릅니다. 예수금은 증권사 조회액입니다.":"항목 합계와 총액이 다릅니다.";
  return ""
}
function allocationCsv115(records){
  const escape=x=>'"'+String(x).replaceAll('"','""')+'"';
  return '\uFEFF일시(UTC),총평가금액(KRW),파생상품(KRW),주식(KRW),현금(KRW),파생상품(%),주식(%),현금(%),데이터유형,부분합계,포함계좌,범위안내\r\n'+records.map(row=>{
    const p=parts115(row),blank=["","",""],notice=allocationNotice139(row,p);
    const scope=row.partial?"일부자산제외":!p?"총액만":p[2]===null?"현금 미확인":
      row.note?.includes("미확인 현금 제외")?"미확인 현금 제외":row.note?.startsWith("추정 포함")?"추정 포함":"전체";
    const percent=p&&row.totalKRW>0?p.map(v=>v===null?"":(v*100/row.totalKRW).toFixed(4)):blank;
    return [row.timestamp,row.totalKRW,...(p||blank),...percent,row.source,scope,
      escape((row.accounts??[]).map(a=>a.id).join("|")),escape([row.note,notice].filter(Boolean).join(" · "))].join(",")
  }).join("\r\n")
}
'''


def patch(s):
    start = s.index("const assetKinds115=")
    end = s.index("function XL(", start)
    chart = s[start:end]
    chart = chart[:chart.index("function parts115(")] + SUMMARY + chart[chart.index("function stack115("):]

    def change(before, after):
        nonlocal chart
        if chart.count(before) != 1:
            raise ValueError("Unexpected 1.3.8 chart fragment: " + before)
        chart = chart.replace(before, after)

    change('"현금·정산분"', '"현금"')
    change('amounts.map(amount=>{', 'amounts.map(amount=>{\n      if(amount===null)return null;')
    change('bands.forEach(([a,b],k)=>{if(a!==b)',
           'bands.forEach((band,k)=>{if(!band)return;const [a,b]=band;if(a!==b)')
    change('const now=rows[idx],hasPct=amounts&&r.totalKRW>0;',
           'const now=rows[idx],hasPct=amounts&&r.totalKRW>0,notice=allocationNotice139(r,amounts);')
    change('children:money(v)}),h("small",{children:hasPct?',
           'children:v===null?"미확인":money(v)}),h("small",{children:hasPct&&v!==null?')
    change('h("div",{className:"unavailable115",children:"구성 내역 없음"}),',
           'null,\n notice&&h("div",{className:"unavailable115",children:notice}),')
    return s[:start] + chart + s[end:]
