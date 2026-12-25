"""Offline end-to-end checks for the opponent preview button.

Pass --image a private selection screenshot and --expected six comma-separated
English catalog identifiers in screen order. Optionally supply a low-confidence
capture via --uncertain to require review. No fixture files are written.
CHROME selects the Chromium executable and QA_APK selects packaged assets.
"""
import argparse
import base64
import os
from pathlib import Path
from urllib.parse import urlsplit
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

from device_ui import ROOT, TYPES, URL
from squad_guides_ui import normalize


def run(browser, image, expected, uncertain=None):
    context = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    page = context.new_page()
    page.set_default_timeout(12000)
    js = page.evaluate
    errors = []
    page.on('pageerror', lambda e: errors.append('page exception'))
    page.on('console', lambda m: errors.append('console error') if m.type == 'error' else None)
    if os.environ.get('QA_APK'):
        with ZipFile(os.environ['QA_APK']) as z:
            files = {k[7:]: z.read(k) for k in z.namelist() if k.startswith('assets/')}
    else:
        files = {p.name: p.read_bytes() for p in (ROOT / 'web').iterdir() if p.is_file()}

    def serve(route):
        url = urlsplit(route.request.url)
        name = url.path[1:]
        if url.scheme != 'https' or url.netloc != 'turncoach.invalid' or name not in files or '/' in name:
            errors.append('unexpected network request')
            return route.abort()
        mime = TYPES[name.rsplit('.', 1)[1]]
        route.fulfill(body=files[name], content_type=mime + ('' if mime == 'image/png' else '; charset=UTF-8'))

    def resize(w, h):
        page.set_viewport_size({'width': w, 'height': h})

    def button(action, i=None, root=''):
        suffix = '' if i is None else f'[data-i="{i}"]'
        return page.locator(f'{root} [data-a="{action}"]{suffix}').first

    def click(*args):
        button(*args).click()

    def close():
        click('back', None, '.sheetHead')

    def saved():
        return js('JSON.stringify([S,localStorage.getItem(key)])')

    def sets():
        return js("""S.team.map(({species,moves,ability,item,nature,points}) =>
            ({species,moves,ability,item,nature,points}))""")

    def check_width():
        assert js("""[...document.querySelectorAll(
          'html,.sheet,.sheetBody,.trio-member,.trio-result,.compact'
        )].every(x=>!x.clientWidth||x.scrollWidth<=x.clientWidth+1)"""), 'horizontal overflow'
        assert not errors, errors

    def request():
        before = js('flags.requests.length')
        click('iconScan')
        tokens = js('flags.requests')
        assert len(tokens) == len(set(tokens)) == before + 1
        assert isinstance(tokens[-1], int) and tokens[-1] > 0
        assert js('flags.paused && flags.large')
        resize(348, 305)
        return tokens[-1]

    def reply(token, data):
        js('([id,data])=>{window.previewFrame(id,data)}', [token, data])

    def check_ranking(names, alternatives=False):
        page.locator('.pv-result, .pv-review, .si [role="alert"]').first.wait_for()
        assert js("modal==='trio'"), 'expected an automatic recommendation'
        rows = js('xs=>Trio.rank(S.team,xs)', names)
        assert len(rows) == 60
        assert page.locator('[data-a=trioSelect]').count() == 3
        labels = js('xs=>xs.map(pn)', names)
        visible = normalize(page.locator('.sheetBody').inner_text())
        assert all(normalize(n) in visible for n in labels), 'one of the six opponents is missing'
        assert page.locator('.trio-result li strong').all_text_contents() == labels, 'opponent order changed'
        own = js('S.team.map(p=>pn(p.species))')
        for rank in range(3 if alternatives else 1):
            if rank:
                click('trioSelect', rank)
            assert button('trioSelect', rank).get_attribute('aria-pressed') == 'true'
            row = rows[rank]
            assert page.locator('.pv-line b').all_text_contents() == [own[i] for i in row['pick']]
            assert page.locator('.pv-line').evaluate('e=>e.getBoundingClientRect().bottom<=innerHeight')
            cards = page.locator('.trio-member')
            assert cards.count() == len(set(row['pick'])) == 3
            for j, i in enumerate(row['pick']):
                card = cards.nth(j)
                assert card.locator('strong').inner_text() == own[i]
                text = normalize(card.inner_text())
                assert ('후속'+str(j) if j else '선봉') in text
                assert normalize(row['reasons'][j]) in text
            check_width()
        return rows[0]['pick']

    context.route('**/*', serve)
    page.add_init_script("""window.flags={requests:[]};
        window.Turn={start:()=>flags.started=true,ready:()=>flags.ready=true,
          expand:x=>flags.large=x,pause:x=>flags.paused=x,keyboard:x=>flags.keyboard=x,
          requestPreview:id=>flags.requests.push(id)}""")
    page.goto(URL)
    assert js('xs=>xs.every(n=>db.species.has(n))', expected), 'unknown expected identifier'
    # A photo import does not preselect a lineup. It must still be possible to start sharing.
    assert js("""()=>SquadPanel.importPhotos(LEAGUE.teams[0].sets.map(
       p=>({...copy(p),selected:false,hpPercent:100})))""")
    js("""()=>{S.forecastOn=true;S.preview=[S.team[2].species];S.team[0].hpPercent=41;
        S.field={weather:'Rain'};save();go(0)}""")
    assert js("S.active===-1 && !team().length")
    original_sets = sets()
    click('start')
    assert button('begin').is_visible(), 'sharing requires a lineup before recommendation'
    click('begin')
    assert js('flags.started')
    resize(258, 187)
    page.goto(URL+'?live')
    assert js('flags.ready && !flags.paused && !flags.large && !team().length')
    check_width()
    assert button('iconScan').evaluate('e=>e.getBoundingClientRect().bottom<=innerHeight+1')
    raw = base64.b64encode(image.read_bytes()).decode('ascii')
    original = saved()

    # Neither a missing capture nor delayed replies may overwrite an existing party.
    expired = request()
    js('id=>window.previewFailure(id)', expired)
    page.locator('.si [role="alert"]').wait_for()
    assert js("modal==='iconError'")
    assert saved() == original
    close()
    assert js('!modal && !flags.paused')
    resize(258, 187)
    token = request()
    js('id=>window.previewFailure(id)', expired)
    reply(expired, raw)
    assert js("!['trio','iconError','iconReview'].includes(modal)")
    reply(token, raw)
    check_ranking(expected, alternatives=True)
    assert saved() == original
    print('Unselected party, single overlay request, stale callbacks and three explained rankings OK')

    click('trioApply')
    assert js("modal==='trioAsk'") and saved() == original
    close()
    click('iconReview')
    assert js("modal==='iconReview'")
    check_width()
    click('iconEdit', 0)
    assert js("modal==='pick'")
    assert js('xs=>chooser.names.every(n=>!xs.some(x=>sp(x).num===sp(n).num))', expected[1:])
    replacement = js("""xs=>chooser.names.find(n=>
        !xs.some(x=>sp(x).num===sp(n)) && !sp(n).mega)""", expected)
    assert replacement
    page.fill('#search', replacement)
    click('pick', js('n=>chooser.names.indexOf(n)', replacement), '#results')
    assert js("modal==='iconReview'") and saved() == original
    click('iconRank')
    revised = [replacement, *expected[1:]]
    pick = check_ranking(revised)
    assert js('flags.requests.length===2'), 'manual corrections triggered another capture'
    assert saved() == original
    click('trioApply')
    click('trioConfirm')
    assert js("!modal && !held && !flags.paused && S.forecastOn")
    assert js('S.preview') == revised
    assert js('S.active') == pick[0] and js('S.team.map(p=>p.selected)') == [i in pick for i in range(6)]
    assert js('S.team.every(p=>p.hpPercent===100) && !Object.keys(S.field).length')
    assert sets() == original_sets
    assert js("JSON.stringify(S)===localStorage.getItem(key)")
    assert js("!JSON.stringify(localStorage).includes('data:image/')")
    print('Review, correction without recapture, confirmation, leader, reserves and saved roster OK')

    # Exercise the expanded overlay while ordinary battle recognition is paused.
    if not js('expanded'):
        click('unfold')
    resize(348, 305)
    click('hold')
    assert js("held && flags.paused")
    original = saved()
    token = request()
    blank = js("""()=>{const c=document.createElement('canvas');c.width=1280;c.height=720;
        return c.toDataURL('image/jpeg').split(',')[1]}""")
    reply(token, blank)
    page.locator('.si [role="alert"]').wait_for()
    assert js("modal==='iconError'")
    close()
    assert js('!modal && flags.paused && held') and saved() == original
    if uncertain:
        token = request()
        reply(token, base64.b64encode(uncertain.read_bytes()).decode('ascii'))
        page.locator('.pv-result, .pv-review, .si [role="alert"]').first.wait_for()
        assert js("modal==='iconReview'"), 'an uncertain opponent must be reviewed first'
        assert page.locator('[data-a=iconEdit]').count() == 6
        assert not button('trioApply').is_visible() and saved() == original
        check_width()
        close()
        assert js('!modal && flags.paused && held') and saved() == original
        print('Low-confidence capture requires explicit review, cancellation preserves battle OK')
    token = request()
    reply(token, raw)
    check_ranking(expected)
    assert saved() == original
    print('Expanded overlay, blank frame rejection, paused one-shot and rollback OK')

    resize(390, 844)
    page.goto(URL)
    assert js('S.preview') == revised and sets() == original_sets
    original = saved()
    with page.expect_file_chooser() as event:
        click('iconScan')
    assert event.value.element.get_attribute('id') == 'iconFile'
    event.value.set_files(image)
    check_ranking(expected)
    assert not js('flags.requests.length')
    for w, h in [(320, 640), (1024, 768)]:
        resize(w, h)
        check_width()
    assert saved() == original and not errors
    print('Offline file import, narrow phone and tablet widths OK')
    context.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--image', type=Path, required=True)
    parser.add_argument('--expected', required=True)
    parser.add_argument('--uncertain', type=Path)
    opts = parser.parse_args()
    names = [name.strip() for name in opts.expected.split(',')]
    if len(set(names)) != 6 or len(names) != 6 or not all(names):
        parser.error('Provide six distinct names')
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=['--disable-gpu'])
        try:
            run(browser, opts.image, names, opts.uncertain)
        finally:
            browser.close()
