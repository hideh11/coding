'use strict';
const assert = require('node:assert/strict');
global.self = global;
require('../web/trio-sim-plan.js');
function trial(count, rounds, wins, expanded) {
  const games = [];
  let notices = 0;
  TrioSimPlan.run({
    count, rounds,
    play(i, round) {
      assert(i < 3 || notices === 1);
      games.push([i, round]);
      // The last round can produce the win that crosses 50%.
      return round >= rounds - (wins[i] || 0) ? 'W' : (round % 2 ? 'D' : 'L');
    },
    expand() {
      assert.equal(games.length, rounds * 3);
      notices++;
    },
  });
  assert.equal(notices, +expanded);
  const ordered = [];
  for (const [start,end] of [[0,Math.min(count,3)],[3,expanded ? count : 3]])
    for (let j = 0; j < rounds; j++)
      for (let i = start; i < end; i++) ordered.push([i, j]);
  assert.deepEqual(games, ordered);
}
trial(60,10,[5,5,5],true);
trial(60,10,[0,1,0,10],true);
trial(60,10,[5,5,6],false);
trial(60,30,[16,0,0],false);
trial(12,30,[0,15,5],true);
trial(30,30,[0,16,0],false);
trial(3,10,[0,0,0],false);
trial(1,10,[0],false);
assert.throws(()=>TrioSimPlan.run({count:5,rounds:0}), /경기 수/);
assert.throws(()=>TrioSimPlan.run({count:5,rounds:10,play:()=>null}), /경기 결과/);
console.log('Simulation staging, round-robin seeds, no repeats, 50% boundary and draws OK');
