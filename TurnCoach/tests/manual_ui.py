"""Manual damage sheet on the signed APK. Only synthetic battle states are used."""
import os
from playwright.sync_api import sync_playwright
from upgrade_ui import ROOT, URL, session


def run(browser):
    apk = os.environ.get('QA_APK', ROOT / 'dist/TurnCoach-1.14.10.apk')
    ctx, page, js, click, _, errors = session(browser, apk)
    page.set_default_timeout(5000)

    def snapshot():
        return js("JSON.stringify([S,localStorage])")

    def open_calc():
        click('manualCalc')
        assert js("modal==='manual'")
        assert not errors, errors

    def pick(name):
        page.fill('#search', name)
        idx = js("n=>chooser.names.indexOf(n)", name)
        assert idx >= 0, name
        click('pick', idx)

    def row(name):
        return page.locator(f'#mcRows [data-move="{name}"]').inner_text()

    def check_size():
        assert js("""()=>[document.documentElement,...document.querySelectorAll(
            '.sheet,.sheetBody,.mc,.mc-stat,.mc-result')].every(x=>x.scrollWidth<=x.clientWidth+1)""")

    def stage(stat, n):
        page.select_option(f'[data-mc-boost="{stat}"]', str(n))

    start = snapshot()
    open_calc()
    assert '기절' in row('Earthquake')
    click('mcEdit', 1)
    assert '추정' in page.locator('#veil').inner_text()
    click('mcSpecies')
    pick('Garchomp-Mega-Z')
    assert page.input_value('#mcNature') == 'Timid'
    assert page.input_value('[data-mc-point="spa"]') == '32'
    assert page.input_value('[data-mc-point="spe"]') == '32'
    assert page.input_value('[data-mc-point="hp"]') == '2'
    assert page.input_value('#mcAbility') == 'Levitate'
    click('mcApply')
    click('mcDir', 1)
    assert len(page.locator('.mc-result').all()) == 4
    assert all('특수' in t for t in page.locator('.mc-kinds').all_inner_texts())
    assert '용성군' in row('Draco Meteor')
    click('mcMove', 0)
    pick('Dragon Pulse')
    assert '용의파동' in row('Dragon Pulse')
    click('back')
    assert start == snapshot()
    print('Imported example, explicit Mega Garchomp Z form, special moves and isolated replacement OK')

    js("""()=>{
      const base={species:'Garchomp',nature:'Serious',item:'none',ability:'Rough Skin',points:{},
        hpPercent:100,moves:['Earthquake','Swords Dance','Dragon Claw'],selected:true,boosts:{}};
      S.team=[copy(base)];S.active=0;S.example=false;S.foe=copy(base);S.source='직접 입력';
      S.field={};save();render()
    }""")
    start = snapshot()
    open_calc()
    assert '75~88 HP' in row('Earthquake') and '40.9~48%' in row('Earthquake')
    assert '변화기' in row('Swords Dance')
    for i in [0, 1]:
        click('mcEdit', i)
        check_size()
        stage('atk' if i == 0 else 'def', 2)
        click('mcApply')
        assert ('147~174 HP' if i == 0 else '75~88 HP') in row('Earthquake')
    click('mcField')
    page.check('#mc1isReflect')
    click('mcFieldApply')
    assert '37~44 HP' in row('Earthquake')
    click('mcDir', 1)
    assert '75~88 HP' in row('Earthquake')
    click('mcField')
    page.check('#mc0isAuroraVeil')
    page.check('#mc1isTailwind')
    page.check('#mcisTrickRoom')
    click('mcFieldApply')
    assert '37~44 HP' in row('Earthquake')
    assert '내 선공' in page.locator('.mc-speed').inner_text()
    click('mcField')
    page.check('#mccritical')
    click('mcFieldApply')
    assert '급소' in row('Earthquake') and '37~44 HP' not in row('Earthquake')
    click('manualCalc')
    assert '75~88 HP' in row('Earthquake')
    click('mcEdit', 1)
    page.select_option('#mcUnit', 'currentHP')
    assert page.input_value('#mcHP') == '183'
    page.fill('#mcHP', '184')
    assert page.is_disabled('[data-a=mcApply]')
    page.fill('#mcHP', '1')
    for stat in ['atk','def','spe']:
        page.fill(f'[data-mc-point="{stat}"]', '32')
    assert page.is_disabled('[data-a=mcApply]') and '66' in page.inner_text('#mcError')
    click('mcZero')
    page.fill('[data-mc-point="atk"]', '-1')
    assert page.is_disabled('[data-a=mcApply]')
    page.fill('[data-mc-point="atk"]', '0')
    click('mcApply')
    assert '1타 기절 100%' in row('Earthquake')
    assert '명중 후 HP 0 / 183' in row('Earthquake')
    click('mcEdit', 1)
    page.select_option('#mcUnit', 'hpPercent')
    page.fill('#mcHP', '100')
    click('mcApply')
    assert '1타 기절 0%' in row('Earthquake')
    click('back')
    assert start == snapshot()
    print('Reference integer damage, stages, screens on both sides, critical, speed, HP and bounds OK')

    js("""()=>{S.team=[];S.active=-1;S.foe=blank();S.field={};S.preview=[];render()}""")
    start = snapshot()
    open_calc()
    for i, species in enumerate(['Rillaboom','Rotom-Heat']):
        click('mcEdit', i)
        click('mcSpecies')
        pick(species)
        click('mcZero')
        for stat, value in (dict(hp=28, atk=32, spe=6) if not i else dict(hp=32, def_=32)).items():
            page.fill(f'[data-mc-point="{stat.rstrip("_")}"]', str(value))
        page.select_option('#mcNature', 'Adamant' if not i else 'Bold')
        click('mcItem')
        pick('Choice Band' if not i else 'Leftovers')
        if i:
            page.fill('#mcHP', '70')
        click('mcApply')
    click('mcField')
    page.select_option('#mcTerrain', 'Grassy')
    click('mcFieldApply')
    assert '73~87 HP' in row('Wood Hammer') and '46.4~55.4%' in row('Wood Hammer')
    assert '22~36 / 157' in row('Wood Hammer')
    assert '피해 0' in row('High Horsepower')
    click('mcEdit', 1)
    page.check('#mcMute')
    click('mcApply')
    assert '피해 0' not in row('High Horsepower')
    click('mcEdit', 1)
    click('mcSpecies')
    pick('Pikachu')
    click('mcZero')
    click('mcItem')
    pick('Focus Sash')
    click('mcApply')
    assert '첫 타 생존' in row('Wood Hammer') and '1타 기절 0%' in row('Wood Hammer')
    click('mcEdit', 0)
    click('mcSpecies')
    pick('Maushold')
    click('mcApply')
    click('mcEdit', 1)
    page.fill('#mcHP', '1')
    click('mcApply')
    assert '1타 기절 99%' in row('Population Bomb')  # suggested Wide Lens
    click('mcEdit', 0)
    click('mcItem')
    click('pick', -1)
    click('mcApply')
    assert '1타 기절 90%' in row('Population Bomb')
    page.locator('[data-move="Population Bomb"] select').select_option('10회')
    assert '1타 기절 90%' in row('Population Bomb')
    click('back')
    assert start == snapshot()
    print('No roster, explicit spreads, terrain, immunity, suppression, Focus Sash, per-hit accuracy OK')

    ctx.add_init_script("""window.Turn={ready:()=>{}, keyboard:()=>{}, expand:()=>{},
        pause:x=>window.manualPaused=x};""")
    page.goto(URL+'?live')
    page.set_viewport_size({'width':348,'height':305})
    click('unfold')
    before = snapshot()
    open_calc()
    assert js('window.manualPaused')
    for width, height in [(348,305),(292,292),(745,460)]:
        page.set_viewport_size({'width':width,'height':height})
        check_size()
        click('mcEdit', 0)
        check_size()
        page.locator('#mcNature').dispatch_event('pointerdown')
        assert page.locator('.dropdown').count() == 1
        page.locator('.dropdown [data-a=drop]').first.click()
        assert page.input_value('#mcNature') == 'Adamant'
        click('back')
        click('mcField')
        check_size()
        click('back')
    click('back')
    assert not js('window.manualPaused') and before == snapshot()
    assert not errors, errors
    print('Overlay pause/resume, native menu workaround, layout and persistence OK')
    ctx.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=os.environ.get('CHROME'), args=['--disable-gpu'])
        try:
            run(b)
        finally:
            b.close()
