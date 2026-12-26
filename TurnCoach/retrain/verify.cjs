'use strict';
global.window = global;
const fs = require('node:fs'),
  assert = require('node:assert/strict');
for (const module of ['data', 'rl', 'forecast']) require('../web/' + module + '.js');
const model = require('./results/TurnCoach-MD-State-Forecast.json');
const action = require('./results/TurnCoach-MD-State-MC48.json');
require('../web/forecast-file.js');
assert.equal(ForecastFile.parse(JSON.stringify(model)).width, 70);
assert(TurnRL.parse(JSON.stringify(action)));
assert.equal(model.width, 70);
assert.equal(model.target.length, 23);
const parity = JSON.parse(fs.readFileSync(process.env.RUN_DIR + '/parity.json', 'utf8'));
let error = 0;
for (const [i, x] of parity.x.entries()) {
  for (const key of ['switch', 'pivot', 'status']) {
    for (const partial of [false, true]) {
      const pred = TurnForecast.predict((partial ? model.partial : model)[key], x);
      const actual = parity[(partial ? 'partial_' : '') + key][i];
      error = Math.max(error, Math.abs(pred - actual));
    }
  }
}
assert(error < 1e-6);
console.log('Forecast probability parity, max deviation', error, 'on', parity.x.length * 6, 'examples');
