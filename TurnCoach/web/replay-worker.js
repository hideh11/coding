/* Only numeric records cross this boundary. Refit from the bundled pair
 * each time. The 1.9 display reconstruction has a quarter of the weight. */
'use strict';
self.window = self;
importScripts('rl.js', 'state-models.js', 'device-fit.js', 'device-calibration.js');

function fit(games) {
  if (!Array.isArray(games) || !games.length) throw Error('학습할 실전 경기를 선택하세요.');
  const base = self.STATE_MODELS;
  for (const [i, g] of games.entries()) {
    if (
      !Array.isArray(g.actions) ||
      !g.actions.length ||
      !Array.isArray(g.predictions) ||
      ![1, -1].includes(g.reward) ||
      typeof g.legacy !== 'boolean'
    )
      throw Error('기록 형식을 확인해 주세요.');
    g.validation = (i + 1) % 5 === 0;
  }
  const result = DeviceFit.replay(base.policy, games);
  const report = result.report;
  report.games = games.length;
  report.legacy = games.filter((g) => g.legacy).length;
  report.win = games.filter((g) => g.reward === 1).length;
  const summaries = [];
  for (const partial of [false, true]) {
    const cal = DeviceCalibration.create();
    let pos = 0,
      neg = 0;
    for (const game of games) {
      const data = game.predictions.filter((o) => o.partial === partial);
      if (!game.validation) for (const o of data) o.y ? pos++ : neg++;
      cal.addGame(data, game.validation ? 'valid' : 'train');
    }
    const stats = cal.finish();
    // Without both types of labels, missing observations may masquerade as
    // "never switch". Preserve the original model in that situation.
    const used = !!(pos && neg && pos + neg >= 4);
    summaries.push({
      pos,
      neg,
      used,
      stats: used ? stats : DeviceCalibration.create().finish(),
      report: stats.report,
    });
  }
  report.groups = summaries.map(({ pos, neg, used, report }) => ({
    pos,
    neg,
    used,
    changed: used && report.changed,
    validRows: report.validRows,
    baseBrier: report.baseBrier,
    brier: used ? report.brier : report.baseBrier,
  }));
  if (report.groups.some((g) => g.changed)) {
    result.forecast = DeviceCalibration.model(base.forecast, summaries[0].stats, summaries[1].stats);
    result.forecast.profile = 'device_replay';
  }
  return result;
}
self.onmessage = ({ data }) => {
  try {
    postMessage(fit(data.games));
  } catch (e) {
    postMessage({ error: String(e.message || '학습 자료를 확인하세요.').slice(0, 150) });
  }
  self.close();
};
