"""Exercise an upgrade from the static odds table with a new APK asset directory.

Use bundled assets and a synthetic team. Playwright emulates LocalPage routing,
not Android's cache, UI thread, file picker or the media projection service.
"""
import base64
import os
import re
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright
from upgrade_ui import ROOT, TYPES, bundle

ORIGIN = 'https://turncoach.invalid'
OLD = Path(os.getenv('QA_PREVIOUS_130', ROOT / 'dist/TurnCoach-1.13.0.apk'))
CURRENT = Path(os.getenv('QA_APK', ROOT / 'dist/TurnCoach-1.14.10.apk'))


def run(browser):
    ctx = browser.new_context(viewport={'width': 348, 'height': 478}, is_mobile=True, has_touch=True)
    ctx.add_init_script('window.Turn={ready:()=>{},expand:()=>{},pause:()=>{},keyboard:()=>{}}')
    page = ctx.new_page()
    js = page.evaluate
    errors, paths = [], set()
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    prefix, assets = '/', bundle(OLD)

    def serve(route):
        request = urlsplit(route.request.url)
        name = request.path[len(prefix):]
        if (request.scheme != 'https' or request.netloc != 'turncoach.invalid'
                or not request.path.startswith(prefix) or '..' in name
                or not re.fullmatch(r'[a-zA-Z0-9.-]+\.(html|css|js|txt|png)', name)
                or name not in assets):
            errors.append(route.request.url)
            return route.abort()
        paths.add(name)
        mime = TYPES[name.rsplit('.', 1)[1]]
        route.fulfill(body=assets[name], content_type=mime, headers={'Cache-Control': 'no-store'})

    ctx.route('**/*', serve)
    try:
        page.goto(ORIGIN + '/index.html?live')
        js("""async () => {
          S.example=false; mine().item='Choice Band'; S.source='직접 입력'; await save();
        }""")
        team = js('S.team.map(p=>[p.species,p.item,p.moves])')
        launch = '()=>TrioPanel.open(LEAGUE.teams[1].sets.map(p=>p.species),true,closeSheet,true)'
        js(launch)
        page.wait_for_selector('.trio-result')
        old_text = page.text_content('.trio-result')
        assert '576전 합산' in old_text and '74.3%' in old_text
        assert page.locator('.trio-actions button').count() == 2
        print('1.13.0 static table and two controls reproduced')

        # Switch packages and vary the directory on process restart. Reject
        # requests for the previous directory, including nested worker imports.
        assets = bundle(CURRENT)
        for prefix, live in [('/run-abc/', False), ('/run-abc/', True), ('/run-def/', True)]:
            paths.clear()
            url = ORIGIN + prefix + 'index.html' + ('?live' if live else '')
            page.goto(url)
            assert page.url == url and js('location.origin') == ORIGIN and js('live') == live
            assert js('S.team.map(p=>[p.species,p.item,p.moves])') == team
            if not live:
                # PolicyFiles only invokes the import callback on the exact
                # main entry URL. Test the callback there, never on the overlay.
                model = (ROOT / 'rl/TurnCoach-demo-v1.json').read_bytes()
                js('payload=>receiveTurnPolicy(payload)', base64.b64encode(model).decode())
                page.locator('[data-a=policyApply]').click()
                assert js('!!PolicyPanel.marker()')
            else:
                assert js('!!PolicyPanel.marker()')

            js(launch)
            page.wait_for_selector('#tsTitle')
            assert '576전 합산' not in page.text_content('#veil')
            assert page.locator('.trio-actions button').count() == 3
            assert 'trio-worker.js' in paths and 'trio-sim-worker.js' not in paths
            button = page.locator('[data-a=trioSim]')
            button.click()
            page.wait_for_selector('#tsBar:not([value="0"])', timeout=45000)
            assert js("el('tsBar').value > 0"), (page.text_content('.ts-box'), errors)
            button.click()
            assert '중지됨' in page.text_content('.ts-box')
            assert {'trio-sim-worker.js', 'trio-sim-plan.js'} <= paths

            # Check the OCR worker and its two offline dependencies under
            # the new base path. No user screenshots are needed.
            result = js("""()=>new Promise((resolve,reject)=>{
              const w = new Worker('message-worker.js');
              w.onmessage=e=>{w.terminate();resolve(e.data)};
              w.onerror=reject;
              w.postMessage({width:100,height:32,pixels:new Uint8Array(3200).fill(255)});
            })""")
            assert {'tc-ocr-ko.js', 'tc-ocr-core.js'} <= paths and 'text' in result, (result, errors)
            assert not errors, errors
            print(CURRENT.name, prefix, 'live' if live else 'main',
                  'saved team and policy, manual simulation and OCR worker OK')
    finally:
        ctx.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=['--disable-gpu'])
        try:
            run(browser)
        finally:
            browser.close()
