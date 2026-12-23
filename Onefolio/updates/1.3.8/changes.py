"""Add built-in releases and read-only market news to Onefolio 1.3.7."""
import json
from pathlib import Path
from datetime import datetime,timedelta
from zoneinfo import ZoneInfo
from urllib.parse import urlsplit

def events():
    rows=[]
    for kind in ("economic","fed","earn"):
        for date,time,name,link in json.loads(Path(kind+".json").read_text()):
            assert urlsplit(link).scheme=="https" and urlsplit(link).hostname and name.strip()
            local=datetime.strptime(date+" "+(time or "00:00"),"%Y-%m-%d %H:%M").replace(tzinfo=ZoneInfo("America/New_York"))
            end=local if time else local+timedelta(days=1)
            rows.append([kind,date,time,name,link,int(local.timestamp()*1000),int(end.timestamp()*1000)])
    assert len(rows)==len(set((r[1],r[3]) for r in rows))
    return sorted(rows,key=lambda r:r[5])

def patch(s):
    def change(before,after,n=1):
        nonlocal s
        assert s.count(before)==n,before
        s=s.replace(before,after)
    change('{id:"watch",label:"관심종목",icon:Ou},','{id:"watch",label:"관심종목",icon:Ou},{id:"markets138",label:"시장 소식",icon:Calendar138},')
    change('e==="watch"&&$h,','''e==="watch"&&$h,
 e==="markets138"&&o.jsx(Market138,{read:At,account:c.find(a=>a.broker==="kis"&&a.environment==="real"&&a.productCode==="01")||c.find(a=>a.broker==="kis"&&a.environment==="real"),watch:t.watchlist}),''')
    change('(0,o.jsxs)("div",{className:"heading-actions"', 'e==="markets138"?o.jsx("span",{className:"time138",children:"한국시간 · KST"}):(0,o.jsxs)("div",{className:"heading-actions"')
    change('"symbols","contracts","indices","orders"', '"symbols","contracts","indices","orders","news138"',2)
    change('let l=e.params??{};if(e.action==="contracts")', 'let l=e.params??{};if(e.action==="news138"&&t.environment!=="real")throw Error("실전 계좌 필요");if(e.action==="contracts")')
    change('if(e.action==="connect")return await iw(t,n)', '''if(e.action==="news138"){
      await onefolioMarketSlot(a);Xa(a);
      const payload=await n("/uapi/overseas-price/v1/quotations/news-title","HHPSTH60100C1",
        {INFO_GB:"",CLASS_CD:"",NATION_CD:"US",EXCHANGE_CD:"",SYMB:"",DATA_DT:"",DATA_TM:"",CTS:""});
      Xa(a);return {data:parseNews138(payload),token:r}
    }
    if(e.action==="connect")return await iw(t,n)''')
    module=Path("market.js").read_text().replace("/*CAL138*/",json.dumps(events(),ensure_ascii=False,separators=(',',':')))
    change('function ih(){',module+'\nfunction ih(){')
    return s
