"""Onefolio 1.5.10. Shared 30-calendar-day observations for option valuations."""
from pathlib import Path

def patch(source):
    def replace(before,after):
        nonlocal source
        if source.count(before)!=1:
            raise ValueError('Unexpected 1.5.9 input near '+before[:74])
        source=source.replace(before,after)

    def section(left,right,new=''):
        start=source.index(left)
        replace(source[start:source.index(right,start+len(left))],new)

    # The chart bridge still uses the cash index and ETF, with no connection
    # to the series used for calculating historical daily volatility.
    section('function vol148(spot,until){','// CME ES/NQ calls.')
    replace(' const returns=[];\n for(const row of cash.rows||[]){',' for(const row of cash.rows||[]){')
    replace('  if(end%(5*minute148)===0)returns.push({ms:end,price:end===cutoff?cash.close:row.close});\n','')
    replace('changePercent,rate,vol:vol148(returns,now),','changePercent,rate,')
    js=Path(__file__).with_name('daily1510.js').read_text(encoding='utf-8')
    # The KIS transport also runs as an isolated bundle. Put the volume
    # parser beside the overseas derivative candles it decodes.
    start,stop=js.index('function volume1510('),js.index('function real1510(')
    replace('async function ov(e,a){',js[start:stop]+'async function ov(e,a){')
    js=js[:start]+js[stop:]
    replace('function futureTheory149({item,data,limit,read,account,rateHint}){',
            js+'\nfunction futureTheory149({item,data,limit,read,account,rateHint,revision1510}){')
    section('  const volValid=indexed&&Number.isFinite(data?.vol)','  const validQuote=quote&&quote.symbol===row?',
            '''  const automatic1510=useFutureDaily1510(A,item,row,account,read,now,rate,revision1510);
  const vol=manual.vol??automatic1510.value;
''')
    replace('!volValid&&manual.vol===undefined&&note("변동성 자료 없음 · 연 20% 가정"),',
            '''manual.vol===undefined?note(automatic1510.label+(automatic1510.value!==""?" · 연 "+Number(vol).toFixed(2)+"%":"")):
        note("연 변동성 · 직접 입력"),''')
    replace('!result&&note("직접 수정에서 선물가와 입력값을 확인하세요."),',
            '(!result&&vol!=="")&&note("직접 수정에서 선물가와 입력값을 확인하세요."),')
    replace('o.jsx(futureTheory149,{item:f,data:indices148[f.underlying],',
            'o.jsx(futureTheory149,{item:f,revision1510:ni,data:indices148[f.underlying],')
    # Deduplicate simultaneous chart and model reads within an account.
    replace('return readSpot153(c,direct153,action,params,account,()=>epoch===ee.current);',
            'return shareDaily1510(action,params,account,()=>readSpot153(c,direct153,action,params,account,()=>epoch===ee.current));')
    replace(' const [daily126,setDaily126]=A.useState(null);','')
    replace('if(he==="1d"&&f.optionUnderlyingType==="stock")setDaily126({symbol:f.symbol,account:feed158?.id,bars})','')
    replace('const auto123=useTheory123(A,f,v,',
            '''const daily1510=useStockDaily1510(A,e==="stock-options",f,feed158,(...args)=>At(...args),ni);
 const auto123=useTheory123(A,f,v,''')
    replace('daily126?.symbol===f.symbol&&daily126?.account===W?.id?daily126.bars:null,','daily1510,')
    replace('close:X(m.last_price)*c,volume:X(m.vol)','close:X(m.last_price)*c,volume:volume1510(m.vol)')
    # Match the daily IV and historical-volatility safeguards on both tickets.
    replace('if(iv)set("vol",iv[0],"30일 평균 IV · "+iv[1]+"일");',
            'if(iv&&iv[0]>0)set("vol",iv[0],"30일 평균 IV · "+iv[1]+"일");')
    replace('set("vol",hv??"",hv==null?"30일 자료 부족":"30일 역사적 변동성")',
            'set("vol",hv>0?hv:"",hv>0?"30일 역사적 변동성":"30일 자료 부족")')
    return source

def styles(css):
    return css
