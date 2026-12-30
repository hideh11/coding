"""Onefolio 1.5.12 public market calendar and release values."""
from pathlib import Path
from native1512 import RULE
import json
folder=Path(__file__).resolve().parent
def patch(source):
    def replace(before,after):
        nonlocal source
        if source.count(before)!=1:raise ValueError("Unexpected input near "+before[:90])
        source=source.replace(before,after)
    def section(first,last,after):
        start=source.index(first)
        replace(source[start:source.index(last,start+len(first))],after)
    modules=['official','macro','earn','feeds','cal']
    code='\n'.join((folder/(x+'1512.js')).read_text() for x in modules)
    replace('function publicRead145(url){','const calendarRule1512=new RegExp('+json.dumps('^'+RULE+'$')+');\nfunction publicRead145(url){\n if(typeof url==="string"&&url.length<300&&calendarRule1512.test(url))return true;')
    replace('function Market138({read,account,watch=[]}){',code+'\nfunction Market138({read,account,watch=[]}){')
    replace('function inventory145(type,html){','function inventory145(type,html,calendar=false){')
    replace(' return {date:new Date(last.stamp).toISOString().slice(0,10),level:last.level,change:last.level-prev.level}', ''' const result={date:new Date(last.stamp).toISOString().slice(0,10),level:last.level,change:last.level-prev.level};
 if(calendar){
   result.release=new Date(release).toISOString().slice(0,10);
   if(n>=3&&prev.stamp-points[n-3].stamp===7*day)result.prior=prev.level-points[n-3].level;
 }
 return result;''')
    replace(' const [public145,report145]=state({});',' const [earnDate1512,setEarnDate1512]=state("");')
    section(' A.useEffect(()=>{\n   if(!mobile145)return;\n   let live=true;\n   const queue=Object.entries(publicURLs145);',' A.useEffect(()=>{\n   if(!mobile145||!tab||!active145)return;', ''' const localDay1512=local141("America/New_York",clock).slice(0,10);
 const pick1512=kind==="earn"&&day145(earnDate1512)?earnDate1512:"";
 const {snapshots:feeds1512,values:public145}=useCalendar1512(mobile145,clock,version145,
   kind==="earn"&&!tab?(pick1512||localDay1512):"");
''')
    replace('const events=A.useMemo(()=>marketEvents145(public145.upcoming,public145.recent),[public145.upcoming,public145.recent]);',
            'const events=A.useMemo(()=>events1512(public145,clock),[public145,Math.floor(clock/60000)]);')
    replace(' const uid=r=>r[0]+r[1]+r[3].split(" · ")[0];',''' const uid=eventId1512;
 const starred1512=r=>stars.includes(uid(r))||!!r[7]?.legacy&&stars.includes(r[7].legacy);''')
    replace(' const filtered=events.filter(r=>(past?r[6]<=clock:r[6]>clock)&&(kind==="all"||kind===r[0])&&(!pinned||stars.includes(uid(r)))&&',''' const filtered=events.filter(r=>(pick1512?r[1]===pick1512:(past?r[6]<=clock:r[6]>clock))&&(kind==="all"||kind===r[0])&&(!pinned||starred1512(r))&&''')
    replace(' if(past)filtered.reverse();\n const shown=filtered.slice(0,limit);',''' if(past&&!pick1512)filtered.reverse();
 // Keep a busy earnings day from crowding out rate decisions and macro releases.
 const rollup=new Map();
 const compact=kind==="all"&&!term.trim()&&!pinned;
 const visible1512=filtered.filter(r=>{
   if(!compact||r[0]!=="earn"||r[2]||starred1512(r))return true;
   const group=rollup.get(r[1])||[];
   group.push(r);rollup.set(r[1],group);
   return group.length===1;
 });
 const shown=visible1512.slice(0,limit);''')
    replace('id=uid(row),selected=stars.includes(id),open=chosen===id,','id=uid(row),selected=starred1512(row),open=chosen===id,')
    replace('origin=group==="treasury"?"미 재무부":group==="energy"?"EIA":group==="earn"?"기업 IR":group==="fed"?"연준":url.includes("bls.gov")?"BLS":"BEA";','''meta=row[7]||{},
   origin=meta.ir?"기업 IR":meta.source||(group==="treasury"?"미 재무부":group==="energy"?"EIA":group==="earn"?"기업 IR":group==="fed"?"연준":url.includes("bls.gov")?"BLS":"BEA");
   const bundle=rollup.get(et);
   if(group==="earn"&&bundle?.[0]===row&&bundle.length>1)return h("button",{key:"bundle"+et,type:"button",className:"bundle1512",
     onClick:()=>{setEarnDate1512(et);filter("earn");choose("");more(12)}},
     h("span",null,et.slice(5).replace("-",".")+" ET · 실적 "+bundle.length.toLocaleString()+"개사"),
     h("small",null,bundle.slice(0,3).map(x=>x[7].ticker).join(" · ")+"  ›"));''')
    replace('time?left||origin:"시각 미정"','time?(left?left.replace("시간 ","시간").replace(" 후","후"):origin==="Marketlight"||origin==="Forex Factory"?"경제지표":origin):(meta.session||"시각 미정")')
    replace('group==="earn"&&time?"예정":""','group==="earn"&&time&&!meta.actual?"예정":"",meta.unit&&!title.includes(meta.unit)&&(meta.unit!=="EPS"||meta.actual||meta.forecast||meta.previous)?meta.unit:"",meta.period&&!title.includes("년 ")?meta.period:""')
    replace('onClick:()=>toggle(id)},h(Ou,{size:19,fill:selected?', '''onClick:()=>toggle(selected&&stars.includes(meta.legacy)?meta.legacy:id)},h(Ou,{size:19,fill:selected?''')
    replace('       open&&h("div",{className:"detail138"},','''       releaseStats1512(row),
       open&&h("div",{className:"detail138"},
          more1512(row,link,feeds1512),''')
    replace('    kind==="all"&&!pinned&&!term&&h("div",{className:"sub145"},','''    sourcesView1512(feeds1512,()=>update145(n=>n+1),link),
    kind==="earn"&&h("div",{className:"pick1512"},
      h("label",null,"미국 발표일",h("input",{type:"date","aria-label":"실적 발표일",min:"2000-01-01",max:"2099-12-31",value:earnDate1512,
        onChange:e=>{setEarnDate1512(e.target.value);more(12);choose("")}})),
      h("button",{type:"button",onClick:()=>{setEarnDate1512(pick1512?"":localDay1512);more(12)}},pick1512?"전체 기간":"오늘")),
    kind==="earn"&&feeds1512.earnDay?.error&&h("small",{className:"note1512"},"Nasdaq 일별 조회 실패 · 확인된 일정만 표시합니다."),
    kind==="all"&&!pinned&&!term&&h("div",{className:"sub145"},''')
    replace('      h("button",{type:"button","aria-label":"공식 일정 새로고침",onClick:()=>update145(n=>n+1)},"일정 갱신 ↻"))', '      null)')
    replace('      h("button",{type:"button",onClick:()=>update145(n=>n+1)},"갱신 ↻")),','      null),')
    replace('btn("예정",!past,()=>{setPast(false);more(12)}),btn("지난 일정",past,()=>{setPast(true);more(12)})',
            'btn("예정",!past&&!pick1512,()=>{setEarnDate1512("");setPast(false);more(12)}),btn("지난 일정",past&&!pick1512,()=>{setEarnDate1512("");setPast(true);more(12)})')
    replace('!shown.length&&h("div",{className:"empty138"},pinned?', '''!shown.length&&h("div",{className:"empty138"},Object.values(feeds1512).some(x=>x.pending)?"발표 일정 조회 중…":pinned?''')
    replace('filtered.length>limit&&btn("더 보기 ("+ (filtered.length-limit)','visible1512.length>limit&&btn("더 보기 ("+ (visible1512.length-limit)')
    replace('경제지표·실적 2026.12.23 기준 · 국채 잠정표 2027.05.04까지 · EIA 2027년까지',
        '발표 시각은 한국 시간 · 시각 미정은 미국 동부 날짜 기준. 조회 실패 시 기본 일정이나 저장본을 표시합니다.')
    return source
def styles(css):
    return css+'\n'+(folder/'calendar1512.css').read_text()
