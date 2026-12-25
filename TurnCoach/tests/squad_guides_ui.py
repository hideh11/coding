"""Check all recommended team guides on local web files or a QA_APK package.

Set CHROME to an installed Chromium executable or use Playwright's browser.
"""
import os
from urllib.parse import urlsplit
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

from device_ui import ROOT, TYPES, URL


SIZES = [(320, 640), (1024, 768), (390, 844)]


def normalize(s):
    return ''.join(s.split())


def run(browser):
    context = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    page = context.new_page()
    page.set_default_timeout(5000)
    js = page.evaluate
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    apk = os.getenv('QA_APK')
    if apk:
        with ZipFile(apk) as z:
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

    def snapshot():
        return js('JSON.stringify([S,localStorage,SP_DATA.teams,FC_RECORDS])')

    def no_overflow(label):
        for width, height in SIZES:
            page.set_viewport_size({'width': width, 'height': height})
            bad = js("""() => Array.from(document.querySelectorAll(
              'html, .sheet, .sheetBody, .sp-banner, .sp-choice, .sp-idea, .sp-guide, .sp-role, .sp-actions'
            )).filter(el=>el.clientWidth && el.scrollWidth>el.clientWidth+1)
              .map(el=>[el.className,el.clientWidth,el.scrollWidth])""")
            assert not bad, (label, width, bad)

    def order():
        return js("Array.from(document.querySelectorAll('.sp-choice'),e=>e.dataset.i)")

    def check_preview(team_id, edited=False):
        guide = guides[team_id]
        detail = page.locator('.sp-detail')
        panel = detail.locator('.sp-guide')
        assert panel.is_visible(), team_id
        visible = normalize(panel.inner_text())
        for key in ('tag', 'summary', 'intent', 'opening', 'swap', 'warning'):
            assert normalize(guide[key]) in visible, (team_id, key, visible)
        assert panel.locator('.sp-edited').count() == int(edited)
        picks = [int(n) - 1 for n in guide['pick']]
        lineup = panel.locator('.sp-lineup > span').all_inner_texts()
        assert len(lineup) == 3
        for j, i in enumerate(picks):
            assert normalize(names[team_id][i]) in normalize(lineup[j])
            assert ('선봉' if j == 0 else '후속') in lineup[j]
        roles = detail.locator('.sp-roles .sp-role')
        assert roles.count() == 6, team_id
        toggle = roles.first.locator('xpath=ancestor::details[1]/summary')
        if not roles.first.is_visible():
            toggle.click()
        assert roles.last.is_visible(), team_id
        for i, role in enumerate(roles.all_inner_texts()):
            assert normalize(guide['roles'][i]) in normalize(role), (team_id, i, role)
            assert normalize(names[team_id][i]) in normalize(role), (team_id, i, role)
            assert ('선봉' if i == picks[0] else '후속' if i in picks else '대체') in role
        no_overflow(team_id)
        assert not errors, errors

    context.route('**/*', serve)
    page.goto(URL)
    click('nav', '3')
    click('policyBuiltIn')
    click('policyApply')
    js("""()=>{S.forecastOn=true; S.team[0].hpPercent=42; S.field={weather:'Rain'}; save()}""")
    click('nav', '1')
    original = snapshot()
    guides = js('SQUAD_GUIDES')
    ids = js('SP_DATA.teams.map(t=>t.id)')
    names = js("Object.fromEntries(SP_DATA.teams.map(t=>[t.id,t.sets.map(p=>pn(p.species))]))")
    assert sorted(ids) == sorted(guides) == [f'C{i:02d}' for i in range(1, 13)]
    for row in js('SP_DATA.teams'):
        guide = guides[row['id']]
        assert guide['pick'] == row['pick']
        assert guide['species'] == [p['species'] for p in row['sets']]
    for key in ('summary', 'intent', 'opening', 'swap', 'warning'):
        assert len({g[key].strip() for g in guides.values()} - {''}) == 12, key
    assert all(len(g['roles']) == 6 and all(r.strip() for r in g['roles']) for g in guides.values())

    def predicted_order(k):
        row = records[k]['on']
        return -row['w'] / sum(row.values()), k

    records = js('FC_RECORDS')
    click('spList', root='.sp-banner')
    for mode, expected in [('', ids), ('compare', sorted(ids, key=predicted_order))]:
        if mode:
            click('spList', mode, '.sp-list')
        assert order() == expected
        no_overflow(mode)
        for tid in expected:
            card = page.locator(f'.sp-choice[data-i="{tid}"] .sp-idea')
            assert card.is_visible() and normalize(guides[tid]['summary']) in normalize(card.inner_text()), tid
            card.locator('xpath=ancestor::button[1]').evaluate("el=>el.scrollIntoView({block:'center'})")
            saved_scroll = page.locator('.sheetBody').evaluate('el=>el.scrollTop')
            click('spPreview', tid, '.sp-list')
            check_preview(tid)
            assert snapshot() == original, tid
            click('spList', mode, '.sp-actions')
            assert order() == expected and snapshot() == original, tid
            assert abs(page.locator('.sheetBody').evaluate('el=>el.scrollTop') - saved_scroll) <= 1, tid
    print('Both ranking orders, 12 guides, 72 original roles, sizes 320/390/1024 and read-only previews OK')

    # C08 has a different default trio from its optional terrain duo.
    tid = 'C08'
    click('spPreview', tid, '.sp-list')
    click('spApply', tid, '.sp-actions')
    assert js("S.spSlot==='C08' && S.active===3 && S.team.map(p=>+p.selected).join('')==='001110'")
    assert js("S.forecastOn && !!PolicyPanel.marker()")
    # Keep both the edited order and an in-progress battle distinct from the original guide.
    js("""()=>{[S.team[0],S.team[1]]=[S.team[1],S.team[0]];
          S.team[0].moves.reverse(); S.team[3].hpPercent=37; S.team[3].status='brn';
          S.field={weather:'Sun'}; save(); render()}""")
    edited = js('[S.team,S.active,S.field,S.forecastOn,PolicyPanel.marker()]')
    for reload in (False, True):
        if reload:
            page.reload()
            click('nav', '1')
        saved = snapshot()
        click('spPreview', root='.sp-banner')
        check_preview(tid, edited=True)
        assert '원본' in page.inner_text('.sp-detail')
        assert snapshot() == saved
        click('back', root='.sp-actions')
        assert snapshot() == saved
        assert js('[S.team,S.active,S.field,S.forecastOn,PolicyPanel.marker()]') == edited

    click('spApply', 'base', '.sp-banner')
    assert js("S.team[0].hpPercent===42 && S.field.weather==='Rain'")
    saved = snapshot()
    click('spList', root='.sp-banner')
    click('spPreview', tid, '.sp-list')
    check_preview(tid, edited=True)
    assert snapshot() == saved
    click('spApply', tid, '.sp-actions')
    assert js('[S.team,S.active,S.field,S.forecastOn,PolicyPanel.marker()]') == edited
    assert not errors, errors
    print('Edited party, current guide shortcut, reload, stored preview, forecast and model preservation OK')
    context.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        chromium = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=['--disable-gpu'])
        try:
            run(chromium)
        finally:
            chromium.close()
