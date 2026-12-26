"""Chromium exercises for the embedded forecaster and observable battle state."""
import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = (ROOT / 'web' / 'index.html').as_uri()
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=['--disable-gpu'])
    page = browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
    page.set_default_timeout(6500)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda c: errors.append(c.text) if c.type == 'error' else None)
    page.goto(URL)
    js = page.evaluate

    def click(action, index=None):
        selector = f'[data-a="{action}"]' + (f'[data-i="{index}"]' if index is not None else '')
        page.locator(selector).first.click()

    def choose(name):
        page.fill('#search',name)
        page.locator('#results .choice').get_by_text(name,exact=True).first.click()

    def upload(model, expected):
        page.locator('#policyFile').set_input_files({
            'name':'forecast.json','mimeType':'application/json',
            'buffer':json.dumps(model,separators=(',',':')).encode('utf-8')})
        page.wait_for_function('expected=>modal===expected',arg=expected)

    def visible():
        assert js('document.documentElement.scrollWidth<=innerWidth')
        assert js("""()=>{const s=document.querySelector('.sheetBody');
          return !s || s.scrollWidth<=s.clientWidth+1}""")

    def image(name):
        if os.environ.get('QA_DIR'):
            page.screenshot(path=str(Path(os.environ['QA_DIR'])/(name+'.png')))

    # No implicit opt-in when upgrading. No rank changes with a partial preview.
    js("""()=>{delete S.preview;delete S.forecastOn;save()}""")
    page.reload()
    assert js('!S.forecastOn && S.preview.length===0')
    js("""()=>{S.preview=['Pikachu','Meowscarada','Garchomp','Archaludon','Pelipper','Charizard']; render()}""")
    click('fcOpen')
    click('fcSave')
    assert js("!S.foe.species && S.preview.length===6")
    js('localStorage.clear()')
    page.reload()
    click('state','foe')
    click('saveState')
    baseline = js('rank().actions.map(a=>a.score)')
    click('fcOpen')
    page.check('#fcEnabled')
    click('fcFill')
    click('fcSave')
    assert js('S.forecastOn && S.preview[0]==="Lucario" && !rank().forecast?.enabled')
    assert js('rank().actions.map(a=>a.score)') == baseline
    click('fcOpen')
    click('fcPick',1)
    page.fill('#search','루카리오')
    assert page.locator('#results .choice').count() == 0
    choose('마스카나')
    for index,name in enumerate(['한카리아스','브리두라스','패리퍼','리자몽'],2):
        click('fcPick',index)
        choose(name)
    click('fcPick',0)
    choose('피카츄')
    click('fcSave')
    assert js('modal==="forecast" && S.preview.length===1')
    click('fcPick',0)
    choose('루카리오')
    click('fcSave')
    assert js('rank().forecast?.complete && result.forecast.enabled && result.forecast.targets.length===5')
    assert js('result.actions.every(a=>Number.isFinite(a.forecastDelta))')
    assert page.locator('.fc-shares b').count() == 4
    assert js('Math.abs(result.forecast.targets.reduce((s,x)=>s+x.prob,0)-1)<1e-6')
    image('forecast')
    click('fcOpen')
    click('fcSeenPick',0)
    choose('마스카나')
    page.fill('[data-seen-hp="0"]','101')
    click('fcSave')
    assert js('modal==="forecast" && !Object.keys(S.seen).length')
    page.fill('[data-seen-hp="0"]','63')
    click('fcSeenPick',1)
    choose('브리두라스')
    click('fcFaint',1)
    image('forecast-editor')
    for w,h in [(320,460),(915,410),(390,844)]:
        page.set_viewport_size({'width':w,'height':h})
        visible()
    click('fcSave')
    assert js("""S.seen.Archaludon.hpPercent===0 && result.forecast.targets.length===1
        && result.forecast.targets[0].species==='Meowscarada'
        && result.forecast.targets[0].hpPercent===63""")
    click('fcOpen')
    click('fcClear')
    click('fcSave')
    assert js('!S.preview.length && result.forecast.complete')
    click('fcOpen')
    click('fcFaint',0)
    click('fcSave')
    assert js('result.forecast.p===0 && !result.forecast.targets.length')
    click('fcOpen')
    click('fcSeenPick',0)
    choose('패리퍼')
    page.fill('[data-seen-hp="0"]','36')
    click('fcRemove',1)
    click('fcFill')
    click('fcSave')
    assert js('S.preview.length===2 && S.seen.Pelipper.hpPercent===36 && !S.seen.Archaludon')
    click('fcOpen')
    click('fcClear')
    js("()=>{window.saved=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw Error('quota')}}")
    click('fcSave')
    assert js('modal==="forecast" && S.preview.length===2')
    js("()=>{Storage.prototype.setItem=window.saved}")
    click('back')
    page.reload()
    assert js('S.preview.length===2 && S.forecastOn && S.seen.Pelipper.hpPercent===36')
    click('nav',1)
    click('spList')
    click('spPreview',js('LEAGUE.teams[0].id'))
    click('spApply',js('LEAGUE.teams[0].id'))
    assert js('S.forecastOn && !S.preview.length && !Object.keys(S.seen).length')
    click('spApply','base')
    assert js('S.preview.length===2 && S.seen.Pelipper.hpPercent===36')
    click('nav',0)
    js("""()=>{S.source='직접 입력';recall('Lucario-Mega',72);recall('Garchomp',93);render();save()}""")
    assert js("result.forecast.complete && S.seen['Lucario-Mega'].hpPercent===72 && !S.seen.Lucario")
    click('nav',3)
    click('policyBuiltIn')
    assert '교체 예측 반영' in page.inner_text('#compareArea')
    click('policyApply')
    original = js('TURN_FORECAST')
    external = dict(original, profile='ui_test', theta=[0]*6)
    upload(external,'forecastImport')
    click('forecastInstall')
    assert js("TURN_FORECAST.profile==='ui_test' && rank().actions.every(a=>a.forecastDelta===0)")
    page.reload()
    assert js("TURN_FORECAST.profile==='ui_test' && PolicyPanel.marker()==='외부 100%'")
    click('nav',3)
    for invalid in [dict(external,theta=[1]*7),dict(external,profile='<invalid>'),
                    dict(external,version=2),dict(external,regulation='M-C')]:
        upload(invalid,'policyError')
        assert js("TURN_FORECAST.profile==='ui_test'")
        click('back')
    click('forecastRestore')
    assert js('TURN_FORECAST')==original
    assert js('!localStorage.getItem(ForecastFile.key)')
    click('nav',0)
    assert js("rank().actions.every(a=>Number.isFinite(a.q)) && result.forecast.enabled")
    click('fcOpen')
    page.uncheck('#fcEnabled')
    click('fcSave')
    assert js("!result.forecast.enabled && result.forecast.targets.length===2")
    assert js("""()=>{const ctx=ForecastPanel.context();
      const plain=TurnRL.apply(Coach.rank({...ctx,model:null}),ctx,SP_DATA.model,100);
      // The independent live-battle review remains on when forecasting is off.
      const expected=BattleReview.refine(ctx,plain);
      return result.actions.length===plain.actions.length && expected.actions.every((a,i)=>{
        const current=result.actions[i];
        const original=plain.actions.find(row=>row.kind===current.kind && row.index===current.index);
        return original && !current.forecastDelta && current.name===a.name && current.score===a.score &&
          current.riskLevel===a.riskLevel && current.checkPenalty===a.checkPenalty &&
          Math.abs(current.score+current.checkPenalty-original.score)<0.005;
      })}""")
    page.goto(URL+'?live')
    page.set_viewport_size({'width':258,'height':187})
    js("""()=>{recall('Garchomp',91); waiting=false;render()}""")
    assert js('document.documentElement.scrollHeight<=innerHeight && result.forecast.complete')
    click('unfold')
    page.set_viewport_size({'width':348,'height':305})
    click('fcOpen')
    visible()
    page.check('#fcEnabled')
    click('fcSave')
    assert js('S.forecastOn && result.forecast.enabled')
    click('reset')
    click('resetYes')
    assert js('S.forecastOn && !S.preview.length && !Object.keys(S.seen).length && !rank().forecast')
    assert not errors, errors
    print('Preview, observed roster, conditional probabilities, policy, storage and overlay OK')
    browser.close()
