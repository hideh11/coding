import {calculate,contracts,lead,selectContract,choose,isFresh,number,cmeWindow,validPrice} from './model.mjs';
import {connect,sofr} from './feeds.mjs';
import {renderChart,series,fmt,clock,stamp,signed} from './chart.mjs';
const $=id=>document.getElementById(id);
const all=s=>Array.from(document.querySelectorAll(s));
const set=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text};
const labels={deriv:'Deriv · US 500',xyz:'XYZ · S&P 500 오라클',oanda:'OANDA · SPX500_USD',manual:'SPX500 · 직접 입력'};
const defaults={rate:4,dividend:1.2,offset:0};
let mode='auto',model='carry',key='',pin='',current=null,historyRange=60,line='es',sofrValue=null,manualRate=false;
let renderPending=false,notifyTime,calibration,rateBusy=false,first=Date.now(),alive=false;
const sourceForm=$('sourceForm');
const feeds=connect(schedule);
function notify(s){clearTimeout(notifyTime);set('toast',s);$('toast').hidden=false;notifyTime=setTimeout(()=>$('toast').hidden=true,3800)}
function schedule(){
  if(renderPending)return;
  renderPending=true;
  requestAnimationFrame(()=>{renderPending=false;render()});
}
function useTheme(dark){
  document.documentElement.classList.toggle('dark',dark);
  $('theme').querySelector('use').setAttribute('href',dark?'#sun':'#moon');
  $('theme').setAttribute('aria-label',dark?'밝은 테마 전환':'어두운 테마 전환');
}
try{useTheme(localStorage.getItem('basis.theme')==='dark')}catch{}
$('theme').onclick=()=>{const dark=!document.documentElement.classList.contains('dark');useTheme(dark);try{localStorage.setItem('basis.theme',dark?'dark':'light')}catch{}};
function press(attr,v){for(const el of all('[data-'+attr+']'))el.setAttribute('aria-pressed',String(el.dataset[attr]===String(v)))}
function setModel(v){
  model=v;$('carry').hidden=v!=='carry';$('fixed').hidden=v!=='fixed';press('model',model);
}
function clearFixed(){
  if(model==='fixed')notify('기준이 바뀌어 직접 보정을 해제했습니다.');
  $('offset').value='0.00';setModel('carry');
  set('fixedNote','시세 출처나 월물이 바뀌면 보정을 해제합니다.');
}
function settings(){
  const result={mode:model};
  let invalid=false;
  for(const id of ['rate','dividend','offset']){
    const input=$(id),v=number(input.value);
    const bad=(model==='carry'?id!=='offset':id==='offset')&&(!Number.isFinite(v)||v<Number(input.min)||v>Number(input.max));
    input.setAttribute('aria-invalid',bad?'true':'false');
    if(bad)invalid=true;
    result[id]=v;
  }
  return invalid?null:result;
}
function updateContract(now){
  let c=selectContract(now,pin);
  if(pin&&c.id!==pin)pin='';
  if(current&&current.id!==c.id)clearFixed();
  current=c;
  const items=contracts(now),id=lead(now).id;
  const title=(c.id===id?'ES1!':c.id)+' 추정가';
  set('esTitle',title);set('chartES',title);
  const signature=items.map(x=>x.id).join('')+id;
  if($('contract').dataset.key!==signature){
    $('contract').dataset.key=signature;
    $('contract').replaceChildren(new Option('자동 · '+id+' ('+lead(now).m+'월물)',''),...items.map(x=>new Option(x.id+' · '+x.y+'년 '+x.m+'월물',x.id)));
  }
  $('contract').value=pin;
  set('contractMeta',c.id+'  ·  '+c.y+'.'+String(c.m).padStart(2,'0')+'.'+c.day+' 만기'+(c.approx?' 예정':''));
  set('rollNote','선택 월물 '+c.id+'의 만기는 '+c.y+'년 '+c.m+'월 '+c.day+'일 뉴욕 시간 오전 9시 30분입니다.');
}
function status(st,text,update,warning){
  $('status').className='status '+st;
  $('status').lastElementChild.textContent=text;
  set('update',update);
  set('warning',warning);$('warning').hidden=!warning;
}
function render(){
  const now=Date.now();
  updateContract(now);
  const old=key;
  key=choose(mode,feeds.records,now);
  if(old&&old!==key)clearFixed();
  const f=feeds.records[key],q=f.q,params=settings();
  const fresh=f.state==='live'&&isFresh(q,now)&&navigator.onLine;
  let warn='',caption=labels[key];
  if(key==='xyz')caption='XYZ · SP500 오라클';
  const spotName=key==='oanda'||key==='manual'?'SPX500 기준가':'SPX500 대체가';
  set('spotTitle',spotName);set('chartSpot',spotName);
  set('provider',caption);
  const displayTime=q?stamp(q.t)+' KST':'';
  if(key==='manual'){
    status('paused','직접 입력',displayTime,'수동 기준가입니다. 시세 연결에서 실시간 수신으로 전환할 수 있습니다.');
  }else if(fresh){
    if(!cmeWindow(now))warn='CME의 통상 거래시간 밖입니다. 표시한 추정가는 참고용입니다.';
    status('live',key==='xyz'?'참조값 수신 중':'실시간 수신 중',clock(q.t)+' KST '+(key==='xyz'?'수신':'기준'),warn);
  }else if(f.state==='closed'){
    const reopen=f.openAt>now?' '+stamp(f.openAt)+' KST 재개 예정':'';
    status('paused','휴장',displayTime,'공급자 휴장 중입니다. '+(q?'마지막 시세 기준으로 계산했습니다.':'시세가 없습니다.')+reopen);
  }else if(f.state==='denied'){
    status('paused','인증 실패','',f.note);
  }else if(!navigator.onLine||f.state==='error'||(f.state==='live'&&!fresh)||now-first>15000){
    status('paused',!navigator.onLine?'오프라인':q?'시세 지연':'연결 대기',displayTime,
      !navigator.onLine?'인터넷 연결을 확인하세요.':q?'최신 시세를 받지 못해 마지막 수신값을 표시합니다.':(f.state==='error'?f.note:'시세 연결을 확인하세요.')+' 시세 연결에서 다른 출처를 선택할 수 있습니다.');
  }else status('','연결 중',displayTime,'');
  const t=fresh?now:q?.t??now;
  const validTime=t>=now-7*86400000&&t<=now+5000;
  const result=params&&q&&validTime?calculate(q.s,t,current,params):null;
  set('spotValue',fmt(q?.s));set('esValue',fmt(result?.es));
  set('basisValue',signed(result?.basis));set('percent',result?signed(100*result.basis/result.s)+'%':'—');
  $('percent').className=result?(result.basis<0?'negative':'positive'):'';
  set('spreadText',result?(result.basis>0?'선물 프리미엄':result.basis<0?'선물 할인':'가격 동일'):'가격 차이');
  set('remaining',(fresh||!q?'만기 ':'시세 기준 잔여 ')+Math.ceil((current.expiry-t)/86400000)+(fresh||!q?'일 전':'일'));
  set('modelTag',model==='carry'?'이론가':'직접 보정');
  set('sofrBtn',sofrValue?((manualRate?'SOFR 적용 ':'SOFR · ')+sofrValue.date.slice(5).replace('-','.')):rateBusy?'금리 조회 중':'SOFR 재조회');
  $('sofrBtn').title=sofrValue?'뉴욕 연은 '+sofrValue.date+' 기준 '+sofrValue.value.toFixed(2)+'%':'금리 가정값 사용 중';
  const note=$('formulaNote');
  note.classList.toggle('invalid',!params||!!(q&&!result));
  if(!params)note.textContent=model==='carry'?'금리 −5~30%, 배당 0~20% 범위로 입력하세요.':'−1,000~1,000pt 범위로 입력하세요.';
  else if(q&&!result)note.textContent='시세와 입력값을 확인하세요.';
  else if(model==='carry')note.innerHTML='순금리 <strong>'+signed(params.rate-params.dividend)+'%</strong> · 360일 기준';
  else note.textContent='기준가에 '+signed(params.offset)+'pt 적용';
  let pts=result?series(f,key,current,params,historyRange):[];
  if(pts.length)Object.assign(pts[pts.length-1],{es:result.es});
  renderChart(pts,line,key,!params?'추정 설정을 확인하세요.':key==='manual'?'직접 입력 모드에서는 실시간 차트가 제공되지 않습니다.':q?'가격 추이를 수집하고 있습니다.':f.state==='denied'?'시세 연결에서 인증 정보를 확인하세요.':now-first>15000?'표시할 시세가 없습니다. 다른 시세 출처를 선택하세요.':'시세를 불러오는 중입니다.');
  let info=labels[key]+(q?' · '+displayTime:'');
  if(q?.bid)info+=' · 매수 호가 '+fmt(q.bid)+' / 매도 호가 '+fmt(q.ask);
  if(key==='xyz')info+=' · 시각은 브라우저 수신 기준입니다.';
  const d=feeds.records.deriv;
  if(mode==='auto'&&key==='xyz')info+=d.state==='closed'?' Deriv 휴장으로 대체합니다.':' Deriv의 최신 호가를 기다리고 있습니다.';
  set('liveInfo',info);
}
function inputValue(id,v){$(id).value=v.toFixed(2)}
async function loadRate(user=false){
  if(rateBusy)return;
  rateBusy=true;$('sofrBtn').disabled=true;schedule();
  let r=await sofr();
  rateBusy=false;$('sofrBtn').disabled=false;
  if(r){
    sofrValue=r;
    if(!manualRate||user){manualRate=false;inputValue('rate',r.value)}
  }else if(user)notify('SOFR 조회에 실패해 입력 금리를 유지합니다.');
  schedule();
}
$('sofrBtn').onclick=()=>{if(sofrValue){manualRate=false;inputValue('rate',sofrValue.value);schedule()}else loadRate(true)};
for(let id of ['rate','dividend','offset']){
  const box=$(id);
  box.oninput=()=>{if(id==='rate')manualRate=true;if(id==='offset')set('fixedNote','시세 출처나 월물이 바뀌면 보정을 해제합니다.');schedule()};
  box.onchange=()=>{if(Number.isFinite(number(box.value)))inputValue(id,number(box.value));schedule()};
}
for(const btn of all('[data-target]'))btn.onclick=()=>{
  const id=btn.dataset.target,el=$(id),v=number(el.value),step=id==='offset'?.25:.05;
  inputValue(id,Math.max(+el.min,Math.min(+el.max,(Number.isFinite(v)?v:defaults[id])+step*Number(btn.dataset.d))));
  if(id==='rate')manualRate=true;
  if(id==='offset')set('fixedNote','시세 출처나 월물이 바뀌면 보정을 해제합니다.');
  schedule();
};
for(const b of all('[data-model]'))b.onclick=()=>{
  if(model!==b.dataset.model&&b.dataset.model==='fixed'&&$('offset').value==='0.00'){
    const f=feeds.records[key],p=settings();
    if(p&&f.q){const r=calculate(f.q.s,f.q.t,current,p);if(r)inputValue('offset',r.basis)}
  }
  setModel(b.dataset.model);schedule();
};
for(const b of all('[data-line]'))b.onclick=()=>{line=b.dataset.line;press('line',line);schedule()};
for(const b of all('[data-range]'))b.onclick=()=>{historyRange=+b.dataset.range;press('range',historyRange);schedule()};
$('contract').onchange=e=>{pin=e.target.value;schedule()};
$('resetBtn').onclick=()=>{
  pin='';setModel('carry');
  manualRate=false;inputValue('rate',sofrValue?.value??defaults.rate);inputValue('dividend',defaults.dividend);inputValue('offset',0);
  set('fixedNote','시세 출처나 월물이 바뀌면 보정을 해제합니다.');schedule();notify('추정 설정을 초기화했습니다.');
};
$('calibrate').onclick=()=>{
  calibration=key+current.id;
  set('pairDesc',labels[key]+' 및 '+current.id+'의 동시 관측값을 입력하세요.');
  $('observed').value=feeds.records[key].q?.s.toFixed(4)??'';$('future').value='';
  $('future').setCustomValidity('');$('pairBox').showModal();
};
$('future').oninput=$('observed').oninput=()=>$('future').setCustomValidity('');
$('pairForm').onsubmit=e=>{
  e.preventDefault();
  if(calibration!==key+current.id){$('pairBox').close();notify('출처 또는 월물이 바뀌었습니다. 다시 입력하세요.');return}
  const offset=number($('future').value)-number($('observed').value);
  if(!Number.isFinite(offset)||Math.abs(offset)>1000){
    $('future').setCustomValidity('두 가격의 차이는 1,000pt 이내여야 합니다.');$('future').reportValidity();return;
  }
  inputValue('offset',offset);set('fixedNote',clock(Date.now())+' KST에 관측값 차이를 적용했습니다.');
  $('pairBox').close();schedule();
};
function feedFields(){
  const m=sourceForm.elements.feed.value;
  $('credentials').hidden=m!=='oanda';$('manualEntry').hidden=m!=='manual';
  for(const id of ['account','token','manual']){
    const el=$(id);el.setCustomValidity('');el.disabled=id==='manual'?m!=='manual':m!=='oanda';el.required=!el.disabled;
    if(el.disabled&&id!=='manual')el.value='';
  }
  const apply=sourceForm.querySelector('.primary');
  apply.textContent=m==='oanda'?'OANDA 연결':mode==='oanda'?'OANDA 해제 후 적용':'적용하기';
}
$('source').onclick=()=>{
  sourceForm.elements.feed.value=mode;
  $('manual').value=mode==='manual'?feeds.records.manual.q?.s??'':'';
  feedFields();$('sourceBox').showModal();
};
for(const r of all('[name=feed]'))r.onchange=feedFields;
$('sourceBox').onclose=()=>{$('account').value='';$('token').value='';$('env').value='practice'};
for(const b of all('.close'))b.onclick=()=>b.closest('dialog').close();
for(const d of all('dialog'))d.addEventListener('click',e=>{if(e.target===d){const b=d.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)d.close()}});
for(const id of ['account','token'])$(id).oninput=()=>$(id).setCustomValidity('');
sourceForm.onsubmit=e=>{
  e.preventDefault();
  const m=sourceForm.elements.feed.value;
  let creds;
  if(m==='oanda'){
    const id=$('account').value.trim(),token=$('token').value.trim();
    if(!/^[0-9]+(?:-[0-9]+){2,4}$/.test(id)){$('account').setCustomValidity('OANDA v20 계정 ID를 확인하세요.');$('account').reportValidity();return}
    if(!/^[a-zA-Z0-9._~-]{12,255}$/.test(token)){$('token').setCustomValidity('토큰 형식을 확인하세요.');$('token').reportValidity();return}
    creds={env:$('env').value,id,token};
    $('account').value='';$('token').value='';
  }else if(m==='manual'){
    const s=number($('manual').value);if(!validPrice(s))return;creds={s};
  }
  if(m===mode&&m==='oanda')clearFixed();
  mode=m;first=Date.now();$('sourceBox').close();feeds.start(mode,creds);schedule();
};
$('compareBtn').onclick=()=>{
  const widget=document.createElement('iframe');
  widget.title='TradingView FXCM SPX500 시세';
  widget.setAttribute('sandbox','allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox');
  widget.referrerPolicy='no-referrer';
  // Only display the provider's own quote in a separate, cross-origin frame.
  const config={symbol:'FX:SPX500',width:'100%',height:101,isTransparent:false,colorTheme:document.documentElement.classList.contains('dark')?'dark':'light',utm_source:location.hostname,utm_medium:'widget_new',utm_campaign:'single-quote','page-uri':location.origin+location.pathname};
  widget.src='https://www.tradingview-widget.com/embed-widget/single-quote/?locale=kr#'+encodeURIComponent(JSON.stringify(config));
  $('widget').replaceChildren(widget);
  $('compareBox').showModal();
};
$('compareBox').onclose=()=>$('widget').replaceChildren();
for(const id of ['guide','detailsBtn','aboutBasis'])$(id).onclick=()=>{$('guideBox').showModal();$('guideBox').scrollTop=0};
function everySecond(){
  set('clock',clock(Date.now())+' KST');
  const f=feeds.records[key];
  if(!f||!isFresh(f.q,Date.now())||!cmeWindow(Date.now())||Date.now()>=current?.roll&&!pin||Date.now()>=current?.expiry)schedule();
}
new ResizeObserver(schedule).observe($('chart'));
window.addEventListener('online',()=>{if(['auto','xyz','deriv'].includes(mode))feeds.start(mode);schedule()});
window.addEventListener('offline',schedule);
window.addEventListener('pagehide',()=>{feeds.close();alive=false;if(mode==='oanda')mode='auto';$('token').value='';$('account').value=''});
window.addEventListener('pageshow',e=>{if(e.persisted&&!alive){alive=true;if(mode==='manual')mode='auto';feeds.start(mode);schedule()}});
press('line',line);press('range',historyRange);setModel(model);
alive=true;feeds.start(mode);everySecond();loadRate();
setInterval(everySecond,1000);setInterval(()=>loadRate(),3600000);
let cacheStart=Date.now();
function renewCache(){
  if(Date.now()-cacheStart<23*3600000)return;
  cacheStart=Date.now();
  feeds.clearPublicCache();
  if(['auto','deriv','xyz'].includes(mode)){first=Date.now();feeds.start(mode)}
}
setInterval(renewCache,60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){renewCache();schedule()}});


