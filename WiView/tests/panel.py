"""Exercise the actual embedded UI with only the phone and scrcpy stubbed out."""
import os
from pathlib import Path
import subprocess
import tempfile
import time
from playwright.sync_api import sync_playwright, expect

def suite(url):
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM") or None,
                                     args=["--no-zygote", "--single-process", "--disable-gpu"])
        page = browser.new_page(viewport={"width": 1280, "height": 850})
        page.set_default_timeout(10000)
        failures = []
        page.on("pageerror", lambda exc: failures.append(str(exc)))
        page.on("console", lambda msg: failures.append(msg.text) if msg.type == 'error' else None)
        page.goto(url)
        el = page.locator
        expect(el("#pair")).to_be_visible()
        assert "#" not in page.url
        def screenshot(name):
            if os.getenv("WIVIEW_SHOTS"):
                page.screenshot(path=str(Path(os.getenv("WIVIEW_SHOTS"))/(name+".png")), full_page=True)
        screenshot("main")
        for w in [360, 800, 1024, 1280]:
            page.set_viewport_size({"width":w, "height":830})
            assert page.evaluate("document.body.scrollWidth <= innerWidth")
            if w == 360:
                screenshot("small")
        el("#guideBtn").click()
        expect(el("#guide")).to_be_visible()
        el("#closeGuide").click()
        el("[data-tab=scan]").click()
        el("#generate").click()
        expect(el("#qrCode")).to_be_visible()
        assert el("#qrCode").evaluate("x=>x.width") == 222
        el("[data-tab=pair]").click()
        el("#pairAddress").fill("192.168.10.21:41200")
        el("#code").fill("111111")
        el("#pair button").click()
        expect(el("#message")).to_contain_text("실패")
        expect(el("#code")).to_have_value("")
        el("#code").fill("012345")
        el("#pair button").click()
        expect(el("#again")).to_be_visible()
        expect(el("#address")).to_have_value("192.168.10.21:")
        screenshot("paired")
        el("#address").fill("192.168.10.21:42511")
        el("[data-q=light]").click()
        el("#input").select_option("uhid")
        el("#topmost").check()
        el("#audio").check()
        el("#again .primary").click()
        expect(el("#live")).to_be_visible()
        expect(el("#input")).to_be_disabled()
        screenshot("running")
        el("#stop").click()
        expect(el(".device").first).to_contain_text("Test Android")
        el("#input").select_option("view")
        el("#again .primary").click()
        expect(el("#live")).to_be_visible()
        el("#disconnectLive").click()
        expect(el("#devices .empty")).to_be_visible()
        el("#quit").click()
        expect(el("#heading")).to_contain_text("종료")
        assert not failures, failures
        browser.close()

if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as root:
        path = Path(root)/"test.url"
        p = subprocess.Popen(["go", "test", "-buildvcs=false", "-count=1", "-run", "^TestPanelFixture$", "."],
                             cwd=Path(__file__).resolve().parents[1], env={**os.environ,"WIVIEW_FIXTURE_URL_FILE":str(path)})
        try:
            for _ in range(600):
                if path.exists() and path.stat().st_size:
                    break
                assert p.poll() is None
                time.sleep(.1)
            suite(path.read_text())
            assert p.wait(timeout=12)==0
            print("Panel flow OK")
        finally:
            if p.poll() is None:
                p.terminate()
