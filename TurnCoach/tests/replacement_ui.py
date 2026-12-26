"""Forced replacement from the live HUD through the local match journal.

Uses generated observations, the live overlay layout and real IndexedDB.
Set CHROME for a specific Chromium. Set QA_APK to test the packaged assets.
"""
import os
from pathlib import Path
from urllib.parse import urlsplit
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

from device_ui import ROOT, TYPES, URL


def run(browser):
    if os.getenv("QA_APK"):
        with ZipFile(os.environ["QA_APK"]) as apk:
            assets = {k[7:]: apk.read(k) for k in apk.namelist() if k.startswith("assets/")}
    else:
        assets = {f.name: f.read_bytes() for f in (ROOT / "web").iterdir() if f.is_file()}
    errors = []

    def serve(route):
        u = urlsplit(route.request.url)
        k = u.path[1:]
        if u.scheme != "https" or u.hostname != "turncoach.invalid" or k not in assets:
            errors.append("unexpected request")
            return route.abort()
        mime = TYPES[k.rsplit(".", 1)[1]]
        route.fulfill(body=assets[k], content_type=mime + ("" if k.endswith(".png") else "; charset=UTF-8"))

    ctx = browser.new_context(viewport={"width": 258, "height": 187}, is_mobile=True, has_touch=True)
    ctx.route("**/*", serve)
    ctx.add_init_script("""window.Turn={expand:()=>{}, pause:()=>{}, ready:()=>{}, keyboard:()=>{}}""")
    page = ctx.new_page()
    page.set_default_timeout(6000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(URL + "?live")
    assert not errors, errors
    js = page.evaluate

    def click(name, i=None):
        root = "#veil " if js("!!modal") else "#app "
        idx = "" if i is None else f'[data-i="{i}"]'
        page.locator(f'{root}button[data-a="{name}"]{idx}').first.click()

    def layout(compact=False):
        assert not errors, errors
        assert js("""[...document.querySelectorAll('html,.sheet,.sheetBody,.compact,.hero h3,.hero p,.heroBtn,.recommend b')]
                  .every(x=>!x.clientWidth||x.scrollWidth<=x.clientWidth+1)""")
        if compact:
            assert js("document.documentElement.scrollHeight<=innerHeight")

    # Stable live data, then only the active player's name and empty HP bar.
    js("""()=>{
       S.example=false; S.source='화면 인식'; recall('Lucario',74);
       S.foe.moves=['Close Combat']; waiting=false;
       mine().item='Choice Band'; mine().choiceMove='Earthquake'; mine().trapped=true;
       save(); render(); window.originalScan=Vision.scan;
       Vision.scan=()=>({foe:{},own:{name:mine().species,hp:0,hpConfidence:1,confidence:1}});
       lastFrame={}; analyze(); render();
    }""")
    assert js("waiting && !mine().fainted && !S.foe.species")
    js("()=>{analyze();render();Vision.scan=originalScan;lastFrame=null}")
    assert js("""waiting && !held && !S.foe.species && mine().fainted &&
           rank().forcedReplacement && result.replacementMode==='recent' &&
           result.actions.length===2 && result.actions.every(a=>a.kind==='switch')""")
    assert js("document.querySelector('.compact .recommend').innerText.includes(result.actions[0].title)")
    assert "직전" in page.inner_text(".compact .recommend")
    assert not js("S.foe.species")
    layout(True)
    prev = js("rank().actions[0].index")
    old = js("mine().species")
    click("unfold")
    page.set_viewport_size({"width": 348, "height": 305})
    assert "다음 출전 추천" in page.inner_text("#app")
    layout()
    click("log", 0)
    assert js("S.active") == prev
    assert js("mine().firstTurn && !mine().fainted && S.team[0].fainted")
    assert not js("rank().forcedReplacement")
    row_id = js("S.tracker.book.id")
    rows = js("MatchBook.get(S.tracker.book.id)")
    assert rows["id"] == row_id and not rows["ended"]
    assert any(x["active"] == old and x["advice"]["forced"] and x["recent"] for x in rows["steps"])
    assert rows["steps"][-1]["active"] == js("mine().species")
    print("Hidden opponent, confirmed empty HP bar, compact and expanded replacement, recorded switch OK")

    # Both active slots faint, and the other own reserve has already fallen.
    js("""()=>{
       S.preview=['Pikachu','Charizard','Lucario','Gengar','Garchomp','Meowscarada'];
       recall('Lucario',0); waiting=false;
       BattleState.hp(mine(),0); save(); render();
    }""")
    assert js("""rank().replacementMode==='preview' && result.actions.length===1 &&
              result.actions[0].kind==='switch' && !S.team[result.actions[0].index].fainted""")
    layout()
    click("log", 0)
    assert js("S.team.filter(p=>p.fainted).length===2 && !mine().fainted && !rank().actions.length")
    js("""()=>{recall('Pikachu',80); waiting=false; save(); render()}""")
    assert js("rank().actions.every(a=>a.kind!=='switch')")
    click("state", "own")
    click("faint")
    click("saveState")
    assert js("rank().replacementMode==='ended' && !result.actions.length && S.tracker.book.result==='loss'")
    assert page.locator('#app button[data-a="log"]').count() == 0
    record = js("MatchBook.get(S.tracker.book.id)")
    assert record["ended"] and record["result"] == "loss"
    assert any(s["advice"]["forced"] and len(s["advice"]["actions"]) == 1 for s in record["steps"])
    layout()
    print("Simultaneous KO, last available reserve, exhausted choices and automatic loss journal OK")

    click("reset")
    click("resetYes")
    assert js("""S.team.every(p=>!p.fainted && p.hpPercent===100 && !p.choiceMove) &&
               !S.foe.species && !S.tracker.lastFoe && !rank().forcedReplacement && !rank().actions.length""")
    assert js("async id=>(await MatchBook.get(id)).result", row_id) == "loss"
    page.reload()
    assert js("async id=>(await MatchBook.get(id)).result", row_id) == "loss"
    # A fresh match with no previous HUD must still advise a living reserve.
    js("""()=>{BattleState.hp(mine(),0);save();render()}""")
    assert js("rank().replacementMode==='survival' && result.actions.length===2")
    assert js("document.querySelector('.compact .recommend').innerText.includes(result.actions[0].title)")
    layout(True)
    assert not errors, errors
    print("Fresh battle, cleared Choice lock, durable previous match and no-target fallback OK")
    ctx.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROME"), args=["--disable-gpu"])
        run(browser)
        browser.close()
