"""Exercise actual IndexedDB, sparse action extraction and the numeric replay worker."""
import os
from pathlib import Path
from urllib.parse import urlsplit
from zipfile import ZipFile
from playwright.sync_api import sync_playwright
from device_ui import ROOT, URL, TYPES

if not os.getenv("QA_APK"):
    assets = {f.name:f.read_bytes() for f in (ROOT/"web").iterdir() if f.is_file()}
else:
    with ZipFile(os.environ["QA_APK"]) as z:
        assets = {k[7:]: z.read(k) for k in z.namelist() if k.startswith('assets/')}
errors = []

def serve(route):
    u = urlsplit(route.request.url)
    k = u.path[1:]
    if u.scheme != 'https' or u.hostname != 'turncoach.invalid' or k not in assets:
        errors.append('unexpected request')
        return route.abort()
    mime = TYPES[k.rsplit('.',1)[1]]
    route.fulfill(body=assets[k], content_type=mime+('' if k.endswith('.png') else '; charset=UTF-8'))

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--disable-gpu'])
    ctx=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
    ctx.route('**/*',serve)
    ctx.add_init_script("""window.Turn={expand:()=>{},pause:()=>{},ready:()=>{},keyboard:()=>{}}""")
    page=ctx.new_page()
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.set_default_timeout(8500)
    page.goto(URL)
    js=page.evaluate
    def click(name,idx=None):
        root='#veil ' if js('!!modal') else ''
        opt=f'[data-i="{idx}"]' if idx!=None else ''
        page.locator(f'{root}[data-a="{name}"]{opt}').first.click()
    def check_width():
        assert js("""[...document.querySelectorAll('html,.sheet,.sheetBody,.rp-body,.rp-nav,.rp-pair')].every(
           x=>!x.clientWidth||x.scrollWidth<=x.clientWidth+1)""")
        assert not errors,errors
    def snap(name):
        if os.getenv('QA_DIR'):
            page.screenshot(path=str(Path(os.environ['QA_DIR'])/(name+'.png')))
    page.on('console',lambda m: print(m.text[:220]) if m.type=='error' else None)
    def wait_for(name):
        page.wait_for_selector('#veil [data-a="'+name+'"]',timeout=20000)
        check_width()
    def create(n):
        return js("""async n=>{
          resetBattle();S.active=0;S.source='직접 입력';S.example=false;
          S.foe=blank('Lucario',78);
          S.preview=['Lucario','Gengar','Garchomp','Pikachu','Primarina','Dragonite'];
          mine().item='Choice Band';await save();
          const before=MatchBook.point();
          const used=rank().actions.find(a=>a.name==='Dragon Claw');
          if(!used)throw Error('No dragon claw');
          BattleState.apply(S,{kind:'move',species:'Garchomp',side:'own',value:'Dragon Claw'},'직접');
          await save({before});
          BattleState.advance(S,2,'직접');await save();
          TrackPanel.process('상대 루카리오의 인파이트!',99,false);
          for(let i=3;i<8;i++){
            BattleState.advance(S,i,'직접');await save();
            recall(i%2?'Gengar':'Lucario',78);await save()
          }
          BattleState.hp(mine(),0);await save();
          const beforeKO=MatchBook.point();
          const next=rank().actions[0];
          if(!next||next.kind!=='switch')throw Error('No switch');
          activate(next.index);await save({before:beforeKO});
          await save({finish:{result:n%2?'loss':'win',note:'PRIVATE',via:'직접 종료'}});
          const row=await MatchBook.get(S.tracker.book.id);
          window.testRow=row;
          return {data:ReplayFit.collect(row),expected:used.rlFeatures}
        }""",n)
    assert not errors,errors
    first=create(0)
    game=first['data']
    assert game and len(game['actions'])==2,game
    assert game['actions'][0]['x']==first['expected']
    assert game['actions'][1]['x'][12]==1
    assert len(game['predictions'])==6 and sum(p['y'] for p in game['predictions'])==5,game
    print("Actual non-first move, 16 pre-action inputs, direct switch candidates and forced replacement passed")
    assert js("""()=>{
      const old=copy(testRow);
      for(const s of old.steps){delete s.learning;delete s.learningPrior}
      const approximate=ReplayFit.collect(old,true);
      return !ReplayFit.collect(old)&&approximate?.legacy&&approximate.actions.length===2&&
        approximate.predictions.length===0
    }""")
    assert js("""()=>{
      const demo=copy(testRow);demo.steps[0].learning={example:true};
      const noAction=copy(testRow);for(const s of noAction.steps)s.events=[];
      const undo=copy(testRow);undo.steps.splice(2,0,{...undo.steps[0],events:[{text:'직전 변경 취소'}]});
      const original=ReplayFit.collect(testRow);
      const numeric=ReplayFit.numeric(original,[]);
      return !ReplayFit.collect(demo,true)&&!ReplayFit.collect(noAction)&&
         !ReplayFit.collect({...testRow,ended:null})&&!ReplayFit.collect({...testRow,result:'unknown'})&&
         !ReplayFit.collect({...testRow,result:'draw'})&&ReplayFit.collect(undo).actions.length===1&&
         numeric.predictions.every(p=>p.y===0)&&!JSON.stringify(numeric).includes('PRIVATE')&&
         !JSON.stringify(numeric).includes('Garchomp')
    }""")
    print("Demo, unknown, draw, unconfirmed recommendations and undone decisions excluded; legacy opt-in OK")
    for i in range(1,5):
        create(i)
    js('()=>go(3)')
    click('rpLearn')
    wait_for('rpCheck')
    click('rpAll')
    assert page.locator('.rp-check input:checked').count()==5
    click('rpCheck')
    wait_for('rpTrain')
    snap("training-review")
    assert page.locator('[id^=rpSwitch]:checked').count()==0
    assert page.locator('[id^=rpSwitch]').count()==25
    assert page.locator('[id^=rpStay]').count()==5
    assert page.locator('[id^=rpStay]:checked').count()==5
    # Omit one mistaken observation, keeping the game and all five switches.
    js('document.querySelector("[id^=rpStay]").checked=false')
    js("""()=>{for(const e of document.querySelectorAll('[id^=rpSwitch]'))e.checked=true}""")
    click('rpTrain')
    wait_for('rpPolicy')
    snap("training-result")
    text=page.inner_text('#veil')
    assert '훈련 4경기' in text and '검증 1경기' in text,text
    assert '직접 교체 20건' in text,text
    assert '기술 사용 3건' in text,text
    assert '기절 후 교체 5건' in text,text
    assert js("!PolicyPanel.marker()")
    click('rpPolicy')
    assert page.input_value("#policyStrength")=="25"
    click("policyApply")
    assert '실전 복기' in page.inner_text("#app")
    click('rpResultView')
    click('rpForecast')
    click('forecastInstall')
    assert js("TURN_FORECAST.profile==='device_replay'")
    page.reload()
    assert js("TURN_FORECAST.profile==='device_replay' && !!PolicyPanel.marker()")
    check_width()
    print("Opt-in direct labels, hold-out, unchanged recommendations until explicit application and reload passed")
    # Both normal choices are made before either action resolves. The HUD may
    # reveal the incoming foe or damage taken before it shows our move.
    trace = js("""async ()=>{
      resetBattle(); S.active=0; S.source='직접 입력'; S.example=false;
      S.foe=blank('Lucario',78);
      S.preview=['Lucario','Gengar','Garchomp','Pikachu','Primarina','Dragonite'];
      await save();
      const expected=[], revealed=[];
      const vector=name=>MatchBook.point().learning.actions.find(a=>a.name===name).x;
      const move=async (side,value)=>{
        const before=MatchBook.point();
        const species=(side==='own'?mine():S.foe).species;
        if(!BattleState.apply(S,{kind:'move',side,species,value},'화면'))
          throw Error('Move rejected: '+species+' '+value);
        await save({before});
      };
      const advance=async turn=>{BattleState.advance(S,turn,'직접');await save()};
      expected.push(vector('Dragon Claw'));
      recall('Gengar',100);await save();
      revealed.push(vector('Dragon Claw'));
      await move('own','Dragon Claw');

      await advance(2);
      expected.push(vector('Dragon Claw'));
      await move('foe','Shadow Ball');
      BattleState.hp(mine(),33);await save();
      revealed.push(vector('Dragon Claw'));
      await move('own','Dragon Claw');

      // A KO creates a separate decision using the post-KO board. Next turn
      // belongs to the new lead, not the fallen member.
      await advance(3);
      await move('foe','Shadow Ball');
      BattleState.hp(mine(),0);await save();
      const before=MatchBook.point(), next=rank().actions[0];
      expected.push(vector(next.name));
      activate(next.index);await save({before});
      await advance(4);
      const attack=rank().actions.find(a=>a.kind==='move');
      expected.push(vector(attack.name));
      await move('own',attack.name);
      await save({finish:{result:'win',via:'직접 종료'}});
      const row=await MatchBook.get(S.tracker.book.id);
      const actual=ReplayFit.collect(row).actions;
      // A lost turn opening cannot be reconstructed from later observations.
      const switched=row.steps.findIndex(s=>s.events.some(e=>e.action==='foeSwitch'));
      if(switched<1)throw Error('Expected the switch to follow an initial observation');
      for(const s of row.steps.slice(0,switched))s.learning=null;
      row.steps[switched].learningPrior=null;
      return {expected,revealed,actual,incomplete:ReplayFit.collect(row).actions.map(a=>a.turn)};
    }""")
    actual = trace['actual']
    assert [(a['turn'],a['x'][12]) for a in actual]==[(1,0),(2,0),(3,1),(4,0)],actual
    assert all(x!=y for x,y in zip(trace['expected'],trace['revealed'])),trace
    mismatches=[a['turn'] for a,x in zip(actual,trace['expected']) if a['x']!=x]
    assert not mismatches, f"Wrong decision-time features on turns {mismatches}"
    assert trace['incomplete']==[2,3,4],trace['incomplete']
    print("Pre-switch and pre-damage decisions, post-KO replacement, and next turn passed")
    browser.close()
