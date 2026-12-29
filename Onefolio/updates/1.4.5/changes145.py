"""Patch only the market panel, calendar sources and read-only URL handling."""
from pathlib import Path
import json
ROOT=Path(__file__).resolve().parent
def src(name):return (ROOT/name).read_text(encoding="utf-8")
def data(name):return json.dumps(json.loads(src(name)),ensure_ascii=False,separators=(',',':'))
def patch(s):
    def once(old,new):
        nonlocal s
        if s.count(old)!=1:raise ValueError((old[:106],s.count(old)))
        s=s.replace(old,new,1)
    def sub(start,end,new):
        nonlocal s
        i=s.index(start);j=s.index(end,i+len(start));s=s[:i]+new+s[j:]
    logic=src("market145.js").replace('__SOURCES145__',data("sources145.json")).replace('__TREASURY145__',data("treasury145.json"))
    once("function searchLink138(query){",logic+'\n'+src("energy145.js")+'\nfunction searchLink138(query,days=1){')
    once('||"미국 증시")+" when:1d")','||"미국 증시")+" when:"+days+"d")')
    once(' const events=A.useMemo(calendarData138,[]);',src('feeds145.js'))
    once('function goNews(text){setQuery(text);tabTo(1);','function goNews(text){run145(text);tabTo(1);')
    once('const category={economic:"경제지표",fed:"연준",earn:"기업 실적"};',
         '''const category={economic:"경제지표",fed:"연준",earn:"기업 실적",treasury:"국채 경매",energy:"에너지"};
 const [bills145,include145]=state(false);
 const matchSchedule145=(r)=>{
   const extra=r[0]==="treasury"?(r[7].type==="Bill"?"단기채 Bill":r[7].type)+" 미국 국채 입찰 Treasury":
     r[0]==="energy"?(r[7].type==="oil"?"원유 재고 WTI crude oil":"천연가스 재고 natural gas"):"";
   const text=[r[3],category[r[0]],r[1],r[2]?kst138(r[5]).slice(0,10):"",extra].join(" ");
   return words(text,term)||text.toLowerCase().replace(/\\s+/g,"").includes(term.toLowerCase().replace(/\\s+/g,""))
 };''')
    sub(' const filtered=events.filter(r=>',' if(past)filtered.reverse();',''' const filtered=events.filter(r=>(past?r[6]<=clock:r[6]>clock)&&(kind==="all"||kind===r[0])&&(!pinned||stars.includes(uid(r)))&&
   (r[7]?.type!=="Bill"||kind==="treasury"||bills145||pinned||term.trim())&&matchSchedule145(r));
''')
    once('keyword=group==="earn"?','keyword=group==="treasury"?"국채 경매":group==="energy"?(row[7].type==="oil"?"원유재고":"천연가스 재고"):group==="earn"?')
    once('origin=group==="earn"?','origin=group==="treasury"?"미 재무부":group==="energy"?"EIA":group==="earn"?')
    once('h("div",{className:"chips138"},...[["all","전체"],["economic","경제지표"],["earn","실적"],["fed","금리·연준"]]',
      'h("div",{className:"chips138 groups145"},...[["all","전체"],["economic","경제지표"],["fed","금리·연준"],["treasury","국채 경매"],["energy","에너지"],["earn","실적"]]')
    once('textBox(term,setTerm,"지표명, 기업명 또는 티커"),',
      '''textBox(term,setTerm,"지표, 국채 만기, 종목 또는 티커"),
    kind==="all"&&!pinned&&!term&&h("div",{className:"sub145"},
      btn(bills145?"✓ 단기 국채 포함":"＋ 단기 국채 포함",bills145,()=>{include145(!bills145);more(12)}),
      h("button",{type:"button","aria-label":"공식 일정 새로고침",onClick:()=>update145(n=>n+1)},"일정 갱신 ↻")),
    kind==="treasury"&&h("div",{className:"sub145"},
      link(usFuture145,"미 재무부 공고"),link(usResults145,"경매 결과"),
      h("button",{type:"button",onClick:()=>update145(n=>n+1)},"갱신 ↻")),
    kind==="energy"&&h("div",{className:"sub145"},
      link(energyLinks145.oil,"석유 주간 보고서"),link(energyLinks145.gas,"천연가스 보고서")),
    (kind==="treasury"||kind==="all")&&public145.upcomingError&&h("small",{className:"state145"},"경매 공고 갱신 실패 · 저장된 일정 표시"),''')
    once('h("small",null,"미 동부 "+et+(time?" "+time:"")),','''h("small",null,"미 동부 "+et+(time?" "+time:"")+(group==="treasury"&&time?" · 경쟁입찰 마감":"")),
          group==="treasury"&&row[7].recent&&link(usResults145,"전체 경매 결과"),''')
    once('2026.12.23 기준 · 주요 발표 일정 · 변경 가능','경제지표·실적 2026.12.23 기준 · 국채 잠정표 2027.05.04까지 · EIA 2027년까지')
    once('link("https://www.nasdaq.com/market-activity/earnings","실적 캘린더")','link("https://www.nasdaq.com/market-activity/earnings","실적 캘린더"),link(usSchedule145,"국채 잠정표"),link("https://www.eia.gov/petroleum/supply/weekly/schedule.php","EIA 석유"),link("https://ir.eia.gov/ngs/schedule.html","EIA 가스")')
    once('filter(n=>words([n.title,n.source,n.symbol,n.name].join(" "),query))','filter(n=>localMatch145([n.title,n.source,n.symbol,n.name].join(" "),query))')
    once('for(const x of [...topics141.items,...symbols141.filter(x=>!hidden141.has(id141(x)))])',
      'for(const x of [...topics141.items,...[...defaultTopics145,...symbols141].filter(x=>!hidden141.has(id141(x)))])')
    once('if(symbols141.some(x=>id141(x)===id))','if([...symbols141,...defaultTopics145].some(x=>id141(x)===id))')
    once('if(id===current141)setQuery("");','if(id===current141)run145("");')
    sub(' const news=h("div",null,textBox(query',' return h("section",{className:"panel markets138"}',src('news145.js'))
    once('let c=["query1.finance.yahoo.com","query2.finance.yahoo.com","m.stock.naver.com","api.stock.naver.com"].includes(u.hostname);',
     '''const bulletin145=publicRead145(u.href);
 if(bulletin145&&(s!=="GET"||r.body!=null||new Headers(r.headers||(l instanceof Request?l.headers:void 0)).keys().next().done!==true))throw Error("공개 자료 요청 형식 오류");
 let c=bulletin145||["query1.finance.yahoo.com","query2.finance.yahoo.com","m.stock.naver.com","api.stock.naver.com"].includes(u.hostname);''')
    return s
