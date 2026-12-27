"""Check all three held-out ranking views and ensure roster previews are read-only."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

url = (Path(__file__).resolve().parents[1] / 'web/index.html').as_uri()
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=['--disable-gpu'])
    page = browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_default_timeout(30000)
    page.goto(url)
    js=page.evaluate

    def click(name,idx=''):
        page.locator(f'[data-a="{name}"][data-i="{idx}"]').first.click()

    def ids():
        return js("Array.from(document.querySelectorAll('.sp-choice'),e=>e.dataset.i)")

    def capture(name):
        if os.environ.get('QA_DIR'):
            page.screenshot(path=str(Path(os.environ['QA_DIR'])/(name+'.png')))

    click('nav',1)
    teams = js("LEAGUE.teams")
    origin = [r['id'] for r in teams]
    assert len(origin) == len(set(origin)) == 12
    initial=js("JSON.stringify(S)")
    click('spList')
    assert ids()==origin
    assert not js("window.FC_RECORDS || window.PICK_RESULTS || window.SQUAD_GUIDES")
    for mode in ['auto','main','alt']:
        click('spList',mode)
        def sortkey(team):
            row=team if mode=='auto' else team[mode]
            return -row['w'], -row['d'], row['fallback'], team['id']
        ordered=sorted(teams,key=sortkey)
        assert ids()==[r['id'] for r in ordered] and js("JSON.stringify(S)")==initial
        assert page.locator('.lg-modes [aria-pressed=true]').get_attribute('data-i')==mode
        assert '576전' not in page.inner_text('.sp-list')
        assert page.locator('.sp-choice').count() == len(teams)
        capture('party-comparison-'+mode)
        first=ordered[0]
        click('spPreview',first['id'])
        details=page.inner_text('.lg-results')
        for r in [first, first['main'],first['alt']]:
            assert f"{r['w']}승 {r['d']}무 {r['l']}패" in details
        page.locator('.sp-actions [data-a=spList]').click()
        assert ids()==[r['id'] for r in ordered]
        for w,h in ((320,640),(1024,768)):
            page.set_viewport_size({'width':w,'height':h})
            assert js("document.querySelector('.sheetBody').scrollWidth<=document.querySelector('.sheetBody').clientWidth+1")
    click('spPreview',first['id'])
    click('spApply',first['id'])
    assert js("""()=>{const row=LEAGUE.teams.find(r=>r.id===S.spSlot);
      return !S.forecastOn && S.active===+row.pick[0]-1 &&
      S.team.every((p,i)=>p.species===row.sets[i].species && p.selected===row.pick.includes(String(i+1))) }""")
    click('spList')
    assert ids()==origin
    assert not errors, errors
    print('M-D matched rankings, results, settings and ordering OK',origin)
    browser.close()
