"""Battle recognition across the shipped overlay, not just the feature matcher.

QA_Z_FRAME can supply a local command frame with Mega Garchomp Z and
Rillaboom. The fixture is optional. No captures are written.
"""
import base64
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
from upgrade_ui import ROOT, URL, session


def run(browser):
    ctx, page, js, click, _, errors = session(browser, os.getenv('QA_APK', ROOT / 'dist/TurnCoach-1.14.10.apk'))
    ctx.add_init_script('window.Turn={expand:()=>{},pause:()=>{},ready:()=>{},keyboard:()=>{}}')
    page.goto(URL + '?live')
    page.set_viewport_size({'width': 258, 'height': 187})
    js("""()=>{
      window.setup=()=>{
        S.team=exampleTeam();S.active=0;resetBattle();expanded=false;
        S.team[0]={species:'Rillaboom',item:'Choice Band',ability:'Grassy Surge',hpPercent:20,
          selected:true,nature:'Adamant',points:{hp:31,atk:32,spe:3},
          moves:['Grassy Glide','Wood Hammer','U-turn','Knock Off']};
        S.foe=blank('Garchomp',67); S.foe.boosts={def:1}; S.preview=['Garchomp','Gengar'];
        S.example=false;S.source='직접 입력';waiting=false;
        S.autoMessages=true; S.autoTurns=true; save();render();
      };
      window.z='Garchomp-Mega-Z';
      window.say=(txt,score=97)=>TrackPanel.process(txt,score,false);
      window.downSpA='상대 한카리아스의 특수공격이 크게 떨어졌다!';
      window.evolve='상대 한카리아스는 메가한카리아스2로 메가진화했다!';
      window.originalVision=Vision.scan;
      window.model=(name,source,hp=67)=>({name,hp,hpConfidence:1,confidence:1,formSource:source,candidates:[name]});
      window.scanTwice=(foe,own=model('Rillaboom','',20))=>{
        try {
          Vision.scan=()=>({foe:copy(foe),own:copy(own)});lastFrame={};
          analyze();analyze();render();
        } finally {Vision.scan=originalVision}
      };
      setup();
    }""")
    if os.getenv('QA_Z_FRAME'):
        raw = base64.b64encode(Path(os.environ['QA_Z_FRAME']).read_bytes()).decode()
        js("""async data=>{
          const image=new Image(); image.src='data:image/webp;base64,'+data; await image.decode();
          const c=document.createElement('canvas'); c.width=1440;c.height=900;
          c.getContext('2d').drawImage(image,0,0,1440,900);
          const bytes=c.toDataURL('image/jpeg',0.95).split(',')[1];
          await liveFrame(bytes);
          if (S.foe.species===z) throw Error('committed on first sight');
          for(let i=0;i<7;i++){
            await new Promise(resolve=>setTimeout(resolve,430));
            await liveFrame(bytes);
            if(S.tracker.hudTerrain) break;
          }
        }""", raw)
        for _ in range(40):
            if js("S.tracker.hudTerrain?.counter==='2/5'"):
                break
            page.wait_for_timeout(100)
        assert js("S.tracker.hudTerrain?.counter==='2/5'"), js("[S.foe,reading.foe,S.tracker.hudTerrain,notice]")
        result = js("""[S.foe.species,S.foe.hpPercent,mine().hpPercent, S.tracker.turn,
          S.field.terrain, rank().candidates, S.foe.boosts?.def, S.foe.ability, S.foe.item,waiting]""")
        assert abs(result[1]-67)<=1 and abs(result[2]-20)<=1, result
        print('JPEG HP percentages', result[1:3])
        assert result == ['Garchomp-Mega-Z', result[1], result[2], 1, 'Grassy',
                          ['Draco Meteor','Flamethrower','Earth Power','Power Gem'],
                          1,'Levitate','Garchompite Z',False], result
        assert js("!rank().threat.includes('지진') && !rank().threat.includes('역린')")
        assert js("!!document.querySelector('.smallNames [data-i=foe]').innerText.includes('Z')")
        assert js("document.documentElement.scrollWidth<=innerWidth && document.documentElement.scrollHeight<=innerHeight")
        print('Local image → JPEG → liveFrame → Mega Z, both HP values, field fraction, ranks and special candidates OK')

    js("""()=>{setup();say('상대 한카리아스의');say('특수공격이 크게 떨어졌다!');say(evolve);say(downSpA)}""")
    assert js("S.foe.species===z && S.foe.boosts.spa===-2 && S.foe.boosts.def===1")
    assert js("!S.tracker.log.some(e=>e.action==='foeSwitch')")
    js("()=>{scanTwice(model('Garchomp',''));say('상대 메가한카리아스2의 스피드가 올라갔다!')}")
    assert js("S.foe.species===z && S.foe.boosts.spe===1 && S.foe.boosts.spa===-2")
    js("""()=>{scanTwice(model('Gengar',''));scanTwice(model('Garchomp',''))}""")
    assert js("S.foe.species===z && !S.foe.boosts?.spa && !S.foe.boosts?.spe")
    js("""()=>{setup();say('상대 한카리아스의');say('고릴타의 공격이 올라갔다!');say('특수공격이 크게 떨어졌다!')}""")
    assert js("!S.foe.boosts.spa && mine().boosts.atk===1")
    js("""()=>{setup();say('상대 한카리아스의');recall('Gengar',80);say('방어가 크게 올라갔다!')}""")
    assert js("!S.foe.boosts?.def")
    js("""()=>{setup();S.foe=blank('');S.preview=[];const rot={formAmbiguous:true,confidence:0.5,
       hp:75,hpConfidence:1,candidates:['Rotom-Heat','Rotom-Wash','Rotom']};
       scanTwice(rot); if (!S.foe.formGuess || waiting) throw Error('blocked on missing form');
       scanTwice(model('Rotom-Heat','icon',75));scanTwice(rot);
    }""")
    assert js("S.foe.species==='Rotom-Heat' && !S.foe.formGuess")
    js("""()=>{setup();S.team[0]={...S.team[0],species:'Garchomp',item:'Garchompite Z',
      ability:'Rough Skin',moves:['Earth Power','Draco Meteor'],boosts:{spa:2}};
      scanTwice(model('Gengar',''),model(z,'icon',20))}""")
    assert js("mine().species===z && mine().boosts.spa===2 && mine().ability==='Levitate'")
    js('()=>resetBattle()')
    assert js("mine().species==='Garchomp' && mine().ability==='Rough Skin' && !mine().battleBase")
    print('Evolution dialogue, 2/Z, unchanged slot, separate ranks, retained forms and own party restoration OK')

    js("""async()=>{
      setup();const read=MessageReader.read;
      MessageReader.read=async()=>({text:downSpA,conf:94});
      const j=TrackPanel.frame({});BattleState.advance(S,2);await j;
      MessageReader.read=read;say(downSpA);
    }""")
    assert js("S.foe.boosts?.spa===-2")
    js("""async()=>{
      setup();const read=MessageReader.read;
      MessageReader.read=async()=>({text:downSpA,conf:94});
      const j=TrackPanel.frame({});recall('Gengar',80);await j;
      MessageReader.read=read;
    }""")
    assert js("!S.foe.boosts?.spa")
    # A log page describes a finished turn. An already processed drop must not
    # be offered twice. A missed drop can be confirmed without changing turn 7.
    js("""async()=>{
      window.readSix=async()=>{
        const read=MessageReader.read;
        try {
          TrackPanel.historyFrame(null);
          MessageReader.read=async()=>({text:downSpA,conf:94});
          for(let i=0;i<2;i++) TrackPanel.historyFrame({turn:6,latest:true},{});
          await Promise.resolve();
        } finally { MessageReader.read=read; }
      };
      window.rankTurns=()=>S.tracker.log.filter(e=>e.text.includes(BattleState.stats.spa)).map(e=>e.turn);
      setup();BattleState.advance(S,6);say(downSpA);await readSix();
    }""")
    assert js("S.tracker.turn===7 && S.foe.boosts.spa===-2 && !TrackPanel.mini().includes('확인')")
    assert js('rankTurns()') == [6]
    js("async()=>{setup();BattleState.advance(S,7);await readSix()}")
    assert js("S.tracker.turn===7 && !S.foe.boosts.spa && TrackPanel.mini().includes('확인')")
    click('track')
    page.set_viewport_size({'width':348,'height':305})
    assert '최신 기록' in page.locator('.tc-pending').inner_text()
    assert not page.is_checked('#event0')
    page.check('#event0')
    click('trackAccept')
    assert js('rankTurns()') == [6]
    click('back')
    page.set_viewport_size({'width':258,'height':187})
    js('()=>readSix()')
    assert js("S.tracker.turn===7 && S.foe.boosts.spa===-2 && !TrackPanel.mini().includes('확인')")
    assert js('rankTurns()') == [6]
    print('Completed-turn rank deduplication, opt-in correction and repeated log review OK')
    js("""()=>{
      setup(); CommandVision.scan=x=>x;
      window.feed=(menu,count=2)=>{for(let i=0;i<count;i++)
        TrackPanel.watchFrame({menu,seconds:menu?25:null,width:1200,height:750},{})};
      window.realNow=Date.now;window.tick=realNow();Date.now=()=>tick;
      window.counter=v=>{for(let i=0;i<2;i++){
        tick+=500;feed(true);TrackPanel.counter({value:'Grassy',counter:v+'/5'});
      }};
      counter(2);counter(2);
    }""")
    assert js('S.tracker.turn===1')
    js('()=>{feed(false,5);counter(3);counter(3)}')
    assert js("S.tracker.turn===2 && S.tracker.turnVia.includes('필드 표시')")
    js("""()=>{feed(false,4);say('상대 한카리아스의 공격이 떨어졌다!');counter(4);counter(4)}""")
    assert js("S.tracker.turn===3 && S.foe.boosts.atk===-1")
    js('()=>{feed(false,4);counter(1);counter(1);Date.now=realNow}')
    assert js('S.tracker.turn===3')
    js("""()=>{setup();feed(true);feed(false,4);say(downSpA,72);say('고릴타의 공격이 올라갔다!');feed(true,3)}""")
    assert js("S.tracker.turn===2 && !S.foe.boosts.spa && mine().boosts.atk===1")
    click('track')
    page.set_viewport_size({'width':348,'height':305})
    assert '직전 턴' in page.locator('.tc-pending').inner_text()
    click('trackAccept')
    assert js('S.foe.boosts.spa===-2')
    assert not errors, errors
    print('Late rank, switched target rejection, relative terrain changes, no double count and rank review OK')
    ctx.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROME'))
        run(browser)
        browser.close()
