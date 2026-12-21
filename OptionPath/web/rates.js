(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.OptionRates=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const tenors=[['BC_1MONTH',1/12,'1개월'],['BC_2MONTH',2/12,'2개월'],['BC_3MONTH',.25,'3개월'],['BC_4MONTH',1/3,'4개월'],['BC_6MONTH',.5,'6개월'],['BC_1YEAR',1,'1년'],['BC_2YEAR',2,'2년'],['BC_3YEAR',3,'3년'],['BC_5YEAR',5,'5년'],['BC_7YEAR',7,'7년'],['BC_10YEAR',10,'10년'],['BC_20YEAR',20,'20년'],['BC_30YEAR',30,'30년']];
function parse(xml,cutoff,years){
 if(typeof xml!=='string'||!xml.includes('DailyTreasuryYieldCurveRateData'))throw new Error('미국 재무부 금리 응답을 확인할 수 없습니다.');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(cutoff)||!Number.isFinite(years)||years<0)throw new Error('금리 기준일과 만기를 확인하세요.');
 const field=(entry,key)=>{const m=entry.match(new RegExp('<d:'+key+'(?:\\s[^>]*)?>([^<]+)</d:'+key+'>'));return m?m[1]:null;};
 const entries=[...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(m=>({body:m[1],date:(field(m[1],'NEW_DATE')||'').slice(0,10)})).filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x.date)&&x.date<=cutoff).sort((a,b)=>b.date.localeCompare(a.date));
 for(const entry of entries){
  const available=tenors.map(([key,term,label])=>{const v=field(entry.body,key);return {term,label,value:v===null?NaN:Number(v)};}).filter(x=>Number.isFinite(x.value)&&x.value>-100&&x.value<100);
  if(!available.length)continue;
  available.sort((a,b)=>Math.abs(a.term-years)-Math.abs(b.term-years));const nearest=available[0];
  // A par yield is not a zero-coupon yield. This explicit proxy converts the
  // semiannual quote convention to continuous compounding, not a bootstrap.
  return {rate:2*Math.log1p(nearest.value/200),quotedPercent:nearest.value,asOf:entry.date,tenor:nearest.label,source:'미국 재무부 일별 국채 Par Yield',approximation:'잔여기간에 가장 가까운 국채 수익률의 연속복리 환산 대용값. 정확한 무위험 제로금리 곡선이 아닙니다.'};
 }
 throw new Error('해당 기준일 이전의 공개 국채 금리가 없습니다. 금리를 직접 입력하세요.');
}
async function load(config){
 const request=config.request || (typeof OptionData!=='undefined'&&OptionData.request);
 if(!request)throw new Error('금리 연결 모듈을 사용할 수 없습니다.');
 const url='https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve&field_tdr_date_value='+config.cutoff.slice(0,4);
 const response=await request(url);return parse(response.text,config.cutoff,config.years);
}
return {parse,load};
});

if(typeof document!=='undefined'){
 const field=document.getElementById('rate'),hint=document.getElementById('assumptions-source');
 const button=document.createElement('button');button.type='button';button.className='text-button';button.id='load-rate';button.textContent='공개 국채 금리 적용';field.insertAdjacentElement('afterend',button);
 let manual=false,generation=0,busy=false;
 field.addEventListener('input',()=>{manual=true;generation++;hint.textContent='금리는 직접 입력한 가정입니다. 배당수익률도 직접 확인해 입력하세요.';});
 document.getElementById('dividend').addEventListener('input',()=>{if(!hint.textContent.includes('배당'))hint.textContent+=' 배당은 수동 가정입니다.';});
 async function refresh(force){
  if(busy||(!force&&manual))return;
  const id=++generation;
  try{
   const zone=document.getElementById('timezone').value;
   if(zone!=='America/New_York'&&!force)return;
   const valuation=OptionUI.utcFromLocal(document.getElementById('valuation').value,zone),expiry=OptionUI.utcFromLocal(document.getElementById('expiry').value+'T'+document.getElementById('expiry-time').value,zone);
   const cutoff=OptionData.completedSessionDate(Math.min(Date.now(),valuation));
   if(expiry<valuation)return;
   busy=true;button.disabled=true;button.textContent='금리 조회 중…';
   const result=await OptionRates.load({cutoff,years:(expiry-valuation)/(365*86400000)});
   if(id!==generation)return;
   field.value=Number((result.rate*100).toFixed(6));field.dispatchEvent(new Event('input',{bubbles:true}));manual=false;
   hint.textContent=`${result.source} ${result.asOf} · ${result.tenor} ${result.quotedPercent}% → 연속복리 ${(result.rate*100).toFixed(4)}%. ${result.approximation} 배당수익률은 수동 가정입니다.`;
  }catch(e){if(id===generation)hint.textContent='금리 자동 조회 실패: '+e.message+' 기존 입력을 유지합니다. 배당수익률은 수동 가정입니다.';}
  finally{busy=false;button.disabled=false;button.textContent='공개 국채 금리 적용';}
 }
 button.addEventListener('click',()=>refresh(true));
 document.getElementById('load-data').addEventListener('click',()=>{if(document.getElementById('provider').value!=='manual'&&document.getElementById('strike').value.trim())refresh(false);});
 for(const id of ['expiry','expiry-time','valuation','timezone'])document.getElementById(id).addEventListener('input',()=>{generation++;});
 document.getElementById('example').addEventListener('click',()=>{manual=true;generation++;hint.textContent='예제 금리 4%·배당 1.5%는 실제 시장값이 아닌 계산 가정입니다.';});
 document.getElementById('clear-session').addEventListener('click',()=>{manual=false;generation++;hint.textContent='금리 조회 전에는 수동 가정 0%입니다. 배당수익률은 직접 확인해 입력하세요.';});
}
