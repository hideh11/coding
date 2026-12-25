'use strict';
self.window = self;
importScripts('data.js', 'engine.bundle.js', 'prior.js', 'coach.js', 'rl.js', 'trio.js');
self.onmessage = ({ data: { team, preview } }) => {
  try {
    BattleEngine.setData(CHAMPIONS_DATA);
    const all = Trio.rank(team, preview);
    postMessage({ total: all.length, rows: all.slice(0, 3) });
  } catch (e) {
    postMessage({ error: e.message });
  }
};
