"""Choice restrictions and offline replays, including across party switches."""
import os
from pathlib import Path
from urllib.parse import urlsplit
from zipfile import ZipFile
from playwright.sync_api import sync_playwright
from device_ui import ROOT, URL, TYPES

if not os.getenv("QA_APK"):
    assets = {f.name:f.read_bytes() for f in (ROOT/"web").iterdir() if f.is_file()}
else:
    with ZipFile(os.environ["QA_APK"]) as z:
        assets = {k[7:]: z.read(k) for k in z.namelist() if k.startswith('assets/')}
errors = []

def serve(route):
    u = urlsplit(route.request.url)
    k = u.path[1:]
    if u.scheme != 'https' or u.hostname != 'turncoach.invalid' or k not in assets:
        errors.append('unexpected request')
        return route.abort()
    mime = TYPES[k.rsplit('.',1)[1]]
    route.fulfill(body=assets[k], content_type=mime+('' if k.endswith('.png') else '; charset=UTF-8'))

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--disable-gpu'])
    ctx=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
    ctx.route('**/*',serve)
    ctx.add_init_script("""window.Turn={expand:()=>{},pause:()=>{},ready:()=>{},keyboard:()=>{}}""")
    page=ctx.new_page()
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.set_default_timeout(8500)
    page.goto(URL)
    js=page.evaluate
    def click(name,idx=None):
        root='#veil ' if js('!!modal') else ''
        opt=f'[data-i="{idx}"]' if idx!=None else ''
        page.locator(f'{root}[data-a="{name}"]{opt}').first.click()
    def check_width():
        assert js("""[...document.querySelectorAll('html,.sheet,.sheetBody,.rp-body,.rp-nav,.rp-pair')].every(
           x=>!x.clientWidth||x.scrollWidth<=x.clientWidth+1)""")
        assert not errors,errors
    def snap(name):
        if os.getenv('QA_DIR'):
            page.screenshot(path=str(Path(os.environ['QA_DIR'])/(name+'.png')))
    def steps():
        page.wait_for_selector("#rpStep")
        check_width()
    def active_row():
        return js("MatchBook.get(S.tracker.book.id)")
    def moves():
        return js("rank().actions.filter(x=>x.kind==='move').map(x=>x.name)")

    assert js("MatchBook.list()")==[]
    click("nav",3)
    click("pairAsk")
    click("pairInstall")
    click("nav",0)
    js("""()=>{mine().item='Choice Band';S.example=false;S.source='직접 입력';render()}""")
    assert len(moves())==4 and js("!mine().choiceMove")
    assert js("rank().actions[0].name==='Earthquake'")
    click("log",0)
    assert moves()==["Earthquake"]
    assert "지진 고정" in page.inner_text(".rp-rules")
    row=active_row()
    assert row["count"]==2 and row["steps"][1]["prior"]["actions"][0]["name"]=="Earthquake"
    js("""()=>{TrackPanel.process('한카리아스의 지진!',99,false);save();save()}""")
    assert active_row()["count"]==2
    page.reload()
    assert moves()==["Earthquake"]
    click("track")
    click("pickUsedMove")
    assert page.locator('#veil button:disabled').count()==3
    click("back")
    js("()=>{S.field.isMagicRoom=true;render()}")
    assert len(moves())==4
    js("()=>{delete S.field.isMagicRoom;render()}")
    assert moves()==["Earthquake"]
    click("state","own")
    page.select_option("#itemState","removed")
    click("saveState")
    assert len(moves())==4 and js("!mine().choiceMove")
    click("state","own")
    page.select_option("#itemState","")
    click("saveState")
    click("nextTurn")
    click("track")
    click("pickUsedMove")
    click("usedMove",1)
    assert moves()==["Dragon Claw"]
    click("trackUndo")
    assert len(moves())==4
    click("back")
    js("""()=>{TrackPanel.process("한카리아스의 드래곤클로!",99,false);
        TrackPanel.process("상대 루카리오의 인파이트!",99,false);
        TrackPanel.process("비가 내리기 시작했다!",99,false)}""")
    assert moves()==["Dragon Claw"] and js("S.field.weather==='Rain'")
    click("log", js("rank().actions.findIndex(x=>x.kind==='switch')"))
    assert js("S.active!==0 && !S.team[0].choiceMove")
    row=active_row()
    assert row["steps"][-1]["events"][-1]["action"]=="ownSwitch"
    assert row["steps"][-1]["field"] and row["steps"][-1]["prior"]
    print("Choice use, duplicate observations, model, suppression, loss, undo and switching passed")
    js("""()=>{TrackPanel.process('승부에서 이겼다!',99,false)}""")
    row=active_row()
    assert row["fixed"] and row["result"]=="win" and row["via"]=="종료 문구"
    assert js("!document.querySelector('.hero')")
    click("bookCurrent")
    steps()
    assert page.locator('#rpStep').input_value()==str(row["count"]-1)
    click("bookPrev")
    assert "행동 직전 추천" in page.inner_text("#veil") and "확인한 행동" in page.inner_text("#veil")
    assert "비" in page.inner_text(".rp-body")
    click("bookNext")
    page.select_option("#rpStep","1")
    assert "지진" in page.inner_text(".rp-play") and "구애머리띠" in page.inner_text(".rp-pair")
    check_width()
    snap("replay-action")
    click("bookEdit")
    page.select_option("#rpResult","draw")
    memo="2턴에 교체 검토 <img src=x> & 메모"
    page.fill("#rpMemo",memo)
    click("bookEdited")
    steps()
    assert page.inner_text(".rp-note")==memo and not page.locator('.rp-note img').count()
    with page.expect_download() as info:
        click("bookExport")
    text=info.value.path().read_text()
    for token in ("무승부",memo,"지진 사용","직전 추천","인파이트","비"):
        assert token in text,token
    page.reload()
    assert active_row()["result"]=="draw"
    click("bookCurrent")
    steps()
    click("bookResume")
    page.wait_for_selector("#veil",state="hidden")
    assert not active_row()["ended"]
    print("OCR end, historical advice, corrections, export, resume and reload passed")
    js("""async()=>{for(let i=0;i<48;i++){BattleState.advance(S,S.tracker.turn+1,'직접');save()}
         await MatchBook.list();render()}""")
    assert js("S.tracker.log.length<=40 && S.tracker.turn===50")
    assert len({s["turn"] for s in active_row()["steps"]})==50
    click("finish")
    page.select_option("#rpResult","loss")
    page.fill("#rpMemo","50턴 장기전")
    click("bookFinish")
    page.wait_for_selector("#veil",state="hidden")
    archived=active_row()
    assert archived["note"]=="50턴 장기전" and archived["result"]=="loss"
    click("reset")
    click("resetYes")
    js("""()=>{recall('Lucario',90);S.source='직접 입력';save();render()}""")
    click("reset")
    click("resetYes")
    rows=js("MatchBook.list()")
    assert [r["result"] for r in rows]==["unknown","loss"]
    assert js("!S.tracker.book")
    click("bookList")
    page.wait_for_selector("#rpFilter")
    check_width()
    snap("replay-list")
    page.select_option("#rpFilter","loss")
    page.wait_for_selector(".rp-entry:only-of-type")
    assert "50턴 장기전" in page.inner_text("#veil")
    click("bookDetail")
    steps()
    assert page.locator("#rpStep option").count()==archived["count"]
    click("bookRemove")
    click("back")
    steps()
    click("bookRemove")
    click("bookDeleted")
    page.wait_for_selector("#rpFilter")
    click("back")
    assert js("MatchBook.list().then(xs=>xs.length)") == 1
    assert js("(id)=>MatchBook.get(id)",archived["id"]) is None
    print("50 turns, manual end, incomplete match preservation, filter, cancellation and deletion passed")
    js("""async()=>{S.source='직접 입력';recall('Lucario',80);await save();actions.spApply(LEAGUE.teams[0].id);go(0)}""")
    assert js("S.spParties.base.tracker.book.id")
    click("bookList")
    click("bookDetail",js("S.spParties.base.tracker.book.id"))
    steps()
    click("bookEdit")
    page.select_option("#rpResult","win")
    click("bookEdited")
    steps()
    assert js("S.spParties.base.tracker.book.fixed")
    click("bookRemove")
    click("bookDeleted")
    page.wait_for_selector("#rpFilter")
    click("back")
    js("""async()=>{actions.spApply('base');go(0);S.foe.hpPercent=61;await save()}""")
    page.reload()
    assert js("!S.tracker.book && MatchBook.list().then(xs=>xs.length===1)")
    assert js("S.tracker.archivedDeleted")
    check_width()
    print("Editing and deleting another party's saved match cannot recreate it")
    browser.close()
