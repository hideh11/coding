'use strict';
/* Local unit tests, node >=18. Synthetic labels, no game captures required. */
const assert = require('node:assert/strict');
global.window = global;
const store = new Map();
Object.defineProperty(global, 'localStorage', {
  value: {
    getItem(k) {
      return store.get(k) || null;
    },
    setItem(k, v) {
      store.set(k, v);
    },
    removeItem(k) {
      store.delete(k);
    },
  },
});
require('../web/data.js');
require('../web/glyphs.js');
function restart() {
  delete require.cache[require.resolve('../web/vision.js')];
  require('../web/vision.js');
}
restart();
const width = 1280,
  height = 720;
const img = { width, height, data: new Uint8ClampedArray(4 * width * height) };
const rgb = (x, y, p) => img.data.set([...p, 255], 4 * (y * width + x));
function fill(x, y, w, h, p) {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) rgb(x + i, y + j, p);
}
function label(x, y, ko, hp, foe) {
  const [ratio, bits] = HUD_GLYPHS[ko],
    raw = Buffer.from(bits, 'base64');
  const bg = hp === 0 ? [68, 68, 71] : foe ? [197, 34, 96] : [94, 80, 214];
  fill(x - 8, y - 34, 180, 34, bg);
  fill(x, y, 166, 2, [238, 241, 255]);
  const w = Math.round(17 * ratio),
    h = 17;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = Math.floor((j * 12) / h) * 44 + Math.floor((i * 44) / w);
      const a = ((raw[k >> 1] >> (k & 1 ? 0 : 4)) & 15) / 15;
      rgb(
        x + 1 + i,
        y - (foe ? 30 : 27) + j,
        bg.map((v) => v + (255 - v) * a),
      );
    }
  fill(x + 7, y + 7, 151, 11, [61, 59, 72]);
  fill(
    x + 7,
    y + 7,
    Math.round((151 * hp) / 100),
    11,
    hp > 50 ? [60, 221, 51] : hp > 20 ? [245, 176, 28] : [246, 46, 72],
  );
}
function checkBlank(r) {
  assert.equal(r.foe.name, null);
  assert.equal(r.foe.hp, null);
  assert.equal(r.own.name, null);
  assert.equal(r.own.hp, null);
}
checkBlank(Vision.scan(img));
assert.equal(Vision.learn(img, {}, 'foe', 'Lucario'), false);
label(1050, 67, '루카리오', 100, true);
label(98, 646, '피카츄', 33, false);
const base = Vision.scan(img, { team: ['Pikachu', 'Garchomp'] });
assert.equal(base.foe.name, 'Lucario');
assert.equal(base.own.name, 'Pikachu');
assert.equal(base.foe.hp, 100);
assert.ok(Math.abs(base.own.hp - 33) <= 1);
assert.equal(Vision.scan(img, { team: ['Garchomp'] }).own.name, null);
assert.equal(Vision.scan(img, base.regions).foe.name, 'Lucario');
for (const hp of [1, 12, 20, 21, 39, 50, 51, 77, 100]) {
  label(1050, 67, '루카리오', hp, true);
  const r = Vision.scan(img);
  assert.ok(r.foe.hp != null && Math.abs(hp - r.foe.hp) <= 1, JSON.stringify(r.foe));
}
label(1050, 67, '루카리오', 0, true);
assert.equal(Vision.scan(img).foe.hp, 0);
img.data.fill(0);
label(1050, 67, '따라큐', 100, true);
const same = Vision.scan(img);
assert.equal(same.foe.name, null);
assert.ok(same.foe.candidates.includes('Mimikyu') && same.foe.candidates.includes('Mimikyu-Busted'));
assert.equal(Vision.learn(img, {}, 'foe', 'unknown-label'), false);
assert.ok(Vision.learn(img, {}, 'foe', 'Mimikyu'));
assert.equal(Vision.scan(img).foe.name, 'Mimikyu');
assert.equal(Vision.scan(img).foe.learned, true);
assert.equal(Vision.count(), 1);
assert.ok([...store.values()][0].length < 512);
restart();
assert.equal(Vision.scan(img).foe.name, 'Mimikyu');
assert.ok(Vision.learn(img, {}, 'foe', 'Mimikyu-Busted'));
assert.equal(Vision.count(), 1);
assert.equal(Vision.scan(img).foe.name, 'Mimikyu-Busted');
Vision.clear();
restart();
assert.equal(Vision.count(), 0);
assert.equal(Vision.scan(img).foe.name, null);
label(784, 67, '리자몽', 71, true);
const multi = Vision.scan(img);
assert.equal(multi.multiple, true);
checkBlank(multi);
img.data.fill(0);
label(500, 346, '루카리오', 45, true);
const moved = {
  foeName: { x: 496 / width, y: 314 / height, w: 142 / width, h: 21 / height },
  foeBar: { x: 507 / width, y: 353 / height, w: 151 / width, h: 8 / height },
};
checkBlank(Vision.scan(img));
const manual = Vision.scan(img, moved);
assert.equal(manual.foe.name, 'Lucario');
assert.equal(manual.foe.hp, 45);
fill(507, 353, 151, 8, [60, 60, 70]);
assert.equal(Vision.scan(img, moved).foe.hp, null);
fill(507, 353, 151, 8, [0, 0, 0]);
assert.equal(Vision.scan(img, moved).foe.hp, null);
img.data.fill(255);
checkBlank(Vision.scan(img));
console.log(
  'Vision OK | corner detection, team, HP, forms, persistence, doubles, manual regions, blank frames',
);
