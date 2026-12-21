(function () {
'use strict';
const $ = id => document.getElementById(id);
const YEAR = 365 * 24 * 60 * 60 * 1000;
const state = { observed: null, manualSpot: false, manualIV: false, example: false, request: 0, calculation: null, path: null, loadedContract: null };
const type = () => document.querySelector('input[name="type"]:checked').value;
const finite = n => typeof n === 'number' && Number.isFinite(n);
const format = (n, digits = 4) => finite(n) ? new Intl.NumberFormat('ko-KR', {minimumFractionDigits: 0, maximumFractionDigits: digits}).format(n) : '—';
const percent = n => finite(n) ? (n > 0 ? '+' : '') + format(n, 2) + '%' : '—';
const safeText = (id, value) => { $(id).textContent = value; };
function showMessage(text, kind) { const el = $('global-message'); el.textContent = text; el.className = 'notice' + (kind === 'example' ? ' example' : ''); el.hidden = !text; }
function parts(date, zone) { const out = {}; new Intl.DateTimeFormat('en-CA', {timeZone: zone, year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23'}).formatToParts(date).forEach(p => { if (p.type !== 'literal') out[p.type] = p.value; }); return out; }
function localString(date, zone) { const p=parts(date,zone); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`; }
function utcFromLocal(value, zone) {
 if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) throw new Error('평가시각과 만기일·시각을 올바르게 입력하세요.');
 const wanted=Date.parse(value+':00Z'); if(!Number.isFinite(wanted))throw new Error('유효한 날짜와 시각을 입력하세요.');
 let guess=wanted;
 for(let i=0;i<4;i++){ const p=parts(new Date(guess),zone); const represented=Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`); const correction=wanted-represented; guess+=correction; if(!correction)break; }
 if(localString(new Date(guess),zone)!==value)throw new Error('선택한 시간대에 존재하지 않는 시각입니다. 서머타임 전환 시각을 확인하세요.');
 return guess;
}
function asDate(value) { if(value == null || value === '')return null; const v = typeof value === 'number' ? (value < 1e12 ? value * 1000 : value) : value; const d=new Date(v); return Number.isFinite(d.getTime()) ? d : null; }
function dateLabel(value, detail=true) { if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value))return value+(detail?' · EOD (시각 미제공)':''); const d=asDate(value); if(!d)return '시각 미제공'; return new Intl.DateTimeFormat('ko-KR',{timeZone:$('timezone').value,year:'numeric',month:'2-digit',day:'2-digit',...(detail?{hour:'2-digit',minute:'2-digit',hourCycle:'h23'}:{})}).format(d); }
function contractKey() {return [ $('symbol').value.trim().toUpperCase(),type(),$('strike').value,$('expiry').value].join('|');}
function clearResults() { state.calculation=null;state.path=null;$('result-content').hidden=true;$('empty-result').hidden=false;$('path-content').hidden=true;$('path-empty').hidden=false;$('path-error').hidden=true; }
function setNow() { $('valuation').value=localString(new Date(),$('timezone').value); clearResults(); }
function defaultDates() { setNow(); const current=parts(new Date(),$('timezone').value); let year=Number(current.year),month=Number(current.month)-1; let day; for(let i=0;i<2;i++){const first=new Date(Date.UTC(year,month,1));day=1+(5-first.getUTCDay()+7)%7+14; if(Date.UTC(year,month,day,21)>Date.now())break;month++;} const date=new Date(Date.UTC(year,month,day,12));$('expiry').value=date.toISOString().slice(0,10); }
function fieldNumber(id, allowZero=false, allowNegative=false) { const el=$(id), raw=el.value.trim(); const n=Number(raw); if(raw===''||!Number.isFinite(n)||(!allowNegative&&(allowZero?n<0:n<=0))){el.setAttribute('aria-invalid','true');el.focus();throw new Error(`${el.labels?.[0]?.childNodes[0]?.textContent?.trim() || id} 값을 확인하세요.`);}return n; }
function readParams() {
 const zone=$('timezone').value; const valuation=utcFromLocal($('valuation').value,zone); const expiry=utcFromLocal($('expiry').value+'T'+$('expiry-time').value,zone);
 if(expiry<valuation)throw new Error('만기가 평가시각보다 이전입니다. 과거 자료라면 평가시각을 해당 자료의 시점으로 변경하세요.');
 const p={spot:fieldNumber('spot'),strike:fieldNumber('strike'),volatility:fieldNumber('volatility',true)/100,rate:fieldNumber('rate',true,true)/100,dividend:fieldNumber('dividend',true,true)/100,time:(expiry-valuation)/YEAR,type:type()};
 if(p.time>30)throw new Error('만기는 평가시각으로부터 30년 이내로 입력하세요.');
 if(p.volatility>10)throw new Error('IV는 0%~1,000% 범위에서 입력하세요.');
 return {p,valuation,expiry,zone};
}
function calculate(event) {
 if(event)event.preventDefault();$('form-error').hidden=true;document.querySelectorAll('[aria-invalid]').forEach(e=>e.removeAttribute('aria-invalid')); clearResults();
 try {
  if(!window.OptionMath)throw new Error('계산 엔진을 불러오지 못했습니다. 앱을 다시 실행하세요.');
  const result=readParams(), greeks=OptionMath.bs(result.p); state.calculation={...result,greeks};
  $('empty-result').hidden=true;$('result-content').hidden=false;
  safeText('price',format(greeks.price));safeText('days-left',format(result.p.time*365,2));
  for(const key of ['delta','gamma','theta','vega','rho'])safeText(key,format(greeks[key],key==='gamma'?6:5));
  safeText('result-type',`${type()==='call'?'콜':'풋'} · 유럽형 모델`);
  safeText('price-caption',(state.observed?.currency || '기초자산 표시 통화')+' · 기초자산 1단위당 프리미엄');
  renderPath();
 } catch(err){$('form-error').textContent=err.message||'입력을 확인하세요.';$('form-error').hidden=false;}
}
function rowStatus(point) { if(point.status==='range')return (finite(point.lowerSpot)?format(point.lowerSpot,3):'0')+((point.upperSpot===Infinity||point.upperSpot===null)?' 이상':'~'+format(point.upperSpot,3)); if(finite(point.spot))return format(point.spot,3); if(point.status==='undefined')return '단일값 없음';if(point.status==='boundary')return '경계값';return '달성 불가'; }
function renderPath() {
 $('path-error').hidden=true;$('path-content').hidden=true;$('path-empty').hidden=false;state.path=null;
 if(!state.calculation)return;
 try {
  const c=state.calculation; const raw=$('target-return').value.trim(), r=Number(raw)/100;
  if(raw===''||!Number.isFinite(r)||r< -1)throw new Error('목표 옵션 수익률은 −100% 이상인 유한한 수치로 입력하세요.');
  let base=c.greeks.price;
  if($('premium-mode').value==='manual'){base=Number($('entry-premium').value);if(!$('entry-premium').value.trim()||!finite(base)||base<=0)throw new Error('실제 매수 프리미엄을 0보다 크게 입력하세요.');}
  if(base<=1e-12)throw new Error('기준 프리미엄이 0이면 수익률을 정의할 수 없습니다. 실제 매수가를 입력하거나 옵션 조건을 바꾸세요.');
  const paths=OptionMath.targetPaths(c.p,base,[r],48); const path=paths[0];state.path={...path,base};
  $('path-empty').hidden=true;$('path-content').hidden=false;
  safeText('target-premium',format(path.targetPremium));const last=path.points[path.points.length-1];safeText('expiry-spot',rowStatus(last));safeText('expiry-change',finite(last.spot)?percent((last.spot/c.p.spot-1)*100):'—');
  safeText('premium-hint',`${$('premium-mode').value==='theory'?'현재 이론가':'직접 입력 매수가'} ${format(base)} 대비 ${percent(r*100)} · 수수료 제외`);
  const boundary=path.points.some(p=>!finite(p.spot));
  safeText('path-note',boundary?'단일 필요 주가가 없거나 달성 불가능한 구간은 선을 표시하지 않습니다. −100% 목표의 만기 손실은 한 주가가 아닌 구간에서 발생할 수 있습니다.':($('show-greeks').checked?'청록색: 날짜별 재계산 · 주황색 점선: 현재 Δ·Γ·Θ 근사. 근사선은 미래 주가 예측이 아닙니다.':'IV·금리·배당 고정. 선 위의 주가는 해당 시점에서 목표 프리미엄을 만드는 조건부 계산값입니다.'));
  drawChart();drawTable();
 }catch(err){$('path-error').textContent=err.message||'목표 수익률 조건을 확인하세요.';$('path-error').hidden=false;}
}
function elementNS(name,attrs,text){const e=document.createElementNS('http://www.w3.org/2000/svg',name);Object.entries(attrs||{}).forEach(([k,v])=>e.setAttribute(k,v));if(text!==undefined)e.textContent=text;return e;}
function drawChart(){
 if(!state.path)return;const svg=$('path-chart');svg.replaceChildren();const c=state.calculation,pts=state.path.points,show=$('show-greeks').checked;const width=700,height=290,left=56,right=16,top=18,bottom=36;const values=[c.p.spot,...pts.map(p=>p.spot),...(show?pts.map(p=>p.greekSpot):[])].filter(finite);
 let min=Math.min(...values),max=Math.max(...values),pad=Math.max((max-min)*.15,c.p.spot*.015,.01);min=Math.max(0,min-pad);max+=pad;
 const x=t=>left+(width-left-right)*(c.p.time? t/c.p.time:0);const y=v=>top+(height-top-bottom)*(max-v)/(max-min);
 for(let i=0;i<5;i++){const v=min+(max-min)*i/4,yy=y(v);svg.appendChild(elementNS('line',{x1:left,y1:yy,x2:width-right,y2:yy,stroke:'#e9efea','stroke-dasharray':'3 5'}));svg.appendChild(elementNS('text',{x:left-9,y:yy+3,'text-anchor':'end',fill:'#93a597','font-size':10},format(v,2)));}
 for(let i=0;i<5;i++){const t=c.p.time*i/4,xx=x(t),d=new Date(c.valuation+t*YEAR);const label=new Intl.DateTimeFormat('ko-KR',{timeZone:c.zone,month:'numeric',day:'numeric'}).format(d);svg.appendChild(elementNS('text',{x:xx,y:height-10,'text-anchor':i===0?'start':i===4?'end':'middle',fill:'#93a597','font-size':10},label));}
 svg.appendChild(elementNS('line',{x1:left,y1:y(c.p.spot),x2:width-right,y2:y(c.p.spot),stroke:'#a4b4a7','stroke-dasharray':'5 5'}));
 function pathFor(key){let d='',continuing=false;pts.forEach(p=>{if(!finite(p[key])){continuing=false;return;}d+=(continuing?' L ':' M ')+x(p.elapsedYears).toFixed(2)+' '+y(p[key]).toFixed(2);continuing=true;});return d;}
 svg.appendChild(elementNS('path',{d:pathFor('spot'),fill:'none',stroke:'#168a80','stroke-width':3,'stroke-linecap':'round','stroke-linejoin':'round'}));
 if(show)svg.appendChild(elementNS('path',{d:pathFor('greekSpot'),fill:'none',stroke:'#cf9452','stroke-width':2,'stroke-dasharray':'6 5','stroke-linecap':'round'}));
 pts.forEach((p,i)=>{if(!finite(p.spot))return;if(i===0||i===pts.length-1||i%8===0){const circle=elementNS('circle',{cx:x(p.elapsedYears),cy:y(p.spot),r:3.5,fill:'#fff',stroke:'#168a80','stroke-width':2});circle.appendChild(elementNS('title',{},dateLabel(c.valuation+p.elapsedYears*YEAR,false)+' · '+format(p.spot,4)));svg.appendChild(circle);}});
 $('chart-wrap').setAttribute('aria-label',`목표 수익률 ${percent(state.path.returnRate*100)}의 날짜별 필요 주가. 정확한 값은 아래 표에 있습니다.`);
}
function drawTable(){
 const body=$('path-table');body.replaceChildren();const show=$('show-greeks').checked;document.querySelectorAll('.greek-column').forEach(e=>e.hidden=!show);const c=state.calculation;
 state.path.points.forEach((point,i,all)=>{if(i%4!==0&&i!==all.length-1)return;const row=document.createElement('tr');const values=[dateLabel(c.valuation+point.elapsedYears*YEAR,false),format(point.remainingYears*365,1)+'일',rowStatus(point),finite(point.spot)?percent((point.spot/c.p.spot-1)*100):'—'];if(show)values.push(finite(point.greekSpot)?format(point.greekSpot,3):'해 없음');values.forEach(v=>{const td=document.createElement('td');td.textContent=v;row.appendChild(td);});body.appendChild(row);});
}
function providerHint(){const p=$('provider').value;$('token-field').hidden=p!=='marketdata';$('snapshot-field').hidden=p!=='archive';safeText('provider-hint',p==='marketdata'?'무료 개인 키: 24시간 이상 지연·하루 100 크레딧. 키 없는 AAPL 조회는 공급원이 허용하는 데모 범위에서만 가능합니다.':p==='archive'?'키 없는 공개 아카이브는 과거 자료입니다. 실제 최신 시세·현재 거래 가능한 만기 제공을 보장하지 않습니다.':'수동으로 값을 입력합니다. 실시간 시세나 관측 IV로 표시되지 않습니다.');}
function renderObserved(){const d=state.observed;if(!d){safeText('data-source','시장 데이터 미조회');safeText('data-badge','입력 대기');safeText('observed-spot','—');safeText('spot-time','조회한 데이터의 출처와 기준 시각이 표시됩니다.');safeText('iv-source','관측 IV 없음 · 자동으로 HV로 대체하지 않습니다.');$('apply-spot').hidden=true;$('apply-iv').hidden=true;$('data-messages').replaceChildren();return;}
 safeText('data-source',d.source||'공개 자료');safeText('data-badge',d.isDemo?'공급원 데모':$('provider').value==='archive'?'과거 자료':'지연 가능');safeText('observed-spot',finite(d.spot)?format(d.spot):'미제공');safeText('spot-time',`${d.symbol||$('symbol').value} · ${d.currency||''} · 관측 ${dateLabel(d.spotAsOf)}`);safeText('iv-source',finite(d.volatility)?`IV ${format(d.volatility*100,3)}% · ${d.ivSource||d.source||'공급원'} · ${dateLabel(d.ivAsOf)}`:'해당 계약의 관측 IV 없음 · 직접 입력이 필요합니다.');$('apply-spot').hidden=!finite(d.spot);$('apply-iv').hidden=!finite(d.volatility);$('data-messages').replaceChildren();(d.messages||[]).forEach(message=>{const p=document.createElement('p');p.textContent=String(message);$('data-messages').appendChild(p);});
 const stamp=asDate(d.spotAsOf);if(stamp&&Math.abs(Date.now()-stamp.getTime())>36*3600000){const p=document.createElement('p');p.textContent='현재보다 36시간 이상 지난 관측값입니다. 현재 주가로 오인하지 마세요.';$('data-messages').appendChild(p);}
}
async function loadData(){
 const id=++state.request,key=contractKey(),symbol=$('symbol').value.trim().toUpperCase();$('symbol').value=symbol;
 if($('provider').value==='manual'){showMessage('수동 입력 모드입니다. 현재가·행사가·IV를 직접 입력한 뒤 계산하세요.');return;}
 if(!symbol){showMessage('종목 코드를 입력하세요.');return;}
 if(!window.OptionData?.load){showMessage('데이터 연결 모듈을 불러오지 못했습니다. 수동 계산은 계속 사용할 수 있습니다.');return;}
 $('load-data').disabled=true;$('load-data').textContent='조회 중…';showMessage('');
 try{
  const d=await OptionData.load({symbol,strike:$('strike').value.trim()?Number($('strike').value):null,expiry:$('expiry').value,type:type(),provider:$('provider').value,token:$('token').value.trim(),snapshotDate:$('snapshot-date').value||null,rate:Number($('rate').value)/100,dividend:Number($('dividend').value)/100});
  if(id!==state.request||key!==contractKey())return;
  state.example=false;state.observed=d;state.loadedContract=key;renderObserved();
  if(finite(d.spot)&&(!state.manualSpot||!$('spot').value.trim())){$('spot').value=String(d.spot);state.manualSpot=false;safeText('spot-mode','관측값 적용');}
  if(finite(d.volatility)&&!state.manualIV){$('volatility').value=String(Number((d.volatility*100).toFixed(8)));safeText('iv-mode','관측 IV');}
  else if(!state.manualIV){$('volatility').value='';safeText('iv-mode','자료 없음');}
  clearResults();
  const message=state.manualSpot?'자료를 조회했습니다. 직접 수정한 계산 현재가는 유지했습니다.':'자료를 조회했습니다. 데이터 시각과 선택한 계약을 확인한 뒤 계산하세요.';
  showMessage(message);
 }catch(err){if(id!==state.request)return;showMessage('데이터 조회 실패: '+(err.message||'연결을 확인하세요.')+' 기존 수동 입력은 유지합니다.');}
 finally{if(id===state.request){$('load-data').disabled=false;$('load-data').textContent='시세 조회';}}
}
function invalidateContract(event){state.request++;$('apply-iv').hidden=true;$('load-data').disabled=false;$('load-data').textContent='시세 조회';if(!state.manualIV){$('volatility').value='';safeText('iv-mode','계약 변경 · 재조회');}if(event?.target.id==='symbol'){state.observed=null;renderObserved();if(!state.manualSpot)$('spot').value='';}else if(state.observed){safeText('iv-source','옵션 조건 변경 · 이 계약의 IV를 다시 조회하세요.');}clearResults();if(state.example){state.example=false;showMessage('예제 조건을 수정했습니다. 숫자는 직접 입력한 계산 가정입니다.');}}
function example(){state.request++;$('load-data').disabled=false;$('load-data').textContent='시세 조회';state.observed=null;renderObserved();state.example=true;state.manualSpot=true;state.manualIV=true;$('symbol').value='EXAMPLE';$('spot').value='100';$('strike').value='105';$('volatility').value='25';$('rate').value='4';$('dividend').value='1.5';document.querySelector('input[name="type"][value="call"]').checked=true;$('provider').value='manual';providerHint();setNow();const expiry=new Date(utcFromLocal($('valuation').value,$('timezone').value)+30*86400000);const local=localString(expiry,$('timezone').value);$('expiry').value=local.slice(0,10);$('expiry-time').value=local.slice(11);safeText('spot-mode','예제 · 실제 시세 아님');safeText('iv-mode','예제 가정');showMessage('계산 예제입니다. 주가 100·행사가 105·IV 25%·금리 4%·배당 1.5%는 실제 시세가 아닌 가정입니다.','example');$('target-return').value='50';$('premium-mode').value='theory';$('entry-premium').hidden=true;calculate();}
function exportCsv(){if(!state.path)return;const c=state.calculation;const rows=[['OptionPath 1.0.0','조건부 필요 주가, 예측 아님'],['symbol',$('symbol').value],['type',c.p.type],['spot',c.p.spot],['strike',c.p.strike],['iv',c.p.volatility],['rate',c.p.rate],['dividend',c.p.dividend],['premium_basis',$('premium-mode').value],['base_premium',state.path.base],['target_return',state.path.returnRate],['target_premium',state.path.targetPremium],['spot_as_of',state.observed?.spotAsOf||'manual'],['iv_as_of',state.observed?.ivAsOf||'manual'],['valuation_UTC',new Date(c.valuation).toISOString()],['expiry_UTC',new Date(c.expiry).toISOString()],[],['time_UTC','remaining_days','required_spot','status','return_from_spot_pct','greek_approx_spot']];state.path.points.forEach(p=>rows.push([new Date(c.valuation+p.elapsedYears*YEAR).toISOString(),p.remainingYears*365,finite(p.spot)?p.spot:'',p.status,finite(p.spot)?(p.spot/c.p.spot-1)*100:'',finite(p.greekSpot)?p.greekSpot:'']));const csv='\uFEFF'+rows.map(row=>row.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\r\n');if(window.OptionNative?.saveText){OptionNative.saveText('OptionPath-scenario.csv',csv);return;}const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));const a=document.createElement('a');a.href=url;a.download='OptionPath-scenario.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$('calculator').addEventListener('submit',calculate);$('load-data').addEventListener('click',loadData);$('example').addEventListener('click',example);$('provider').addEventListener('change',()=>{providerHint();state.request++;$('load-data').disabled=false;$('load-data').textContent='시세 조회';});
for(const id of ['symbol','strike','expiry'])$(id).addEventListener('input',invalidateContract);document.querySelectorAll('input[name="type"]').forEach(e=>e.addEventListener('change',invalidateContract));
$('spot').addEventListener('input',()=>{state.manualSpot=true;safeText('spot-mode','수동 시나리오');clearResults();});$('volatility').addEventListener('input',()=>{state.manualIV=true;safeText('iv-mode','수동 가정');clearResults();});
for(const id of ['rate','dividend','valuation','expiry-time'])$(id).addEventListener('input',clearResults);
$('timezone').addEventListener('change',()=>{clearResults();renderObserved();});$('set-now').addEventListener('click',setNow);
$('apply-spot').addEventListener('click',()=>{if(!finite(state.observed?.spot))return;$('spot').value=state.observed.spot;state.manualSpot=false;safeText('spot-mode','관측값 적용');clearResults();});
$('apply-iv').addEventListener('click',()=>{if(!finite(state.observed?.volatility)||state.loadedContract!==contractKey())return;$('volatility').value=Number((state.observed.volatility*100).toFixed(8));state.manualIV=false;safeText('iv-mode','관측 IV');clearResults();});
$('premium-mode').addEventListener('change',()=>{$('entry-premium').hidden=$('premium-mode').value!=='manual';renderPath();});$('entry-premium').addEventListener('input',renderPath);$('target-return').addEventListener('input',()=>{document.querySelectorAll('[data-return]').forEach(b=>b.classList.toggle('active',Number(b.dataset.return)===Number($('target-return').value)));renderPath();});
document.querySelectorAll('[data-return]').forEach(b=>b.addEventListener('click',()=>{$('target-return').value=b.dataset.return;document.querySelectorAll('[data-return]').forEach(e=>e.classList.toggle('active',e===b));renderPath();}));$('show-greeks').addEventListener('change',()=>{if(state.path){drawChart();drawTable();renderPath();}});$('export-csv').addEventListener('click',exportCsv);
$('clear-session').addEventListener('click',()=>{state.request++;$('calculator').reset();state.observed=null;state.manualSpot=false;state.manualIV=false;state.example=false;state.loadedContract=null;$('token').value='';$('spot').value='';$('volatility').value='';safeText('spot-mode','직접 입력 가능');safeText('iv-mode','자료 없음');$('target-return').value='50';$('premium-mode').value='theory';$('entry-premium').value='';$('entry-premium').hidden=true;$('load-data').disabled=false;$('load-data').textContent='시세 조회';$('form-error').hidden=true;showMessage('');renderObserved();providerHint();defaultDates();clearResults();});
defaultDates();providerHint();
window.OptionUI={calculate,loadData,utcFromLocal,localString};
})();
