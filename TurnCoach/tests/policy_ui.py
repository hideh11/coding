"""Run end-to-end model, storage, local file and bridge checks on Chromium."""
import base64
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
RL=ROOT/'rl'
URL=(ROOT/'web/index.html').as_uri()
MODEL=RL/'TurnCoach-demo-v1.json'
KEY="turncoach.external.1"

def run(*args):
    subprocess.run([sys.executable,str(RL/'train.py'),*args], check=True)

with tempfile.TemporaryDirectory() as work,sync_playwright() as pw:
    tmp=Path(work)
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME'),args=['--disable-gpu'])
    ctx=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
    page=ctx.new_page()
    page.set_default_timeout(4000)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('console',lambda c: errors.append(c.text) if c.type=='error' else None)
    get=page.evaluate

    def click(name,index=None):
        selector=f'[data-a="{name}"]'+(f'[data-i="{index}"]' if index is not None else '')
        page.locator(selector).first.click()
    def upload(raw):
        page.locator('#policyFile').set_input_files({'name':'trainer-output.json','mimeType':'application/json','buffer':raw})
        page.wait_for_selector('#veil:not([hidden])')
    def state():
        return get('(k)=>JSON.parse(localStorage.getItem(k))',KEY)

    page.goto(URL)
    sample=json.loads((RL/'context-example.json').read_text(encoding='utf8'))
    sample['foe'].update(species='Primarina',hpPercent=100)
    sample['team'][0]['hpPercent']=60
    get('ctx=>{Object.assign(S,ctx);render()}',sample)
    assert get('rank().actions[0].name')=='Meowscarada'
    click('nav',3);click('policyDemo')
    assert '2 → 1' in page.locator('#compareArea').inner_text()
    click('policyApply')
    assert get('rank().actions[0].name')=='Primarina'
    click('policyDelete');click('policyClear')
    assert get('rank().actions[0].name')=='Meowscarada'
    get('localStorage.clear()');page.reload()
    print('Top switch changed on the sample matchup and reverted on removal')
    # A persisted 1.0.0 preference and old nine-feature evaluation are retained.
    get("""()=>{
      let a=copy(result.actions[0]);delete a.rlFeatures;
      S.history=[{match:'PRIVATE',date:'DATE',action:a,good:true}];
      S.model=Coach.learn(S.model,a,true);save();
    }""")
    page.reload()
    baseline=get('result.actions.map(a=>a.score)')
    assert get('S.model.count===1 && S.history.length===1 && PolicyPanel.feedback().length===0')
    click('log',0)
    original_vector=get('S.history[0].action.rlFeatures')
    # Two immediate taps for one use must not count as two training rows.
    assert get("S.history.length===2 && S.tracker.turn===1")
    click('log',0)
    assert get("S.history.length===2 && S.tracker.log.filter(e=>e.action==='own').length===1")
    click('state','foe')
    page.fill('#hp','20')
    click('saveState')
    click('good')
    # A repeated use of the same move is a new turn, even at the same HP.
    click('nextTurn')
    click('log',0)
    click('bad')
    click('nextTurn')
    click('log',0)
    assert get("S.history.length===4 && S.tracker.turn===3")
    click('nav',3)
    assert get('PolicyPanel.feedback().length')==2
    click('feedbackExport')
    with page.expect_download() as info:
        click('feedbackSave')
    data=tmp/'feedback.jsonl'
    info.value.save_as(data)
    raw=data.read_text(encoding='utf8')
    assert 'PRIVATE' not in raw and 'DATE' not in raw and 'Garchomp' not in raw and 'Lucario' not in raw
    x,y=[json.loads(s) for s in raw.splitlines()]
    assert x['x']==original_vector and x['reward']==1 and y['reward']==-1
    assert x['done'] and not x['next'] and y['x'][10]==0.2
    trained=tmp/'personal.json'
    subprocess.run([sys.executable,str(RL/'audit.py'),data], check=True)
    run(data,trained,'--name','기기 평가','--network','mlp-tanh','--hidden','16')
    run(trained,'--check')
    print('Prior data retained, one-step feedback records fit on PC')
    before=get('rank().actions.map(a=>a.score)')
    click('policyDemo')
    assert get("modal==='policy' && !!el('compareArea') && !PolicyPanel.marker()")
    assert get('DEMO_POLICY')==json.loads(MODEL.read_text())
    click('back')
    assert state() is None
    upload(MODEL.read_bytes())
    assert get("modal==='policy' && !!el('compareArea').querySelector('table')")
    click('policyApply')
    a=state()
    assert a['current']['strength']==50 and a['current']['policy']['training']['demo']
    assert get('rank().actions.some(a=>a.rlDelta!==0)')
    for payload in [b'\xff\xe0',b'{}',raw.encode(),b' '*262145,b'{"name":"x","name":"y"}',MODEL.read_bytes().replace(b'M-D',b'M-C')]:
        upload(payload)
        assert get("modal==='policyError'") and state()==a
        click('back')
    upload(trained.read_bytes());click('back')
    assert state()==a
    upload(trained.read_bytes())
    page.uncheck('#policyPersonal')
    get("el('policyStrength').value='80';el('policyStrength').dispatchEvent(new Event('input'))")
    click('policyApply')
    b=state()
    assert b['previous']==a['current'] and not b['current']['personal'] and b['current']['strength']==80
    click('nav',0)
    assert get('result.actions.every(a=>a.q!==null && Math.abs(a.rlDelta)<=32)')
    assert get("document.querySelector('.qline').textContent.includes('80%')")
    click('nav',3)
    with page.expect_download() as info:
        click('policyExport')
    saved=tmp/'saved.json'
    info.value.save_as(saved)
    run(saved,'--check')
    assert json.loads(saved.read_bytes())==json.loads(trained.read_bytes())
    click('policyToggle')
    assert not state()['current']['enabled'] and get('rank().actions.map(a=>a.score)')==before
    click('policyTune');click('policyApply')
    assert not state()['current']['enabled'] and get('rank().actions.map(a=>a.score)')==before
    click('policyBack');click('policyRestore')
    assert state()['current']==a['current']
    page.reload()
    assert get("PolicyPanel.marker()==='예제 50%' && S.model.count===3")
    print('Linear and MLP file import, preview, rollback, disabled baseline, export and reload OK')
    # Updating storage must be atomic even when disk quota is exceeded.
    click('nav',3);old=state()
    get("""window.savedSet=Storage.prototype.setItem; Storage.prototype.setItem=function(){throw Error('quota')};true""")
    click('policyToggle')
    assert old==state() and get("PolicyPanel.marker()==='예제 50%'")
    get('Storage.prototype.setItem=window.savedSet;true')
    # Simulate the native Android callback, including a UTF-8 BOM.
    get("""window.TurnShim={};""")
    get('payload=>window.receiveTurnPolicy(payload)',base64.b64encode(b'\xef\xbb\xbf'+trained.read_bytes()).decode())
    assert get("modal==='policy'")
    click('policyApply')
    assert state()['current']['policy']==json.loads(trained.read_bytes())
    page.goto(URL+'?live')
    get("S.foe=blank('Lucario',76);waiting=false;render()")
    assert get('result.actions.length>0 && result.actions[0].q!==null')
    page.goto(URL)
    click('nav',3)
    click('wipe');click('wipeYes')
    assert get("!S.model && !S.history.length && PolicyPanel.marker()==='외부 50%'")
    click('policyDelete');click('policyClear')
    assert state() is None and get("!PolicyPanel.marker() && S.team.length===3")
    # Corrupt persisted data must not take down the calculator.
    get('(k)=>localStorage.setItem(k,"{")',KEY)
    page.reload()
    assert get('result.actions[0].q===null && !PolicyPanel.marker()')
    click('nav',3);click('policyDelete');click('policyClear')
    # Exercise native-only bridge dispatch in a fresh local page.
    page.add_init_script("window.Turn={choosePolicy:()=>window.chosen=1,saveTrainingFile:(kind,body)=>window.exported={kind,body}}")
    page.reload()
    click('nav',3);click('policyOpen')
    assert get('window.chosen')==1
    get('payload=>receiveTurnPolicy(payload)',base64.b64encode(trained.read_bytes()).decode())
    click('policyApply');click('policyExport')
    assert get('JSON.parse(window.exported.body)')==json.loads(trained.read_bytes())
    assert not errors,errors
    print('Storage failure, bridge callbacks, live mode, reset isolation and corrupt storage recovery OK')
    browser.close()
