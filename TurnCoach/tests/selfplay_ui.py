"""Exercise the shipping self-play policy and party bank in Chromium."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = (ROOT/'web/index.html').as_uri()
MODEL = ROOT/'selfplay/results/TurnCoach-MD-SelfPlay-v1.json'
policy = json.loads(MODEL.read_text(encoding='utf-8'))

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=['--disable-gpu'])
    for width,height in [(390,844),(320,640),(1000,625)]:
        context=browser.new_context(viewport={'width':width,'height':height},is_mobile=True,has_touch=True)
        page=context.new_page()
        page.set_default_timeout(5000)
        failures=[]
        page.on('pageerror',lambda error: failures.append(str(error)))
        page.goto(URL)
        get=page.evaluate

        def click(action, idx=None):
            sel=f'[data-a="{action}"]'+(f'[data-i="{idx}"]' if idx is not None else '')
            page.locator(sel).first.click()

        def screenshot(name):
            if width==390 and os.environ.get('QA_DIR'):
                page.screenshot(path=str(Path(os.environ['QA_DIR'])/(name+'.png')))

        assert get('SP_DATA.model')==policy
        assert get('SP_DATA.teams.length===12 && !PolicyPanel.marker()')
        get("()=>{S.team[0].hpPercent=49;S.foe.hpPercent=52;S.field={weather:'Rain'};save();render()}")
        initial=get('[S.team,S.active,S.foe,S.field,S.example]')
        ids=get("SP_DATA.teams.map(t=>t.id)")
        click('nav',1)
        click('spList')
        assert page.locator('.sp-choice').count()==12
        screenshot('ranking')
        assert get("document.querySelector('.sheetBody').scrollWidth<=document.querySelector('.sheetBody').clientWidth+1")
        click('spPreview',ids[0])
        screenshot('squad')
        assert get("document.querySelector('.sheetBody').scrollWidth<=document.querySelector('.sheetBody').clientWidth+1")
        get("()=>{window.store=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw Error('quota')}}")
        click('spApply',ids[0])
        assert get('[S.team,S.active,S.foe,S.field,S.example]')==initial
        get('()=>{Storage.prototype.setItem=window.store}')
        click('spApply',ids[0])
        assert get("S.team.length===6 && team().length===3 && !PolicyPanel.marker()")
        assert get("S.active===Number(SP_DATA.teams[0].pick[0])-1")
        get('()=>{S.team[0].hpPercent=41;save()}')
        if width==390:
            for id_ in ids[1:]:
                click('spList')
                click('spPreview',id_)
                click('spApply',id_)
                assert get("S.spSlot===SP_DATA.teams.find(x=>x.id===S.spSlot).id && S.team.length===6 && team().length===3")
                assert get('S.team.every(p=>BattleEngine.validatePokemon(p).valid)')
        page.reload()
        click('nav',1)
        click('spApply','base')
        assert get('[S.team,S.active,S.foe,S.field,S.example]')==initial
        click('spList')
        click('spPreview',ids[0])
        click('spApply',ids[0])
        assert get('S.team[0].hpPercent')==41
        click('spApply','base')
        click('nav',3)
        click('policyBuiltIn')
        assert get("el('policyStrength').value==='100' && !el('policyPersonal').checked")
        screenshot('selfplay')
        click('policyApply')
        assert get("PolicyPanel.marker()==='외부 100%' && rank().actions.every(a=>Number.isFinite(a.q))")
        page.reload()
        assert get("result.actions.length>0&&Number.isFinite(result.actions[0].q)")
        click('nav',3)
        page.locator('#policyFile').set_input_files(MODEL)
        page.wait_for_selector('#compareArea')
        assert get("el('policyStrength').value==='100' && !el('policyPersonal').checked")
        click('back')
        click('policyToggle')
        assert get("!PolicyPanel.marker()")
        assert not failures,failures
        print('Self-play model, import, slots, party/foe preservation, storage failure OK',width,height)
        context.close()
    browser.close()
