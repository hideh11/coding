"""Exercise a photo party from two synthetic PNGs through a persisted matchup.

Image decoding, layout, OCR, review, storage, lineup ranking and analysis all
use the app. QA_APK selects a package. Without it,
prefer the current APK when present and otherwise use the local web sources.
Set QA_PREVIOUS_PHOTO to the 1.14.4 APK to first save in the older version.
"""
import base64
import os
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

from device_ui import ROOT, TYPES, URL
from trio_ui import OPPONENT
from upgrade_ui import bundle


def run(browser):
    default = ROOT / 'dist/TurnCoach-1.14.10.apk'
    target = os.getenv('QA_APK')
    current = bundle(Path(target)) if target else bundle(default) if default.exists() else None
    prior = os.getenv('QA_PREVIOUS_PHOTO')
    assets = bundle(prior) if prior else current
    errors = []

    def serve(route):
        u = urlsplit(route.request.url)
        name = u.path[1:]
        if u.scheme != 'https' or u.netloc != 'turncoach.invalid' or '/' in name or '..' in name:
            errors.append('Unexpected external request')
            return route.abort()
        body = assets[name] if assets is not None else (ROOT / 'web' / name).read_bytes()
        route.fulfill(body=body, content_type=TYPES[name.rsplit('.', 1)[1]])

    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    ctx.route('**/*', serve)
    page = ctx.new_page()
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.set_default_timeout(15000)
    js = page.evaluate

    def button(action, index=None):
        root = '#veil' if js('!!modal') else '#app'
        ix = '' if index is None else f'[data-i="{index}"]'
        return page.locator(f'{root} [data-a="{action}"]{ix}').first

    def click(action, index=None):
        button(action, index).click()

    page.goto(URL)
    click('nav', 1)
    click('sheetOpen')
    # Use the dictionary masks from sheet_text.cjs and the number/arrow layout
    # from sheet_stats.py. Both PNGs pass through the ordinary upload handler.
    pngs = js("""()=>{
        const fields=['hp','atk','def','spa','spd','spe'];
        const sets=LEAGUE.teams[0].sets;
        return [true,false].map(stats=>{
            const canvas=document.createElement('canvas');
            canvas.width=1536;canvas.height=960;
            const c=canvas.getContext('2d');
            c.fillStyle='#f5dc32';c.fillRect((stats?910:625)-105,227,210,32);
            c.font='21px sans-serif';c.textAlign='center';

            function label(kind,name,x,y) {
                const [count,packed]=SHEET_GLYPHS[ko(kind,name).split(' (')[0]];
                const title=kind==='species';
                const w=Math.round(count*(title?25.6:19)),h=title?24:18;
                const patch=c.createImageData(w,h),bytes=atob(packed);
                for(let row=0;row<h;row++) for(let col=0;col<w;col++){
                    const k=Math.floor(14*row/h)*60+Math.floor(60*col/w);
                    const byte=bytes.charCodeAt(k>>1), v=k%2 ? byte&15 : byte>>4;
                    patch.data.set([124+8*v,104+8*v,183+4*v,255],4*(row*w+col));
                }
                c.putImageData(patch,x,y);
            }

            function digits(value,x,y,right) {
                c.fillStyle='#fff';
                [...String(value)].forEach((ch,i,a)=>{
                    c.fillText(ch,x+13*(right?i+1-a.length:i),y+8);
                });
            }

            sets.forEach((p,i)=>{
                const left=641*(i%2), top=174*Math.floor(i/2);
                c.fillStyle='#7c68b7';c.fillRect(left+150,top+278,595,161);
                label('species',p.species,left+216,top+291);
                if(!stats){
                    label('abilities',p.ability,left+224,top+331);
                    label('items',p.item,left+224,top+369);
                    p.moves.forEach((move,j)=>label('moves',move,left+550,top+296+36*j));
                    return;
                }
                const nature=db.natures.get(p.nature),raw=BattleEngine.effectiveStats(p).raw;
                fields.forEach((field,j)=>{
                    const x=left+(j>=3?646:365), y=top+338+(j%3)*36, pts=p.points[field]||0;
                    c.fillStyle='#4a497a';c.fillRect(x,y-2,39,5);
                    c.fillStyle='#e68218';c.fillRect(x,y-2,Math.round(pts*39/32),5);
                    digits(pts,x+47,y,false);
                    digits(raw[field],x-9,y,true);
                    if(field===nature.plus || field===nature.minus){
                        c.fillStyle=field===nature.plus?'#e38ba3':'#6ebbed';
                        c.fillRect(left+(j===5?569:j>2?589:269)-5,y-5,11,11);
                    }
                });
            });
            return canvas.toDataURL().split(',')[1];
        });
    }""")
    with page.expect_file_chooser() as chooser:
        click('sheetPick')
    chooser.value.set_files([{'name': f'card{i}.png', 'mimeType': 'image/png',
                              'buffer': base64.b64decode(data)} for i, data in enumerate(pngs)])
    page.locator('.sheet-set, .sheet-error').first.wait_for()
    assert page.locator('.sheet-set').count() == 6, page.locator('.sheet-error').all_inner_texts()
    # Samurott and its regional form share a name. A review prompt is valid.
    warnings = page.locator('.sheet-error').all_inner_texts()
    assert all(note == '같은 이름의 폼 확인' for note in warnings), warnings
    click('sheetSave')
    if warnings:
        assert js("modal==='sheetAsk'")
        click('sheetConfirm')
    assert js("!modal && page===1 && S.spSlot==='photos' && S.team.length===6 && !team().length")
    assert js("""S.team.every((p,i)=>{
        const ref=LEAGUE.teams[0].sets[i];
        return ['species','ability','item','nature'].every(k=>p[k]===ref[k]) &&
            JSON.stringify(p.moves)===JSON.stringify(ref.moves) &&
            Object.keys(stats).every(k=>p.points[k]===(ref.points[k]||0));
    })""")
    if prior:
        old_team = js('S.team')
        assets = current
        page.reload()
        assert js("S.spSlot==='photos' && S.active===-1 && !team().length")
        assert js('S.team') == old_team
        print('Saved photo roster carried forward without reimport OK')
    else:
        assert button('photoOpponent').is_visible() and button('lineup').is_visible()
        click('home')
    click('photoOpponent')
    click('fcPaste')
    page.fill('#pasteRoster', ', '.join(OPPONENT))
    click('fcUseText')
    click('fcSave')
    assert js('!modal && page===0 && !team().length')
    assert js('S.preview') == OPPONENT
    print('Full PNG import and OCR: six sets, 24 moves, 36 stat points and six saved opponents OK')

    before = js('JSON.stringify(S)')
    assert button('savedTrio').is_visible(), 'no path to analyze the saved matchup'
    click('savedTrio')
    page.locator('.trio-result').wait_for()
    assert page.locator('[data-a=trioSelect]').count() == 3
    assert len(js('Trio.rank(S.team,S.preview)')) == 60
    for i in (0, 1, 2):
        click('trioSelect', i)
        assert button('trioSelect', i).get_attribute('aria-pressed') == 'true'
        assert page.locator('.trio-member').count() == 3
        assert page.locator('.trio-result li strong').all_text_contents() == js('S.preview.map(pn)')
    click('back')
    if js("modal==='forecast'"):
        click('back')
    assert js('!modal && !team().length') and js('JSON.stringify(S)') == before
    print('Direct recommendation, three alternatives and cancellation OK')

    click('state', 'foe')
    page.fill('#search', 'Lucario')
    click('pick', js('chooser.names.indexOf("Lucario")'))
    page.fill('#hp', '90')
    click('saveState')
    assert js("!modal && S.foe.species==='Lucario' && S.foe.hpPercent===90")
    click('state', 'own')
    assert js("modal==='lineup'"), 'registered team still cannot enter battle'
    picks = [4, 0, 3]
    for i in picks:
        click('slot', i)
    click('lineupSave')

    def check_battle():
        assert js("!modal && page===0 && S.spSlot==='photos' && team().length===3")
        assert js("S.active") == picks[0]
        assert js("S.team.map(p=>p.selected)") == [i in picks for i in range(6)]
        assert js("S.foe.species==='Lucario' && S.foe.hpPercent===90")
        assert js('S.preview') == OPPONENT
        assert js("rank().actions.some(a=>a.kind==='move')")
        assert sorted(js("rank().actions.filter(a=>a.kind==='switch').map(a=>a.index)")) == sorted(picks[1:])
        assert page.locator('.hero').is_visible()
        assert not errors, errors

    check_battle()
    page.reload()
    check_battle()
    print('Explicit lead, two reserves, retained opponent HP, recommendations and reload OK')
    ctx.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=['--disable-gpu'])
        try:
            run(browser)
        finally:
            browser.close()
