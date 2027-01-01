"""An existing unselected photo roster must work in both WebViews, without
guessing the reserves. QA_Z_FRAME optionally tests a private command screen.
The stored test team is synthetic. No image is written by this test.
"""
import base64
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
from upgrade_ui import ROOT, URL, session


def run(browser):
    apk = os.getenv('QA_APK', ROOT / 'dist/TurnCoach-1.14.10.apk')
    ctx, page, js, click, _, errors = session(browser, apk)
    ctx.add_init_script("window.Turn={expand:()=>{},pause:()=>{},ready:()=>{},keyboard:()=>{}}")
    js("""()=>{
      const team=LEAGUE.teams[0].sets.map(p=>({...copy(p),hpPercent:100,selected:false}));
      team[4]={species:'Rillaboom',item:'Choice Band',ability:'Grassy Surge',hpPercent:100,
        selected:false,nature:'Adamant',points:{hp:31,atk:32,spe:3},
        moves:['Grassy Glide','Wood Hammer','U-turn','Knock Off']};
      SquadPanel.importPhotos(team);
    }""")
    assert js("S.active===-1 && !team().length")
    unselected = js('localStorage.getItem(key)')
    page.goto(URL+'?live')
    page.set_viewport_size({'width':258,'height':187})
    assert js("!team().length && !S.foe.species")
    assert page.locator('[data-a=lineup]').is_visible()
    assert js('document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight')
    click('lineup')
    page.set_viewport_size({'width':348,'height':305})
    click('slot', 2)
    click('back')
    assert js('localStorage.getItem(key)') == unselected

    def feed_roster():
        js("""()=>{
          window.feedPlate=(index,count=2,opts={})=>{
            const orig=Vision.scan;
            const mon=(name,hp)=>({name,hp,hpConfidence:1,confidence:1,candidates:[name]});
            try {
              Vision.scan=()=>({own:mon(S.team[index].species,opts.hp??80),foe:mon('Lucario',72),multiple:!!opts.multiple});
              lastFrame={};
              for(let i=0;i<count;i++) analyze();
            } finally {Vision.scan=orig}
            render();
          }
        }""")

    feed_roster()
    js("()=>{feedPlate(4,2,{multiple:true});feedPlate(4,2,{hp:0});feedPlate(4,1)}")
    assert js("!team().length && S.active===-1")
    js('()=>feedPlate(4,1)')
    assert js('S.active===4 && team().length===1 && !waiting')
    assert js("rank().actions.some(a=>a.kind==='move') && !rank().actions.some(a=>a.kind==='switch')")
    js('()=>feedPlate(1)')
    assert js("S.active===1 && team().length===2 && rank().actions.filter(a=>a.kind==='switch').every(a=>a.index===4)")
    js('()=>feedPlate(3)')
    assert js("S.active===3 && team().length===3")
    js("()=>feedPlate(2)")
    assert js("S.active===3 && !S.team[2].selected && team().length===3")
    assert not errors, errors
    print('No single/multiple/zero-HP sighting committed, only confirmed roster members enter the matchup OK')

    if os.getenv('QA_Z_FRAME'):
        data = base64.b64encode(Path(os.environ['QA_Z_FRAME']).read_bytes()).decode()
        js('s=>localStorage.setItem(key,s)', unselected)
        page.reload()
        page.set_viewport_size({'width':258,'height':187})
        js("""async data=>{
          const img=new Image();img.src='data:image/webp;base64,'+data;await img.decode();
          const c=document.createElement('canvas');c.width=1440;c.height=900;
          c.getContext('2d').drawImage(img,0,0,c.width,c.height);
          window.jpeg=c.toDataURL('image/jpeg',.95).split(',')[1];
          await liveFrame(jpeg);
        }""", data)
        assert js("S.active===-1 && !team().length")
        js("()=>liveFrame(jpeg)")
        assert js("""mine()?.species==='Rillaboom' && team().length===1 && S.foe.species==='Garchomp-Mega-Z'
          && !waiting && rank().actions.length && rank().actions.every(a=>a.kind==='move')""")
        assert js("Math.abs(S.foe.hpPercent-67)<=1 && Math.abs(mine().hpPercent-20)<=1")
        assert js('document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight')
        old = js('[mine().hpPercent,S.foe.species,S.foe.hpPercent,S.tracker.turn]')
        click('lineup')
        page.set_viewport_size({'width':348,'height':305})
        click('slot', 0)
        click('slot', 1)
        click('lineupSave')
        assert js("S.active===4 && team().length===3 && rank().actions.some(a=>a.kind==='switch')")
        assert old == js('[mine().hpPercent,S.foe.species,S.foe.hpPercent,S.tracker.turn]')
        js('s=>localStorage.setItem(key,s)', unselected)
        page.goto(URL)
        page.locator('#image').set_input_files(os.environ['QA_Z_FRAME'])
        page.locator('[data-a=apply]').wait_for()
        click('apply')
        assert js("""mine()?.species==='Rillaboom' && S.foe.species==='Garchomp-Mega-Z' && team().length===1
           && rank().actions.length && rank().actions.every(a=>a.kind==='move')""")
        print('Existing 0/3 party, real command photo and live JPEG, retained HP and switch choices OK')
    assert not errors, errors
    ctx.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=['--disable-gpu'])
        try:
            run(b)
        finally:
            b.close()
