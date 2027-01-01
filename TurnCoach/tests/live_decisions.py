"""Inspect live choices, pending rank edits, KO notices and finish on an isolated APK."""
import os
from pathlib import Path

from playwright.sync_api import sync_playwright
from upgrade_ui import ROOT, URL, session


def run(browser):
    app = os.getenv('QA_APK', ROOT / 'dist/TurnCoach-1.14.10.apk')
    ctx, page, js, click, _, errors = session(browser, app)
    ctx.add_init_script("""window.Turn={
        expand:()=>{},pause:v=>{window.paused=v},ready:()=>{},keyboard:()=>{}
    }""")
    page.goto(URL + '?live')
    page.set_viewport_size({'width': 258, 'height': 187})
    js("""()=>{
        window.reset=()=>{
            S.team=exampleTeam();
            S.active=0; resetBattle(); expanded=false;
            S.example=false; S.source='직접 입력'; S.autoTurns=true; S.autoMessages=true;
            S.foe=blank('Lucario',100); waiting=false; save(); render();
        };
        window.raiseAtk='한카리아스의 공격이 크게 올라갔다!';
        window.raiseSpA='상대 루카리오의 특수공격이 크게 올라갔다!';
        window.down='한카리아스는 쓰러졌다!';
        window.signal=(text,score=99)=>TrackPanel.process(text,score,false);
        window.mon=(species,moves,hpPercent=100,extra={})=>({
            species,moves,hpPercent,points:{},nature:'Serious',item:'none',
            ability:sp(species).abilities[0],selected:true,...extra
        });
        window.reserves=()=>[mon('Dragonite',['Extreme Speed','Ice Spinner'],100,{ability:'Multiscale'}),
            mon('Snorlax',['Body Slam'])];
        window.first=()=>rank().actions[0];
        reset();
    }""")

    def compact(name):
        assert js("document.documentElement.scrollHeight<=innerHeight"), name
        assert js("document.documentElement.scrollWidth<=innerWidth"), name
        if os.getenv('QA_DIR'):
            page.locator('.compact').screenshot(path=str(Path(os.environ['QA_DIR']) / (name + '.png')))
        assert not errors, errors

    def toast():
        return page.locator('#toast').text_content()

    def controls():
        return page.locator('.triple button').all_text_contents()

    assert controls() == ['일시 정지', '선출 인식', '상세 · 수정']
    click('hold')
    assert controls() == ['인식 재개', '선출 인식', '대전 종료']
    assert js("paused && held && !ReplayPanel.phase()")
    compact('paused')
    click('finish')
    assert js("modal==='finish' && !ReplayPanel.phase()")
    click('back')
    assert js("held && paused && !ReplayPanel.phase()")
    click('hold')
    assert js("!paused && !held")
    click('hold')
    click('finish')
    page.fill('#rpMemo', '테스트')
    page.select_option('#rpResult', 'win')
    click('bookFinish')
    page.wait_for_selector('#veil', state='hidden')
    assert js("ReplayPanel.phase() && S.tracker.book.result==='win' && paused")
    assert js("MatchBook.get(S.tracker.book.id).then(x=>x.note==='테스트')")
    assert page.locator('[data-a="iconScan"]').inner_text() == '선출 인식'
    js("()=>{reset();S.team[2].selected=false;render()}")
    assert page.locator('.recommend b').inner_text() == '선출 인식'
    print('Paused overlay, cancel, resume, archive and both team preview controls passed')

    js("()=>{reset();signal(raiseAtk,76);signal(raiseSpA,70)}")
    assert page.locator('.tc-mini').inner_text() == '확인'
    click('state','own')
    page.locator('#veil summary').last.click()
    page.select_option('#rankatk', '2')
    click('saveState')
    click('track')
    assert page.locator('.tc-pending input').count() == 1
    assert '루카리오' in page.locator('.tc-pending').inner_text()
    click('trackAccept')
    click('back')
    assert js("mine().boosts.atk===2 && S.foe.boosts.spa===2")
    js("()=>{signal(raiseAtk);signal(raiseSpA)}")
    assert js("mine().boosts.atk===2 && S.foe.boosts.spa===2")
    js("""()=>{
        reset();signal(raiseAtk,75);signal(raiseAtk);
        window.originalTime=Date.now;
        Date.now=()=>originalTime()+12000;
        signal(raiseAtk);Date.now=originalTime;
    }""")
    assert js("mine().boosts.atk===2 && rank().actions.some(a=>a.detail.includes('내 공격 +2'))")
    assert page.locator('.tc-mini').inner_text() == '1턴'
    js("()=>{actions.nextTurn();signal(raiseAtk)}")
    assert js("mine().boosts.atk===4")
    js("()=>{actions.nextTurn();signal(raiseAtk);actions.nextTurn();signal(raiseAtk)}")
    assert '최대 랭크' in toast() and '+6' in toast()
    js("()=>{signal('모든 상태가 원래대로 되돌아왔다!');signal(raiseAtk)}")
    assert js("mine().boosts.atk===2")
    js("()=>{S.team[1].boosts={def:6};activate(1);render()}")
    assert js("!mine().boosts.def && !S.team[0].boosts.atk")
    print('Pending relative changes, manual override, delay, fresh turn, cap, reset and bench passed')

    js('()=>{reset();signal(down,72)}')
    assert '내 한카리아스 기절 추정' in toast()
    js('()=>{signal(down)}')
    assert '내 한카리아스 기절' in toast() and '다음 출전' in toast()
    assert js("rank().forcedReplacement && mine().hpPercent===0")
    assert page.locator('.tc-mini').inner_text() == '1턴'
    js("""()=>{reset();signal(down,70);observeHP(mine(),0,'내');save();render();signal(down)}""")
    assert '내 한카리아스 기절' in toast() and '다음 출전' in toast()
    assert page.locator('.tc-mini').inner_text() == '1턴'
    assert js("S.tracker.log.filter(x=>x.text.includes('기절')).length===1")
    compact('faint')
    js("()=>TrackPanel.process(down,100,true)")
    click('trackAccept')
    assert '한카리아스 기절' in toast() and '이미 HP 0' in toast()
    click('back')
    js("()=>{reset();signal('상대 루카리오는 쓰러졌다!')}")
    assert '상대 루카리오 기절' in toast() and '상대 후속 대기' in toast()
    js("()=>{reset();S.team.slice(1).forEach(p=>BattleState.hp(p,0));signal(down)}")
    assert '패배' in toast()
    print('Faint from OCR, duplicate HP, uncertain text, opponent and last reserve passed')

    js("""()=>{
        reset();
        S.team=[mon('Meowscarada',['Flower Trick','Knock Off'],40),...reserves()];
        S.foe=mon('Rotom-Heat',['Overheat'],35);render();
    }""")
    assert js("first().name==='Knock Off' && first().choice==='chance'")
    assert page.locator('.recommend small').inner_text().count('선공 1타 가능') == 1
    compact('attack')
    js("()=>{S.foe.hpPercent=30;render()}")
    assert '선공 1타 예상' in page.locator('.recommend small').inner_text()
    js("""()=>{
        S.team=[mon('Garchomp',['Earthquake','Rock Slide'],43),...reserves()];
        S.foe=mon('Gengar',['Shadow Ball'],40);render();
    }""")
    assert js("first().name==='Dragonite' && first().choice==='counter'")
    assert '행동 전 기절 대비' in page.locator('.recommend small').inner_text()
    compact('switch')
    click('unfold')
    assert '망나뇽' in page.locator('.hero').inner_text()
    assert '아이스스피너' in page.locator('.hero').inner_text()
    js("()=>{signal('한카리아스의 스피드가 올라갔다!')}")
    assert js("first().name==='Earthquake' && first().choice==='finish'")
    assert '선공 1타' in page.locator('.hero').inner_text()
    js("""()=>{
        reset();
        S.team=[mon('Dragonite',['Extreme Speed','Ice Spinner'],20,
                     {ability:'Multiscale',points:{atk:32,spe:32}}),
                 mon('Snorlax',['Body Slam']),mon('Gengar',['Shadow Ball'])];
        S.foe={...blank('Gyarados',33),boosts:{spe:1}};
        render();
    }""")
    assert js("first().name==='Snorlax' && first().choice==='counter'")
    assert js("rank().opponent.points.hp===31 && rank().opponent.points.def===20")
    assert '공격형이면' not in page.locator('.recommend small').inner_text()
    compact('usage')
    js("""()=>{
        const me=mon('Garchomp',['Dragon Claw'],100,{nature:'Jolly',points:{hp:2,atk:32,spe:32}});
        const foe=blank('Gyarados',100);
        const row={kind:'damage',me,foe,field:{},side:'own',move:'Dragon Claw',before:100,after:48};
        S.tracker.rivals={Gyarados:{rows:[row],moves:[]}};
        render();
    }""")
    assert js("first().name==='Extreme Speed' && first().choice==='chance' && !S.foe.points")
    assert '선공 1타 가능' in page.locator('.recommend small').inner_text()
    compact('recalibrated')
    js("()=>{delete S.tracker.rivals;render()}")
    assert js("first().choice==='counter'")
    js("()=>{S.foe.hpPercent=23;render()}")
    assert js("first().name==='Extreme Speed' && first().choice==='finish'")
    click('unfold')
    assert '사용률 1위 배분' in page.locator('.hero').inner_text()
    js("()=>{S.foe.hpPercent=33;S.foe.points={hp:2,atk:32,spe:32};render()}")
    assert js("first().choice==='finish'")
    assert '직접 입력' in page.locator('.hero').inner_text()
    js("()=>{S.foe.points={hp:31,atk:15,def:20};render()}")
    assert js("first().kind==='switch' && first().choice==='counter'")
    print('Priority finish and explicit bulk correction passed in the floating overlay')
    assert not errors, errors
    print('Live finish, possible finish, survival switch and speed boost reranking passed')
    ctx.close()


if __name__ == '__main__':
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=os.getenv("CHROME"), args=['--disable-gpu'])
        run(b)
        b.close()
