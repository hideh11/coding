'use strict';
// Exercise the worker contract and the real turn simulator independently of
// the distribution used to infer opponent sets. No captured frames, no network.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const teams = require('../selfplay/teams.json');
const clone = (x) => JSON.parse(JSON.stringify(x));
const messages = [], games = [], inferred = [];
const ctx = vm.createContext({ postMessage: m => messages.push(clone(m)) });
vm.runInContext('self = globalThis', ctx);
const load = file => {
  const source = fs.readFileSync(path.join(__dirname, '../web', file), 'utf8');
  vm.runInContext(source, ctx, { filename: file });
};
const own = clone(teams[0].sets);
const opponent = clone(teams[1].sets);
const preview = opponent.map(x => x.species);
let loaded = false;
ctx.importScripts = (...names) => {
  if (loaded) return;
  for (const name of names) {
    if (name === 'trio-roster.js') {
      ctx.TrioRoster = { opponent(names, seed) {
        assert.deepEqual(clone(names), preview);
        inferred.push(seed);
        return clone(opponent);
      }};
    } else load(name);
  }
  // Observe the actual pick submitted to the game, without forcing outcomes.
  const original = ctx.LocalPlay;
  ctx.LocalPlay = { ...original, previewGame(input) {
    const result = original.previewGame(input);
    games.push({ pick: result.pick, opick: result.opick, turns: result.turns, seed: input.seed,
      outcome: result.outcome, sets: clone(input.party), opponent: clone(input.opponent) });
    return result;
  }};
  loaded = true;
};
load('trio-sim-worker.js');
const run = (team, picks, rounds=1, names=preview) => {
  messages.length = games.length = inferred.length = 0;
  const data = { team, picks, seed: 52, rounds, preview: names };
  const before = clone(data);
  ctx.onmessage({ data });
  assert.deepEqual(data, before);
  return messages;
};
const trio = [[0,1,2], [1,0,2], [2,0,1]];
for (const count of [3,4,5,6]) {
  const clean = own.slice(0,count);
  const party = clone(clean);
  const p = party[0];
  Object.assign(p, { hpPercent: 0, fainted: true, selected: false, currentHP: 0, boosts: {atk: -6},
    itemConsumed: true, status: 'brn', baseAbility: p.ability, ability: 'Unaware',
    baseItem: p.item, item: 'none' });
  const picks = count === 3 ? trio : [[count-1,0,1],[1,0,count-1]];
  const out = run(party, picks);
  assert.deepEqual(out.at(-1), {type:'done'}, JSON.stringify(out));
  assert.equal(out.length, picks.length+1);
  assert.deepEqual(inferred,[52]);
  for (const [i,pick] of picks.entries()) {
    const row = games[i];
    assert.deepEqual(row.sets, clean);
    assert.equal(row.opick, games[0].opick);
    assert.equal(row.pick, pick.map(i => i+1).join(''));
    assert.ok(row.turns >= 1 && row.turns <= 61);
    assert.deepEqual(row.opponent, games[0].opponent);
    assert.equal(out[i].index,i);
    assert.equal(out[i].type,'game');
    assert.equal(out[i].outcome, row.outcome);
  }
}
const partial = clone(own.slice(0,3));
partial[0].moves = [partial[0].moves[0], '', null, ''];
partial[0].item = 'none';
assert.equal(run(partial, [[1,0,2]], 2).at(-1).type, 'done');
assert.deepEqual(inferred,[52,53]);
assert.equal(games[0].sets[0].moves.length,1);
assert.equal(games[0].sets[0].item,'');
const before = clone(games);
run(partial, [[1,0,2]], 2);
assert.deepEqual(games,before);
const mega = clone(own.slice(0,3));
Object.assign(mega[0], {species:'Venusaur-Mega', ability:'Thick Fat', item:'Venusaurite',
  moves:['Sludge Bomb','Giga Drain']});
assert.equal(run(mega, [[0,1,2]]).at(-1).type, 'done');
assert.equal(games[0].sets[0].species,'Venusaur');
assert.equal(games[0].sets[0].item,'Venusaurite');
assert.ok(['Chlorophyll','Overgrow'].includes(games[0].sets[0].ability));
assert.throws(() => ctx.LocalPlay.checkParty(own.slice(0,4)));
for (const invalid of [
  () => run(own, [[1,1,2]]),
  () => run(own, [[1,0,6]]),
  () => run(own, trio, 1, preview.slice(1)),
  () => run(own, trio, 1, [...preview.slice(1),preview[1]]),
  () => run([{...own[0], species:'Venusaur-Mega'}, ...own.slice(1)], trio),
]) {
  const replies = invalid();
  assert.equal(replies.length,1);
  assert.equal(replies[0].type,'error');
  assert.match(replies[0].error,/[가-힣]/);
}
console.log('Preview matchups OK: 3~6 members, exact leads, equal seeds, fresh state, invalid inputs');
