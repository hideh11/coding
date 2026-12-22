from pathlib import Path
def patch(s):
 def block(first,end,insert):
  nonlocal s
  assert s.count(first)==1,first
  i=s.index(first)
  s=s[:i]+insert+s[s.index(end,i):]
 def change(a,b):
  nonlocal s
  assert s.count(a)==1,a
  s=s.replace(a,b)
 change('function ih(){',Path(__file__).with_name('ticks.js').read_text()+'\nfunction ih(){')
 block('Nv=(f.tickSize',',Vh=d=>','Hh=d=>St(String(step131(f,Number(wt),d,Be(f)&&f.currency==="KRW"?100:.01)))')
 block('let u=n.tickSize*','throw new Error(\x60','let u=tick131(n,a.price);if(offTick131(n,a.price,u))')
 block('const tick=master.tickSize*','if(us&&!(tick>0))','const tick=tick131(master,change.price);\n   ')
 change('if(tick>0&&Math.abs(change.price/tick-Math.round(change.price/tick))>1e-5)','if(offTick131(master,change.price,tick))')
 change('if(!W||!vn(W,f)){El("주문 계좌를 선택해 주세요.");return}', '''if(!W||!vn(W,f)){El("주문 계좌를 선택해 주세요.");return}
 if(bands131(f)&&offTick131(f,b,tick131(f,b))){
   El("호가단위 "+tick131(f,b).toFixed(2)+" · "+step131(f,b,-1).toFixed(2)+" 또는 "+step131(f,b,1).toFixed(2)+" 입력 가능");return
 }''')
 return s
