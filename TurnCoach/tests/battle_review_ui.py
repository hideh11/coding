"""Exercise the actual APK, optional local HUD sample, manual spreads and live review."""
import base64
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
    setup = """()=>{
        resetBattle();
        S.team[0]={species:'Rillaboom', ability:'Grassy Surge', moves:['Grassy Glide','Wood Hammer','Knock Off','U-turn'],
          item:'Choice Band', selected:true, points:{hp:28,atk:32,spe:6},nature:'Adamant',hpPercent:30};
        S.active=0;S.example=false;S.source='직접 입력';
        render();
    }"""
    js(setup)
    js("()=>{recall('Rotom-Heat',70);S.field.terrain='Grassy';render()}")
    assert js("rank().actions.find(a=>a.name==='Grassy Glide').reason.includes('36.2~43.3%')")
    assert js("rank().actions.find(a=>a.name==='Grassy Glide').detail.includes('내구 기준 · 사용률 1위 배분')")
    assert js("rank().actions.find(a=>a.name==='Wood Hammer').riskLevel===1")
    assert js("rank().actions.find(a=>a.name==='Grassy Glide').riskLevel===0")
    assert js("rank().speedText.includes('95~151')")
    click("state","foe")
    page.locator("#opponentStats summary").click()
    page.select_option("#foeNature","Bold")
    page.check("#foePoints")
    def stat(k, v):
        page.fill('[data-foe-stat="'+k+'"]',str(v))
    for k in ['hp','def','spa','spe']:
        stat(k,32)
    click("saveState")
    assert js("modal==='state' && !S.foe.points && !S.foe.nature")
    stat("spa",0)
    stat("spe",0)
    stat("hp",33)
    click("saveState")
    assert js("modal==='state' && !S.foe.points")
    stat("hp",32)
    check_width()
    click("saveState")
    assert js("!modal && S.foe.points.def===32 && S.foe.nature==='Bold'")
    assert js("rank().actions.find(a=>a.name==='Grassy Glide').reason.includes('21~25.4%')")
    assert js("rank().actions.find(a=>a.name==='Wood Hammer').reason.includes('46.4~55.4%')")
    assert js("!rank().speedText.includes('95~151')")
    page.reload()
    assert js("S.foe.points.def===32 && S.foe.nature==='Bold'")
    js("()=>{recall('Gengar',100);recall('Rotom-Heat',70);render()}")
    assert js("S.foe.points.def===32 && S.foe.nature==='Bold'")
    click("state","foe")
    page.uncheck("#foePoints")
    page.select_option("#foeNature","")
    click("saveState")
    assert js("!modal && !S.foe.nature && !S.foe.points")
    js("""()=>{S.foe.moves=['Overheat'];S.foe.item='Choice Scarf';recall('Rotom-Wash',70);render()}""")
    assert js("!S.foe.item && !S.foe.moves.length")
    js("""()=>{forgetFrame();reading={foe:{formAmbiguous:true,hp:70,hpConfidence:1,candidates:['Rotom-Heat','Rotom-Wash']}};render()}""")
    click('state','foe')
    assert js("modal==='forms'")
    click('candidate','foe:0')
    assert js("!modal && S.foe.species==='Rotom-Heat' && S.foe.hpPercent===70 && S.tracker.confirmedForms[479]==='Rotom-Heat'")
    js(setup)
    assert js("!S.tracker.confirmedForms")
    check_width()
    print('Manual spread, correction, same-match recall and reset OK')

    # Optional fixture: Korean 16:10, left top grassy label, Rillaboom vs Rotom-Heat.
    # The image stays in memory and is never included in this repository.
    if os.getenv('QA_GRASS_FRAME'):
        data = base64.b64encode(Path(os.environ['QA_GRASS_FRAME']).read_bytes()).decode()
        frame = 'data:image/webp;base64,' + data
        js('(f)=>loadFrame(f,false)', frame)
        assert js("reading.foe.formSource==='icon' && S.foe.species==='Rotom-Heat'")
        assert js("S.field.terrain==='Grassy' && !S.tracker.timers.terrain && !!S.tracker.hudTerrain")
        assert js("reading.own.name==='Rillaboom' && S.foe.hpPercent===reading.foe.hp && mine().hpPercent===reading.own.hp")
        js('()=>BattleState.advance(S,S.tracker.turn+1,"test")')
        assert js("!S.field.terrain && !S.tracker.hudTerrain")
        js("()=>BattleState.change(S, 'terrain','Psychic','직접')")
        js('(f)=>loadFrame(f,false)', frame)
        assert js("S.field.terrain==='Psychic' && !S.tracker.hudTerrain")
        jpg=js("""()=>{const c=document.createElement('canvas');c.width=lastFrame.width;c.height=lastFrame.height;
                     c.getContext('2d').putImageData(lastFrame,0,0);return c.toDataURL('image/jpeg',.95).split(',')[1]}""")
        page.set_viewport_size({'width':290,'height':740})
        page.goto(URL+'?live')
        js(setup)
        js('(f)=>liveFrame(f)', jpg)
        assert js('waiting && !S.foe.species')
        js('(f)=>liveFrame(f)', jpg)
        assert js("!waiting && S.foe.species==='Rotom-Heat'")
        page.locator('.compact').wait_for()
        for _ in range(100):
            if js("S.field.terrain==='Grassy'"): break
            page.wait_for_timeout(50)
        assert js("S.field.terrain==='Grassy'")
        assert '히트로토무' in page.inner_text('.compact')
        assert js("rank().actions.find(a=>a.name==='Grassy Glide').riskLevel===0")
        assert js("rank().actions.find(a=>a.name==='Wood Hammer').riskLevel===1")
        if os.environ.get("QA_DIR"):
            page.locator('.compact').screenshot(path=str(Path(os.environ['QA_DIR'])/'review-compact.png'))
        check_width()
        js("()=>{S.preview=['Rotom-Wash'];S.foe.moves=['Overheat'];S.foe.item='Choice Scarf'}")
        js('(f)=>liveFrame(f)',jpg)
        # A conflicting preview must not stop a known matchup or erase observations.
        assert js("!waiting && S.foe.species==='Rotom-Heat' && reading.foe.formSource==='retained'")
        assert js("S.foe.moves[0]==='Overheat' && S.foe.item==='Choice Scarf'")
        # Conflicting evidence without prior sightings remains tentative. Manual correction wins.
        js(setup)
        js("()=>{S.preview=['Rotom-Wash']}")
        for i in range(2):
            js('(f)=>liveFrame(f)',jpg)
        assert js("!waiting && S.foe.species==='Rotom-Heat' && reading.foe.formSource==='estimate' && S.foe.formGuess")
        js("()=>{S.foe.boosts={spa:-2}; S.foe.status='brn'}")
        click('state','foe')
        check_width()
        click('foeSpecies')
        page.fill('#search','Rotom-Wash')
        click('pick',js('chooser.names.indexOf("Rotom-Wash")'))
        click('saveState')
        assert js("held && S.foe.species==='Rotom-Wash' && S.foe.hpPercent===68 && S.foe.boosts.spa===-2 && S.foe.status==='brn'")
        js("()=>{S.preview=[]}")
        click('hold')
        for i in range(2):
            js('(f)=>liveFrame(f)', jpg)
        assert js("!waiting && !held && S.foe.species==='Rotom-Wash' && reading.foe.formSource==='confirmed'")
        print('Manual and two-frame live recognition, terrain scope and conflict resolution OK')
    assert not errors,errors
    browser.close()
