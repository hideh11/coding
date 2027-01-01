"""Exercise the live overlay, its message worker and side timers in a built APK."""
import os
from playwright.sync_api import sync_playwright
from upgrade_ui import ROOT, URL, session


def run(browser):
    ctx, page, js, click, _, errors = session(browser, os.getenv('QA_APK', ROOT / 'dist/TurnCoach-1.14.10.apk'))
    ctx.add_init_script('window.Turn={expand:()=>{},pause:()=>{},ready:()=>{},keyboard:()=>{}}')
    page.goto(URL + '?live')
    page.set_viewport_size({'width': 258, 'height': 187})
    js("""()=>{
      window.start=()=>{
        S.team=exampleTeam();S.active=0;resetBattle();expanded=false;
        S.team[0]={species:'Abomasnow',item:'Light Clay',ability:'Snow Warning',hpPercent:100,
          selected:true,nature:'Adamant',points:{hp:32,atk:32,spe:2},moves:['Aurora Veil','Wood Hammer','Blizzard','Ice Shard']};
        S.foe=blank('Ninetales-Alola',100); S.foe.ability='Snow Warning';
        S.example=false; S.source='직접 입력'; waiting=false;
        S.autoMessages=true; S.autoTurns=true;
        save();render();
      };
      window.say=(txt,score=98)=>TrackPanel.process(txt,score,false);
      window.timers=()=>Object.fromEntries(Object.entries(S.tracker.timers).map(([k,v])=>[k,v.left]));
      window.veilPath='defenderSide.isAuroraVeil';
      window.use='상대 나인테일의 오로라베일!';
      window.resultText='물리공격과 특수공격에 강해졌다!';
      window.success='상대는 오로라베일로 '+resultText;
      window.next=()=>TrackPanel.commands.nextTurn();
      window.damage=(move)=>Coach.attack(mine(),Coach.opponent(S.foe).foe,move,S.field).r.maxPercent;
      window.hits=()=>['Wood Hammer','Blizzard'].map(damage);
      start();
    }""")
    def state(turn, timer):
        actual = js('[S.tracker.turn, timers()[veilPath]||0, !!S.field.defenderSide?.isAuroraVeil]')
        assert actual == [turn, timer, bool(timer)], actual
        assert not errors, errors

    def track():
        click('track')
        page.set_viewport_size({'width': 348, 'height': 305})
        assert js("""[...document.querySelectorAll('.sheet,.tc-body,.tc-screens')].every(
            x=>x.scrollWidth<=x.clientWidth+1)""")

    def back():
        click('back')
        page.set_viewport_size({'width': 258, 'height': 187})

    state(1, 0)
    base = js("hits()")
    js("()=>{say(use);say('그러나 실패하고 말았다!!')}")
    state(1, 0)
    assert not js('TrackPanel.ribbon()')
    js("()=>{start();say(use);say(resultText);say(success)}")
    state(1, 5)
    screened = js('hits()')
    assert all(0.4 < x / y < 0.6 for x, y in zip(screened, base)), (screened, base)
    assert '상대 베일 5턴?' in page.inner_text('.tc-ribbon')
    assert js("document.querySelector('.tc-ribbon').getBoundingClientRect().bottom <= 187")
    js("()=>{next();say(success)}")
    state(2, 4)
    track()
    assert '빛의점토면 7턴' in page.inner_text('.tc-field')
    click('timerDown', 'defenderSide.isAuroraVeil')
    back()
    js("()=>{S.foe.item='Light Clay';BattleState.checkClay(S,S.foe);say(success)}")
    state(2, 3)
    js("()=>say('상대의 오로라베일이 사라졌다!')")
    state(2, 0)
    assert js("hits()") == base
    js("""()=>{start();say(use);next();S.foe=blank('Gengar',100);S.foe.item='Light Clay';render()}""")
    track()
    click('screenYes', 'defenderSide.isAuroraVeil')
    state(2, 4)
    click('toggleScreen', 'attackerSide.isAuroraVeil')
    assert js("timers()['attackerSide.isAuroraVeil']") == 8
    click('toggleScreen', 'attackerSide.isAuroraVeil')
    assert not js('S.field.attackerSide.isAuroraVeil')
    back()
    js("()=>{start();say(success,68)}")
    state(1, 0)
    assert '확인' in page.inner_text('.tc-ribbon')
    js("()=>{say(success);say('상대는 리플렉터를 펼쳤다!');say('우리 팀은 빛의장막을 펼쳤다!')}")
    state(1, 5)
    assert js("timers()['defenderSide.isReflect']===5 && timers()['attackerSide.isLightScreen']===8")
    js("()=>{TrackPanel.historyFrame({turn:6,latest:true});TrackPanel.historyFrame({turn:6,latest:true})}")
    state(7, 0)
    assert js("timers()['attackerSide.isLightScreen']===2 && !S.field.defenderSide.isReflect")
    print('Announcement, failure, detached result, two damage categories, extension, explicit edits and completed turn 6 → command 7 OK')
    js("""()=>{
      start(); CommandVision.scan=x=>x;
      for(let i=0;i<3;i++) TrackPanel.watchFrame({menu:false,seconds:null,width:1200,height:750},{});
      say(success);
      for(let i=0;i<5;i++) TrackPanel.watchFrame({menu:true,seconds:43-i,width:1200,height:750},{});
    }""")
    state(2, 4)
    js("""async()=>{
      start();window.reader=MessageReader.read;
      MessageReader.read=async()=>({text:success+'\\n상대 나인테일은 쓰러졌다!',conf:96});
      const job=TrackPanel.frame({});BattleState.advance(S,2);await job;
    }""")
    state(2, 4)
    assert js('S.foe.hpPercent===100')
    js("""async()=>{
      start();const first=TrackPanel.frame({});start();await first;
      TrackPanel.historyFrame({turn:4,latest:false},{});TrackPanel.historyFrame({turn:4,latest:false},{});
      await Promise.resolve();
    }""")
    state(1, 0)
    assert not js('TrackPanel.ribbon()')
    js("""async()=>{
      TrackPanel.historyFrame({turn:4,latest:true},{});TrackPanel.historyFrame({turn:4,latest:true},{});
      await Promise.resolve();
    }""")
    state(5, 0)
    assert '확인' in js('TrackPanel.ribbon()') and js('S.foe.hpPercent') == 100
    # This veil started during the fourth turn. The fifth command is already open.
    track()
    assert '4턴' in page.locator('.tc-pending').inner_text()
    click('screenYes', 'defenderSide.isAuroraVeil')
    state(5, 4)
    assert js("S.tracker.log[0].turn===4")
    back()
    js("""async()=>{
      TrackPanel.historyFrame(null);
      TrackPanel.historyFrame({turn:4,latest:true},{});TrackPanel.historyFrame({turn:4,latest:true},{});
      await Promise.resolve();MessageReader.read=reader;
    }""")
    state(5, 4)
    assert '확인' not in js('TrackPanel.ribbon()') and js('S.foe.hpPercent') == 100
    js("()=>{TrackPanel.historyFrame(null);next()}")
    state(6, 3)
    # A screen revealed by the completed turn's log has already spent one
    # turn, including when Light Clay determines its initial duration.
    js("""async()=>{
      start();BattleState.advance(S,6);S.foe.item='Light Clay';
      MessageReader.read=async()=>({text:success,conf:98});
      for(let i=0;i<2;i++) TrackPanel.historyFrame({turn:6,latest:true},{});
      await Promise.resolve();MessageReader.read=reader;
    }""")
    track()
    click('screenYes','defenderSide.isAuroraVeil')
    state(7, 7)
    assert js("S.tracker.log[0].turn===6")
    back()
    js("()=>{start();TrackPanel.screenHud({screen:'isAuroraVeil',side:'',counter:'3/5'})}")
    state(1, 0)
    track()
    click('screenHud','foe')
    state(1, 5)
    back()
    print('Menu recovery, late callback isolation, history review and ambiguous HUD confirmation OK')
    # A synthetic Korean notice runs through the actual packaged worker.
    got = js("""async()=>{
      start();MessageReader.reset();
      const c=document.createElement('canvas');c.width=1200;c.height=675;
      const g=c.getContext('2d');g.fillStyle='#363351';g.fillRect(0,0,1200,675);
      g.fillStyle='white';g.font='24px "Noto Sans CJK KR", sans-serif';
      g.fillText('상대는 오로라베일로',192,522);g.fillText(resultText,192,556);
      const out=await MessageReader.read(c);
      if(out) say(out.text,out.conf);
      return out;
    }""")
    if not js("timers()[veilPath]"):
        assert '확인' in js('TrackPanel.ribbon()'), got
        track()
        click('screenYes', 'defenderSide.isAuroraVeil')
        back()
    state(1, 5)
    print('Packaged Korean OCR to live veil tracker OK', got)
    ctx.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROME'))
        run(browser)
        browser.close()
