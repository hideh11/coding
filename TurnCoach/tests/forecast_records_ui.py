"""Compare the M-D reports without mutating original squads or selection."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

url = (Path(__file__).resolve().parents[1] / 'web/index.html').as_uri()
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=['--disable-gpu'])
    page = browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
    errors = []
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.set_default_timeout(6000)
    page.goto(url)
    js = page.evaluate
    if os.getenv('SYNTHETIC_RECORDS'):
        js("""window.FC_RECORDS=Object.fromEntries(SP_DATA.teams.map((r,i)=>
          [r.id,{on:{w:50+i,d:0,l:50-i},off:{w:55,d:1,l:44}}]))""")
    def click(name,idx=''):
        page.locator(f'[data-a="{name}"][data-i="{idx}"]').first.click()
    def ids():
        return js("Array.from(document.querySelectorAll('.sp-choice'),e=>e.dataset.i)")
    def capture(name):
        if os.environ.get('QA_DIR'):
            page.screenshot(path=str(Path(os.environ['QA_DIR'])/(name+'.png')))
    click('nav',1)
    origin=js("SP_DATA.teams.map(r=>r.id)")
    initial=js("JSON.stringify(S)")
    click('spList')
    assert ids()==origin
    click('spList','compare')
    data=js('FC_RECORDS')
    assert len(data)==12
    def sortkey(k):
        row=data[k]['on']
        return -row['w']/sum(row.values()),k
    ordered=sorted(data,key=sortkey)
    assert ids()==ordered and js("JSON.stringify(S)")==initial
    assert '%p' in page.inner_text('.sp-list')
    capture('party-comparison')
    first=ordered[0]
    click('spPreview',first)
    capture('party-details')
    details=page.inner_text('.sp-result')
    for r in data[first].values():
        assert f"{r['w']}승 {r['d']}무 {r['l']}패" in details
    page.locator('.sp-actions [data-a=spList]').click()
    assert ids()==ordered
    for w,h in ((320,640),(1024,768)):
        page.set_viewport_size({'width':w,'height':h})
        assert js("document.querySelector('.sheetBody').scrollWidth<=document.querySelector('.sheetBody').clientWidth+1")
    click('spPreview',first)
    click('spApply',first)
    assert js("""()=>{const row=SP_DATA.teams.find(r=>r.id===S.spSlot);
      return !S.forecastOn && S.active===+row.pick[0]-1 &&
      S.team.every((p,i)=>p.species===row.sets[i].species && p.selected===row.pick.includes(String(i+1))) }""")
    click('spList')
    assert ids()==origin
    assert not errors, errors
    print('M-D comparison, detail, original lineup and ordering OK',ordered)
    browser.close()
