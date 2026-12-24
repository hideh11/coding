"""Keep watchlist midpoint pricing separate from positions, orders, alerts and charts."""

HELPERS = r'''
// Watchlist snapshots are display-only. Never splice two sides from different
// instruments, accounts, endpoints or refresh cycles.
function watchPrice140(raw){
  if(typeof raw==="number")return raw>0&&Number.isFinite(raw)?raw:null;
  if(typeof raw!=="string")return null;
  const s=raw.trim();
  if(!/^(?:(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?|\.\d+)$/.test(s))return null;
  const n=Number(s.replaceAll(",",""));
  return n>0&&Number.isFinite(n)?n:null
}
function watchPair140(snapshot){
  if(!snapshot)return null;
  const levels=(rows,isBid)=>{
    let best=null;
    if(Array.isArray(rows))for(const row of rows){
      const n=watchPrice140(row?.price);
      if(n!==null&&(best===null||(isBid?n>best:n<best)))best=n;
    }
    return best
  };
  const book=Array.isArray(snapshot.bids)||Array.isArray(snapshot.asks);
  const bid=book?levels(snapshot.bids,true):watchPrice140(snapshot.bid??snapshot.watchBid140);
  const ask=book?levels(snapshot.asks,false):watchPrice140(snapshot.ask??snapshot.watchAsk140);
  if(bid===null||ask===null||ask<bid)return null;
  return {bid,ask,price:bid+(ask-bid)/2}
}
function watchResult140(item,quote,book){
  const matches=x=>x&&(!x.symbol||x.symbol===item.symbol)&&
    (!x.currency||!item.currency||x.currency===item.currency);
  const q=matches(quote)?quote:null;
  if(item.kind==="index")return q;
  const pair=(matches(book)&&watchPair140(book))||watchPair140(q);
  const last=watchPrice140(q?.price);
  if(!pair)return last===null?null:{...q,symbol:item.symbol,price:last,basis140:"last"};
  const previous=watchPrice140(q?.previousClose)??
    (last!==null&&Number.isFinite(q?.change)?watchPrice140(last-q.change):null);
  const change=previous===null?null:pair.price-previous;
  const percent=change===null?null:change*100/previous;
  return {...(q??{}),symbol:item.symbol,...pair,basis140:"mid",
    delayed:q?.delayed===true||item.kind.endsWith("-us")?true:undefined,
    change,changePercent:Number.isFinite(percent)?percent:null}
}

// Space only watchlist requests, including across quick account changes.
// The broker's existing token, ledger and futures queues still apply.
let watchQueue140=Promise.resolve(),watchNext140=0;
function watchSlot140(account,active){
  const slot=watchQueue140.then(async()=>{
    if(!active())return false;
    const ms=watchNext140-performance.now();
    if(ms>0)await new Promise(done=>setTimeout(done,Math.ceil(ms)));
    if(!active())return false;
    watchNext140=performance.now()+(account.environment==="paper"?575:225);
    return true
  });
  watchQueue140=slot.catch(()=>{});
  return slot
}
async function watchRead140(item,account,read,publicQuote,active,slot=watchSlot140){
  const stock=item.kind==="stock-us"||item.kind==="stock-kr";
  const index=item.kind==="index";
  const query=async action=>{
    if(!account||!active()||!await slot(account,active)||!active())return null;
    try{return await read(action,{instrument:item},account)}catch{return null}
  };
  let quote=null,book=null;
  if(!index&&account){
    // KIS overseas option quotes already include both top prices and expiry.
    if(item.kind==="option-us")quote=await query("quote");
    if(!watchPair140(quote))book=await query("book");
    if(item.kind!=="option-us")quote=await query("quote");
  }
  if(active()&&(index||(stock&&!quote))){
    try{quote=await publicQuote(item)}catch{}
  }
  return active()?watchResult140(item,quote,book):null
}
'''

PULL = r'''   const data=Object.create(null);
   const active=()=>!gone&&!document.hidden;
   for(let j=0;j<t.watchlist.length&&active();j+=3){
    await Promise.all(t.watchlist.slice(j,j+3).map(async d=>{
      try{
        const acct=d.kind==="index"?null:xd(c,m,d.kind,Be(d)?undefined:"kis");
        const next=await watchRead140(d,acct,At,Eu,active);
        if(!active())return;
        data[d.symbol]=next;
        wv(before=>({...before,[d.symbol]:next}))
      }catch{}
    }))
   }
   if(active())wv({...data})
'''

def patch(s):
    def change(old,new):
        nonlocal s
        if s.count(old)!=1:
            raise ValueError("Unexpected watchlist fragment: "+old)
        s=s.replace(old,new)

    change('function marketLine114(', HELPERS+'function marketLine114(')
    change('return{symbol:a.symbol,price:l,change:r?-Math.abs(n):n,',
           'return{symbol:a.symbol,price:l,watchBid140:e.bidPrice??e.bid,watchAsk140:e.askPrice??e.ask,change:r?-Math.abs(n):n,')
    change('return{symbol:a.symbol,price:l,change:n,changePercent:u,asOf:s.toISOString()',
           'return{symbol:a.symbol,price:l,watchBid140:t.bid,watchAsk140:t.ask,change:n,changePercent:u,asOf:s.toISOString()')
    start=s.index('   const data={};',s.index('let gone=false,running=false;'))
    end=s.index('  }finally{running=false}',start)
    if 'At("quote",{instrument:d},acct)' not in s[start:end]:
        raise ValueError('Unexpected watchlist polling code')
    s=s[:start]+PULL+s[end:]
    # Selected trading-panel last trades must not override watchlist values.
    change('marketLine114(d,(d.symbol===f.symbol&&v?.symbol===d.symbol?v:null)??Bh[d.symbol],',
           'marketLine114(d,Bh[d.symbol],')
    change('o.jsx("strong",{children:re(x?.price,d.currency??"USD")}),',
           '''d.kind==="index"?o.jsx("strong",{children:re(x?.price,d.currency??"USD")}):
 o.jsxs("strong",{children:[
   re(x?.price,d.currency??"USD"),
   o.jsx("small",{children:x?.basis140==="mid"?"호가 중간값":Number.isFinite(x?.price)?"체결가":"미확인"})
 ]}),''')
    return s
