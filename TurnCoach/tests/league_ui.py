"""Verify league guides, raw matched results and saves in a WebView-sized Chromium.

CHROME optionally selects a browser. Set QA_APK to exercise a compiled app's assets.
"""
from collections import Counter, defaultdict
import csv
import gzip
import os
import re
from urllib.parse import urlsplit
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

from device_ui import ROOT, TYPES, URL
from squad_guides_ui import SIZES, normalize


def trials():
    grouped = defaultdict(list)
    for file in ('league', 'reference'):
        with gzip.open(ROOT / 'exploration' / 'results' / (file + '.csv.gz'), 'rt') as src:
            for r in csv.DictReader(src):
                if r['stage'] in ('test', 'reference'):
                    grouped[r['t'], r['method']].append(r)
    for rows in grouped.values():
        assert len(rows) == 96
        assert len({(r['o'], r['side']) for r in rows}) == 96
        assert len({r['o'] for r in rows}) == 48
        assert {r['side'] for r in rows} == {'1', '2'}
    return grouped


def run(browser):
    games = trials()
    context = browser.new_context(viewport={'width': 320, 'height': 640}, is_mobile=True, has_touch=True)
    page = context.new_page()
    page.set_default_timeout(12000)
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

    def click(action, idx='', root=''):
        page.locator(f'{root} [data-a="{action}"][data-i="{idx}"]').click()

    def no_overflow(label):
        bad = js("""() => Array.from(document.querySelectorAll(
          'html, .sheet, .sheetBody, .sp-banner, .sp-choice, .sp-guide, .sp-role, .sp-actions, .lg-rate, .lg-results'
        )).filter(el=>el.clientWidth && el.scrollWidth>el.clientWidth+1)
          .map(el=>[el.className,el.clientWidth,el.scrollWidth])""")
        assert not bad, (label, bad)
        assert not errors, errors

    def snapshot():
        return js("JSON.stringify([S,localStorage,SP_DATA.teams,LEAGUE])")

    def battle():
        return js("[S.team,S.active,S.field,S.preview,S.foe,S.seen,S.forecastOn,PolicyPanel.marker()]")

    def ids():
        return js("Array.from(document.querySelectorAll('.sp-choice'),e=>e.dataset.i)")

    def detail(row):
        origin = row['origin']
        guide = row['guide']
        names = js("sets=>sets.map(p=>pn(p.species))", row['sets'])
        panel = page.locator('.sp-guide')
        assert panel.get_attribute('data-team') == row['id']
        visible = normalize(panel.inner_text())
        assert all(guide[k] and normalize(guide[k]) in visible for k in
                   ('title', 'intent', 'summary', 'opening', 'swap', 'warning')), origin
        assert 'undefined' not in visible and 'NaN' not in visible
        assert guide['pick'] == row['pick'] == row['main']['pick']
        assert set(guide['pick']) != set(row['alt']['pick'])
        assert guide['species'] == [s['species'] for s in row['sets']]
        default = [int(i) - 1 for i in guide['pick']]
        lead = panel.locator('.sp-lineup > span').all_inner_texts()
        for j, i in enumerate(default):
            assert normalize(names[i]) in normalize(lead[j]) and ('선봉' if not j else '후속') in lead[j]
        panel.locator('.sp-roles > summary').click()
        roles = panel.locator('.sp-role').all_inner_texts()
        assert len(roles) == len(guide['roles']) == 6
        for i, role in enumerate(roles):
            assert normalize(names[i]) in normalize(role)
            assert guide['roles'][i] and normalize(guide['roles'][i]) in normalize(role)
            assert ('선봉' if i == default[0] else '후속' if i in default else '대체') in role

        rates = panel.locator('.lg-results .lg-rate')
        assert rates.count() == 3
        matches = []
        for i, (method, label) in enumerate([('trio','자동'), ('main','기본'), ('alt','대체')]):
            rows = games[origin, method]
            data = row if i == 0 else row[method]
            matches.append({tuple(r[k] for k in ('o', 'seed', 'side', 'style', 'opick', 'otherMode')) for r in rows})
            text = normalize(rates.nth(i).inner_text())
            counts = Counter(r['outcome'] for r in rows)
            w, d, l = [counts[k] for k in 'WDL']
            assert (w,d,l) == (data['w'], data['d'], data['l'])
            assert label in text and f'96전{w}승{d}무{l}패' in text
            rate = re.search(r'([0-9]+\.[0-9]{2})%', text)
            assert rate and abs(float(rate[1]) - 100*w/96) < .0051
            if i:
                assert all(r['pick'] == data['pick'] for r in rows)
                a,b,c = [normalize(names[int(n)-1]) for n in data['pick']]
                assert f'선봉{a}·후속{b}·{c}' in text
        assert matches[0] == matches[1] == matches[2] and len(matches[0]) == 96
        no_overflow(origin)

    context.route('**/*', serve)
    page.goto(URL)
    assert not errors, errors
    rows = js('LEAGUE.teams')
    previous = js('SP_DATA.teams.map(t=>t.id)')
    report = js('LEAGUE.comparison')
    assert len(rows) == len(previous) == 12
    assert len({r['origin'] for r in rows}) == 12
    assert all(r['id'] == 'L16'+r['origin'] for r in rows)
    assert not set(previous).intersection(r['id'] for r in rows)
    assert [r['w'] for r in rows] == sorted((r['w'] for r in rows), reverse=True)
    click('nav', 3)
    click('policyBuiltIn')
    click('policyApply')
    js("""()=>{S.forecastOn=true; S.team[0].hpPercent=41; S.field={weather:'Sun'}; save()}""")
    click('nav', 1)
    personal = battle()
    original = snapshot()
    click('spLeague', root='.sp-banner')
    listing = page.locator('.lg-list')
    assert ids() == [r['id'] for r in rows]
    overview = normalize(listing.locator('.sp-strategy').inner_text())
    for tag, origins in [('new',[r['origin'] for r in rows]), ('previous',previous)]:
        total = Counter(r['outcome'] for t in origins for r in games[t, 'trio'])
        assert sum(total.values()) == 1152
        assert all(total[k] == report[tag][k] for k in 'WDL')
        assert f"{100*total['W']/1152:.2f}%" in overview
    listing.locator('details > summary').click()
    no_overflow('overview')
    for i, row in enumerate(rows):
        card = listing.locator('.sp-choice').nth(i)
        assert normalize(row['guide']['summary']) in normalize(card.inner_text())
        card.evaluate("el=>el.scrollIntoView({block:'center'})")
        click('spPreview', row['id'], '.lg-list')
        detail(row)
        assert snapshot() == original
        click('spLeague', root='.sp-actions')
        assert ids() == [r['id'] for r in rows] and snapshot() == original
    print('12 league teams, 72 roles and all 36 matched result rows verified at 320px')

    # Pick one roster represented in both releases and edit its two slots separately.
    shared = next(r for r in rows if r['origin'] in previous)
    click('spPreview', shared['id'], '.lg-list')
    click('spApply', shared['id'], '.sp-actions')
    assert js('S.spSlot') == shared['id']
    assert js('S.active') == int(shared['pick'][0])-1
    assert js('S.team.map(p=>p.selected)') == [str(n) in shared['pick'] for n in range(1,7)]
    js("""()=>{S.team[0].moves.reverse(); S.team[1].hpPercent=49;
        S.field={weather:'Rain'}; save(); render()}""")
    edited = battle()
    for w,h in SIZES:
        page.set_viewport_size({'width':w,'height':h})
        no_overflow('party')
        click('spPreview', root='.sp-banner')
        assert page.locator('.sp-edited').is_visible()
        detail(shared)
        click('back', root='.sp-actions')
    click('spList', root='.sp-banner')
    assert ids() == previous
    click('spPreview', shared['origin'], '.sp-list')
    assert page.locator('.pick-row').count() == 2 and not page.locator('.lg-rate').count()
    assert not page.locator('.sp-edited').count()
    click('spApply', shared['origin'], '.sp-actions')
    assert js('S.spSlot') == shared['origin']
    assert js('S.team[0].moves') == shared['sets'][0]['moves']
    js("()=>{S.team[1].hpPercent=17;S.preview=['Lucario']; save(); render()}")
    legacy = battle()
    page.reload()
    click('nav', 1)
    assert battle() == legacy
    click('spLeague', root='.sp-banner')
    click('spPreview', shared['id'], '.lg-list')
    assert page.locator('.sp-edited').is_visible()
    click('spApply', shared['id'], '.sp-actions')
    assert battle() == edited
    click('spList', root='.sp-banner')
    click('spPreview', shared['origin'], '.sp-list')
    click('spApply', shared['origin'], '.sp-actions')
    assert battle() == legacy
    click('spApply', 'base', '.sp-banner')
    assert battle() == personal
    assert not errors, errors
    print('Legacy and expanded slots with the same origin remain independent across reloads')
    context.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        chromium = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=['--disable-gpu'])
        try:
            run(chromium)
        finally:
            chromium.close()
