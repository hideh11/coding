from pathlib import Path
def patch(s):
 def sub(a,b):
  nonlocal s
  assert s.count(a)==1,(a,s.count(a))
  s=s.replace(a,b)
 sub('function one114Holdings(positions,open){',Path(__file__).with_name('valuation.js').read_text()+'function one114Holdings(positions,open,view={}){')
 sub('const values=[\n          hs("div"', 'const [amount,gain]=amount118(d,JSON.stringify([d.accountId,d.symbol,d.side,j]),view);const values=[\n          hs("div"')
 sub('re(d.marketValue,d.currency),\n          (d.profit!=null&&d.profit>=0?"+":"")+re(d.profit,d.currency)','amount,gain')
 sub('children:k===4&&d.currency?hs("span",{children:[v,h("em",{children:d.currency})]}):v','children:v')
 sub('function ih(){','''function ih(){
 const [flags118,setFlags118]=A.useState({});
 const flip118=key=>setFlags118(prev=>({...prev,[key]:!prev[key]}));''')
 sub('b&&Dr(b,d.accountId)}):','b&&Dr(b,d.accountId)},{fx:rate118,flags:flags118,flip:flip118}):')
 sub('totalKRW:p+f*h,cashKRW:null','totalKRW:p+f*h,usdKrw118:h||null,cashKRW:null')
 sub('totalKRW:Da(r.fm_opt_icld_asst_evlu_amt)','method118:"value",brokerOptions118:Da(r.fm_opt_evlu_amt),exOptions118:Da(r.fm_tot_asst_evlu_amt),totalKRW:Da(r.fm_opt_icld_asst_evlu_amt)')
 sub('totalKRW:Da(i.prsm_dpast_amt??i.prsm_dpast)','method118:"pnl",brokerOptions118:Da(i.opt_evlu_pfls_amt),totalKRW:Da(i.prsm_dpast_amt??i.prsm_dpast)')
 sub('averagePrice:X(c.fm_ccld_avg_pric)','badSide118:!["01","02"].includes(c.sll_buy_dvsn_cd),averagePrice:Da(c.fm_ccld_avg_pric)')
 sub('averagePrice:X(p.ccld_avg_unpr1)','badSide118:!/매수|매도/.test(p.sll_buy_dvsn_name),averagePrice:Da(p.ccld_avg_unpr1)')
 sub('Mn=C,Gd=', 'rate118=fxRate118(C),usd118=!!(rate118&&flags118.total),Mn=marked118(C,Vd),Gd=')
 sub('Xd=C.flatMap(d=>d.holdings.map(x=>({...x,accountId:d.accountId,...LL(x,Vd)})))','Xd=Mn.flatMap(d=>d.holdings.map(x=>({...x,accountId:d.accountId})))')
 sub('onefolioAssetAppend(current,B,captured,id)','onefolioAssetAppend(current,marked118(B,current.preferences?.optionPriceBasis),captured,id)')
 sub('C.filter(d=>d.partial).map','Mn.filter(d=>d.partial).map')
 sub('className:"portfolio-change",children:(0,o.jsx)("span",{className:"secondary",children:Gd?', 'className:"portfolio-change",children:[rateLabel118(rate118),(0,o.jsx)("span",{className:"secondary",children:Gd?')
 sub(':null})}),(0,o.jsx)("div",{className:"hero-chart"',':null})]}),(0,o.jsx)("div",{className:"hero-chart"')
 i=s.index('children:Gd?',s.index('re(Xh)'))
 j=s.index(',(0,o.jsx)("p",{children:`${C.length}',i)
 s=s[:i]+'''children:(Gd?"확인된 평가금액 · 일부 자산 제외":"총 평가금액")+(usd118?" · 달러 환산":" · 원화 환산")}),
 o.jsx("strong",{children:o.jsxs("button",{type:"button",className:"amount118",disabled:!rate118,onClick:()=>flip118("total"),children:[money118(mi==null?null:usd118?mi/rate118:mi,usd118?"USD":"KRW"),o.jsx("small",{children:(usd118?" USD":" 원")+(rate118?" ⇄":"")})]})}),rateLabel118(rate118)'''+s[j:]
 return s
