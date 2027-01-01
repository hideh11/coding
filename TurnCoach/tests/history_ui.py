"""Check turn-log synchronization in an isolated APK overlay.

QA_APK and CHROME select the build and browser. Optional local inputs are
QA_HISTORY_FRAME (completed turn 6, current turn 7), QA_GRASS_FRAME (command menu), and
QA_SELECTION_FRAME (team selection). No input images are persisted.
"""
import base64
import os
from pathlib import Path

from playwright.sync_api import sync_playwright
from upgrade_ui import ROOT, URL, session


def run(browser):
    apk = os.getenv('QA_APK', ROOT / 'dist/TurnCoach-1.14.10.apk')
    ctx, page, js, click, _, errors = session(browser, apk)
    ctx.add_init_script('window.Turn={expand:()=>{},pause:v=>window.paused=v,ready:()=>{},keyboard:()=>{}}')
    page.goto(URL + '?live')
    page.set_viewport_size({'width': 258, 'height': 187})
    js("""()=>{
        window.setupHistory=()=>{
            S.team=exampleTeam(); S.active=0; resetBattle(); expanded=false;
            S.team[1]=S.team[0];
            S.team[0]={species:'Rillaboom', ability:'Grassy Surge', moves:['Grassy Glide','Wood Hammer',
                'Knock Off','U-turn'], item:'Choice Band', selected:true, points:{hp:28,atk:32,spe:6},
                nature:'Adamant', hpPercent:100, boosts:{atk:1}};
            S.foe=blank('Umbreon',80); S.seen.Dragonite=blank('Dragonite',65);
            S.example=false; S.source='직접 입력'; waiting=false;
            S.autoMessages=false; S.autoTurns=true;
            BattleState.change(S,'weather','Rain','직접');
            S.tracker.timers.weather.left=8;
            BattleState.change(S,'attackerSide.isTailwind',true,'직접');
            save(); render();
        };
        window.logHit=(turn,latest=true)=>{TrackPanel.historyFrame({turn,latest})};
        window.logPair=(turn,latest=true)=>{logHit(turn,latest); logHit(turn,latest)};
        setupHistory();
    }""")

    def state(turn):
        actual = js("""[S.tracker.turn, S.tracker.timers.weather?.left,
            !!S.field.attackerSide.isTailwind, S.tracker.timers['attackerSide.isTailwind']?.left,
            JSON.parse(localStorage.getItem(key)).tracker.turn]""")
        assert actual == [turn, 9 - turn, turn < 5, 5 - turn if turn < 5 else None, turn], actual
        assert not errors, errors

    def undo(previous=1):
        click('track')
        page.set_viewport_size({'width': 348, 'height': 305})
        click('trackUndo')
        click('back')
        page.set_viewport_size({'width': 258, 'height': 187})
        state(previous)

    # Synthetic headers cover one-, two- and three-digit values independently
    # of the optional photographic fixture. The leading rectangle stands for
    # the bounding box of the Korean turn label.
    failures = js("""()=>{
 const c=document.createElement('canvas'); c.width=1440; c.height=900;
 const g=c.getContext('2d',{willReadFrequently:true});
 function generate(value,font,dx=0,mode='latest') {
   g.setTransform(1,0,0,1,0,0);
   g.fillStyle='#131448';g.fillRect(0,0,1440,900);
   g.translate(dx,0);
   g.fillStyle='#534bad';g.fillRect(120,38,1200,57);
   const arrow=(side,on)=>{
    g.fillStyle=on?'#cec9f6':'#807ca1';
    g.beginPath();g.moveTo(720+side*138,66);g.lineTo(720+side*122,49);g.lineTo(720+side*122,82);g.fill();
   };
   arrow(-1,value!==1);
   if (mode==='cover') {
     g.fillStyle='#807ca1';g.fillRect(843,51,15,30);
   } else arrow(1,mode==='older');
   g.font=font;
   const label=String(value); const x=720-(38+g.measureText(label).width)/2;
   g.fillStyle='white';g.fillRect(x,53,22,27);
   g.fillText(label,x+38,79);
   return HistoryVision.scan(g.getImageData(0,0,1440,900));
 }
 const fails=[];
 for (const font of ['35px sans-serif','bold 33px sans-serif','32px sans-serif'])
 for (const n of [1,2,3,4,5,6,7,8,9,10,11,12,17,21,26,36,42,50,64,74,99,100,101,118,148,212,999]) {
   const result=generate(n,font);
   if (!result?.latest || result?.turn!==n) fails.push([font,n,result?.turn]);
 }
 for (const dx of [-50,-14,0,14,50]) {
   const latest=generate(26,'35px sans-serif',dx);
   const older=generate(26,'35px sans-serif',dx,'older');
   const cover=generate(26,'35px sans-serif',dx,'cover');
   if (!latest?.latest || latest.turn!==26 || older?.turn!==26 || older.latest || cover?.latest)
     fails.push([dx,latest,older,cover]);
 }
 return fails;
 }""")
    assert not failures, failures
    print('81 synthetic turn headings and 15 shifted or covered navigation cases OK')

    # The scanner returns the completed turn. Only a confirmed latest log
    # advances to its successor, including the very first completed turn.
    js("logPair(1)")
    state(2)
    js("()=>{logPair(3);logPair(3)}")
    state(4)
    js("logPair(4)")
    state(5)
    js("setupHistory()")

    # Pair a range of lagging, matching and leading counters with repeated log
    # visits. The remaining weather depends on the actual forward delta only.
    failures = js("""()=>{
        const misses=[];
        for(const from of [1,5,6,7,8,93,998,999]) for(const done of [1,4,5,6,7,99,101,998]){
            setupHistory();
            BattleState.advance(S,from,'direct');
            BattleState.change(S,'weather','Rain','direct',true);
            S.tracker.timers.weather.left=8;
            logPair(done);logPair(done);TrackPanel.historyFrame(null);logPair(done);
            const expected=Math.max(from,done+1),left=S.tracker.timers.weather?.left||0;
            if(S.tracker.turn!==expected || left!==Math.max(0,8-(expected-from)))
                misses.push([from,done,S.tracker.turn,left]);
        }
        setupHistory();
        return misses;
    }""")
    assert not failures, failures
    print('64 turn and timer combinations including repeat visits OK')

    # A past page may still have a higher number than the stalled tracker.
    # Ignore invalid headers and don't clamp an unsupported command 1000.
    js("()=>{logPair(5,false);logPair(null);logPair(0);logPair(999)}")
    assert '한도' in js("TrackPanel.historyFrame({turn:999,latest:true})")
    state(1)
    js('logHit(6)')
    state(1)
    js("()=>{logHit(7);logHit(6)}")
    state(1)
    js("logHit(6)")
    state(7)
    stamp = js('S.tracker.seq')
    js("()=>{logPair(6);logPair(2);logPair(7,false)}")
    state(7)
    assert js("S.tracker.seq") == stamp
    undo()
    js("logPair(6)")
    state(1)
    js("()=>{TrackPanel.historyFrame(null);logPair(6)}")
    state(7)

    # An explicitly entered current turn already uses command numbering.
    # With that same number on the log we are exactly one turn behind.
    js('setupHistory()')
    click('track')
    page.set_viewport_size({'width': 348, 'height': 305})
    page.locator('.tc-jump summary').click()
    page.fill('#syncTurnValue', '6')
    click('syncTurn')
    click('back')
    page.set_viewport_size({'width': 258, 'height': 187})
    state(6)
    js("()=>{logPair(5);logPair(6,false);logHit(6)}")
    state(6)
    js("logHit(6)")
    state(7)
    undo(6)
    js("logPair(6)")
    state(6)
    js("()=>{TrackPanel.historyFrame(null);logPair(6)}")
    state(7)
    stamp = js('S.tracker.seq')
    js("()=>{TrackPanel.historyFrame(null);logPair(6);logPair(5);logPair(7,false)}")
    state(7)
    assert js('S.tracker.seq') == stamp
    js("""()=>{
        setupHistory();
        TrackPanel.process('고릴타의 공격이 크게 올라갔다!',65,false);
        logPair(6);
    }""")
    state(7)
    assert js("mine().boosts.atk===1 && !TrackPanel.mini().includes('확인')")
    js("()=>{setupHistory();S.autoTurns=false;S.autoMessages=true;logPair(6)}")
    state(1)
    js("()=>{setupHistory();delete S.autoTurns;logPair(6)}")
    state(7)
    js("()=>{setupHistory();logHit(6);TrackPanel.interrupt();logHit(6)}")
    state(1)
    click('hold')
    assert js('held && paused')
    js('logPair(6)')
    state(1)
    click('hold')
    js("()=>{setupHistory();TrackPanel.process('승부에서 이겼다!',99,false);logPair(6)}")
    state(1)
    assert js("ReplayPanel.phase() && S.tracker.book.result==='win'")
    print('Completed N → current N+1, manual current turn, no rewind, timers, undo, pause, opt-out and battle end OK')

    # Reproduce the Android capture path before calling the normal live bridge.
    def load_frame(name):
        data = base64.b64encode(Path(os.environ[name]).read_bytes()).decode('ascii')
        return js("""async ([name,data])=>{
            const img=new Image(); img.src='data:image/webp;base64,'+data; await img.decode();
            const canvas=document.createElement('canvas');
            const scale=Math.min(1,1440/Math.max(img.width,img.height));
            canvas.width=Math.round(scale*img.width); canvas.height=Math.round(scale*img.height);
            const c=canvas.getContext('2d',{willReadFrequently:true});
            c.drawImage(img,0,0,canvas.width,canvas.height);
            const url=canvas.toDataURL('image/jpeg',.95);
            window[name]=url.split(',')[1];
            const copy=new Image(); copy.src=url; await copy.decode();
            c.drawImage(copy,0,0);
            return HistoryVision.scan(c.getImageData(0,0,canvas.width,canvas.height));
        }""", [name, data])

    def frames(name, count):
        js("""async ([name,count])=>{for(let i=0;i<count;i++)await liveFrame(window[name])}""",
           [name, count])
        assert not errors, errors

    menu = 'QA_GRASS_FRAME'
    selection = 'QA_SELECTION_FRAME'
    history = 'QA_HISTORY_FRAME'
    for name in [menu, selection]:
        if os.getenv(name):
            assert load_frame(name) is None, name
    if os.getenv(history):
        found = load_frame(history)
        assert found and found['turn'] == 6 and found['latest'] is True, found
        # Mirror the active left arrow to model an older browsable page.
        # Cover the arrow to model an unreadable page, not the latest one.
        earlier, covered, rectangle, shifted = js("""async name=>{
            const img=new Image(); img.src='data:image/jpeg;base64,'+window[name]; await img.decode();
            const canvas=document.createElement('canvas');
            const w=canvas.width=img.width,h=canvas.height=img.height;
            const c=canvas.getContext('2d',{willReadFrequently:true});
            c.drawImage(img,0,0);
            const scan=()=>HistoryVision.scan(c.getImageData(0,0,w,h));
            c.save(); c.translate(w,0); c.scale(-1,1);
            c.drawImage(img,.394*w,.052*h,.032*w,.045*h,.394*w,.052*h,.032*w,.045*h);
            c.restore();
            const earlier=scan();
            c.fillStyle='#5147a9'; c.fillRect(.574*w,.052*h,.032*w,.045*h);
            const covered=scan();
            c.fillStyle='#807ca1'; c.fillRect(.585*w,.0355*w,.010*w,.020*w);
            const rectangle=scan(), shifted=[];
            for (const width of [1440,960,640]) {
                canvas.width=width; canvas.height=Math.round(h*width/w);
                for (const delta of [-.035,-.01,.01,.035]) {
                    c.clearRect(0,0,width,canvas.height);
                    c.drawImage(img,Math.round(width*delta),0,width,canvas.height);
                    shifted.push(HistoryVision.scan(c.getImageData(0,0,width,canvas.height)));
                }
            }
            return [earlier,covered,rectangle,shifted];
        }""", history)
        assert earlier and earlier['turn'] == 6 and not earlier['latest'], earlier
        assert not covered or not covered['latest'], covered
        assert not rectangle or not rectangle['latest'], rectangle
        assert all(result == found for result in shifted), shifted
        js('setupHistory()')
        click('hold')
        frames(history, 3)
        state(1)
        click('hold')
        js('()=>{setupHistory();S.autoTurns=false}')
        frames(history, 3)
        state(1)
        js('setupHistory()')
        if os.getenv(menu):
            frames(menu, 3)
            state(1)
        before = js("""[mine().species, mine().hpPercent, mine().boosts.atk, S.team[1].hpPercent,
            S.seen.Dragonite.hpPercent, TrackPanel.activeFoe().species, TrackPanel.activeFoe().hpPercent]""")
        frames(history, 1)
        state(1)
        frames(history, 1)
        state(7)
        assert '7턴' in page.inner_text('.tc-mini')
        assert '대전 기록' in page.inner_text('.compact')
        assert '6턴 종료 · 현재 7턴' in page.inner_text('.compact')
        stamp = js('S.tracker.seq')
        frames(history, 4)
        state(7)
        assert js('S.tracker.seq') == stamp
        assert before == js("""[mine().species, mine().hpPercent, mine().boosts.atk, S.team[1].hpPercent,
            S.seen.Dragonite.hpPercent, TrackPanel.activeFoe().species, TrackPanel.activeFoe().hpPercent]""")
        assert js("!S.field.terrain && !ReplayPanel.phase()")
        # Manual reading of the last capture must not parse log events as live dialogue.
        click('track')
        page.set_viewport_size({'width': 348, 'height': 305})
        js("""()=>{
            window.oldRead=MessageReader.read;window.manualReads=0;
            MessageReader.read=async()=>{manualReads++;return {text:'고릴타의 공격이 크게 올라갔다!',conf:98}};
        }""")
        click('trackRead')
        assert '6턴 종료 · 현재 7턴' in page.inner_text('#toast')
        assert js("manualReads===0 && S.tracker.seq===%d" % stamp)
        assert js("mine().boosts.atk===1")
        js("()=>{MessageReader.read=oldRead}")
        click('back')
        page.set_viewport_size({'width': 258, 'height': 187})
        state(7)
        if os.getenv(menu):
            frames(menu, 5)
            state(7)
            assert js("!waiting && S.foe.species==='Rotom-Heat'")
            stamp = js('S.tracker.seq')
            frames(history, 3)
            state(7)
            assert js('S.tracker.seq') == stamp
            frames(menu, 4)
            state(7)
        print('Local completed-turn-6 capture → command 7, combatants, repeated frames and menu return OK')
    assert not errors, errors
    ctx.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=['--disable-gpu'])
        try:
            run(browser)
        finally:
            browser.close()
