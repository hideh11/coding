"""Signed app tests, all Pokémon sets and OCR messages are synthetic."""
import os
from playwright.sync_api import sync_playwright
from upgrade_ui import ROOT, URL, session


def run(browser):
    ctx, page, js, click, upgrade, errors = session(browser, os.environ.get('QA_APK', ROOT/'dist/TurnCoach-1.14.10.apk'))
    ctx.add_init_script('window.Turn={expand:()=>{},pause:()=>{},keyboard:()=>{},ready:()=>{}}')
    js("""()=>{
      S.team[0].item='none'; S.example=false;S.source='직접 입력';
      S.foe=blank('Gyarados',100); save();render();
    }""")
    def bounds():
        assert js("""[...document.querySelectorAll('html,.rv-body,.sheet,.sheetBody')].every(
            n=>n.scrollWidth<=n.clientWidth+1)"""), js('document.body.innerText')
        assert not errors, errors

    def choose(key, val):
        page.select_option('#rv'+key, val)

    def record(kind, after):
        click('rvForm')
        choose('Mode',kind)
        if kind == 'order':
            choose('Own','Dragon Claw')
            choose('Foe','Waterfall')
            choose('First','foe')
        else:
            if kind=='own':
                choose('Own','Dragon Claw')
            else:
                choose('Foe','Waterfall')
            page.fill('#rvAfter',str(after))
        click('rvSave')

    click('rival')
    bounds()
    assert '노력치·성격·도구' in js('el("veil").innerText')
    assert '내구 기준 · 사용률 1위 배분' in js('el("veil").innerText')
    assert 'HP 31 · 방어 20 · 특방 0' in js('el("veil").innerText')
    record('hp',49)
    assert js("rank().opponent.item==='Choice Band' && rank().opponent.points.atk===32"), js('el("veil").innerText')
    assert js("!S.foe.item && !S.foe.points && !S.foe.nature && mine().hpPercent===100 && !S.foe.choiceMove")
    record('order',None)
    assert js("!RivalPanel.informed(S.foe).liveFit"), js('el("veil").innerText')
    assert '일치' in js('el("veil").innerText') or '맞는' in js('el("veil").innerText')
    click('rvRemove',0)
    assert js("rank().opponent.item==='Choice Scarf' && rank().speed.attacker < rank().speed.defender")
    assert 'HP 31 · 방어 20 · 특방 0' in js('el("veil").innerText')
    record('own',48)
    assert '내구 기준 · 관측 2건 반영' in js('el("veil").innerText')
    assert js("rank().opponent.points.def<20 && !S.foe.points")
    record('hp',101)
    assert js("RivalPanel.informed(S.foe).liveFit.used===3 && rank().opponent.item==='Choice Scarf'")
    assert '행동 순서 반영' in js("rank().speedText")
    assert js("!S.foe.item && !S.foe.points && !S.foe.nature && !S.foe.moves.length && S.foe.hpPercent===100")
    bounds()
    click('rvToggle')
    assert js("S.rivalOn===false && rank().opponent.item!=='Choice Scarf'")
    assert 'HP 31 · 방어 20 · 특방 0' in js('el("veil").innerText')
    click('rvToggle')
    assert js("S.rivalOn===true && rank().opponent.item==='Choice Scarf'")
    click('rvForm')
    choose('Mode','order')
    choose('Own','Dragon Claw')
    choose('Foe','Avalanche')
    choose('First','foe')
    click('rvSave')
    assert js("modal==='rvForm' && S.tracker.rivals.Gyarados.rows.length===3 && el('toast').innerText.includes('우선도')")
    click('back')
    click('back')
    page.reload()
    assert js("rank().opponent.item==='Choice Scarf' && rank().threat.includes('관측 3건 반영')")
    click('manualCalc')
    assert '구애스카프' in js('el("veil").innerText')
    click('mcEdit',1)
    assert '대전 관측 반영' in js('el("veil").innerText')
    click('back')
    click('back')
    js("()=>{S.foe.item='Leftovers'; render()}")
    assert js("rank().opponent.item==='Leftovers' && !RivalPanel.informed(S.foe).liveFit")
    js("()=>{S.foe.item='';recall('Gyarados-Mega',100);render()}")
    assert js("!RivalPanel.informed(S.foe).liveFit")
    js("()=>{resetBattle();save();render()}")
    assert js('!S.tracker.rivals')
    print('Manual damage, order, contradictory and confirmed items, manual calculator, persistence and reset passed.')

    page.goto(URL+'?live')
    page.set_viewport_size({'width':258,'height':187})
    js("""()=>{
      window.restart=()=>{
        resetBattle(); S.autoMessages=true;S.rivalOn=true;S.example=false;
        S.team[0].item='none';S.active=0;S.source='대기';
        window.fname='Gyarados';window.meHP=100;window.foeHP=100;
      };
      window.plate=(hp=meHP,foe=foeHP,count=2)=>{
        meHP=hp;foeHP=foe;
        const scan=Vision.scan;
        const bar=(name,hp)=>({name,hp,hpConfidence:.94,confidence:.97,candidates:[name]});
        Vision.scan=()=>({own:bar(mine().species,hp),foe:bar(fname,foe),regions:{}});
        try {for(let i=0;i<count;i++){lastFrame={};analyze()}} finally{Vision.scan=scan}
        render();
      };
      window.readMsg=(s,conf=96)=>TrackPanel.process(s,conf,false);
      window.foeAction=()=>readMsg('상대 갸라도스의 폭포오르기!');
      window.meAction=()=>readMsg('한카리아스의 드래곤클로!');
      window.logRows=()=>S.tracker.rivals?.Gyarados?.rows || [];
      restart();plate();
    }""")
    assert js("!!document.querySelector('.rv-mini') && document.documentElement.scrollHeight<=innerHeight")
    js("()=>{foeAction();plate(55,100);meAction();plate(55,48);plate();plate()}")
    info=js("[logRows().length,rank().opponent?.item,rank().speedText,S.tracker.turn,document.body.innerText]")
    assert info[:2]==[3,'Choice Scarf'], info
    assert js("logRows().every(x=>x.origin==='화면') && !S.foe.item && !S.foe.choiceMove && !S.foe.points")
    assert js("S.tracker.rivals.Gyarados.moves.join()==='Waterfall'")
    assert js("RivalPanel.informed(S.foe).liveFit.likelyRepeat==='Waterfall'")
    bounds()
    print('Live attack messages, both HP bars and action order →',info[:4])
    click('rival')
    page.set_viewport_size({'width':348,'height':305})
    assert '관측 3건' in js("el('veil').innerText")
    assert page.locator('.rv-body ol li').count()>0
    bounds()
    click('rvForm')
    bounds()
    click('back')
    click('back')
    js("()=>{window.knownBulk=rank().opponent.points;recall('Lucario',100);render()}")
    assert js("""()=>{
      const ctx=RivalPanel.decorate(ForecastPanel.context());
      const target=TurnForecast.roster(ctx).targets.find(t=>t.species==='Gyarados');
      return !!target?.liveFit && !S.seen.Gyarados.liveFit &&
        JSON.stringify(Coach.opponent(target).foe.points)===JSON.stringify(knownBulk);
    }""")
    js("()=>{recall('Gyarados',48);render()}")
    assert js("JSON.stringify(rank().opponent.points)===JSON.stringify(knownBulk)")
    assert js("rank().opponent.item==='Choice Scarf' && !RivalPanel.informed(S.foe).liveFit.likelyRepeat")
    js("()=>{restart();plate();plate(55);foeAction()}")
    assert js("logRows().length===1 && logRows()[0].side==='foe'")
    js("readMsg('급소에 맞았다!')")
    assert js("!logRows().length")
    js("()=>{restart();plate();foeAction();plate(62);plate(55)}")
    assert js("!logRows().length")
    js("()=>{restart();plate();foeAction();plate(0)}")
    assert js("!logRows().length")
    js("()=>{restart();plate();foeAction();fname='Lucario';plate(55,100)}")
    assert js("!logRows().length && !S.tracker.rivals?.Lucario")
    js("()=>{restart();plate();readMsg('상대 갸라도스의 폭포오르기!',70);plate(55,100)}")
    assert js("!logRows().length")
    js("()=>{restart();plate();S.autoMessages=false;foeAction();plate(55,100)}")
    assert js("!logRows().length")
    js("()=>{restart();plate();readMsg('한카리아스의 공격이 크게 올라갔다!');readMsg('상대 갸라도스의 방어가 떨어졌다!');plate()}")
    assert js("mine().boosts.atk===2 && S.foe.boosts.def===-1 && !logRows().length")
    assert not errors,errors
    ctx.close()
    print('Delayed message, critical hit, ambiguous HP, KO, switch, low confidence, disabled reads and live ranks passed.')


if __name__ == '__main__':
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.environ.get('CHROME'))
        run(b)
        b.close()
