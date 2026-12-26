"""Use 1.9 release assets and then new assets on one origin. Synthetic matches only.
Set QA_PREVIOUS to the prior signed APK if it is not in the repo's dist directory.
"""
import os
from urllib.parse import urlsplit
from zipfile import ZipFile
from playwright.sync_api import sync_playwright
from device_ui import ROOT, URL, TYPES


def bundle(path):
    with ZipFile(path) as apk:
        return {k[7:]: apk.read(k) for k in apk.namelist() if k.startswith("assets/")}


def run(browser):
    assets = bundle(os.environ.get("QA_PREVIOUS", ROOT/"dist/TurnCoach-1.9.0.apk"))
    errors = []

    def serve(route):
        u = urlsplit(route.request.url)
        k = u.path[1:]
        if u.scheme != 'https' or u.hostname != 'turncoach.invalid' or k not in assets:
            errors.append('unexpected request ' + k[:60])
            return route.abort()
        mime = TYPES[k.rsplit('.', 1)[1]]
        route.fulfill(body=assets[k], content_type=mime+('' if k.endswith('.png') else '; charset=UTF-8'))

    ctx = browser.new_context(viewport={'width': 365, 'height': 796}, is_mobile=True, has_touch=True)
    ctx.route('**/*', serve)
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.set_default_timeout(15000)
    page.goto(URL)
    js = page.evaluate

    def click(name, i=None):
        root = "#veil " if js("!!modal") else "#app "
        ix = "" if i is None else f'[data-i="{i}"]'
        page.locator(root+f'[data-a="{name}"]'+ix).first.click()

    # Seed the old UI with a custom setup and a real 1.9 schema archive.
    prior_ids = js("[...LEAGUE.teams, ...SP_DATA.teams].map(t=>t.id)")
    js("""async ()=>{
       S.example=false;S.source='직접 입력';mine().item='Choice Band';
       await save();render();
    }""")
    roster = js("S.team.map(p=>[p.species,p.item,p.moves])")
    click("log", 0)
    assert js("mine().choiceMove==='Earthquake'")
    click("nextTurn")
    click("state", "own")
    click("faint")
    click("saveState")
    assert js("rank().forcedReplacement && rank().actions.length===2")
    click("log", 0)
    click("finish")
    page.select_option("#rpResult", "win")
    page.fill("#rpMemo", "기절 직후 교체 장면")
    click("bookFinish")
    page.wait_for_selector("#veil", state="hidden")
    before = js("MatchBook.get(S.tracker.book.id)")
    assert "journalVersion" not in before
    assert before["note"] == "기절 직후 교체 장면"
    js("()=>{actions.spApply('C01');go(0)}")
    assert js("S.spSlot==='C01'")
    if os.getenv("QA_APK"):
        assets = bundle(os.environ["QA_APK"])
        assert {"forecast-records.js", "pick-results.js", "selfplay-data.js", "squad-guides.js"}.isdisjoint(assets)
    else:
        assets = {f.name: f.read_bytes() for f in (ROOT/"web").iterdir() if f.is_file()}
    page.reload()
    assert not errors, errors
    latest = js("LEAGUE.teams.map(t=>t.id)")
    assert len(set(latest)) == 12 and set(latest).isdisjoint(prior_ids)
    assert js("SP_DATA.teams.length===0")
    click("nav", 1)
    click("spList")
    assert not any(code in page.inner_text("#veil") for code in prior_ids)
    click("back")
    click("spApply", "base")
    assert roster == js("S.team.map(p=>[p.species,p.item,p.moves])")
    assert before == js("MatchBook.get(S.tracker.book.id)")
    click("nav", 3)
    click("rpLearn")
    page.wait_for_selector("#rpLegacy")
    click("rpAll")
    assert page.is_disabled("#rpGame0") and not page.is_checked("#rpGame0")
    page.check("#rpLegacy")
    page.check("#rpGame0")
    click("rpCheck")
    page.wait_for_selector('[data-a="rpTrain"]')
    assert page.locator('[id^="rpAction"]').count() == 2
    assert not page.locator('[id^="rpSwitch"]').count()
    click("rpTrain")
    page.wait_for_selector('[data-a="rpPolicy"]')
    assert "1.9 복원 1경기" in page.inner_text('#veil')
    assert "기절 후 교체 1건" in page.inner_text('#veil')
    assert not js("!!PolicyPanel.marker()")
    assert before == js("MatchBook.get(S.tracker.book.id)")
    assert not errors, errors
    print("1.9 → 1.10 same-origin upgrade, legacy opt-in, two recorded actions, unchanged original journal and personal party, current catalog only OK")
    ctx.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=['--disable-gpu'])
        run(browser)
        browser.close()
