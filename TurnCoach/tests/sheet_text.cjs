'use strict';
// Synthetic label round-trips use only the bundled catalog and the rendered
// dictionary. They test layout, matching, form filtering and refusal to guess,
// not accuracy on independent game captures.
const assert = require('node:assert/strict');
global.window = global;
for (const file of ['data', 'sheet-glyphs', 'sheet-text', 'selfplay-data']) require('../web/' + file + '.js');
const db = Object.fromEntries(
  ['species', 'moves', 'items', 'abilities'].map((k) => [
    k,
    new Map(CHAMPIONS_DATA[k].map((p) => [p.name, p.ko.split(' (')[0]])),
  ]),
);
for (const labels of Object.values(db))
  for (const s of labels.values()) {
    const [scale, bits] = SHEET_GLYPHS[s];
    assert(scale > 0 && scale < 15);
    assert.equal(Buffer.from(bits, 'base64').length, 420);
  }
const frame = { width: 1536, height: 960, data: new Uint8ClampedArray(1536 * 960 * 4) };
function label(kind, name, left, top, ox, oy) {
  if (!name) return;
  const [count, bits] = SHEET_GLYPHS[db[kind].get(name)];
  const nameplate = kind === 'species';
  const w = Math.round(count * (nameplate ? 25.6 : 19)),
    h = nameplate ? 24 : 18;
  const vals = Buffer.from(bits, 'base64');
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = Math.floor((14 * j) / h) * 60 + Math.floor((60 * i) / w);
      const val = k % 2 ? vals[k >> 1] & 15 : vals[k >> 1] >> 4;
      const a = 4 * ((oy + top + j) * frame.width + ox + left + i);
      frame.data[a] = 124 + val * 8;
      frame.data[a + 1] = 104 + val * 8;
      frame.data[a + 2] = 183 + val * 4;
      frame.data[a + 3] = 255;
    }
}
function paint(p, slot) {
  const ox = (slot % 2) * 640,
    oy = 174 * Math.floor(slot / 2);
  for (let y = 285; y < 430; y++)
    for (let x = 210; x < 720; x++) {
      const a = 4 * ((oy + y) * frame.width + ox + x);
      frame.data[a] = 124;
      frame.data[a + 1] = 104;
      frame.data[a + 2] = 183;
      frame.data[a + 3] = 255;
    }
  label('species', p.species, 216, 291, ox, oy);
  label('abilities', p.ability, 224, 331, ox, oy);
  label('items', p.item, 224, 369, ox, oy);
  p.moves.forEach((m, i) => label('moves', m, 550, 296 + 36 * i, ox, oy));
}
assert.throws(() => SheetText.read(frame, 6));
assert.throws(() => SheetText.read({ ...frame, width: 300 }, 0));
assert.equal(SheetText.read(frame, 0).species, '');
assert(!SheetText.read(frame, 0).ok);
const team = SP_DATA.teams.find((t) => t.id === 'C06').sets;
team.forEach(paint);
for (const [i, p] of team.entries()) {
  const q = SheetText.read(frame, i);
  assert.equal(q.species, p.species);
  assert.deepEqual(q.moves, p.moves);
  assert.equal(q.item, p.item);
  assert.equal(q.ability, p.ability);
  assert(q.ok || q.issues.includes('같은 이름의 폼 확인'));
  const names = SheetText.read(frame, i, true);
  assert(names.ok && names.candidates.includes(p.species));
  assert(!names.moves);
}
const water = {
  species: 'Rotom-Wash',
  ability: 'Levitate',
  item: 'Sitrus Berry',
  moves: ['Hydro Pump', 'Volt Switch', 'Protect', 'Thunderbolt'],
};
paint(water, 4);
const matched = SheetText.read(frame, 4);
assert.equal(matched.species, water.species);
assert(matched.ok);
paint({ ...water, moves: ['Will-O-Wisp', ...water.moves.slice(1)] }, 4);
assert(SheetText.read(frame, 4).issues.includes('같은 이름의 폼 확인'));
paint({ ...team[0], item: '' }, 0);
assert(SheetText.read(frame, 0).issues.includes('도구 확인'));
paint({ ...team[0], item: 'Swampertite' }, 0);
assert(SheetText.read(frame, 0).issues.some((x) => x.includes('메가스톤')));
paint({ ...team[0], moves: [team[0].moves[1], ...team[0].moves.slice(1)] }, 0);
assert(SheetText.read(frame, 0).issues.includes('중복된 기술 확인'));
console.log(
  'Sheet text synthetic checks OK · dictionary, six slots, regional forms, blank/invalid fields and duplicate moves',
);
