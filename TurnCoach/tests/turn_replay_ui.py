"""Turn boundaries in OCR batches, including the journal and replay training inputs.

Run with python -B tests/turn_replay_ui.py. QA_APK and CHROME override the
packaged app and Chromium executable. No device data or network is needed.
"""
import os
import unittest
from urllib.parse import urlsplit
from zipfile import ZipFile

from playwright.sync_api import sync_playwright
from device_ui import ROOT, URL, TYPES


class TurnReplay(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with ZipFile(os.getenv('QA_APK', ROOT / 'dist/TurnCoach-1.14.10.apk')) as apk:
            cls.assets = {k[7:]: apk.read(k) for k in apk.namelist() if k.startswith('assets/')}
        pw = sync_playwright().start()
        cls.addClassCleanup(pw.stop)
        cls.browser = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=['--disable-gpu'])
        cls.addClassCleanup(cls.browser.close)

    def serve(self, route):
        url = urlsplit(route.request.url)
        name = url.path[1:]
        if url.scheme != 'https' or url.hostname != 'turncoach.invalid' or name not in self.assets:
            self.errors.append('unexpected request')
            return route.abort()
        route.fulfill(body=self.assets[name], content_type=TYPES[name.rsplit('.', 1)[1]])

    def setUp(self):
        self.errors = []
        context = self.browser.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
        self.addCleanup(context.close)
        context.route('**/*', self.serve)
        context.add_init_script('window.Turn={expand:()=>{},pause:()=>{},ready:()=>{},keyboard:()=>{}}')
        self.page = context.new_page()
        self.page.on('pageerror', lambda error: self.errors.append(str(error)))
        self.page.set_default_timeout(6500)
        self.page.goto(URL)
        self.js = self.page.evaluate
        # A synthetic, fully selected party in an isolated IndexedDB. Trick
        # Room expires on the boundary so the two pre-action vectors differ.
        self.js("""async () => {
          S.team = exampleTeam();
          S.active = 0;
          resetBattle();
          S.source = '직접 입력';
          S.example = false;
          S.foe = blank('Lucario', 78);
          mine().item = 'Choice Band';
          BattleState.change(S, 'weather', 'Rain', '직접');
          BattleState.change(S, 'isTrickRoom', true, '직접');
          S.tracker.timers.isTrickRoom.left = 1;
          await save();
          render();
        }""")

    def tearDown(self):
        self.assertEqual(self.errors, [])

    def message(self, text):
        self.js('text => TrackPanel.process(text, 99, false)', text)

    def state(self):
        return self.js('[S.tracker.turn, S.tracker.timers.weather?.left, !!S.field.isTrickRoom]')

    def check_record(self, turns, used):
        # MatchBook.get waits for the IndexedDB write queue. Inspect both the
        # event and its enclosing step. ReplayFit deliberately drops mismatches.
        row = self.js("""async () => {
          const row = await MatchBook.get(S.tracker.book.id);
          const fit = ReplayFit.collect(row);
          return {
            fixed: row.fixed, result: row.result, turns: row.turns,
            events: row.steps.flatMap(s => s.events.filter(e => e.action === 'own')
              .map(e => [s.turn, e.turn])),
            actions: (fit?.actions || []).map(a => [a.turn, a.label, a.delay, a.x[13]]),
            ends: row.steps.flatMap(s => s.events.filter(e => e.text.startsWith('대전 종료'))).length
          };
        }""")
        self.assertTrue(row['fixed'], row)
        self.assertEqual([row['result'], row['turns'], row['ends']], ['win', turns, 1], row)
        self.assertEqual(row['events'], [[n, n] for n in used], row)
        self.assertEqual(row['actions'], [[n, '지진', turns - n, int(n == 1)] for n in used], row)

    def test_move_before_transition(self):
        self.message('한카리아스의 지진!\n2턴째')
        self.assertEqual(self.state(), [2, 4, False])
        self.message('승부에서 이겼다!')
        self.check_record(2, [1])

    def test_repeated_move_and_header_in_one_capture(self):
        for _ in range(3):
            self.message('한카리아스의 지진!\n2턴째')
        self.assertEqual(self.state(), [2, 4, False])
        self.message('승부에서 이겼다!')
        self.check_record(2, [1])

    def test_new_move_is_not_deduplicated_against_previous_turn(self):
        self.message('한카리아스의 지진!')
        for _ in range(3):
            self.message('2턴째\n한카리아스의 지진!')
        self.assertEqual(self.state(), [2, 4, False])
        self.message('승부에서 이겼다!')
        self.check_record(2, [1, 2])

    def test_transition_before_move(self):
        self.message('2턴째\n한카리아스의 지진!')
        self.assertEqual(self.state(), [2, 4, False])
        self.message('승부에서 이겼다!')
        self.check_record(2, [2])

    def test_consecutive_identical_moves(self):
        for n in (1, 2, 3):
            if n > 1:
                self.message(f'{n}턴째')
            self.message('한카리아스의 지진!')
            self.message('한카리아스의 지진!')
        self.message('승부에서 이겼다!')
        self.check_record(3, [1, 2, 3])

    def test_skip_requires_confirmation_and_no_rewind(self):
        self.message('한카리아스의 지진!')
        self.message('4턴째')
        self.assertEqual(self.state(), [1, 5, True])
        self.js('actions.track()')
        self.page.locator('#veil [data-a="trackAccept"]').click()
        self.page.locator('#veil [data-a="back"]').first.click()
        self.assertEqual(self.state(), [4, 2, False])
        self.message('4턴째')
        self.message('2턴째')
        self.assertEqual(self.state(), [4, 2, False])
        self.message('한카리아스의 지진!')
        self.message('승부에서 이겼다!')
        self.check_record(4, [1, 4])

    def test_numbered_end_and_start_count_once(self):
        self.message('한카리아스의 지진!')
        for _ in range(2):
            self.message('1턴 종료!\n2턴 시작!')
        self.assertEqual(self.state(), [2, 4, False])
        self.message('한카리아스의 지진!')
        self.message('승부에서 이겼다!')
        self.check_record(2, [1, 2])

    def test_finish_takes_precedence_over_turn_end(self):
        final = '한카리아스의 지진!\n1턴 종료!\n승부에서 이겼다!'
        self.message(final)
        self.message(final)
        self.message('2턴째')
        self.assertEqual(self.state(), [1, 5, True])
        self.check_record(1, [1])


if __name__ == '__main__':
    unittest.main(verbosity=2)
