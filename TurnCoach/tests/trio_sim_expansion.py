"""Exercise expansion end-to-end in a signed APK. Only the random seed is fixed."""
import os
from collections import Counter
from time import monotonic

from playwright.sync_api import sync_playwright
from upgrade_ui import ROOT, session

APK = os.getenv('QA_APK', ROOT / 'dist/TurnCoach-1.14.10.apk')


def run(browser):
    ctx, page, js, click, _, errors = session(browser, APK)
    try:
        count = 60 if os.getenv('QA_TRIO_FULL') == '1' else 12
        js(f"window.testAllSix = {str(count == 60).lower()}")
        js("""()=>{
          const NativeWorker = Worker;
          window.simEvents = [];
          window.simCalls = 0;
          window.Worker = class extends NativeWorker {
            constructor(url) {
              super(url);
              if (url==='trio-sim-worker.js') {
                simCalls++;
                this.addEventListener('message', ({data})=>simEvents.push(data));
              }
            }
            postMessage(data) {
              if (data.picks) data.seed = 20261227;
              super.postMessage(data);
            }
          };
          S.team = ['Pidgeot', 'Pikachu', 'Raichu', 'Jolteon', 'Emolga', 'Heliolisk']
            .slice(0,testAllSix ? 6 : 4).map((species,i)=>({
            species, ability:sp(species).abilities[0], moves:['Quick Attack'],
            item:'', nature:'Serious', points:{}, hpPercent:100, selected:i<3,
          }));
          S.active = 0;
          window.snapshot = JSON.stringify([S,localStorage]);
          TrioPanel.open(LEAGUE.teams[1].sets.map(p=>p.species), false, closeSheet);
        }""")
        page.wait_for_selector('#tsTitle')
        assert js("simCalls===0 && el('tsRounds').value==='10'")
        start = monotonic()
        click('trioSim')
        page.wait_for_selector("#tsRounds:enabled", timeout=180000 if count == 12 else 600000)
        elapsed = monotonic() - start
        assert js("simCalls===1 && el('tsTitle').innerText.includes('완료')"), page.inner_text('.ts-box')
        events = js('simEvents')
        assert len(events) == count * 10 + 2 and events[30]['type'] == 'expand' and events[-1]['type'] == 'done'
        games = events[:30] + events[31:-1]
        assert all(g['type'] == 'game' and g['outcome'] in 'WLD' for g in games)
        assert [g['index'] for g in games] == list(range(3))*10 + list(range(3,count))*10
        wins = Counter(g['index'] for g in games if g['outcome'] == 'W')
        assert all(wins[i] <= 5 for i in range(3))
        assert js(f"el('tsBar').max==={count*10} && el('tsBar').value==={count*10} && !el('tsList').hidden")
        click('trioList')
        rows = page.locator('.ts-row')
        assert rows.count() == count
        for rank, idx in enumerate(sorted(range(count), key=lambda i: (-wins[i], i))):
            row = rows.nth(rank)
            assert row.get_attribute('data-i') == str(idx)
            assert row.locator('strong').inner_text() == f'{wins[idx]*10}%'
            assert row.locator('small').last.inner_text() == '10전'
        assert js('snapshot===JSON.stringify([S,localStorage])')
        assert not errors, errors
        print(f'APK expansion OK: {[wins[i] for i in range(3)]} wins per 10 initial games, '
              f'{count} lineups, {len(games)} games, {elapsed:.2f}s, '
              f'caps={sum(bool(g["cap"]) for g in games)}, '
              f'fallback games={sum(bool(g["fallback"]) for g in games)}')
    finally:
        ctx.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=['--disable-gpu'])
        try:
            run(browser)
        finally:
            browser.close()
