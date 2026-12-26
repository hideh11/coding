"""Run offline on-device training through Chromium's real Web Workers.

Use CHROME for a specific browser, QA_DIR for screenshots, or QA_APK to
exercise the JavaScript assets from a built Android package.
"""
import json
import math
import os
from pathlib import Path
import re
from urllib.parse import urlsplit
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = 'https://turncoach.invalid/index.html'
DEVICE = 'turncoach.device.state.2'
POLICY = 'turncoach.external.1'
FORECAST = 'turncoach.forecast.1'
TYPES = {'js': 'application/javascript', 'html': 'text/html', 'css': 'text/css',
         'txt': 'text/plain', 'png': 'image/png'}
GAMES = 24


def check_report(record, games, rated):
    report, state, policy = (record[k] for k in ('report', 'state', 'policy'))
    assert report['games'] == state['games'] == games
    used = games - state['skippedGames']
    assert report['validGames'] == state['valid']['games'] == used // 5
    assert report['trainGames'] == state['train']['games'] == used - used // 5
    assert report['feedbackRows'] == rated
    assert report['trainRows'] == state['train']['n']
    assert report['validRows'] == state['valid']['n']
    assert report['samples'] == policy['training']['samples'] == report['trainRows'] + rated
    assert not policy['training']['demo']
    assert len(policy['network']['weights']) == 48
    if used >= 5:
        assert all(math.isfinite(report[k]) and report[k] >= 0 for k in ('baseRMSE', 'rmse'))
    else:
        assert report['baseRMSE'] is None and report['rmse'] is None
    assert record['resume'] is None


def run(browser):
    errors, workers, requests = [], [], []
    apk_files = None
    if os.environ.get('QA_APK'):
        with ZipFile(os.environ['QA_APK']) as apk:
            apk_files = {name: apk.read(name) for name in apk.namelist() if name.startswith('assets/')}
    context = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    page = context.new_page()
    page.set_default_timeout(16000)
    page.set_default_navigation_timeout(30000)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda c: errors.append(c.text) if c.type == 'error' else None)
    page.on('worker', lambda w: workers.append(w.url))
    js = page.evaluate

    # Mirror LocalPage.java. A file URL does not give workers the APK's origin.
    def serve(route):
        url = urlsplit(route.request.url)
        if (url.scheme == 'https' and url.netloc == 'turncoach.invalid'
                and re.fullmatch(r'/[a-zA-Z0-9.-]+\.(html|css|js|txt|png)', url.path)
                and '..' not in url.path):
            name = url.path[1:]
            requests.append(name)
            body = apk_files['assets/' + name] if apk_files is not None else (ROOT / 'web' / name).read_bytes()
            mime = TYPES[name.rsplit('.', 1)[1]]
            if mime != 'image/png':
                mime += '; charset=UTF-8'
            route.fulfill(body=body, content_type=mime,
                          headers={'Cache-Control': 'no-store'})
        else:
            errors.append('Not an app resource: ' + route.request.url)
            route.abort()

    def click(action, idx=None):
        suffix = f'[data-i="{idx}"]' if idx is not None else ''
        page.locator(f'[data-a="{action}"]{suffix}').first.click()

    def stored(key=DEVICE):
        return js('key=>JSON.parse(localStorage.getItem(key))', key)

    def original_data():
        return js('[S.team, S.active, S.foe, S.field, S.preview, S.history, S.model]')

    def panel(name):
        target = page.locator('#devicePanel')
        target.scroll_into_view_if_needed()
        for width, height in [(320, 640), (1024, 768), (390, 844)]:
            page.set_viewport_size({'width': width, 'height': height})
            assert js('document.documentElement.scrollWidth<=innerWidth+1'), (name, width)
            assert target.evaluate('el=>el.scrollWidth<=el.clientWidth+1'), (name, width)
        if os.environ.get('QA_DIR'):
            path = Path(os.environ['QA_DIR']) / f'device-{name}.png'
            path.parent.mkdir(parents=True, exist_ok=True)
            page.locator('#toast.up').wait_for(state='detached')
            height = max(844, math.ceil(target.bounding_box()['height']) + 220)
            page.set_viewport_size({'width': 390, 'height': height})
            target.evaluate("el=>el.scrollIntoView({block:'center',behavior:'instant'})")
            target.screenshot(path=str(path), animations='disabled')
            page.set_viewport_size({'width': 390, 'height': 844})

    def completed(games):
        page.wait_for_function("""([key,n])=>{
          const d=JSON.parse(localStorage.getItem(key));
          return d?.state.games===n && d.resume===null;
        }""", arg=[DEVICE, games], timeout=180000)
        assert not errors, errors
        return stored()

    def preview(data, modal):
        page.locator('#policyFile').set_input_files({
            'name': 'model.json', 'mimeType': 'application/json', 'buffer': data})
        page.wait_for_function('name=>modal===name', arg=modal)

    def round_trip(action, modal):
        with page.expect_download() as event:
            click(action)
        data = event.value.path().read_bytes()
        assert len(data) <= 256 * 1024
        preview(data, modal)
        if modal == 'policy':
            assert js("el('policyStrength').value==='100' && !el('policyPersonal').checked")
        click('back')
        return json.loads(data)

    context.route('**/*', serve)
    page.goto(URL)
    assert js("document.querySelector('header img').naturalWidth>0")
    click('nav', 3)
    panel('idle')
    assert page.input_value('#dlModel')=='state'
    page.select_option('#dlModel','original')
    assert page.input_value('#dlModel')=='original'
    page.select_option('#dlModel','state')
    assert page.locator('#devicePanel [data-a="rpLearn"]').count()==1
    assert page.input_value('#dlSource') == 'pool'
    assert page.is_checked('#dlWide') and '262팀' in page.inner_text('#dlScope')
    assert 'sim-runtime.js' not in requests and 'training-pool.js' not in requests
    page.uncheck('#dlWide')
    assert '22팀' in page.inner_text('#dlScope') and '262팀' not in page.inner_text('#dlScope')
    page.check('#dlWide')
    for value in ['0', '1.5', '2001']:
        page.fill('#dlGames', value)
        click('dlStart')
        assert not workers and stored() is None, value
    page.fill('#dlGames', '1')
    page.select_option('#dlSource', 'feedback')
    assert not page.is_visible('#dlWide')
    click('dlStart')
    assert not workers and stored() is None
    page.select_option('#dlSource', 'party')
    assert '3마리' in page.inner_text('#dlScope')
    js('()=>{window.initialTeam=S.team; S.team=S.team.slice(0,2)}')
    click('dlStart')
    assert not workers and stored() is None
    js('()=>{S.team=window.initialTeam}')
    page.select_option('#dlSource', 'pool')

    # Pending, approved and rejected actions must remain distinct.
    click('nav', 0)
    for i, grade in [(0, 'good'), (1, 'bad'), (0, None)]:
        click('log', i)
        if grade:
            click(grade, 0)
    assert js('PolicyPanel.feedback().map(row=>row.reward)') == [1, -1]
    click('nav', 3)
    click('policyBuiltIn')
    click('policyApply')
    base, initial = stored(POLICY), original_data()
    baseline = js('rank().actions.map(a=>a.q)')
    builtin_forecast = js('TURN_FORECAST')
    # Use a reproducible run for the fixture. Production picks a fresh seed.
    js('()=>{crypto.getRandomValues=array=>array.fill(1286)}')
    page.fill('#dlGames', str(GAMES))
    page.check('#dlUseFeedback')
    click('dlStart')
    click('dlPause')
    page.wait_for_selector('[data-a="dlResume"]', timeout=30000)
    paused = stored()
    assert paused['resume'] and 0 < paused['state']['games'] < GAMES
    assert paused['resume']['seed'] == 1286
    assert paused['stateAware'] and paused['resume']['stateAware']
    assert requests.count('replacement.js') >= 2
    assert paused['resume']['wide'] is True and paused['wide'] is True
    assert workers and 'sim-runtime.js' in requests and 'training-pool.js' in requests
    assert js('typeof window.TURN_TRAINING_POOL') == 'undefined'
    assert '262팀' in page.inner_text('#dlProgress')
    panel('paused')
    page.reload()
    click('nav', 3)
    assert stored() == paused
    click('dlResume')
    click('nav', 0)
    assert js('rank().actions.length>0')
    click('nav', 3)
    trained = completed(GAMES)
    check_report(trained, GAMES, 2)
    assert trained['wide'] is True
    assert requests.count('training-pool.js') == 2
    assert trained['report']['validGames'] > 0
    cal = trained['calibration']['report']
    assert cal['validRows'] > 0 and cal['trainRows'] > 0
    assert 0 <= cal['baseBrier'] <= 1 and 0 <= cal['brier'] <= 1
    assert original_data() == initial
    assert stored(POLICY) == base and stored(FORECAST) is None
    assert js('rank().actions.map(a=>a.q)') == baseline
    panel('complete')
    print('Worker, pause across reload, continued training and validation split OK', trained['report'])

    policy = round_trip('dlExport', 'policy')
    forecast = round_trip('dlForecastExport', 'forecastImport')
    assert policy == trained['policy'] and policy != base['current']['policy']
    assert forecast != builtin_forecast and forecast['width']==70
    # A matching name and algorithm do not suffice if the hidden basis changed.
    other = json.loads(json.dumps(policy))
    other['network']['hiddenWeights'][0][0] += 0.01
    preview(json.dumps(other).encode(), 'policy')
    assert js("el('policyStrength').value==='50' && el('policyPersonal').checked")
    click('back')
    assert stored(POLICY) == base and stored(FORECAST) is None
    click('dlCompare')
    assert js("el('policyStrength').value==='100' && !el('policyPersonal').checked")
    assert page.locator('#compareArea table').count() == 1
    click('back')
    assert stored(POLICY) == base
    click('dlCompare')
    click('policyApply')
    current = stored(POLICY)
    assert current['current'] == {'policy': policy, 'enabled': True, 'strength': 100, 'personal': False}
    assert current['previous'] == base['current']
    assert js('rank().actions.map(a=>a.q)') != baseline
    click('dlForecast')
    click('forecastInstall')
    assert stored(FORECAST) == forecast and stored(POLICY) == current
    page.reload()
    assert js('TURN_FORECAST') == forecast
    click('nav', 3)
    click('policyBack')
    click('policyRestore')
    click('forecastRestore')
    assert js('TURN_FORECAST') == builtin_forecast
    assert js('rank().actions.map(a=>a.q)') == baseline
    assert stored() == trained
    print('Policy and forecast export, import, preview, adoption and independent rollback OK')

    page.add_init_script("""window.Turn={
        ready(){}, expand(){}, pause(){},
        saveTrainingFile:(kind,body)=>window.fileSaved={kind,body}
    }""")
    page.reload()
    click('nav', 3)
    for action, kind, model in [('dlExport', 'policy', policy), ('dlForecastExport', 'forecast', forecast)]:
        js('window.fileSaved=null')
        click(action)
        assert js('window.fileSaved.kind') == kind
        assert js('JSON.parse(window.fileSaved.body)') == model
    active = stored(POLICY)
    # Re-fitting with the same ratings must not add to the saved Gram matrices.
    page.select_option('#dlSource', 'feedback')
    assert not page.is_visible('#dlWide')
    click('dlStart')
    page.wait_for_function("k=>JSON.parse(localStorage.getItem(k)).source==='feedback'", arg=DEVICE)
    refreshed = stored()
    assert refreshed['state'] == trained['state']
    assert refreshed['policy'] == trained['policy']
    assert refreshed['calibration'] == trained['calibration']
    js("""()=>{window.write=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v) {
        if(k==='turncoach.device.state.2') throw Error('quota');
        return window.write.call(this,k,v)
      }}""")
    click('dlStart')
    page.wait_for_selector('#devicePanel [role=alert]')
    assert stored() == refreshed and stored(POLICY) == active
    js('()=>{Storage.prototype.setItem=window.write}')
    click('dlClear')
    click('back')
    assert stored() == refreshed
    click('dlClear')
    click('dlClearYes')
    assert stored() is None and stored(POLICY) == active and original_data() == initial

    page.select_option('#dlSource', 'feedback')
    click('dlStart')
    rated = completed(0)
    check_report(rated, 0, 2)
    assert stored(POLICY) == active
    panel('feedback')
    click('dlClear')
    click('dlClearYes')
    assert requests.count('training-pool.js') == 2
    # Three registered Pokémon use their existing order, without modifying the live party.
    assert js('S.team.length') == 3
    page.select_option('#dlSource', 'party')
    page.check('#dlWide')
    page.uncheck('#dlUseFeedback')
    page.fill('#dlGames', '2')
    click('dlStart')
    trio = completed(2)
    check_report(trio, 2, 0)
    assert trio['wide'] is True and original_data() == initial
    assert requests.count('training-pool.js') == 3
    click('dlClear')
    click('dlClearYes')
    click('nav', 1)
    click('spList')
    first=js('LEAGUE.teams[0].id')
    click('spPreview', first)
    click('spApply', first)
    squad = original_data()
    click('nav', 3)
    js('()=>{crypto.getRandomValues=array=>array.fill(1286)}')
    page.select_option('#dlSource', 'party')
    page.uncheck('#dlWide')
    page.fill('#dlGames', '3')
    page.uncheck('#dlUseFeedback')
    click('dlStart')
    party = completed(3)
    check_report(party, 3, 0)
    assert party['wide'] is False and requests.count('training-pool.js') == 3
    assert original_data() == squad and stored(POLICY) == active
    print('Android bridge payloads, isolated clear, feedback-only and current-party modes OK')

    # Stop pending games while preserving the latest successful checkpoint.
    page.fill('#dlGames', '10')
    click('dlStart')
    click('dlPause')
    page.wait_for_selector('[data-a="dlResume"]', timeout=30000)
    after_extra = stored()
    assert after_extra['resume'] and after_extra['state']['games'] > 3
    click('dlEnd')
    click('dlEndYes')
    assert stored() == dict(after_extra, resume=None)
    # Pre-upgrade jobs have no 'wide' flag and must continue on the same 22 teams.
    legacy = after_extra
    del legacy['resume']['wide']
    del legacy['wide']
    js('([key,d])=>localStorage.setItem(key,JSON.stringify(d))', [DEVICE, legacy])
    page.reload()
    click('nav', 3)
    assert '22팀' in page.inner_text('#dlProgress')
    click('dlResume')
    restored = completed(13)
    check_report(restored, 13, 0)
    assert restored['wide'] is False and requests.count('training-pool.js') == 3
    js("key=>localStorage.setItem(key,'{')", DEVICE)
    page.reload()
    click('nav', 3)
    assert page.locator('#devicePanel [role=alert]').is_visible()
    click('dlClear')
    click('dlClearYes')
    assert stored() is None and stored(POLICY) == active
    # Previous state coefficients can be saved but must not be used as
    # statistics from the new prior. Preserve the previous storage slot.
    js("d=>localStorage.setItem('turncoach.device.state.1',JSON.stringify(d))", trained)
    page.reload()
    click('nav',3)
    assert stored() is None and page.input_value('#dlModel') == 'state'
    page.locator('#devicePanel details summary').click()
    click('dlArchived')
    assert js('JSON.parse(window.fileSaved.body)') == trained['policy']
    assert stored('turncoach.device.state.1') == trained
    page.goto(URL + '?live')
    js("()=>{recall('Garchomp',91);waiting=false;render()}")
    assert not page.locator('#devicePanel').count()
    assert js('result.actions.length>0 && result.actions.every(a=>Number.isFinite(a.q))')
    assert not errors, errors
    print('Interruption, storage failure, corrupt-record recovery and overlay OK')
    context.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=['--disable-gpu'])
        try:
            run(browser)
        finally:
            browser.close()
