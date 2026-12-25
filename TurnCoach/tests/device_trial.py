"""Run 60 games on the bundled Worker. QA_LEGACY=1 selects the previous 22-team schedule."""
import json
import os
from pathlib import Path
from urllib.parse import urlsplit
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

from device_ui import URL, DEVICE, TYPES, ROOT, check_report


def run(browser):
    apk = Path(os.environ['QA_APK']) if os.environ.get('QA_APK') else max(
        (ROOT / 'dist').glob('TurnCoach-*.apk'), key=lambda path: path.stat().st_mtime)
    context = browser.new_context(viewport={'width': 390, 'height': 1080}, is_mobile=True, has_touch=True)
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))

    def serve(route):
        request = urlsplit(route.request.url)
        name = request.path[1:]
        if (request.hostname != 'turncoach.invalid' or request.scheme != 'https'
                or '/' in name or '..' in name or name.rsplit('.', 1)[-1] not in TYPES):
            errors.append(route.request.url)
            return route.abort()
        with ZipFile(apk) as z:
            route.fulfill(body=z.read('assets/' + name), content_type=TYPES[name.rsplit('.', 1)[1]])

    context.route('**/*', serve)
    page.goto(URL)
    page.locator('button[data-a="nav"][data-i="3"]').click()
    page.evaluate('()=>{crypto.getRandomValues=a=>a.fill(20261225)}')
    assert page.is_checked('#dlWide')
    wide = os.environ.get('QA_LEGACY') != '1'
    if not wide:
        page.uncheck('#dlWide')
    page.fill('#dlGames', '60')
    assert not page.is_checked('#dlUseFeedback')
    page.locator('[data-a="dlStart"]').click()
    page.wait_for_function("""key=>{
        const d = JSON.parse(localStorage.getItem(key));
        return (d?.report.games===60 && d.resume===null) || document.querySelector('#devicePanel [role=alert]');
    }""", arg=DEVICE, timeout=300000)
    assert not page.locator('#devicePanel [role=alert]').count(), page.inner_text('#devicePanel')
    d = page.evaluate('k=>JSON.parse(localStorage.getItem(k))', DEVICE)
    check_report(d, 60, 0)
    assert d['wide'] is wide
    print(json.dumps([d['report'], d['calibration']['report']], indent=2))
    if os.environ.get('QA_DIR'):
        folder = Path(os.environ['QA_DIR'])
        folder.mkdir(parents=True, exist_ok=True)
        page.wait_for_timeout(3600)
        page.locator('#devicePanel').screenshot(path=str(folder / 'device-trial.png'))
        page.locator('[data-a="dlCompare"]').click()
        page.locator('.sheet').screenshot(path=str(folder / 'device-comparison.png'))
    assert not errors, errors
    context.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=['--disable-gpu'])
        try:
            run(browser)
        finally:
            browser.close()

