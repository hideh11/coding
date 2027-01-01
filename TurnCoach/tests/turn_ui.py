"""Exercise turn tracking in an isolated floating view of the release APK."""
import base64
import os
from pathlib import Path
from urllib.parse import urlsplit
from zipfile import ZipFile
from playwright.sync_api import sync_playwright
from device_ui import ROOT, URL, TYPES

with ZipFile(os.getenv("QA_APK", ROOT / "dist/TurnCoach-1.14.10.apk")) as z:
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
        assert js("""[...document.querySelectorAll('html,.sheet,.sheetBody,.tc-body,.compact')].every(
           x=>!x.clientWidth||x.scrollWidth<=x.clientWidth+1)""")
        assert not errors,errors
    page.goto(URL+'?live')
    page.set_viewport_size({'width':258,'height':187})
    js("""()=>{
       resetBattle();
       S.source='직접 입력';S.example=false; S.autoTurns=true;
       S.foe=blank('Lucario',80);mine().boosts={atk:2};mine().item='Choice Band';mine().choiceMove='Earthquake';
       BattleState.change(S,'weather','Rain','직접');
       BattleState.change(S,'attackerSide.isTailwind',true,'직접');
       BattleState.change(S,'isTrickRoom',true,'직접');
       S.tracker.timers.isTrickRoom.left=1;waiting=false;
       save();render();
       window.realCommandScan=CommandVision.scan;
       CommandVision.scan=f=>f;
       window.observe=(menu,seconds,hp=80,own=mine().species,foe='Lucario')=>{
         const who=(name,hp)=>({name,hp,confidence:1,hpConfidence:1});
         const scan=hp===null?{}:{own:who(own,100),foe:who(foe,hp)};
         TrackPanel.watchFrame({menu,seconds,width:1200,height:750},scan);
       };
       window.pairMenu=(n,hp=80)=>{observe(true,n,hp);observe(true,n===null?null:n-1,hp)};
       window.leave=()=>{for(let i=0;i<4;i++)observe(false,null,null)};
    }""")
    def state(turn,weather):
        actual=js('[S.tracker.turn,S.tracker.timers.weather?.left||0]')
        assert actual==[turn,weather],actual
        assert not errors,errors
    js('()=>{pairMenu(29);leave();pairMenu(22)}')
    state(1,5)
    js('()=>{leave();pairMenu(45);pairMenu(44)}')
    state(2,4)
    assert js("""!S.field.isTrickRoom && S.tracker.timers['attackerSide.isTailwind'].left===3 &&
         mine().boosts.atk===2 && mine().choiceMove==='Earthquake' && S.tracker.turnVia.includes('선택 시간')""")
    js("""()=>{TrackPanel.process('1턴 종료! 2턴 시작!',99,false);pairMenu(37)}""")
    state(2,4)
    js('()=>{leave();pairMenu(null,60);pairMenu(null,60)}')
    state(3,3)
    assert js("S.tracker.turnVia.includes('HP 변화')")
    js('()=>{leave();pairMenu(null,60)}')
    state(3,3)
    assert '3턴?' in page.inner_text('.tc-mini')
    check_width()
    click('track')
    page.set_viewport_size({'width':348,'height':305})
    check_width()
    assert page.is_checked('#autoTurns')
    click('turnDismiss')
    page.locator('summary').first.click()
    page.fill('#syncTurnValue','2')
    click('syncTurn')
    state(3,3)
    page.fill('#syncTurnValue','6')
    click('syncTurn')
    state(6,0)
    assert js("!S.field.attackerSide.isTailwind")
    click('trackUndo')
    state(3,3)
    page.uncheck('#autoTurns')
    click('back')
    js("""()=>{pairMenu(35);leave();pairMenu(45,30);TrackPanel.process('4턴째',99,false)}""")
    state(3,3)
    click('track')
    page.check('#autoTurns')
    click('back')
    js('()=>{pairMenu(29);leave();actions.nextTurn();pairMenu(45,20)}')
    state(4,2)
    js("""()=>{leave();TrackPanel.process('5턴째',99,false);pairMenu(45,80)}""")
    state(5,1)
    js("""()=>{leave();const end=()=>TrackPanel.process('턴이 종료되었습니다!',99,false);
          end();observe(true,35);end();observe(true,34);end()}""")
    assert '확인' not in page.inner_text('.tc-mini')
    state(6,0)
    assert js("S.tracker.turnVia.includes('종료 문구')")
    js("""()=>{leave();lostFrame();pairMenu(45,50)}""")
    state(6,0)
    js("""()=>{leave();TrackPanel.process('상대 루카리오의 방어가 떨어졌다!',99,false);pairMenu(null,50)}""")
    state(7,0)
    assert js("TrackPanel.activeFoe().boosts.def===-1")
    js("""()=>{leave(); BattleState.hp(mine(),0); activate(1); recall('Lucario',50); save();pairMenu(null,50)}""")
    state(8,0)
    assert js("mine().firstTurn")
    js("""()=>{leave();pairMenu(null,40)}""")
    state(9,0)
    assert js("!mine().firstTurn")
    js("""()=>{leave(); activate(2);save();pairMenu(null,40)}""")
    state(10,0)
    assert js("!mine().firstTurn")
    js("""()=>{leave(); TrackPanel.process('승부에서 이겼다!',99,false);pairMenu(45,12)}""")
    state(10,0)
    print('Overlay cycles, status, first turn, timer expiry, manual sync, undo, opt-out and stop OK')
    if os.environ.get('QA_GRASS_FRAME'):
        # Validate each menu with a local, optional capture. Use a neutral
        # screen for an interlude and inject one action through the parser.
        image=base64.b64encode(Path(os.environ['QA_GRASS_FRAME']).read_bytes()).decode()
        js("""()=>{
          CommandVision.scan=realCommandScan;
          resetBattle(); S.autoMessages=true;
          S.team[0]={species:'Rillaboom',ability:'Grassy Surge',moves:['Grassy Glide','Wood Hammer','Knock Off','U-turn'],
            item:'Choice Band',selected:true,points:{hp:28,atk:32,spe:6},nature:'Adamant',hpPercent:100};
          S.active=0;S.example=false;S.source='직접 입력';
          BattleState.change(S,'weather','Rain','직접');render();
          const c=document.createElement('canvas');c.width=1440;c.height=900;
          window.emptyFrame=c.toDataURL('image/jpeg').split(',')[1];
        }""")
        jpg=js("""async f=>{const img=new Image();img.src='data:image/webp;base64,'+f;await img.decode();
          const c=document.createElement('canvas');c.width=1440;c.height=900;
          c.getContext('2d').drawImage(img,0,0,c.width,c.height);
          return c.toDataURL('image/jpeg',.95).split(',')[1]}""",image)
        def menu(count):
            for _ in range(count):
                js('(f)=>liveFrame(f)',jpg)
        menu(3)
        state(1,5)
        assert js("!waiting && S.foe.species==='Rotom-Heat' && mine().species==='Rillaboom'")
        js("""async()=>{await liveFrame(emptyFrame);await liveFrame(emptyFrame);
          TrackPanel.process('고릴타의 그래스슬라이더!',99,false);await liveFrame(emptyFrame)}""")
        menu(4)
        state(2,4)
        assert js("S.tracker.turnVia.includes('기술 사용') && !waiting")
        assert js("mine().lastUsed.turn===1 && mine().choiceMove==='Grassy Glide'")
        js("()=>TrackPanel.process('2턴째',99,false)")
        state(2,4)
        print('Optional local fixture, real menu recognition and single advancement OK')
    browser.close()
