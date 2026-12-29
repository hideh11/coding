"""Option holdings are valued on a single, valid best bid / offer snapshot."""
from pathlib import Path

def patch(source):
    def cut(start,end,new=""):
        nonlocal source
        if source.count(start)!=1: raise ValueError(start)
        a=source.index(start)
        b=source.index(end,a+len(start))
        source=source[:a]+new+source[b:]
    def sub(old,new):
        nonlocal source
        if source.count(old)!=1: raise ValueError(old)
        source=source.replace(old,new)
    def part(name):
        return Path(__file__).with_name(name).read_text(encoding="utf8")

    # Ignore the basis stored by older releases in foreground and background.
    cut('Vd=["ask","mid","last"].includes(','_t=f.kind.startsWith("future-")')
    sub('Mn=marked118(C,Vd)','Mn=marked118(C)')
    sub('marked118(B,current.preferences?.optionPriceBasis)','marked118(B)')
    if source.count('revision135:JSON.stringify([series125.at(-1)?.timestamp,Vd])')!=2:
        raise ValueError('unexpected chart history revision')
    source=source.replace('revision135:JSON.stringify([series125.at(-1)?.timestamp,Vd])',
                          'revision135:series125.at(-1)?.timestamp')
    start=source.rindex('(0,o.jsxs)("div",{className:"setting-option",',0,source.index('optionPriceBasis:d.target.value'))
    source=source[:start]+source[source.index('o.jsxs("div",{className:"setting-option recorder141"',start):]

    # Only the original premium, contract quantity and multiplier enter cost.
    # The same two-sided quote prices the holding and its account adjustment.
    cut('function qk(e,a){','function LL(e,a){','function qk(e){return mid151(e)??null}\n')
    sub('function LL(e,a){','function LL(e){')
    sub('let t=qk(e,a),l=e.multiplier','let t=qk(e),l=e.multiplier')
    sub('u=(t-e.averagePrice)*r*l;return{price:t,','u=Number.isFinite(e.averagePrice)?(t-e.averagePrice)*r*l:null;return{price:t,')
    cut('     const holdings=(fresh.holdings??[]).map(d=>{','     output.push(partial129(fresh)?',
        '     const holdings=(fresh.holdings??[]).map(d=>isOption118(d)?holding151(d,d):d);\n')
    sub('     if(now-d.cachedAt127>=86400000)delete next.cachedLast127;', '''     if(isOption118(d)){
       // A failed balance fetch may preserve quantity, never its earlier mark.
       let quote=null;
       if(instrument?.symbol&&instrument.symbol===d.symbol){
         try{quote=await read("quote",{instrument},account)}catch{}
         if(!valid())return [];
       }
       holdings.push(holding151(next,quote));
       continue
     }''')
    sub('if(instrument?.symbol===d.symbol&&(stock||isOption118(d))&&','if(instrument?.symbol===d.symbol&&stock&&')
    sub('           if(stock){\n             const fx=', '             const fx=')
    sub('           }else next.last=q.price\n','')
    sub('}catch{/* Keep the last known trade, not the bid or ask. */}', '}catch{/* Preserve the stock position. */}')

    cut('function marked118(rows,basis){','function isOption118(',part('holdings151.js'))
    sub('  const option=row.allocationType==="derivative"&&row.holdings?.some(h=>h.usedLast127);\n  if(!stock&&!option)return null;',
        '  if(!stock)return null;')
    sub('  if(rows.some(r=>r?.holdings?.some(h=>h.usedLast127)))labels.push("옵션 체결가");\n','')
    sub('  // Selected option marks are already converted to KRW. Do not apply FX here.',
        '''  // A broker aggregate is only the amount to remove from the original
  // account. Never use it as an option mark for the chart or the recorder.
  if(open.some(d=>(d.kind??d.instrument?.kind??"").includes("option"))&&
     !Number.isFinite(row.markedOptionKRW139))return null;''')
    sub('const premium=row.markedOptionKRW139??row.brokerOptions118;','const premium=row.markedOptionKRW139;')

    # Replace the holdings-only KIS readers. Reuse the validated quote reader
    # for domestic options, overseas index/commodity options and stock options.
    cut('s.multiplier=_d(c.multiplier);try{if(l==="option-us"){','async function fw(e,a){',
      '''s.multiplier=_d(c.multiplier);
       let quote=null;
       try{
         const scale=l==="option-us"?c.priceScale:1;
         if(!Number.isFinite(scale)||scale<=0)throw Error("옵션 가격 단위 미확인");
         quote=await optionQuote151({...c,currency:s.currency},t,scale);
       }catch(error){
         s.quoteError=error instanceof Error?error.message:"옵션 호가 조회 실패";
       }
       Object.assign(s,holding151(s,quote));
       if(s.price==null&&!s.quoteError)s.quoteError="매수·매도 호가 미확인";
     }
   }));
}
''')
    sub('for(let c of r)c.quoteError=s instanceof Error?', 'for(let c of r)c.price=c.marketValue=c.profit=null,c.quoteError=s instanceof Error?')
    sub('if(!c){s.kind!=="future-kr"&&(s.quoteError=', 'if(!c){s.kind!=="future-kr"&&(s.price=s.marketValue=s.profit=null,s.quoteError=')
    cut('price:X(c.fm_now_pric),balancePrice127:', 'currency:c.crcy_cd,kind:String(c.fuop_dvsn)',
        '''...String(c.fuop_dvsn).padStart(2,"0")==="02"?
     {price:null,marketValue:null,profit:null}:
     {price:X(c.fm_now_pric),marketValue:0,profit:X(c.fm_evlu_pfls_amt)},''')
    cut('note:us132.unknown?"해외 미결제 계약 수량 미확인":','+(u?" USD/KRW ',
        'note:us132.unknown?"해외 미결제 계약 수량 미확인":"해외 선물옵션 잔고"')
    # Only original futures marks survive the domestic contract lookup.
    sub('price:X(p.idx_clpr),marketValue:X(p.evlu_amt),profit:X(p.evlu_pfls_amt),currency:"KRW"}));return await sv(m,e,a),{accountId:e.id,method118:"pnl"',
        """price:null,marketValue:null,profit:null,currency:"KRW"}));
    await sv(m,e,a);
    for(const [index,row] of m.entries()){
      if(row.kind!=="future-kr")continue;
      const position=kr132.open[index];
      row.price=X(position.idx_clpr);
      row.marketValue=X(position.evlu_amt);
      row.profit=X(position.evlu_pfls_amt);
    }
    return {accountId:e.id,method118:"pnl" """.rstrip())
    sub('re(d.price,d.currency),amount,gain','re(label==="옵션"?(d.valuationUnavailable?null:mid151(d)):d.price,d.currency),amount,gain')
    return source
