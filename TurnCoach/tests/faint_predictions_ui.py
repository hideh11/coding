"""Live forecasts exclude KOs even when the old HUD vanishes first."""
import os
from playwright.sync_api import sync_playwright
from upgrade_ui import ROOT, URL, session

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=['--disable-gpu'])
    ctx, page, js, click, upgrade, errors = session(
        browser, os.getenv('QA_PREVIOUS_148', ROOT / 'dist/TurnCoach-1.14.8.apk'))
    ctx.add_init_script("window.Turn={expand:()=>{},pause:()=>{},ready:()=>{},keyboard:()=>{}}")
    page.goto(URL+'?live')
    # Upgrade a save with two snapshots (base and Mega). The faint wins
    # even if the healthy alias happens to occur later in the JSON object.
    js("""()=>{
        S.example=false; S.source='직접 입력'; S.foe=blank('Rotom-Heat',93);
        S.seen={'Gengar-Mega':blank('Gengar-Mega',0),Gengar:blank('Gengar',88),Dragonite:blank('Dragonite',61)};
        S.preview=['Rotom-Wash','Gengar','Dragonite','Pikachu','Lucario','Rillaboom'];
        localStorage.setItem(key, JSON.stringify(S));
    }""")
    upgrade()
    assert js("S.seen['Gengar-Mega']?.fainted && !S.seen.Gengar")
    js("()=>{recall('Rotom-Heat',93);waiting=false;render()}")
    assert js("rank().forecast?.targets.map(x=>x.species)") == ['Dragonite']
    js("""()=>{
      window.startTest=()=>{
        S.team=exampleTeam(); S.active=0; resetBattle(); S.autoMessages=true; S.autoTurns=true;
        S.source='직접 입력'; S.foe=blank('Gengar-Mega',32); S.seen={Dragonite:blank('Dragonite',0)};
        S.preview=['Rotom-Wash','Gengar','Dragonite','Pikachu','Lucario','Rillaboom'];
        S.forecastOn=true; waiting=false; render();
      };
      window.report=(text,score=99)=>TrackPanel.process(text,score,false);
      window.down='상대 팬텀은 쓰러졌다!';
      window.replaceFoe=()=>{recall('Rotom-Heat',93); waiting=false; S.foe.boosts={spa:2}; render()};
      window.repeatPlate=(a,b)=>{
        const old=Vision.scan;
        const bar=name=>({name,hp:100,hpConfidence:1,confidence:1});
        try {
          Vision.scan=()=>({own:bar(a),foe:bar(b)});
          lastFrame={};analyze();analyze();render();
        } finally {Vision.scan=old;lastFrame=null}
      };
      window.lastOnly=()=>rank().forecast?.p===0 && result.forecast.pivot===0 &&
        result.forecast.targets.length===0 && !RivalActions.predict(result,ForecastPanel.context()).rows
          .some(x=>x.kind==='swap'||x.kind==='pivot');
      startTest();replaceFoe();
    }""")
    assert js("rank().forecast.targets[0]?.species==='Gengar-Mega'")
    js("()=>{report(down);report(down)}")
    assert js("S.seen['Gengar-Mega'].hpPercent===0 && S.tracker.log.filter(x=>x.text.includes('기절')).length===1")
    assert js('lastOnly() && S.foe.hpPercent===93 && S.foe.boosts.spa===2')
    # No revival by a positive HUD reading in a different form.
    js("""()=>{startTest();S.seen={'Rotom-Heat':blank('Rotom-Heat',0)};
      recall('Rotom-Wash',92);recall('Lucario',100);render()}""")
    assert js("S.seen['Rotom-Wash']?.hpPercent===0 && !S.seen['Rotom-Heat']")
    assert js("!rank().forecast.targets.some(t=>sp(t.species).num===479)")
    # A weak reading must not mutate HP. Hold the outgoing slot until
    # the user accepts, dismisses, or supplies a matching strong result.
    js("()=>{startTest();report(down,72);replaceFoe()}")
    assert js("lastOnly() && S.seen['Gengar-Mega'].hpPercent===32")
    js("()=>repeatPlate(mine().species,'Gengar')")
    assert js("S.foe.species==='Rotom-Heat' && lastOnly() && TrackPanel.pendingBench().length===1")
    js("()=>{actions.nextTurn();actions.nextTurn()}")
    assert js("lastOnly() && S.seen['Gengar-Mega'].hpPercent===32 && TrackPanel.pendingBench().length===1")
    click('track')
    click('trackDismiss')
    click('back')
    assert js("rank().forecast.targets[0].species==='Gengar-Mega'")
    js("()=>{startTest();report(down,71);replaceFoe()}")
    click('track')
    click('trackAccept')
    click('back')
    assert js("lastOnly() && S.seen['Gengar-Mega'].fainted && S.foe.hpPercent===93")
    js("""()=>{startTest();TrackPanel.healthPlate('foe',{hp:0,hpConfidence:.95,confidence:.95});replaceFoe()}""")
    assert js("lastOnly() && !S.seen['Gengar-Mega'].fainted")
    js("()=>report(down)")
    assert js("lastOnly() && S.seen['Gengar-Mega'].fainted && !TrackPanel.pendingBench().length")
    js("""()=>{startTest();TrackPanel.healthPlate('foe',{hp:0,hpConfidence:.95,confidence:.95});
      TrackPanel.healthPlate('foe',{hp:3,hpConfidence:.95,confidence:.95});replaceFoe()}""")
    assert js("!TrackPanel.pendingBench().length && rank().forecast.targets.length===1")
    # A delayed own knockout affects only our previous active slot.
    js("""()=>{startTest();activate(1,'화면');report('한카리아스는 쓰러졌다!');render()}""")
    assert js("S.team[0].fainted && !mine().fainted && !rank().actions.some(a=>a.kind==='switch'&&a.index===0)")
    js("""()=>{startTest();report('한카리아스는 쓰러졌다!',73);activate(1,'화면');render()}""")
    assert js("!S.team[0].fainted && !rank().actions.some(a=>a.kind==='switch'&&a.index===0)")
    js("()=>repeatPlate('Garchomp',S.foe.species)")
    assert js("S.active===1 && !rank().actions.some(a=>a.kind==='switch'&&a.index===0)")
    # Reject unrelated names, bare health, expired events and old log labels.
    js("""()=>{startTest();replaceFoe();report('상대 피카츄는 쓰러졌다!');
      report('팬텀은 쓰러졌다!');report('상대 팬텀 HP 32% → 0%');report('로그 확인\\n'+down);
      const original=Date.now;Date.now=()=>original()+12000;
      try {report(down)} finally {Date.now=original}
    }""")
    assert js("S.foe.hpPercent===93 && S.seen['Gengar-Mega'].hpPercent===32 && !S.seen.Pikachu")
    # Real asynchronous OCR return path, without screen captures.
    js("""async ()=>{
      startTest();
      const original=MessageReader.read, flag=window.HAS_MESSAGE_OCR;
      try {
        window.HAS_MESSAGE_OCR=true;
        let finish;
        MessageReader.read=()=>new Promise(resolve=>{finish=resolve});
        const request=TrackPanel.frame({});
        replaceFoe();actions.nextTurn();
        finish({text:down,conf:99});
        await request;
      } finally { MessageReader.read=original;window.HAS_MESSAGE_OCR=flag }
    }""")
    assert js("lastOnly() && !S.foe.fainted && S.seen['Gengar-Mega'].fainted")
    assert js("S.tracker.log.find(x=>x.text.includes('기절'))?.turn===1")
    assert not errors, errors
    print('Stored aliases, delayed OCR, low confidence, single zero, manual review, stale/wrong-side exclusion and turn boundary passed.')
    browser.close()
