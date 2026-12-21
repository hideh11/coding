from pathlib import Path
def patch(s):
 def change(a,b):
  nonlocal s
  assert s.count(a)==1,a
  s=s.replace(a,b)
 change('async function recover127(',Path(__file__).with_name('partial.js').read_text()+'\nasync function recover127(')
 change('output.push({...fresh,holdings});','''output.push(partial129(fresh)?await quote129(fresh,old,account,read,valid,now):{...fresh,holdings});''')
 change('   if(!old||!(age>=0&&age<86400000)', '''   if(old&&partial129(old)&&account.environment==="real"&&age>=0&&age<86400000){
     output.push(await quote129({...old,cached129:true},old,account,read,valid,now));
     continue
   }
   if(!old||!(age>=0&&age<86400000)''')
 change('const value=markRow127([r]', '''if(partial129(r))return equity129(r,fxRate118(live));
   const value=markRow127([r]''')
 change('r.push({symbol:row.pdno,exchange:', 'r.push({symbol:row.pdno,last129:qe(row.ovrs_now_pric1),exchange:')
 change('cashKRW:c?qe(all.tot_dncl_amt):null,allocationType:', 'brokerTotal129:total,cashKRW:c?qe(all.tot_dncl_amt):null,allocationType:')
 change('next={...next,price:q.price,marketValue:value','next={...next,last129:q.price,price:q.price,marketValue:value')
 change('if(blocked||!rows.length||rows.map', '''const estimated=rows.some(x=>x.estimated127&&Number.isFinite(x.totalKRW));
 if((blocked&&!estimated)||!rows.length||rows.map''')
 change('parts:one115Parts(x)','parts:one115Parts(x.estimated127?{...x,partial:false}:x)')
 change('live125:true,accounts,totalKRW','live125:true,estimate129:estimated,accounts,totalKRW')
 change('const status=incomplete?h("div",{className:"unavailable115",children:"일부 자산 미확인 · 현재 기록 보류"})','''const status=incomplete?h("div",{className:"unavailable115",children:rows.at(-1)?.r.estimate129?"추정 포함 · 자동 기록 보류":"일부 자산 미확인 · 현재 기록 보류"})''')
 change('r.live125?"현재":"최근 기록"', 'r.estimate129?"현재 추정":r.live125?"현재":"최근 기록"')
 change('partial||missing?"현재 보유 주식 · 확인분":"현재 보유 주식"', 'rows.some(x=>x.stocks129)?"현재 보유 주식 · 추정 포함":partial||missing?"현재 보유 주식 · 확인분":"현재 보유 주식"')
 change('estimate127?"최종 체결가 기준 추정 포함"', 'estimate127?(Mn.some(r=>r.stocks129&&r.cashKRW==null)?"주식 합산 · 미확인 현금 제외":"최종 체결가 기준 추정 포함")')
 change('let b=Mn.find(I=>I.accountId===d.id)?.totalKRW??(c.some(I=>I.id===d.id)?null:0);','let b=Mn.find(I=>I.accountId===d.id)?.totalKRW??null;')
 change('d.maskedAccount+" · 추정":d.maskedAccount','d.maskedAccount+" · 추정":b==null?d.maskedAccount+" · 미확인":d.maskedAccount')
 return s
