"""Time current-matchup rollouts with one Chromium Worker, using only APK code.

QA_APK selects the packaged Android release. CHROME selects the Chromium binary.
Example: python3 -B tests/preview_benchmark.py --games 10 30 --picks 3
A single trial runs each candidate once, with the same seed and opposing trio
across all candidates. Counts are cumulative. The emulator is the bundled
training simulator, not the live advice UI or a human-opponent predictor.
"""
import argparse
import json
import os
from pathlib import Path
from urllib.parse import urlsplit
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]

WORKER = r"""
'use strict';
self.window = self;
self.onmessage = ({data: {own, opponent, counts, picks, seed}}) => {
  try {
    const start = performance.now();
    importScripts('rl.js', 'base-policy.js', 'state-models.js', 'data.js', 'engine.bundle.js',
      'prior.js', 'coach.js', 'replacement.js', 'forecast-data.js', 'state-features.js',
      'forecast.js', 'sim-runtime.js', 'trio.js', 'league-data.js');
    BattleEngine.setData(CHAMPIONS_DATA);
    const byId = id => LEAGUE.teams.find(t => t.id === id);
    const team = byId(own), foe = byId(opponent);
    if (!team || !foe || team === foe) throw Error('Select two distinct built-in team IDs');
    // The only overrides are the six-member opponent pool and our preview
    // choice. Keep both six-slot public previews, seeded opponent selection,
    // fog of war, action policy, switches and complete battles unchanged.
    const native = self.LocalPS;
    let selected;
    self.LocalPS = {...native, teams:[foe], preview(t, other, rng, flavor) {
      return t.id === 'own' ? selected : native.preview(t,other,rng,flavor);
    }};
    importScripts('play-local.js');
    const policy = TurnRL.validate(STATE_MODELS.policy), forecast = STATE_MODELS.forecast;
    LocalPlay.checkParty(team.sets);
    LocalPlay.checkParty(foe.sets);
    const ready = performance.now();
    const rows = Trio.rank(team.sets, foe.sets.map(s => s.species));
    const candidates = rows.slice(0, picks).map(r => r.pick.map(i => i+1).join(''));
    if (new Set(candidates).size !== picks) throw Error('Missing candidate selections');
    const ranked = performance.now();
    let turns=0, capped=0, fallbackGames=0, games=0;
    const opponentPicks = new Set();
    for (let i=0; i < counts[counts.length-1]; ++i) {
      let opp;
      for (selected of candidates) {
        const game = LocalPlay.game({party: team.sets, seed:seed+i, policy, forecast,
                                     baseline:forecast, epsilon:0});
        if (game.o !== opponent || game.pick !== selected || !game.turns ||
            !['W','D','L'].includes(game.outcome) || (opp && game.opick !== opp))
          throw Error('Mismatched game');
        opp = game.opick;
        opponentPicks.add(opp);
        turns += game.turns;
        capped += game.cap;
        fallbackGames += Number(game.fallback > 0);
        games++;
      }
      if (counts.includes(i+1)) {
        const done = performance.now();
        postMessage({own, opponent, seed, picks, perPick:i+1, games, turns, capped, fallbackGames,
                     opponentPicks:opponentPicks.size, available:rows.length,
                     loadMs:ready-start, rankMs:ranked-ready, playMs:done-ranked,
                     msPerGame:(done-ranked)/games, msPerTurn:(done-ranked)/turns,
                     final:i+1===counts[counts.length-1]});
      }
    }
  } catch(e) {postMessage({error:String(e), stack:e.stack});}
};
"""

PAGE = r"""
config => new Promise((resolve, reject) => {
  const start = performance.now();
  const w = new Worker('benchmark.js');
  w.addEventListener('error', e => {w.terminate();reject(Error(e.message));});
  w.onmessage = ({data}) => {
    if (data.error) {w.terminate();reject(Error(data.error+' '+data.stack));return;}
    data.wallMs = performance.now()-start;
    console.log(JSON.stringify(data));
    if (data.final) {w.terminate();resolve(data.games);}
  };
  w.postMessage(config);
})
"""


def run(browser, apk, args):
    with ZipFile(apk) as archive:
        scripts = {n[7:]: archive.read(n) for n in archive.namelist()
                   if n.startswith('assets/') and n.endswith('.js')}
    scripts['benchmark.js'] = WORKER.encode()
    context = browser.new_context()

    def route_handler(route):
        uri = urlsplit(route.request.url)
        if uri.scheme == 'https' and uri.hostname == 'turncoach.invalid':
            if uri.path == '/':
                return route.fulfill(body='<!doctype html>', content_type='text/html')
            if uri.path[1:] in scripts:
                return route.fulfill(body=scripts[uri.path[1:]], content_type='application/javascript')
        route.abort()

    context.route('**/*', route_handler)
    page = context.new_page()
    page.goto('https://turncoach.invalid/')
    page.on('console', lambda m: print(m.text, flush=True) if m.type == 'log' else None)
    for pair in args.pairs:
        own, opponent = pair.split(':')
        config = dict(own=own, opponent=opponent, counts=sorted(set(args.games)),
                      picks=args.picks, seed=args.seed)
        completed = page.evaluate(PAGE, config)
        if completed != max(args.games) * args.picks:
            raise RuntimeError('Incomplete test run')
    context.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--picks', type=int, default=3)
    parser.add_argument('--games', type=int, nargs='+', default=[10, 30])
    parser.add_argument('--pairs', nargs='+', default=['N023:N115', 'N089:N029', 'N039:N018'])
    parser.add_argument('--seed', type=int, default=20261227)
    args = parser.parse_args()
    if min(args.games) < 1 or not 1 <= args.picks <= 60:
        parser.error('Specify positive game counts and 1 to 60 picks.')
    apk = Path(os.environ['QA_APK']) if os.getenv('QA_APK') else max(
        (ROOT/'dist').glob('TurnCoach-*.apk'), key=lambda f: f.stat().st_mtime)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=['--disable-gpu'])
        try:
            print(json.dumps(dict(apk=apk.name, chromium=browser.version)), flush=True)
            run(browser, apk, args)
        finally:
            browser.close()


if __name__ == '__main__':
    main()
