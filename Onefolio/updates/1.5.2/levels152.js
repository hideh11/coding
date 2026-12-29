function Levels152({levels,range,onRange,price,onJump,snapshot}){
 const h=A.createElement;
 const names=[["support","지지 후보"],["resistance","저항 후보"],["squeezeUp","SQ↑ 상방"],["squeezeDown","SQ↓ 하방"],["pain","MP 맥스페인"]];
 const gap=v=>{if(!v||!validSpot152(price))return "—";const pct=100*(v/price-1);return (pct>0?"+":"")+fmt149(pct,2)+"%"};
 const label=n=>fmt149(n,3);
 return h("section",{className:"panel levels152"},
   h("div",{className:"head152"},h("h3",null,"관찰 가격대"),
     h("select",{"aria-label":"현재가 주변 범위",value:range,onChange:e=>onRange(+e.target.value)},
       [2,5,10].map(x=>h("option",{value:x,key:x},"현재가 ±"+x+"%")))),
   h("div",{className:"tiles152"},names.map(([key,name])=>{
     const k=levels[key],meta=levels.details[key];
     const flat=key==="pain"&&levels.painHigh!==k;
     const why=!k?"—":key==="pain"?"만기 전체 · 내재가치 합 최소":key.startsWith("squeeze")?
       "감마 비중 "+fmt149(meta.weight,1)+"%":(key==="support"?"풋 ":"콜 ")+fmt149(meta.oi,0)+"계약";
     return h("button",{key,type:"button","data-marker":key,disabled:!k,onClick:()=>onJump(k)},
       h("span",null,name),h("strong",null,k?label(k)+(flat?"~"+label(levels.painHigh):""):"—"),
       h("small",null,why),k&&h("em",null,flat?gap(k)+"~"+gap(levels.painHigh):gap(k)));
   })),
   h("div",{className:"head152 net152"},h("span",null,"만기 순 GEX"),h("strong",null,compact149(snapshot.gex)+" USD / 1%")),
   h("small",null,"양쪽 확인 "+snapshot.covered+" / "+snapshot.rows.length+"개 행사가 · 콜(+) 풋(−) 가정"),
   h("p",null,"SQ는 외가격 감마가 집중된 관찰 후보입니다. 돌파 여부와 거래량을 함께 확인하세요."));
}
function Help152(){
 const h=A.createElement;
 const paragraph=(label,body)=>h("div",{className:"explain152",key:label},h("strong",null,label),h("p",null,body));
 return h("details",{className:"help152"},
   h("summary",null,"도움말 · OI와 GEX를 매매에 참고하는 법"),
   paragraph("차트 조작","차트 안을 위아래로 끌어 행사가를 탐색하고 막대를 누르면 해당 행사가의 콜·풋 거래량이 바뀝니다. 미결제약정 추이에서 ‘행사가’ 탭을 누르면 그 행사가만 비교할 수 있습니다. 상단 기초자산 가격을 누르면 노란 현재가 선으로 돌아갑니다. 아래 관찰 가격대를 누르면 그 행사가로 이동합니다."),
   paragraph("거래량과 미결제약정(OI)","거래량은 그날 거래된 계약 수, OI는 정산 후 남아 있는 계약 수입니다. 양쪽 모두 신규면 OI가 늘고 양쪽 모두 청산하면 줄어듭니다. 한쪽만 신규면 OI는 그대로입니다. 행사와 만기도 OI에 영향을 줍니다."),
   paragraph("가격과 OI의 네 가지 조합","한 계약에는 매수자와 매도자가 함께 있습니다. 가격과 OI만으로 순매수, 신규 매도, 기관 거래를 가려낼 수 없습니다. 다음은 같은 만기에서 두 시점에 모두 있었던 계약의 비교입니다."),
   ...cases152.map(c=>paragraph(c.title,c.text)),
   paragraph("풋월·콜월과 지지·저항","풋월과 콜월은 해당 만기 전체에서 각 OI가 가장 큰 행사가입니다. 지지 후보는 설정 범위 안에서 현재가 아래 풋 OI가 최대인 곳, 저항 후보는 위쪽 콜 OI가 최대인 곳입니다. 동률이면 가까운 곳을 표시합니다. 지지선 아래에서 종가가 유지되거나 저항 돌파 후 되돌림에서 가격이 지켜지면 기존 해석을 다시 검토하세요."),
   paragraph("순 감마 노출(GEX)","기초자산 가격이 1% 변할 때 델타의 달러 노출 변화량을 추정합니다. 옵션 감마에 OI, 승수 100, 기초자산 가격의 제곱과 0.01을 곱합니다. 콜에서 풋을 빼며 양쪽 OI가 모두 있는 행사가만 합칩니다. 양의 GEX 최대는 콜 노출이 풋보다 가장 큰 곳, 음의 GEX 최대는 풋 노출이 콜보다 가장 큰 곳입니다. 최근 30일 일별 수익률의 연환산 변동성, 배당률 0을 사용한 모형값입니다."),
   paragraph("감마 부호와 헤지","실제 헤지 주체가 양의 감마를 보유하면 오를 때 팔고 내릴 때 사는 헤지가 변동을 줄일 수 있습니다. 음의 감마일 때는 반대 방향의 헤지가 움직임을 키울 수 있습니다. 이 화면의 부호는 가정이며 딜러의 실제 보유 방향은 알 수 없습니다."),
   paragraph("SQ↑·SQ↓ 스퀴즈 관찰","기초자산 위쪽 외가격 콜과 아래쪽 외가격 풋을 따로 봅니다. 범위 안에서 OI가 양수이고 양쪽 감마를 계산할 수 있는 행사가가 3개 이상일 때, 해당 방향의 감마 노출 1위가 전체의 10% 이상이면서 평균의 1.5배 이상이면 표시합니다. SQ는 가격이 그쪽으로 움직일 때의 민감도입니다. 방향이나 발생 확률을 예측하지 않습니다. 거래량을 동반한 돌파와 재시험을 확인하고 바로 되돌아오면 추격을 보류하세요."),
   paragraph("MP 맥스페인","각 행사가에서 만기 결제된다고 가정해 전체 콜·풋의 내재가치에 OI와 승수를 곱한 합이 최소가 되는 가격입니다. 동률이면 구간을 표시합니다. MP↑는 하단, MP↓는 상단입니다. 프리미엄, 다른 만기와 헤지 손익은 빠집니다. 만기 직전 가격이 몰리는지 살펴보는 참고값이며 수렴은 보장되지 않습니다."),
   paragraph("추이와 풋콜비","OCC 자료는 전 거래일 정산 기준으로 공개됩니다. 파일에 정산일이 없어 미국 동부 조회일과 직전 거래일 종가를 짝짓습니다. 오전 갱신 전이나 자료 지연 시 날짜가 어긋날 수 있습니다. 조회한 날에 선택한 만기와 가까운 만기 8개를 기기에 기록합니다. 같은 날은 최신 값으로 갱신하며 만기당 최대 60회, 기기 전체 64개 종목·만기 조합과 25만 행 한도에서 오래된 기록부터 정리합니다. 날짜가 떨어져 있으면 두 관측 사이의 누적 변화입니다. 풋콜비는 풋 OI를 콜 OI로 나눈 값입니다. 1을 넘으면 풋이 더 많지만 헤지나 스프레드가 포함될 수 있습니다."),
   paragraph("외가격 거래량과 다음 OI","비교일 종가보다 높은 콜과 낮은 풋이 외가격입니다. 선택한 계약의 직전 최대 20개 유효 일별 거래량 평균을 씁니다. 5개 이상 있고 평균이 양수일 때, 100계약 이상이며 평균의 3배 이상이면 거래량 급증으로 봅니다. 이어 공개된 OI가 100계약 이상, 20% 이상 늘면 동시 관측으로 표시합니다. 직전 OI가 0이면 100계약 기준만 씁니다. 거래량보다 OI 증가가 크면 판단을 보류합니다."),
   paragraph("매매 전 확인","표시 기준은 앱의 탐색 규칙입니다. 만기 교체·실적 발표·배당·기업행사와 호가 간격을 확인하세요. 한 가지 지표에 의존하지 말고 예상과 다른 경우의 정리 기준과 감당할 손실을 먼저 정하세요. 특히 만기 당일에는 가격 민감도가 빠르게 변합니다."));
}
