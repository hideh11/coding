"""Simplify only the WebView presentation. Preserve broker and snapshot metadata."""
def patch(s):
 def change(old,new,n=1):
  nonlocal s
  assert s.count(old)==n,(old,s.count(old))
  s=s.replace(old,new)
 change('"기타 · 미확인"', '"기타"')
 change('?"분기물":"주기 미확인"', '?"분기물":""')
 change('const strike=i.strike??d.strike;', 'const strike=i.strike??d.strike,cycleLabel=showCycle?cycleText118(d):"";')
 change('+(showCycle?" · "+cycleText118(d):"")','+(cycleLabel?" · "+cycleLabel:"")')
 change('if(!date)return "만기일 미확인";','if(!date)return "—";')
 change(r'O.expiry??"\uB9CC\uAE30 \uBBF8\uD655\uC778"', 'O.expiry??"—"')
 change('one114Meta(d,undefined,true)+(d.estimated127||d.usedLast127?" · 추정":"")','one114Meta(d,undefined,true)')
 change('rows.some(x=>x.stocks129)?"현재 보유 주식 · 추정 포함":partial||missing?"현재 보유 주식 · 확인분":"현재 보유 주식"','"현재 보유 주식"')
 change('estimate127?"평가금액 · 추정 포함":','estimate127?"평가금액":',2)
 change('Mn.find(r=>r.accountId===d.id)?.estimated127?d.maskedAccount+" · 추정":b==null?d.maskedAccount+" · 미확인":d.maskedAccount','d.maskedAccount')
 change('idx===count-1?(r.estimate129?"현재 추정":r.live125?"현재":r.note?.startsWith("추정 포함")?"최근 기록 · 추정":"최근 기록"):r.note?.startsWith("추정 포함")?"과거 기록 · 추정":"과거 기록"','idx===count-1?(r.live125?"현재":"최근 기록"):"과거 기록"')
 change('h("span",{children:"현재 구성 미확인"})','null')
 change('children:"일부 자산 구성 미확인"','children:"구성 내역 없음"')
 change('Number.isFinite(Xh)?re(Xh)+"원":"미확인"','Number.isFinite(Xh)?re(Xh)+"원":"—"')
 change('x.delayed===true?"지연 가능":"미확인"','x.delayed===true?"지연 가능":"—"')
 change('label:(k,name)=>name+(labels[k]?" · "+labels[k]:"")','label:(k,name)=>name+(labels[k]&&!["추정","미확인"].includes(labels[k])?" · "+labels[k]:"")')
 # Render genuine exclusions without repeating per-account valuation commentary.
 change('function stockLine125(rows,rate,partial){','''function assetMessage136(row){
   if(!row.partial)return "";
   if(row.estimated127){
     if(!Number.isFinite(row.totalKRW))return "평가 불가";
     return [row.cached129||row.stale133?"이전 잔고":"",
       row.missing129?"일부 종목 제외":"",
       row.stocks129&&row.cashKRW==null?"현금 제외":""].filter(Boolean).join(" · ")
   }
   if(row.note?.includes("추정예탁자산"))return row.note.includes("한 페이지")?"일부 종목 생략":"잔고 재조회 필요";
   return row.note?.replace(/ 미확인$/," 조회 불가")||"잔고 재조회 필요"
 }
function stockLine125(rows,rate,partial){''')
 start=s.index('Mn.filter(d=>d.partial).map(d=>')
 stop=s.index(']},d.accountId)),o.jsxs("section",{className:"panel balance-hero"',start)
 s=s[:start]+'''Mn.map(d=>{const message=assetMessage136(d);return message?o.jsxs("div",{className:"notice",children:[o.jsx(Ut,{size:16}),message]},d.accountId):null}),'''+s[stop+len(']},d.accountId)),'):]
 return s
