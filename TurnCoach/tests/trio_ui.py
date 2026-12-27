"""Exercise the six-opponent lineup flow in web files or QA_APK assets.

Set CHROME to use a local Chromium executable. No network access is needed.
"""
import csv
import gzip
import json
import os
import re
from urllib.parse import urlsplit
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

from device_ui import POLICY, ROOT, TYPES, URL
from squad_guides_ui import SIZES, normalize


OPPONENT = ['Lucario', 'Meowscarada', 'Garchomp', 'Archaludon', 'Pelipper', 'Charizard']
NEW_OPPONENT = ['Pikachu', 'Gengar', 'Dragonite', 'Gardevoir', 'Primarina', 'Garchomp']


def run(browser):
    context = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    page = context.new_page()
    page.set_default_timeout(30000)
    js = page.evaluate
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    if os.getenv('QA_APK'):
        with ZipFile(os.environ['QA_APK']) as z:
            files = {n[7:]: z.read(n) for n in z.namelist() if n.startswith('assets/')}
    else:
        files = {p.name: p.read_bytes() for p in (ROOT / 'web').iterdir() if p.is_file()}

    def serve(route):
        u = urlsplit(route.request.url)
        name = u.path[1:]
        if u.scheme != 'https' or u.netloc != 'turncoach.invalid' or name not in files or '/' in name:
            errors.append(route.request.url)
            return route.abort()
        mime = TYPES[name.rsplit('.', 1)[1]]
        route.fulfill(body=files[name], content_type=mime + ('' if mime == 'image/png' else '; charset=UTF-8'))

    def button(action, idx=None, root=''):
        return page.locator(f'{root} [data-a="{action}"]' + (f'[data-i="{idx}"]' if idx is not None else ''))

    def click(*args):
        button(*args).click()

    def snapshot():
        return js('JSON.stringify([S,localStorage])')

    def preserved():
        # The new battle must not replace a user's sets, edits, model, history or archived teams.
        return js("""policy=>[S.team.map(({species,ability,item,nature,moves,points})=>
              ({species,ability,item,nature,moves,points})), S.spSlot,S.spParties,S.example,
              S.history,S.model,S.regions,PolicyPanel.marker(),localStorage.getItem(policy)]""", POLICY)

    def no_overflow(label):
        for width, height in SIZES:
            page.set_viewport_size({'width': width, 'height': height})
            bad = js("""() => Array.from(document.querySelectorAll(
              'html, .sheet, .sheetBody, .fc-edit, .trio-result, .trio-member, .pick-results, .pick-row'
            )).filter(el=>el.clientWidth && el.scrollWidth>el.clientWidth+1)
              .map(el=>[el.className,el.clientWidth,el.scrollWidth])""")
            assert not bad, (label, width, bad)
        assert not errors, errors

    def blocked():
        action = button('trioOpen')
        assert not action.is_visible() or action.is_disabled(), page.inner_text('.sheet')

    def enter(opponents):
        assert js("modal==='forecast'")
        if button('fcClear').is_visible():
            click('fcClear')
        for idx, name in enumerate(js('names=>names.map(pn)', opponents)):
            blocked()
            click('fcPick', idx)
            if idx == 1:
                # Duplicates and alternate forms with the same Pokédex number are both invalid.
                assert js('first=>chooser.names.every(n=>sp(n).num!==sp(first).num)', opponents[0])
            page.fill('#search', name)
            page.locator('#results .choice').get_by_text(name, exact=True).first.click()
        assert button('trioOpen').is_enabled()
        no_overflow('editor')

    def result(row, opponents, rank=0):
        page.locator('.trio-result').wait_for()
        assert js("modal==='trio'")
        assert button('trioSelect', rank).get_attribute('aria-pressed') == 'true'
        cards = page.locator('.trio-result .trio-member')
        assert cards.count() == 3
        assert len(set(row['pick'])) == len(row['reasons']) == 3
        names = js('S.team.map(p=>pn(p.species))')
        for pos, idx in enumerate(row['pick']):
            card = cards.nth(pos)
            text = normalize(card.inner_text())
            assert names[idx] == card.locator('strong').inner_text(), (pos, idx, text)
            assert ('후속' + str(pos) if pos else '선봉') in text, text
            reason = normalize(row['reasons'][pos])
            assert reason and reason in text, (reason, text)
        panel = page.locator('.trio-result')
        for detail in panel.locator('details').all():
            if detail.get_attribute('open') is None:
                detail.locator('summary').click()
        assert panel.locator('table').count() == 0
        assert panel.locator('summary').all_text_contents() == ['상대 6마리별 대응', '선출 추천 기준']
        assert not re.search(r'576전|12팀 합산|고정 선출|모의대전 결과|\d+승\s*\d+무\s*\d+패', panel.inner_text())
        visible = normalize(panel.inner_text())
        assert normalize(row['synergy']) in visible and normalize(row['caution']) in visible, visible
        assert ('60개조합' if len(names) == 6 else '3개조합') in visible
        lines = panel.locator('details li').all_inner_texts()
        assert len(lines) == len(row['matchups']) == 6
        for foe, text, matchup in zip(js('names=>names.map(pn)', opponents), lines, row['matchups']):
            text = normalize(text)
            assert normalize(foe) in text and normalize(names[matchup['index']]) in text
            assert normalize(js('mn', matchup['move'])) in text and normalize(matchup['detail']) in text
        no_overflow(row['pick'])

    def records():
        with gzip.open(ROOT/'exploration'/'results'/'refresh-110.csv.gz','rt',encoding='utf8') as source:
            games=[r for r in csv.DictReader(source) if r['stage']=='test']
        saved=snapshot()
        click('spList',None,'.sp-banner')
        for row in js('LEAGUE.teams'):
            click('spPreview',row['id'],'.sp-list')
            panel=page.locator('.pick-results')
            for idx,method in enumerate(('auto','main','alt')):
                cohort=[r for r in games if r['t']==row['origin'] and r['method']==method]
                assert len(cohort)==48
                if method!='auto':
                    assert all(r['pick']==row[method]['pick'] for r in cohort)
                w=sum(r['outcome']=='W' for r in cohort)
                d=sum(r['outcome']=='D' for r in cohort)
                text=normalize(panel.locator('.lg-rate').nth(idx).inner_text())
                assert f'48전{w}승{d}무{48-w-d}패' in text
                rate=float(re.search(r'(\d+\.\d+)%',text)[1])
                assert abs(rate-100*w/48)<=.0051
            no_overflow(row['id'])
            assert snapshot()==saved
            click('spList','auto','.sp-actions')
        print('12 held-out rosters, 36 win rates and three lineup modes verified')

    def applied(row, opponents, expected):
        assert js("!modal && page===0 && JSON.stringify(S)===localStorage.getItem(key)")
        assert js('S.preview') == opponents and js('S.forecastOn')
        assert js('S.active') == row['pick'][0]
        assert js('S.team.map(p=>p.selected)') == [i in row['pick'] for i in range(len(expected[0]))]
        assert js("""S.team.every((p,i)=>p.hpPercent===100 && !p.status && !Object.keys(p.boosts||{}).length
             && !p.trapped && !p.taunted && p.firstTurn===(i===S.active) && !p.lockedMove)
             && !S.foe.species && S.foe.hpPercent==null && !Object.keys(S.seen).length
             && !Object.keys(S.field).length && S.source==='대기'""")
        assert preserved() == expected
        assert js('pn(mine().species)') in page.inner_text('.versus .mon:first-child')
        assert '6/6' in normalize(button('fcOpen').inner_text())
        assert not errors, errors

    context.route('**/*', serve)
    page.goto(URL)
    click('log', 0)
    click('good', 0)
    click('nav', 3)
    click('policyBuiltIn')
    click('policyApply')
    click('policyWide')
    assert '확장 240팀' in page.inner_text('.policy-preview')
    assert page.input_value('#policyStrength') == '100' and not page.is_checked('#policyPersonal')
    click('policyApply')
    stored = js('k=>JSON.parse(localStorage.getItem(k))', POLICY)
    assert stored['current']['policy'] == js('TurnRL.validate(EXPANDED_MODEL)')
    assert stored['previous']['policy'] == js('TurnRL.validate(SP_DATA.model)')
    assert stored['current']['policy']['network']['weights'] != stored['previous']['policy']['network']['weights']
    click('nav', 0)
    assert js('S.team.length===3 && S.history.length===1 && S.model.count && !!PolicyPanel.marker()')
    original = snapshot()
    expected = preserved()
    click('fcOpen')
    page.check('#fcEnabled')
    enter(OPPONENT)
    top = js('names=>Trio.rank(S.team,names)[0]', OPPONENT)
    # A worker error must not go unnoticed just because the fallback also works.
    js('()=>{window.savedRank=Trio.rank;Trio.rank=()=>{throw Error("expected a worker")}}')
    try:
        click('trioOpen')
        result(top, OPPONENT)
    finally:
        js('()=>{Trio.rank=window.savedRank}')
    click('trioApply')
    assert button('trioConfirm').is_visible()
    no_overflow('confirmation')
    assert snapshot() == original
    click('trioConfirm')
    applied(top, OPPONENT, expected)
    page.reload()
    applied(top, OPPONENT, expected)
    print('Example team, six unique opponents, reasons, confirmation, model and reload OK')

    # The same six names cannot yield a lineup for a party with only two members.
    js('()=>{S.team.pop(); S.active=0; render()}')
    click('fcOpen')
    blocked()
    page.reload()
    click('nav', 1)
    records()
    tid=js('LEAGUE.teams[0].id')
    click('spPreview',tid, '.sp-list')
    click('spApply',tid, '.sp-actions')
    assert js('S.spSlot')==tid and js('S.team.length===6')
    # Simulate a different battle in progress. Its seen opponents and fainted
    # members must not restrict a new matchup or silently change on preview.
    js("""()=>{S.source='직접 입력'; S.foe=blank('Lucario',37);
        S.seen={Pelipper:blank('Pelipper',11)}; S.field={weather:'Sun'};
        S.team[0].moves.reverse();
        S.team.forEach((p,i)=>Object.assign(p,{hpPercent:i*10,status:'brn',boosts:{atk:2},
           taunted:true,trapped:true,firstTurn:true,lockedMove:p.moves[0]}));save();render()}""")
    original = snapshot()
    expected = preserved()
    click('fcOpen')
    enter(NEW_OPPONENT)
    # A Back press while the worker is starting must restore the editor.
    assert js("""()=>{document.querySelector('[data-a=trioOpen]').click()
          return modal==='trioWait' && appBack() && modal==='forecast'}""")
    assert snapshot() == original and button('trioOpen').is_enabled()
    click('trioOpen')
    rows = js('names=>Trio.rank(S.team,names).slice(0,3)', NEW_OPPONENT)
    assert len({tuple(r['pick']) for r in rows}) == 3
    for index, row in enumerate(rows):
        if index:
            click('trioSelect', index)
        result(row, NEW_OPPONENT, index)
        assert snapshot() == original
    click('trioApply')
    click('back', None, '.sheetHead')
    assert snapshot() == original and not button('trioConfirm').is_visible()
    assert js("modal==='trio'") and button('trioSelect', 2).get_attribute('aria-pressed') == 'true'
    click('back', None, '.sheetHead')
    assert js("modal==='forecast'") and button('trioOpen').is_enabled()
    click('back', None, '.sheetHead')
    assert not js('modal') and snapshot() == original
    print('Current team alternate leads and reasons, cancellation, 320/390/1024 widths OK')

    click('fcOpen')
    enter(NEW_OPPONENT)
    # A WebView that cannot create Workers must still calculate the same ranking.
    js('()=>{window.realWorker=Worker;window.Worker=undefined}')
    try:
        click('trioOpen')
        page.locator('.trio-result').wait_for()
    finally:
        js('()=>{window.Worker=window.realWorker}')
    click('trioSelect', 1)
    result(rows[1], NEW_OPPONENT, 1)
    click('trioApply')
    js("""()=>{window.saved=Storage.prototype.setItem;
        Storage.prototype.setItem=()=>{throw Error('quota')}}""")
    try:
        click('trioConfirm')
        assert snapshot() == original
    finally:
        js('()=>{Storage.prototype.setItem=window.saved}')
    click('trioConfirm')
    applied(rows[1], NEW_OPPONENT, expected)
    page.reload()
    applied(rows[1], NEW_OPPONENT, expected)
    click('nav', 1)
    click('spApply', 'base', '.sp-banner')
    assert js('S.preview') == OPPONENT and js('S.active') == top['pick'][0]
    click('spList', None, '.sp-banner')
    click('spPreview',tid, '.sp-list')
    click('spApply',tid, '.sp-actions')
    click('nav', 0)
    applied(rows[1], NEW_OPPONENT, expected)
    assert not errors, errors
    print('Quota rollback, alternate lineup, HP reset, six saved opponents and party switching OK')
    # Enter the same overlay path used after a successful icon scan.
    # Supply the six labels directly so no private screenshot is required.
    context.add_init_script('window.Turn={ready:()=>{},expand:()=>{},pause:()=>{},keyboard:()=>{}}')
    page.set_viewport_size({'width': 348, 'height': 305})
    page.goto(URL + '?live')
    previous = snapshot()
    js('names=>TrioPanel.open(names,true,()=>{},true)', NEW_OPPONENT)
    page.locator('.pv-result').wait_for()
    for index in range(3):
        if index:
            click('trioSelect', index)
        panel = page.locator('.pv-result')
        assert panel.locator('.pv-line b').count() == 3
        assert panel.locator('li strong').all_text_contents() == js('xs=>xs.map(pn)', NEW_OPPONENT)
        assert panel.locator('table').count() == 0
        assert not re.search(r'576전|12팀 합산|고정 선출|모의대전 결과', panel.text_content())
        assert panel.locator('summary').last.inner_text() == '선출 추천 기준'
        assert js('document.querySelector(".sheetBody").scrollWidth <= innerWidth + 1')
    assert previous == snapshot() and not errors, errors
    print('Overlay after icon recognition: all three recommendations and six responses, no aggregate rates OK')
    context.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        chromium = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=['--disable-gpu'])
        try:
            run(chromium)
        finally:
            chromium.close()
