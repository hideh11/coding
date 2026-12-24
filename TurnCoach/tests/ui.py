"""Browser integration checks on local assets. Optional --frame is a private test input."""
from pathlib import Path
import argparse
import base64
import os
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[1]
URL = (ROOT / 'web/index.html').as_uri()
parser = argparse.ArgumentParser()
parser.add_argument('--frame', type=Path, help='optional Korean single battle, Lucario 100% and Pikachu at full HP')
a = parser.parse_args()
errors = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=['--disable-gpu'])
    ctx = browser.new_context(viewport={'width':390,'height':844}, is_mobile=True, has_touch=True)
    pg = ctx.new_page()
    pg.set_default_timeout(2500)
    pg.on('pageerror',lambda e: errors.append(str(e)))
    pg.on('console',lambda event: errors.append(event.text) if event.type=='error' else None)
    pg.add_init_script('''window.flags = {};
        window.Turn={start:()=>flags.start=true,ready:()=>flags.ready=true,
        expand:b=>flags.large=b,pause:b=>flags.pause=b,keyboard:b=>flags.keyboard=b}''')
    pg.goto(URL)
    val = pg.evaluate
    def click(act, i=None):
        sel = '[data-a="'+act+'"]'
        if i is not None:
            sel += '[data-i="'+str(i)+'"]'
        pg.locator(sel).first.click()
    def choose(text):
        pg.fill('#search',text)
        pg.locator('#results .choice').filter(has_text=text).first.click()

    assert pg.inner_text('.hero h3')=='지진'
    for w,h in [(320,640),(390,844),(915,410),(1250,730)]:
        pg.set_viewport_size({'width':w,'height':h})
        for t in [1,2,3,0]:
            click('nav',t)
            assert val('document.documentElement.scrollWidth<=innerWidth'),(t,w)
    pg.set_viewport_size({'width':390,'height':844})
    click('log',0)
    click('good')
    assert val('S.model.count')==1
    pg.reload()
    assert val('S.model.count')==1
    click('state','own')
    click('faint')
    click('saveState')
    assert val('result.actions.every(a=>a.kind==="switch")')
    click('reset')
    click('resetYes')
    assert val("!S.foe.species && mine().hpPercent===100 && !result.actions.length")
    click('state','foe')
    choose('루카리오')
    pg.fill('#hp','78')
    click('pickMove',0)
    choose('인파이트')
    click('saveState')
    assert val("result.source==='입력' && result.candidates.join()==='Close Combat'")
    click('field')
    pg.select_option('#weather',value='Rain')
    pg.check('#trick')
    click('applyField')
    assert val("S.field.weather==='Rain' && S.field.isTrickRoom")
    click('nav',1)
    click('edit',-1)
    choose('피카츄')
    click('pickMove',0)
    choose('10만볼트')
    click('pickItem')
    choose('전기구')
    pg.fill('[data-stat=hp]','33')
    click('saveEdit')
    assert val("modal==='edit' && S.team.length===3")
    pg.fill('[data-stat=hp]','32')
    click('saveEdit')
    assert val("S.team.length===4 && S.team[3].item==='Light Ball' && !S.team[3].selected")
    click('choose',0)
    click('choose',3)
    click('active',3)
    click('home')
    assert val("mine().species==='Pikachu' && team().length===3")
    click('start')
    click('begin')
    assert val('flags.start')
    print('Phone/tablet, party, typed opponent, selection, field, feedback, persistence and launch OK')
    if a.frame:
        pg.locator('#image').set_input_files(a.frame)
        pg.wait_for_selector('#preview')
        assert val('S.foe.species==="Lucario" && S.foe.hpPercent===100 && reading.own.name==="Pikachu"')
        click('calibrate')
        pg.select_option('#region',value='foeBar')
        click('setRect')
        assert val('S.regions.foeBar.w>0')
        click('clearRect')
        click('teach','foe')
        click('teachYes')
        assert val('Vision.count()===1')
        click('apply')
        assert val('result.actions.length>0')
        print('Screenshot, two names, HP, calibration, name training OK')
    pg.goto(URL+'?live')
    pg.set_viewport_size({'width':258,'height':187})
    assert val('flags.ready && waiting && !S.foe.species')
    if a.frame:
        b64=base64.b64encode(a.frame.read_bytes()).decode()
        feed=lambda:pg.evaluate('(s)=>window.liveFrame(s)',b64)
        feed()
        assert val('waiting && !S.foe.species')
        feed()
        assert val('!waiting && S.foe.species==="Lucario" && result.actions.length>0')
        assert val('document.documentElement.scrollHeight<=innerHeight')
        val("window.lostFrame()")
        assert val('waiting && !S.foe.species && result.actions.length===0')
        feed();feed()
        pg.evaluate("""() => {const c=document.createElement('canvas');c.width=800;c.height=400;
            return window.liveFrame(c.toDataURL('image/jpeg').split(',')[1]);}""")
        assert val('waiting && !S.foe.species && !rank().actions.length')
        feed();feed()
    click('unfold')
    pg.set_viewport_size({'width':348,'height':305})
    assert val('flags.large')
    click('state','own')
    pg.locator('#status').click()
    pg.locator('.dropdown .choice').filter(has_text='마비').click()
    click('saveState')
    assert val('mine().status==="par"')
    click('lineup')
    click('lineupSave')
    assert val('waiting && !S.foe.species && !held && !mine().status')
    assert not errors,errors
    print('Floating panel, menu, battle reset and frame gating OK')
    browser.close()
