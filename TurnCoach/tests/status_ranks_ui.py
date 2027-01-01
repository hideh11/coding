"""Signed app regression. Optional QA_FLOETTE and QA_STATUS_RANKS are local
command and status images, used in memory only. No private assets are needed.
"""
import base64
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
from upgrade_ui import ROOT, URL, session

OWN = {'atk': -2, 'def': 0, 'spa': 6, 'spd': 6, 'spe': 0, 'accuracy': 0, 'evasion': 0}

FIXTURES = """()=>{
  window.mockBoard = (side='own', stages=[-2,0,6,6,0,0,0], defect='', width=1440) => {
    let c=document.createElement('canvas'); c.width=width;c.height=width*5/8;
    const p=c.getContext('2d');
    p.scale(width/1536,width/1536);
    function rect(x,y,w,h,color){p.fillStyle=color;p.fillRect(x,y,w,h)}
    rect(0,0,1536,960,'#111');
    rect(395,115,373,101,'#211976');rect(768,115,373,101,'#6b1636');
    for (const [x,name] of [[620,'own'],[916,'foe']])
      rect(x-31,134,62,63,(name===side || defect==='double')?'#c9ee28':'#e5e6ff');
    rect(120,517,540,290,'#6857d7');
    for(const [j,y] of [536,574,613,651,690,748,786].entries()){
      for(let i=0;i<6;i++){
        const x=310.5+i*43.2, n=stages[j];
        let sign=i<Math.abs(n)?Math.sign(n):0;
        if(defect==='gap' && j===2 && i===2) sign=0;
        if(defect==='mixed' && j===2 && i===2) sign=-1;
        p.beginPath();
        if(sign){
          p.fillStyle=sign>0?'#46fac0':'#ffb300';
          p.moveTo(x-14,y+12*sign); p.lineTo(x,y-14*sign);p.lineTo(x+14,y+12*sign);
          p.closePath();
        } else {p.fillStyle='#b6aeee';p.arc(x,y,6,0,2*Math.PI)}
        p.fill()
      }
    }
    if(defect==='covered') rect(345,567,18,16,'#ffffff');
    if(defect==='purple') rect(0,0,1536,960,'#6857d7');
    return c.toDataURL('image/jpeg',.95);
  };
  window.jpeg = async (bytes,width,quality) => {
    let img=new Image();img.src='data:image/webp;base64,'+bytes;await img.decode();
    const c=document.createElement('canvas');c.width=width;c.height=width*img.height/img.width;
    c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    return c.toDataURL('image/jpeg',quality);
  };
  window.feed = async (url,n=1) => {
    for(let i=0;i<n;i++) await liveFrame(url.split(',')[1]);
  };
  window.plate = async () => {
    if(window.realCmd) return feed(realCmd,2);
    const scan=Vision.scan;
    try {
      const bar=(name)=>({name,confidence:1,candidates:[name],hp:100,hpConfidence:1});
      Vision.scan=()=>({own:bar('Floette-Mega'),foe:bar('Gyarados'),regions:{}});
      for(let i=0;i<2;i++) {lastFrame={};analyze()}
      render();
    } finally {Vision.scan=scan}
  };
}"""


def run(browser):
    apk = os.getenv('QA_APK', ROOT / 'dist/TurnCoach-1.14.10.apk')
    ctx, page, js, click, _, errors = session(browser, apk)
    ctx.add_init_script("window.Turn={expand:()=>{},pause:()=>{},ready:()=>{},keyboard:()=>{}}")
    js("""()=>{
      S.team[0]={species:'Floette-Mega',item:'Floettite',ability:'Fairy Aura',nature:'Timid',
         selected:true,hpPercent:100,points:{hp:22,spa:2,spe:32},moves:['Moonblast','Calm Mind']};
      S.team.forEach((t,i)=>t.selected=i<3);
      S.tracker.turn=9;S.active=0;S.example=false;S.autoMessages=true;save();
    }""")
    page.goto(URL+'?live')
    page.set_viewport_size({'width':258,'height':187})
    js(FIXTURES)
    js("""()=>{window.sample=mockBoard();window.HAS_MESSAGE_OCR=false}""")
    if os.getenv('QA_FLOETTE') and os.getenv('QA_STATUS_RANKS'):
        for key, env in [('realCmd','QA_FLOETTE'), ('sample','QA_STATUS_RANKS')]:
            data = base64.b64encode(Path(os.environ[env]).read_bytes()).decode()
            js("async ([key,data])=>{window[key]=await jpeg(data,1440,.95)}", [key,data])
        print('Using two private frames for command → status → command, JPEG 95.')
    # No trusted plate from this session yet. An old saved slot is insufficient.
    js("feed(sample,2)")
    assert js("TrackPanel.canReviewStatus() && !mine().boosts"), js('notice')
    click('reviewStatus')
    assert js("modal==='ask'")
    click('back')
    js("plate()")
    assert js("mine().species==='Floette-Mega' && S.foe.species==='Gyarados'")
    baseline = js("document.querySelector('.recommend').innerText")
    assert '52.2~61.6%' in baseline, baseline
    assert js("rank().actions.find(a=>a.name==='Moonblast').detail.includes('내구 기준 · 사용률 1위 배분')")
    js("""()=>{
      window.snapshot=()=>JSON.stringify([S.active, mine().species, mine().hpPercent,
        S.foe.species,S.foe.hpPercent,S.tracker.turn,S.field,S.tracker.timers]);
      window.before=snapshot();
      window.countLogs=()=>S.tracker.log.filter(x=>x.via==='상태 확인').length;
    }""")
    js("feed(sample)")
    assert js("!mine().boosts && snapshot()===before && !countLogs()")
    js("feed(sample,3)")
    assert js("mine().boosts")==OWN, js("notice")
    assert js("snapshot()===before && countLogs()===1 && !S.foe.boosts?.spa")
    assert js("JSON.parse(localStorage.getItem(key)).team[S.active].boosts")==OWN
    assert js("document.documentElement.scrollWidth<=innerWidth && document.documentElement.scrollHeight<=innerHeight")
    js("plate()")
    after=js("document.querySelector('.recommend').innerText")
    assert '문포스' in after and '예상 피해 100%' in after, after
    assert js("!rank().actions.some(a=>a.name==='Calm Mind') && snapshot()===before")
    print(baseline.replace('\n',' '),'→',after.replace('\n',' '))
    # An unreadable cell, two highlights or a single inconsistent reading
    # must never erase six confirmed boosts or consume a turn.
    for defect in ['covered','double','gap','mixed']:
        js("defect=>feed(mockBoard('own',undefined,defect),2)", defect)
        assert js("mine().boosts")==OWN
        assert js("snapshot()===before && countLogs()===1 && notice.startsWith('상태 확인')"), js('notice')
    js("""async()=>{
      window.neutral=mockBoard('own',[0,0,0,0,0,0,0]);
      await feed(neutral);await feed(sample);await feed(neutral);
      S.autoMessages=false;await feed(neutral,2);
    }""")
    assert js('mine().boosts')==OWN
    js("""async()=>{
      S.autoMessages=true;
      await plate();
      await feed(mockBoard('foe',[3,-1,4,2,-3,1,-6],'',1152),2);
    }""")
    assert js('S.foe.boosts')=={'atk':3,'def':-1,'spa':4,'spd':2,'spe':-3,'accuracy':1,'evasion':-6}, js('notice')
    assert js('mine().boosts')==OWN
    assert js("countLogs()===2 && snapshot()===before")
    js("feed(neutral,2)")
    assert js("Object.keys(mine().boosts).length===7 && Object.values(mine().boosts).every(x=>x===0)")
    assert js("countLogs()===3 && snapshot()===before")
    js("TrackPanel.commands.trackUndo()")
    assert js('mine().boosts')==OWN
    assert js("countLogs()===2 && S.foe.boosts.spa===4")
    js("closeSheet()")
    js("feed(neutral,2)")
    assert js('mine().boosts')==OWN
    js("plate()")
    js("lostFrame()")
    js("feed(neutral,2)")
    assert js('mine().boosts')==OWN and js('TrackPanel.canReviewStatus()')
    js("plate()")
    # A stale OCR job completing after the status screen must be discarded.
    js("""async()=>{
      window.HAS_MESSAGE_OCR=true;
      window.MessageReader={read:()=>new Promise(r=>window.finishReading=r),reset:()=>{}};
      window.oldRead=TrackPanel.frame(document.createElement('canvas'));
      await feed(neutral,2);
      finishReading({text:'플라엣테의 특수공격이 올라갔다!',conf:99});
      await oldRead;
    }""")
    assert js("mine().boosts.spa===0 && S.tracker.turn===9 && countLogs()===3")
    js("""async()=>{
      TrackPanel.process('플라엣테의 특수공격이 더 이상 올라가지 않는다!',99,false);
      TrackPanel.process('플라엣테의 특수방어가 더 올라가지 않는다!',99,false);
    }""")
    assert js('mine().boosts.spa===6 && mine().boosts.spd===6 && !rank().actions.some(a=>a.name==="Calm Mind")')
    js("""async()=>{
      await loadFrame(neutral,false);
    }""")
    assert js("modal==='ask' && mine().boosts.spa===6")
    click('applyStatus')
    assert js("mine().boosts.spa===0")
    js("loadFrame(sample,false)")
    click('applyStatus')
    assert js('mine().boosts')==OWN
    js("""async()=>{
      await loadFrame(neutral,false);activate(1);
    }""")
    click('applyStatus')
    assert js('S.active===1 && !Object.keys(mine().boosts).length && !Object.keys(S.team[0].boosts).length')
    assert not errors, errors
    ctx.close()
    print('Seven stages, wrong side, repeated frames, stale OCR, manual confirmation, undo and switches passed.')


if __name__=='__main__':
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get('CHROME'))
        run(browser)
        browser.close()
