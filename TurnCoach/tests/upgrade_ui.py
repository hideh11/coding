"""Upgrade isolated, synthetic matches on the same origin as each prior release.
Set QA_PREVIOUS (1.9.0) and QA_PREVIOUS_110 (1.10.0) for APKs outside dist.
QA_APK selects the new signed build. By default, test the current web assets.
"""
import os
from urllib.parse import urlsplit
from zipfile import ZipFile
from playwright.sync_api import sync_playwright
from device_ui import ROOT, URL, TYPES


def bundle(path):
    with ZipFile(path) as apk:
        return {k[7:]: apk.read(k) for k in apk.namelist() if k.startswith("assets/")}


def session(browser, prior):
    assets = bundle(prior)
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

    def upgrade():
        nonlocal assets
        if os.getenv("QA_APK"):
            assets = bundle(os.environ["QA_APK"])
            assert {"forecast-records.js", "pick-results.js", "selfplay-data.js", "squad-guides.js"}.isdisjoint(assets)
        else:
            assets = {f.name: f.read_bytes() for f in (ROOT/"web").iterdir() if f.is_file()}
        page.reload()
        assert not errors, errors

    return ctx, page, js, click, upgrade, errors


def run(browser):
    prior = os.environ.get("QA_PREVIOUS", ROOT/"dist/TurnCoach-1.9.0.apk")
    ctx, page, js, click, upgrade, errors = session(browser, prior)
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
    upgrade()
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
    print("1.9.0 → current: legacy opt-in, two recorded actions, unchanged original journal and personal party, current catalog only OK")
    ctx.close()


def run_patch(browser):
    prior = os.environ.get("QA_PREVIOUS_110", ROOT/"dist/TurnCoach-1.10.0.apk")
    ctx, page, js, click, upgrade, errors = session(browser, prior)
    # Generate both models using the released app, including its original worker.
    click("nav", 3)
    click("pairAsk")
    click("pairInstall")
    js("""async () => {
        S.example = false;
        S.source = '직접 입력';
        mine().item = 'Choice Band';
        S.preview = ['Lucario','Gengar','Garchomp','Pikachu','Primarina','Dragonite'];
        await save();
        const before = MatchBook.point();
        BattleState.apply(S, {kind:'move', species:'Garchomp', side:'own', value:'Dragon Claw'}, '직접');
        await save({before});
        BattleState.advance(S, 2, '직접');
        await save();
        TrackPanel.process('상대 루카리오의 인파이트!', 99, false);
        for (let t = 3; t <= 6; t++) {
            BattleState.advance(S, t, '직접');
            await save();
            recall(t % 2 ? 'Gengar' : 'Lucario', 78);
            await save();
        }
        await save({finish:{result:'win', via:'직접 종료', note:'업데이트 전 완료한 경기'}});
        render();
    }""")
    saved = js("MatchBook.get(S.tracker.book.id)")
    assert saved["journalVersion"] == 2 and saved["result"] == "win"
    personal = js("S.team")
    click("rpLearn")
    click("rpAll")
    click("rpCheck")
    page.wait_for_selector('[data-a="rpTrain"]')
    switches = page.locator('[id^="rpSwitch"]')
    assert switches.count() == 4
    for switch in switches.all():
        switch.check()
    click("rpTrain")
    click("rpPolicy")
    click("policyApply")
    click("rpResultView")
    click("rpForecast")
    click("forecastInstall")
    models = """[PolicyPanel.marker(), TURN_FORECAST.profile, S.forecastOn,
                 localStorage.getItem('turncoach.external.1'), localStorage.getItem(ForecastFile.key)]"""
    applied = js(models)
    assert applied[:3] == ["실전 25%", "device_replay", True] and all(applied[3:])

    # Leave a second game live on a different slot, including a post-KO decision.
    ids = js("LEAGUE.teams.map(t=>t.id)")
    assert len(set(ids)) == 12 and "N029" in ids
    click("nav", 1)
    click("spList")
    click("spPreview", "N029")
    click("spApply", "N029")
    js("""async () => {
        S.foe = blank('Lucario', 63);
        S.source = '직접 입력';
        await save();
        BattleState.advance(S, 2, '직접');
        BattleState.hp(mine(), 0);
        await save();
    }""")
    recommended = js("S.team")
    live = js("MatchBook.get(S.tracker.book.id)")
    assert not live["ended"] and live["turns"] == 2 and live["id"] != saved["id"]
    assert js("rank().forcedReplacement && rank().actions.length===2")
    upgrade()
    assert js("S.spSlot==='N029' && S.tracker.turn===2 && S.foe.hpPercent===63")
    assert js("LEAGUE.teams.map(t=>t.id)") == ids and js("SP_DATA.teams.length===0")
    assert js("S.team") == recommended and js("S.spParties.base.team") == personal
    assert js(models) == applied
    assert js("MatchBook.get(S.tracker.book.id)") == live
    assert js("rank().forcedReplacement && rank().actions.length===2")
    click("log", 0)
    click("finish")
    page.select_option("#rpResult", "loss")
    click("bookFinish")
    page.wait_for_selector("#veil", state="hidden")
    completed = js("MatchBook.get(S.tracker.book.id)")
    assert completed["id"] == live["id"] and completed["result"] == "loss"
    assert completed["steps"][:live["count"]] == live["steps"]
    assert js("""async () => {
        const g = ReplayFit.collect(await MatchBook.get(S.tracker.book.id));
        return g && !g.legacy && g.actions.length === 1 && g.actions[0].x[12] === 1;
    }""")
    click("nav", 1)
    click("spApply", "base")
    assert js("S.team") == personal and js("MatchBook.get(S.tracker.book.id)") == saved
    assert js(models) == applied
    assert not errors, errors
    ctx.close()
    print(f"{os.path.basename(prior)} → current: personal and recommended teams, learned policy and forecast, "
          "archived game and resumed post-KO decision OK")


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=['--disable-gpu'])
        run(browser)
        run_patch(browser)
        browser.close()
