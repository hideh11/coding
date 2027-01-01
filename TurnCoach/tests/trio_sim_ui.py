"""Run the real APK worker, then exercise controlled boundary cases in the overlay."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
from upgrade_ui import ROOT, URL, session

APK = os.getenv('QA_APK', ROOT / 'dist/TurnCoach-1.14.10.apk')


def run(browser):
    ctx, page, js, click, _, errors = session(browser, APK)
    def until(code,timeout):
        for _ in range(timeout//100):
            if js(code):
                return
            page.wait_for_timeout(100)
        raise AssertionError((page.inner_text('.ts-box'),errors))
    def snap(label):
        if os.getenv('QA_DIR'):
            page.screenshot(path=str(Path(os.environ['QA_DIR']) / ('trio-' + label + '.png')))
        assert not errors, errors
        assert js("""[...document.querySelectorAll('.sheetBody,.trio-result,.ts-box,.trio-actions,button.ts-row')]
                 .every(e=>!e.clientWidth||e.scrollWidth<=e.clientWidth+1)"""), label
        assert js("""()=>{const b=document.querySelector('[data-a=trioSim]').getBoundingClientRect();
                    return b.top>=0 && b.bottom<=innerHeight + 1}"""), label

    # A full run using the app's real simulation and hidden-set inference.
    js("""()=>{
      window.RealWorker=Worker; window.calls=0;
      window.Worker=class extends RealWorker {
        constructor(path) {super(path); if(path==='trio-sim-worker.js') calls++}
        postMessage(data) {if (data.picks) data.seed=20261227; super.postMessage(data)}
      };
      window.original=JSON.stringify([S,localStorage]);
      TrioPanel.open(LEAGUE.teams[1].sets.map(p=>p.species),false,closeSheet);
    }""")
    page.wait_for_selector('#tsTitle')
    assert js("calls===0 && document.getElementById('tsBar').hidden")
    snap('before')
    click('trioSim')
    assert js("calls===1 && el('tsRounds').disabled")
    until("el('tsBar').value>0 || el('tsTitle').innerText.includes('오류')",timeout=45000)
    assert js("el('tsBar').value>0"), page.inner_text('.ts-box')
    click('trioSelect', 1)
    snap('running')
    until("!el('tsRounds').disabled",timeout=120000)
    assert js("el('tsTitle').innerText.includes('완료') && el('tsBar').value===30"),page.inner_text('.ts-box')
    assert js("[...document.querySelectorAll('.trio-tabs span')].every(e=>e.textContent.includes('10전'))")
    assert js("original===JSON.stringify([S,localStorage])")
    snap('done')
    print('APK simulation', page.inner_text('.ts-box').splitlines(), flush=True)
    click('trioSim')
    until('el("tsBar").value>0',timeout=45000)
    click('trioSim')
    at_stop=page.inner_text('.ts-box')
    assert '중지됨' in at_stop
    page.wait_for_timeout(650)
    assert at_stop==page.inner_text('.ts-box') and not errors
    click('back')
    assert js("!modal && original===JSON.stringify([S,localStorage])")
    print('Real worker, no automatic trial, changing tabs, completion, stop and storage isolation OK',flush=True)

    # Only the battle outcomes are synthetic here. Keep the production
    # scheduler, table, selection/confirmation path and interleaving guards.
    ctx.add_init_script('window.Turn={ready:()=>{},expand:()=>{},pause:()=>{},keyboard:()=>{}}')
    page.set_viewport_size({'width':348, 'height':305})
    page.goto(URL + '?live')
    page.add_script_tag(url='trio-sim-plan.js')
    js("""()=>{
      S.team=copy(LEAGUE.teams[0].sets).map((p,i)=>({...p,selected:i<3,hpPercent:100}));
      S.active=0; save(); render(); window.initial=JSON.stringify([S,localStorage]);
      window.threads=[]; const W=Worker;
      window.Worker=class {
        constructor(path){if(path!=='trio-sim-worker.js') return new W(path); threads.push(this)}
        terminate(){this.closed=true}
        postMessage(payload){this.payload=payload}
        emit(data){this.onmessage({data})}
        finish(wins) {
          TrioSimPlan.run({count:this.payload.picks.length,rounds:this.payload.rounds,
            expand:()=>this.emit({type:'expand'}),
            play:(index,round)=>{
              const outcome=round < (wins[index]||0) ? 'W':'L';
              this.emit({type:'game',index,outcome}); return outcome;
            }
          });
          this.emit({type:'done'});
        }
      };
      window.choose=()=>TrioPanel.open(LEAGUE.teams[1].sets.map(p=>p.species),true,closeSheet,true);
      choose();
    }""")
    page.wait_for_selector('#tsTitle')
    snap('floating')
    assert js('threads.length===0')
    click('trioSim')
    assert page.locator('[data-a=trioSim]').inner_text()=='중지'
    assert js('threads[0].payload.picks.length===60 && threads[0].payload.rounds===10')
    assert js("el('tsBar').getBoundingClientRect().bottom<=document.querySelector('.trio-actions').getBoundingClientRect().top")
    js("threads[0].emit({type:'game',index:0,outcome:'W'})")
    click('trioSim')
    assert js("threads[0].closed && el('tsBar').value===1")
    assert page.locator('.trio-tabs span').first.inner_text() == '1승 · 1전'
    assert '100%' not in page.inner_text('#tsDetail') and '1승 0무 0패' in page.inner_text('#tsDetail')
    page.select_option('#tsRounds','30')
    click('trioSim')
    js("threads[0].emit({type:'done'})")
    assert js("threads[1].payload.rounds===30 && el('tsBar').value===0 && el('tsBar').max===90")
    js("threads[1].finish([0,15,16])")
    assert js("threads[1].closed && el('tsBar').value===90 && el('tsList').hidden")
    assert page.locator('.trio-tabs span').all_text_contents() == ['0% · 30전','50% · 30전','53.3% · 30전']
    assert '모의 승률' in page.inner_text('#tsDetail')
    page.select_option('#tsRounds','10')
    click('trioSim')
    js("threads[2].finish([5,5,5,0,0,0,9])")
    assert js("threads[2].closed && el('tsBar').value===600 && !el('tsList').hidden")
    snap('expanded')
    click('trioList')
    assert page.locator('.ts-row').count()==60
    assert page.locator('.ts-row').first.get_attribute('data-i')=='6'
    assert page.locator('.ts-row').first.locator('strong').inner_text()=='90%'
    # Re-running without changing the sample size must discard the previous order.
    click('trioSim')
    js("threads[3].finish([5,5,4,0,0,0,0,10])")
    click('trioList')
    assert page.locator('.ts-row').first.get_attribute('data-i')=='7'
    page.locator('.ts-row').first.click()
    assert js("el('tsRows').hidden && el('tsDetail').innerText.includes('10승') && initial===JSON.stringify([S,localStorage])")
    snap('other')
    click('trioApply')
    expected=js('threads[3].payload.picks[7]')
    click('back')
    assert js("el('tsDetail').innerText.includes('10승')")
    click('trioSim')
    click('trioApply')
    assert js("threads[4].closed")
    click('trioConfirm')
    assert js("S.active")==expected[0]
    assert js("S.team.flatMap((p,i)=>p.selected?[i]:[])")==sorted(expected)
    print('Threshold, all 60 choices, best alternative, changed count, late worker and explicit apply OK')
    for command in ['appBack()', 'closeSheet()', "window.dispatchEvent(new Event('pagehide'))",
                    'TrioPanel.pause()', 'TrioPanel.commands.iconReview()']:
        js('choose()')
        page.wait_for_selector('#tsTitle')
        click('trioSim')
        js(command)
        assert js("threads[threads.length-1].closed"), command
        js("closeSheet()")
    js("choose()")
    page.wait_for_selector('#tsTitle')
    click('trioSim')
    js("threads[threads.length-1].emit({type:'error',error:'도구 중복을 확인하세요.'})")
    assert '도구 중복' in page.inner_text('#tsIssue')
    assert js("!el('tsRounds').disabled")
    assert not errors, errors
    print('Stop on all exits, foreground changes and invalid roster OK')
    ctx.close()


if __name__=='__main__':
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.getenv('CHROME'), args=['--disable-gpu'])
        try:
            run(browser)
        finally:
            browser.close()
