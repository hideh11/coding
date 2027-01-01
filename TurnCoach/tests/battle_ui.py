"""Exercise the state tracker and restored settings in the APK, with no external pages."""
import os
from pathlib import Path
from urllib.parse import urlsplit
from zipfile import ZipFile
from playwright.sync_api import sync_playwright
from device_ui import ROOT, URL, TYPES

with ZipFile(os.getenv("QA_APK", ROOT / "dist/TurnCoach-1.14.10.apk")) as z:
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
        assert js("""[...document.querySelectorAll('html,.sheet,.sheetBody,.tc-body,.compact')].every(
           x=>!x.clientWidth||x.scrollWidth<=x.clientWidth+1)""")
        assert not errors,errors
    def snap(name):
        if os.getenv('QA_DIR'):
            page.screenshot(path=str(Path(os.environ['QA_DIR'])/(name+'.png')))
    assert js('!!window.STATE_MODELS && typeof MessageReader.read==="function"')
    click('nav',3)
    click('pairAsk')
    click('pairInstall')
    assert js('TURN_FORECAST.width===70 && S.forecastOn && PolicyPanel.marker()==="도구·후속 100%" && TURN_FORECAST.profile==="item_replacement"')
    page.reload()
    assert js('rank().actions.every(a=>Number.isFinite(a.q)) && TURN_FORECAST.width===70')
    click('nav',3)
    click('pairRestore')
    click('pairRevert')
    assert js('!PolicyPanel.marker() && TURN_FORECAST.width===45 && !S.forecastOn')
    click('pairAsk')
    click('pairInstall')
    click('nav',0)
    print("Paired model install, persistence, rollback and reinstall OK")
    click('state','foe')
    click('saveState')
    click('track')
    click('trackInput')
    page.fill('#battleText','한카리아스의 공격이 크게 올라갔다!\n상대 루카리오의 풍선이 터졌다!\n비가 내리기 시작했다!')
    click('trackPreview')
    assert js('!mine().boosts?.atk && !S.field.weather')
    click('trackAccept')
    assert js('mine().boosts.atk===2 && S.field.weather==="Rain" && S.foe.itemState==="used"')
    snap('track')
    click('timerUp','weather')
    assert js('S.tracker.timers.weather.left===6')
    click('nextTurn')
    assert js('S.tracker.turn===2 && S.tracker.timers.weather.left===5')
    click('trackUndo')
    assert js('S.tracker.turn===1 && S.tracker.timers.weather.left===6')
    for w,h in [(320,550),(915,412),(390,844)]:
        page.set_viewport_size({'width':w,'height':h})
        check_width()
    click('field')
    page.check('#isMagicRoom')
    page.check('#isGravity')
    page.check('#defenderSideisAuroraVeil')
    page.select_option('#attackerSidespikes','2')
    click('applyField')
    assert js('S.field.attackerSide.spikes===2 && S.field.defenderSide.isAuroraVeil && S.field.isMagicRoom')
    snap('battle')
    click('state','own')
    page.select_option('#itemState','removed')
    page.check('#suppressed')
    page.locator('#veil summary').click()
    page.select_option('#rankaccuracy','-2')
    click('saveState')
    assert js('mine().boosts.accuracy===-2 && mine().abilityState==="suppressed"')
    js("()=>{activate(1);activate(0);save();render()}")
    assert js('!mine().boosts.atk && !mine().abilityState && mine().itemState==="removed"')
    print("Message preview, timers, field, volatile and persistent effects OK")
    click('track')
    click('state','t1')
    click('faint')
    click('saveState')
    page.reload()
    assert js('S.team[1].fainted && S.team[1].hpPercent===0 && !activate(1) && S.active===0')
    js("TrackPanel.process('한카리아스는 쓰러졌다!',65,false)")
    assert js('!mine().fainted')
    click('track')
    click('trackAccept')
    click('back')
    assert js('mine().fainted && rank().actions.length===1 && result.actions[0].kind==="switch" && result.actions[0].index===2')
    assert js('!observeHP(mine(),99,"내") && mine().hpPercent===0')
    js("""()=>{activate(2); TrackPanel.process('상대 루카리오는 쓰러졌다!',99,false);save();render()}""")
    assert js('S.foe.fainted && rank().actions.length===0')
    js("""()=>{forgetFrame(); recall('Lucario',98);recall('Pikachu',90);S.seen.Primarina={...blank('Primarina',0),fainted:true};save();render()}""")
    assert js('S.seen.Lucario.fainted && S.seen.Lucario.hpPercent===0 && rank().forecast?.p===0')
    click('reset')
    click('resetYes')
    assert js('!S.tracker.log.length && !S.foe.species && !S.field.weather && S.team.every(p=>!p.fainted && !p.itemState && p.hpPercent===100)')
    print("Fainted bench/active, forced switch, KO lock, stale frame, opponent out of reserves and reset OK")
    js("""()=>{S.active=0;S.source='직접 입력';S.foe=blank('Lucario',90);save()}""")
    page.goto(URL+'?live')
    page.set_viewport_size({'width':258,'height':187})
    check_width()
    js("""()=>{recall('Lucario',90);waiting=false;render()}""")
    assert js("document.documentElement.scrollHeight<=innerHeight")
    snap('compact')
    click('track')
    page.set_viewport_size({'width':348,'height':305})
    check_width()
    click('back')
    js("""()=>{const msg='한카리아스의 공격이 크게 올라갔다!';
          TrackPanel.process(msg,99,false);TrackPanel.process(msg,99,false)}""")
    assert js('mine().boosts.atk===2')
    js("""()=>{actions.nextTurn();TrackPanel.process('한카리아스의 공격이 크게 올라갔다!',99,false)}""")
    assert js('mine().boosts.atk===4')
    print("Compact tracker, duplicate frame rejection and consecutive turn handling OK")
    js("""()=>{window.originalScan=Vision.scan;lastFrame={};
        Vision.scan=()=>({foe:{},own:{name:'Garchomp',hp:0,hpConfidence:1,confidence:1}});
        analyze()}""")
    assert js('!mine().fainted')
    js("()=>{analyze();render()}")
    assert js('waiting && mine().fainted && !S.foe.species')
    js("""()=>{Vision.scan=()=>({foe:{},own:{name:'Garchomp',hp:91,hpConfidence:1,confidence:1}});
          analyze();analyze();Vision.scan=originalScan;render()}""")
    assert js('mine().hpPercent===0')
    js("()=>{actions.resetYes();BattleState.hp(S.team[1],0);assignSelected(0)}")
    assert js("S.active===2 && mine().selected && mine().hpPercent>0")
    js("""()=>{assignSelected(0);actions.resetYes();save()}""")
    assert js('mine().firstTurn===true')
    print("One-sided HUD, two stable reads, stale HP, selection guard and new lead OK")
    main=ctx.new_page()
    main.goto(URL)
    js('()=>{busy=true}')
    main.evaluate("()=>{BattleState.hp(S.team[1],0);save()}")
    page.wait_for_function('!!remoteState')
    js('()=>{busy=false;flushRemote()}')
    assert js('S.team[1].fainted && S.team[1].hpPercent===0')
    main.close()
    print("Main screen to overlay sync while decoding OK")
    js("""()=>{actions.resetYes();S.active=0;S.foe=blank('Lucario',65);
         waiting=false;S.source='직접 입력';render();}""")
    js("""async ()=>{const c=document.createElement('canvas');c.width=1200;c.height=675;
         const g=c.getContext('2d');g.fillStyle='#363351';g.fillRect(0,0,c.width,c.height);
         g.fillStyle='#fff';g.font='24px "Noto Sans CJK KR", sans-serif';
         g.fillText('한카리아스가',192,522);g.fillText('쓰러졌다!',192,556);
         await TrackPanel.frame(c)}""")
    if not js("mine().fainted"):
        click('track')
        click('trackAccept')
        click('back')
    assert js("mine().fainted && rank().actions.length && result.actions.every(x=>x.kind==='switch')")
    print("Bundled Korean OCR → tracker → forced switch on a synthetic dialogue OK")
    assert not errors,errors
    browser.close()
