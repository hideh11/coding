"""Exercise two screenshot import and the lineup flow with private fixtures.

Run this file with --ability ABILITY_IMAGE --stats STATS_IMAGE --expected TEAM_JSON
where TEAM_JSON has a "team" array of six complete sets in app order and English
catalog names. CHROME and QA_APK optionally select Chromium and a packaged build.
No fixtures, screenshots, names or recognized content are written by this test.
"""
import argparse
import json
import os
from pathlib import Path
from urllib.parse import urlsplit
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

from device_ui import POLICY, ROOT, TYPES, URL
from squad_guides_ui import SIZES, normalize
from trio_ui import OPPONENT


def run(browser, ability, stats, expected):
    assert len(expected) == 6
    context = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    page = context.new_page()
    page.set_default_timeout(15000)
    js = page.evaluate
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
    if os.getenv('QA_APK'):
        with ZipFile(os.environ['QA_APK']) as z:
            files = {n[7:]: z.read(n) for n in z.namelist() if n.startswith('assets/')}
    else:
        files = {p.name: p.read_bytes() for p in (ROOT / 'web').iterdir() if p.is_file()}

    def serve(route):
        u = urlsplit(route.request.url)
        name = u.path[1:]
        if u.scheme != 'https' or u.netloc != 'turncoach.invalid' or name not in files or '/' in name:
            errors.append('Unexpected external request')
            return route.abort()
        mime = TYPES[name.rsplit('.', 1)[1]]
        route.fulfill(body=files[name], content_type=mime + ('' if mime == 'image/png' else '; charset=UTF-8'))

    def btn(action, idx=None, root=''):
        return page.locator(f'{root} [data-a="{action}"]' + (f'[data-i="{idx}"]' if idx is not None else ''))

    def click(*args):
        btn(*args).click()

    def snapshot():
        return js('JSON.stringify([S,localStorage])')

    def base():
        return js("""()=>[S.team,S.active,S.example,S.foe,S.field,S.seen,S.preview,S.source,S.pin]""")

    def preserved():
        return js("""key=>[S.history,S.model,S.regions,PolicyPanel.marker(),localStorage.getItem(key)]""", POLICY)

    def no_overflow(label):
        for width, height in SIZES:
            page.set_viewport_size({'width': width, 'height': height})
            bad = js("""() => Array.from(document.querySelectorAll(
              'html, .sheet, .sheetBody, .sheet-set, .fc-edit, .trio-result, .trio-member'
            )).filter(el=>el.clientWidth && el.scrollWidth>el.clientWidth+1)
              .map(el=>[el.className,el.clientWidth,el.scrollWidth])""")
            assert not bad, (label, width, bad)
        assert not errors, errors

    def open_import():
        click('sheetOpen')
        assert js("modal==='sheetInput'")
        assert js("""()=>{const e=document.querySelector('#sheets');
            return e.type==='file' && e.multiple && e.accept.includes('image/') && !el('image').multiple}""")
        no_overflow('input')

    def upload(*paths):
        with page.expect_file_chooser() as chooser:
            click('sheetPick')
        assert chooser.value.is_multiple()
        chooser.value.set_files(list(paths))

    def review():
        page.locator(".sheet-set, .sheet-error").first.wait_for(timeout=45000)
        assert js("modal==='sheetReview'"), page.locator(".sheet-error").all_inner_texts()
        cards = page.locator('.sheet-set')
        assert cards.count() == 6
        for pos, name in enumerate(js('team=>team.map(p=>pn(p.species))', expected)):
            assert normalize(name) in normalize(cards.nth(pos).inner_text()), ('name', pos)
        assert btn('sheetSave').is_enabled() and btn('sheetNext').is_enabled()
        assert not page.locator('.sheet-set .sheet-error').count(), 'Unexpected review warning'
        assert js("!!BattleEngine.dataStatus().revision")
        assert page.locator('.sheet-set canvas').count() == 12
        no_overflow('review')

    def cancel():
        for _ in range(4):
            if not js('modal'):
                break
            click('back', None, '.sheetHead')
        assert not js('modal')

    def check_sets():
        assert js("S.spSlot==='photos' && !S.example && S.team.length===6")
        assert js("JSON.stringify(S)===localStorage.getItem(key)")
        assert preserved() == keep
        actual = js("""S.team.map(({species,ability,item,nature,moves,points})=>
            ({species,ability,item,nature,moves,points}))""")
        for pos, (a, b) in enumerate(zip(actual, expected, strict=True)):
            for field in ('species', 'ability', 'item', 'nature', 'moves'):
                assert a[field] == b[field], ('mismatch', pos, field)
            for stat in ('hp', 'atk', 'def', 'spa', 'spd', 'spe'):
                assert a['points'].get(stat, 0) == b['points'].get(stat, 0), ('mismatch', pos, stat)
        stored = js('JSON.stringify(localStorage)')
        for path in (stats, ability):
            assert path.name not in stored
        assert 'data:image/' not in stored and 'blob:https://' not in stored

    def opponent_shortcuts():
        saved = snapshot()

        def roster(opponents):
            assert js("modal==='forecast'") and btn('trioOpen').is_enabled()
            labels = js('xs=>xs.map(pn)', opponents)
            for i, name in enumerate(labels):
                assert normalize(name) in normalize(btn('fcPick', i).inner_text()), ('opponent', i)
            assert snapshot() == saved

        for photo in (stats, ability):
            with page.expect_file_chooser() as chooser:
                click('fcImage')
            assert not chooser.value.is_multiple()
            assert chooser.value.element.get_attribute('id') == 'foeSheet'
            chooser.value.set_files(photo)
            btn('trioOpen').wait_for()
            roster([x['species'] for x in expected])
            click('fcClear')
        labels = js('xs=>xs.map(pn)', OPPONENT)
        click('fcPaste')
        for invalid in (labels[:5], labels[:5] + labels[:1], labels[:5] + ['?']):
            page.fill('#pasteRoster', ', '.join(invalid))
            click('fcUseText')
            assert page.inner_text('#fcTextError') and snapshot() == saved
        for i, raw in enumerate((' '.join(labels), '\n'.join(labels), ', '.join(OPPONENT))):
            if i:
                click('fcPaste')
            page.fill('#pasteRoster', raw)
            click('fcUseText')
            roster(OPPONENT)
        no_overflow('opponents')
        print('Single opponent photo, Korean and English bulk entry and invalid names OK')

    context.route('**/*', serve)
    page.goto(URL)
    assert not errors, errors
    click('log', 0)
    click('good', 0)
    click('nav', 3)
    click('policyBuiltIn')
    click('policyApply')
    click('nav', 1)
    js("""()=>{S.example=false; S.team[0].hpPercent=43; S.field={weather:'Rain'};
        S.preview=['Lucario']; S.source='직접 입력'; save(); render()}""")
    saved, original, keep = snapshot(), base(), preserved()
    assert js('S.history.length===1 && S.model.count && !!PolicyPanel.marker()')
    for path in (ability, stats):
        open_import()
        upload(path, path)
        page.locator('.sheet-error').first.wait_for()
        assert js("modal==='sheetInput'") and snapshot() == saved
        cancel()
        assert snapshot() == saved
    print('Duplicate page input rejected for either screen without overwriting any party')

    open_import()
    upload(ability, stats)
    review()
    click('sheetEdit', 0)
    assert js("modal==='edit' && editing.review")
    assert not btn('remove').count()
    page.fill('[data-stat="hp"]', '33')
    click('saveEdit')
    assert js("modal==='edit'") and snapshot() == saved
    click('back', None, '.sheetHead')
    review()
    assert snapshot() == saved
    cancel()
    assert snapshot() == saved
    print('Pair preview and cancellation preserve personal party, battle and policy')

    open_import()
    upload(stats, ability)
    review()
    assert snapshot() == saved
    js("""()=>{window.savedSetItem=Storage.prototype.setItem;
        Storage.prototype.setItem=()=>{throw Error('quota')}}""")
    try:
        click('sheetSave')
        assert js("modal==='sheetReview'") and snapshot() == saved
    finally:
        js('()=>{Storage.prototype.setItem=window.savedSetItem}')
    click('sheetSave')
    assert js("!modal && page===1 && S.spSlot==='photos'")
    check_sets()
    page.reload()
    check_sets()
    click('nav', 1)
    click('spApply', 'base')
    assert base() == original and preserved() == keep
    print('Reverse order, six sets, 24 moves, 36 stat points, reload and personal party recovery OK')

    saved = snapshot()
    open_import()
    upload(ability)
    page.locator(".si-pair .loaded").wait_for()
    assert js("modal==='sheetInput' && !el('sheets').disabled")
    assert snapshot() == saved
    upload(stats)
    review()
    assert snapshot() == saved
    click('sheetNext')
    btn('sheetConfirm').wait_for()
    assert snapshot() == saved
    click('back', None, '.sheetHead')
    assert js("modal==='sheetReview'") and snapshot() == saved
    click('sheetNext')
    click('sheetConfirm')
    assert js("modal==='forecast'")
    check_sets()
    print('Separate uploads, explicit replacement and opponent editor OK')

    opponent_shortcuts()
    if btn('fcClear').is_visible():
        click('fcClear')
    for i, name in enumerate(js('xs=>xs.map(pn)', OPPONENT)):
        click('fcPick', i)
        page.fill('#search', name)
        page.locator('#results .choice').get_by_text(name, exact=True).first.click()
    click('trioOpen')
    page.locator('.trio-result').wait_for()
    expected_rank = js('xs=>Trio.rank(S.team,xs)', OPPONENT)
    assert len(expected_rank) == 60
    for i in range(3):
        if i:
            click('trioSelect', i)
        cards = page.locator('.trio-result .trio-member')
        assert cards.count() == 3
        for j, why in enumerate(expected_rank[i]['reasons']):
            assert normalize(why) in normalize(cards.nth(j).inner_text()), ('reason', i, j)
    no_overflow('lineups')
    click('trioApply')
    click('trioConfirm')
    check_sets()
    pick = expected_rank[2]['pick']
    assert js('S.active') == pick[0] and js('S.preview') == OPPONENT
    assert js('S.team.map(p=>p.selected)') == [i in pick for i in range(6)]
    click('nav', 1)
    click('spApply', 'base')
    assert base() == original and preserved() == keep
    assert not errors, errors
    print('Three explained lineup alternatives, selected leader and two reserves, restoration OK')
    context.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('ability', 'stats', 'expected'):
        parser.add_argument('--' + name, type=Path, required=True)
    args = parser.parse_args()
    team = json.loads(args.expected.read_text(encoding='utf-8'))['team']
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=['--disable-gpu'])
        try:
            run(browser, args.ability.absolute(), args.stats.absolute(), team)
        finally:
            browser.close()
