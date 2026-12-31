"""Offline OCR worker smoke test with synthetic Korean battle messages.

Use CHROME for a Chromium binary. Supply QA_APK to exercise the packaged
assets, or QA_OCR_DIR for staged tc-ocr-core.js and tc-ocr-ko.js. Without
either, only lifecycle/error checks run. Requires a Korean font for canvas.
"""
import os
from pathlib import Path
from urllib.parse import urlsplit
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1] / "web"
APK = os.environ.get("QA_APK")
OCR = os.environ.get("QA_OCR_DIR")
URL = "https://turncoach.invalid/index.html"


def asset(name):
    if APK:
        with ZipFile(APK) as apk:
            return apk.read("assets/" + name)
    folder = Path(OCR) if OCR and name.startswith("tc-ocr-") else ROOT
    return (folder / name).read_bytes()


def run(browser):
    page = browser.new_page()
    errors, requested = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def serve(route):
        url = urlsplit(route.request.url)
        name = url.path.lstrip("/")
        allowed = {"index.html", "data.js", "event-text.js", "message-reader.js",
                   "message-worker.js", "tc-ocr-core.js", "tc-ocr-ko.js", "ocr-license.js"}
        if url.netloc != "turncoach.invalid" or url.scheme != "https" or name not in allowed:
            errors.append(route.request.url)
            route.abort()
            return
        requested.append(name)
        body = asset(name)
        if name == "index.html":
            # Preserve the app CSP, but load only the OCR stack.
            body = body.split(b"<title>")[0] + b"</head><body>"
            for script in ("data.js", "event-text.js", "ocr-license.js", "message-reader.js"):
                body += f'<script src="{script}"></script>'.encode()
            route.fulfill(body=body + b"</body>", content_type="text/html; charset=UTF-8")
        else:
            route.fulfill(body=body, content_type="application/javascript; charset=UTF-8")

    page.route("**/*", serve)
    page.add_init_script("window.Turn = {}")
    page.goto(URL)
    js = page.evaluate
    assert js("window.HAS_MESSAGE_OCR")
    js("""() => {
        window.ctx={team:[{species:'Garchomp',item:'Choice Scarf',selected:true,
            moves:['Earthquake','Protect','Swords Dance','Dragon Claw']}],active:0,foe:{species:'Gengar'}};
        window.draw=(words,width=1200)=>{
            const c=document.createElement('canvas');
            c.width=width;
            c.height=Math.round(width*9/16);
            const g=c.getContext('2d');
            g.scale(width/1200,width/1200);
            g.fillStyle='#363351';
            g.fillRect(0,0,1200,675);
            g.fillStyle='#fff';
            g.font='24px "Noto Sans CJK KR", sans-serif';
            words.split('/').forEach((line,i)=>g.fillText(line,192,522+i*34));
            return c;
        };
        window.frame=draw('한카리아스가/쓰러졌다!');
        window.original=Worker;
        window.workers=[];
        window.Worker=class {
          constructor(){ workers.push(this); }
          postMessage(){ }
          terminate(){ this.terminated=true; }
          deliver(text,conf){ this.onmessage({data:{text,conf}}); }
        };
        window.reader=MessageReader;
    }""")
    # Skip blank images and a concurrent read. A late message from an old
    # battle may neither leak through reset() nor resolve a newer request.
    assert js("reader.read(draw(''))") is None
    assert js("workers.length") == 0
    js("() => {reader.reset();window.old=reader.read(frame)}")
    assert js("reader.read(frame)") is None
    js("reader.reset()")
    assert js("old") is None
    assert js("workers[0].terminated")
    js("""() => {
        window.current=reader.read(frame);
        workers[0].deliver('상대 팬텀이 쓰러졌다!',100);
        workers[1].deliver('비가 내리기 시작했다!',94);
    }""")
    assert js("current") == {"text": "비가 내리기 시작했다!", "conf": 94}
    assert js("reader.read(draw('눈이 내리기 시작했다!'))") is None
    page.wait_for_timeout(480)
    assert js("reader.read(frame)") is None
    js("""() => {
        window.current=reader.read(frame,true);
        workers[1].deliver('상대 팬턴이 쓰러졌다!',98);
    }""")
    suggested = js("current")
    assert suggested["conf"] < 85 and suggested["text"] == "상대 팬텀이 쓰러졌다!"
    js("""() => {
        window.current=reader.read(frame,true);
        workers[1].deliver('한카리아스의\\n칼줌!',98);
    }""")
    assert js("current.then(o=>o.conf<85 && EventText.parse(o.text,ctx)[0].value==='Swords Dance')")
    js("""() => {
        window.current=reader.read(frame,true);
        workers[1].deliver('상대 팬텀의\\n새도볼!',98);
    }""")
    assert js("current.then(o=>o.conf<85 && EventText.parse(o.text,ctx)[0].value==='Shadow Ball')")
    # Only identical readings (apart from whitespace) can promote a low
    # confidence stat limit. Never change the actor, stat or sign silently.
    for message, value in [
        ("한카리아스의 특수공격은 더 이상 올라가지 않는다!", 6),
        ("한카리아스의 특수공격은 더 오를 수 없다!", 6),
        ("한카리아스의 특수공격이 더 떨어지지 않는다!", -6),
        ("한카리아스의 특수공격이 올랐다!", 1),
        ("한카리아스의 특수공격이 내려갔다!", -1),
    ]:
        result = js("""async message => {
            const reading=reader.read(frame,true);
            workers[1].deliver(message,72);
            const retry=reader.busy;
            workers[1].deliver(message.replace('특수공격', '특수 공격'),96);
            const out=await reading;
            const [e]=EventText.parse(out.text,ctx);
            return [retry,out.conf,e.key,e.value,!!e.absolute];
        }""", message)
        assert result == [True, 96, 'spa', value, abs(value) == 6], (message, result)
    assert js("""async () => {
        const reading=reader.read(frame,true);
        workers[1].deliver('한카리아스의 특수방어는 더 올라가지 않는다!',81);
        workers[1].deliver('한카리아스의 특수공격은 더 올라가지 않는다!',99);
        const out=await reading;
        return out.conf<80 && EventText.parse(out.text,ctx)[0].key==='spd';
    }""")
    assert js("""async () => {
        const team=[{species:'Floette-Mega',selected:true,moves:['Calm Mind']}];
        const reading=reader.read(frame,true);
        workers[1].deliver('플라테의 특수방어가 더 올라가지 않는다!',94);
        workers[1].deliver('플라엣테의 특수방어가 더 올라가지 않는다!',99);
        const out=await reading;
        const [e]=EventText.parse(out.text,{...ctx,team});
        return out.conf<80 && e.key==='spd' && e.absolute && e.value===6;
    }""")
    assert js("""async () => {
        const reading=reader.read(frame,true);
        workers[1].deliver('플라테의 명상!',94);
        return (await reading).text==='플라테의 명상!';
    }""")
    # A second pass may fix a short name, but must never silently change
    # sides or promote a repaired spelling to automatic confirmation.
    js("""() => {
        window.current=reader.read(frame,true);
        workers[1].deliver('상대 펌의\\n새도볼!',73);
        workers[1].deliver('상대 팬텀의\\n섀도볼!',96);
    }""")
    assert js("current.then(o=>o.conf<85 && EventText.parse(o.text,ctx)[0].side==='foe')")
    js("""() => {
        window.current=reader.read(frame,true);
        workers[1].deliver('상대 펌의\\n새도볼!',73);
        workers[1].deliver('한카리아스의\\n지진!',99);
    }""")
    assert js("current.then(o=>EventText.parse(o.text,ctx).length===0)")
    js("""() => {
        window.current=reader.read(frame,true);
        workers[1].deliver('연습생과의\\n승부에서 졌다!',98);
    }""")
    assert js("current.then(o=>!o.text.includes('연습생') && EventText.parse(o.text,ctx)[0].value==='loss')")
    js("""() => {
        window.logFrame=draw('');
        const g=logFrame.getContext('2d');
        g.fillStyle='#322496';g.fillRect(90,40,1020,560);
        g.fillStyle='#584db6';g.fillRect(90,20,1020,54);
        g.fillStyle='#fff';g.fillText('한카리아스',435,509);
        g.fillText('HP 82% → 0%',435,544);
    }""")
    page.wait_for_timeout(480)
    assert js("reader.read(logFrame)") is None
    js("""() => {
        window.current=reader.read(logFrame,true);
        workers[1].deliver('한카리아스\\nHP 82% → 0%',97);
    }""")
    assert js("current.then(out=>out.conf<85&&EventText.parse(out.text,ctx)[0].kind==='faint')")
    js("""() => {
        window.current=reader.read(frame,true);
        workers[1].onerror({preventDefault(){}});
    }""")
    assert js("current") is None
    assert js("workers[1].terminated")
    assert js("reader.read(frame)") is None
    js("() => {reader.reset();window.Worker=original;window.HAS_MESSAGE_OCR=false}")
    assert js("reader.read(frame,true)") is None
    js("window.HAS_MESSAGE_OCR=true")
    js("""()=>{
      window.Worker=class {
        constructor(){window.worker=this}
        postMessage(){}
        terminate(){}
        deliver(text){this.onmessage({data:{text,conf:94}})}
      };
      window.first=reader.read(draw('상대 나인테일의/오로라베일!'),false,true);
    }""")
    page.wait_for_timeout(440)
    js("""()=>{
      window.second=reader.read(draw('상대는 오로라베일로/물리공격과 특수공격에 강해졌다!'),false,true);
      worker.deliver('상대 나인테일의 오로라베일!');
      worker.deliver('상대는 오로라베일로 물리공격과 특수공격에 강해졌다!');
    }""")
    assert js("first.then(v=>v.text.includes('나인테일'))")
    assert js("second.then(v=>EventText.parse(v.text,ctx)[0].key==='isAuroraVeil')")
    js("()=>{reader.reset();window.first=reader.read(frame,false,true)}")
    page.wait_for_timeout(440)
    js("()=>{window.second=reader.read(draw('비가 내리기 시작했다!'),false,true);reader.reset();window.Worker=original}")
    assert js("Promise.all([first,second])") == [None, None]
    print("OCR lifecycle, duplication, review, failure and battle reset checks passed")
    if APK or OCR:
        messages = [
            ("한카리아스가/쓰러졌다!", 1200, [["faint", "", True]]),
            ("한카리아스의/공격과 스피드가 크게 올라갔다!", 1200,
             [["boost", "atk", 2], ["boost", "spe", 2]]),
            ("비가 내리기 시작했다!", 960, [["weather", "", "Rain"]]),
            ("발밑에 풀이 무성해졌다!", 1200, [["terrain", "", "Grassy"]]),
            ("상대의 발밑에/독압정이 뿌려졌다!", 1200, [["side", "toxicSpikes", True]]),
            ("한카리아스의/지진!", 1200, [["move", "", "Earthquake"]]),
            ("한카리아스의/칼춤!", 1200, [["move", "", "Swords Dance"]]),
            ("한카리아스의/드래곤클로!", 1200, [["move", "", "Dragon Claw"]]),
            ("구애스카프의 효과로/지진밖에 쓸 수 없다!", 1200, [["lock", "", "Earthquake"]]),
            ("트레이너와의/승부에서 이겼다!", 1200, [["end", "", "win"]]),
            ("트레이너와의/승부에서 졌다!", 1200, [["end", "", "loss"]]),
            ("트레이너와의/승부에서 비겼다!", 1200, [["end", "", "draw"]]),
            ("항복으로 대전이 중지되었습니다.", 1200, [["end", "", "unknown"]]),
            ("상대 팬텀의/섀도볼!", 960, [["move", "", "Shadow Ball"]]),
            ("상대 루카리오의/인파이트!", 960, [["move", "", "Close Combat"]]),
            ("상대 루카리오의/공격은 더 이상 내려가지 않는다!", 1200, [["boost", "atk", -6]]),
            ("플라엣테의/특수공격과 특수방어가 함께 올라갔다!", 1200,
             [["boost", "spa", 1], ["boost", "spd", 1]]),
            ("플라엣테의/특수방어가 더 올라가지 않는다!", 1200, [["boost", "spd", 6]]),
            ("플라엣테의/특수공격과 특수방어는 더 이상 올라가지 않는다!", 1200,
             [["boost", "spa", 6], ["boost", "spd", 6]]),
        ]
        for index, (message, width, expected) in enumerate(messages):
            if message.startswith("상대 루카리오"):
                js("ctx.foe={species:'Lucario'}")
            if message.startswith("플라엣테"):
                js("ctx.team=[{species:'Floette-Mega',selected:true,moves:['Calm Mind','Moonblast']}]")
            result = js("""async ([message,width,manual])=>{
              const out=await reader.read(draw(message,width),manual);
              const events=EventText.parse(out?.text,ctx).map(e=>[e.kind,e.key,e.value]);
              return {out,events};
            }""", [message, width, index != 0])
            assert result["events"] == expected, (message, result)
            assert 0 <= result["out"]["conf"] <= 100
            if expected[0][0]=="end":
                assert "트레이너" not in result["out"]["text"]
        for name in ("message-worker.js", "tc-ocr-core.js", "tc-ocr-ko.js"):
            assert requested.count(name) == 1, requested
        print(f"Offline Korean OCR passed for {len(messages)} synthetic frames")
    else:
        print("No QA_APK or QA_OCR_DIR specified. Live OCR smoke test skipped.")
    js("reader.reset()")
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get("CHROME"))
        run(browser)
        browser.close()

