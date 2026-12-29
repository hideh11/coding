"""Read stock option listings from the public product master, with optional strike."""
def patch(source):
    def one(before,after):
        nonlocal source
        if source.count(before)!=1: raise ValueError('trade151: unexpected anchor '+before)
        source=source.replace(before,after)
    # Keep the master date local to the display. The order instrument's expiry
    # remains the original month and its schema and validation are unchanged.
    one('async function mL(e,a=!1,t){','''const stockDates151=new WeakMap();
async function mL(e,a=!1,t){''')
    one('let h=ad(c,f);','''const stockSearch151=c==="fostkcode.mst"&&e.market==="stock-option"&&!t;
if(stockSearch151&&n&&Ye(f,248,280).toUpperCase()!==n)continue;
let h=ad(c,f);''')
    one('if(h.masterUpdatedAt=new Date(p).toISOString(),t)return[h];','''if(h.masterUpdatedAt=new Date(p).toISOString(),t)return[h];
if(stockSearch151&&h.optionUnderlyingType==="stock"&&h.expiry){
  const date=iso117(Ye(f,37,45));
  if(date&&date.slice(0,7)===h.expiry)stockDates151.set(h,{symbol:h.symbol,expiry:date});
}
''')
    one('one114Class(d)==="옵션"?one114Meta(d,undefined,true):d.symbol',
        'one114Class(d)==="옵션"?one114Meta(d,stockDates151.get(d),true):d.symbol')
    one('[lo,Dh]=(0,A.useState)("360")','[lo,Dh]=(0,A.useState)(""),[page151,turn151]=A.useState(0)')
    # Futures-option selections use a different instrument and strike scale.
    one('if(d==="trading"){wr(false);Dr(defaultStock117(t.watchlist));return}',
        '''if(d==="trading"){wr(false);Dr(defaultStock117(t.watchlist));return}
        if(d==="stock-options"&&e!==d&&f.optionUnderlyingType!=="stock"){
            Dh("");Th("call");Ah(new Date().toISOString().slice(0,7));
        }''')
    one('li.current++,jt([]),Ul("")},[ro,Rd,lo,ql,Dn,e,m]',
        'li.current++,turn151(0),jt([]),Rh(false),Ul("")},[ro,Rd,lo,ql,Dn,e,m]')
    start=source.index('let Vv=async()=>{let d=++li.current;')
    end=source.index(',Kv=async()=>',start)
    one(source[start:end],r'''let Vv=async()=>{
        const request=++li.current;
        const underlying=ro.trim().toUpperCase(),strike=lo.trim();
        Ul("");jt([]);turn151(0);Rh(false);
        if(!underlying||e!=="stock-options")return;
        if(strike&&(!Number.isFinite(Number(strike))||Number(strike)<=0)){
            Ul("행사가를 올바르게 입력해 주세요.");return;
        }
        if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(Rd)){
            Ul("만기 월을 확인해 주세요.");return;
        }
        Rh(true);
        try{
            const rows=await gr({kind:"option-us",market:"stock-option",underlying,
                expiry:Rd.replace("-",""),
                ...(strike?{strike:Number(strike)}:{ }),
                optionType:ql==="put"?"put":"call"});
            if(request!==li.current)return;
            const items=Array.isArray(rows)?rows.filter(x=>x?.kind==="option-us"&&x.optionUnderlyingType==="stock"&&
                x.verified&&x.underlying?.toUpperCase()===underlying):[];
            const date=x=>stockDates151.get(x)?.expiry||x.expiry||"";
            items.sort((a,b)=>date(a).localeCompare(date(b))||
                a.strike-b.strike||a.symbol.localeCompare(b.symbol));
            jt(items);
            if(!items.length)Ul("입력 조건과 일치하는 공식 상장 종목을 찾지 못했어요.");
        }catch(error){
            if(request===li.current)Ul(error?.message||"주식 옵션 목록을 불러오지 못했습니다.");
        }finally{
            if(request===li.current)Rh(false);
        }
    }''')
    one('clear117(),Eh(d.target.value.toUpperCase()),jt([])','clear117(),Eh(d.target.value.toUpperCase()),Dh(""),jt([])')
    one('step:"any",value:lo,onChange:','step:"any",value:lo,placeholder:"전체 행사가",onChange:')
    one('disabled:Oh||!!_t||!ro.trim(),onClick:Vv','disabled:Oh||!ro.trim(),onClick:Vv')
    start=source.index('className:"builder-note"',source.index('Yv=(0,o.jsxs)("section",{className:"panel contract-builder"'))
    end=source.index('Iv.map(d=>',start)
    one(source[start:end]+ 'Iv.map(d=>','''className:"builder-note",children:"계좌 없이 상장 계약을 검색할 수 있습니다. 시세 조회와 주문에는 한국투자증권 해외선물옵션(08) 계좌가 필요합니다."}),
      Mh&&o.jsx("div",{className:"inline-error",role:"alert",children:Mh}),
      Iv.length>0&&o.jsxs("nav",{className:"of-pages","aria-label":"주식 옵션 계약 목록",children:[
        Iv.length>10&&o.jsx("button",{type:"button",disabled:page151===0,onClick:()=>turn151(i=>Math.max(0,i-1)),children:"이전"}),
        o.jsx("span",{"aria-live":"polite",children:(Iv.length>10?(page151+1)+" / "+Math.ceil(Iv.length/10)+" · ":"")+Iv.length+"개 계약"}),
        Iv.length>10&&o.jsx("button",{type:"button",disabled:(page151+1)*10>=Iv.length,onClick:()=>turn151(i=>Math.min(Math.ceil(Iv.length/10)-1,i+1)),children:"다음"})
      ]}),
      Iv.slice(page151*10,(page151+1)*10).map(d=>''')
    return source
