/* Standalone worker. One step is one complete, seeded game. The UI only
 * acknowledges a step after its checkpoint was saved successfully. */
'use strict';
self.window = self;
importScripts('rl.js', 'selfplay-data.js', 'device-fit.js', 'device-calibration.js');
let job, trainer, calibration, policy;
function init({ spec, state, cal }) {
  job = spec;
  trainer = DeviceFit.create({ base: SP_DATA.model, state, feedback: job.feedback });
  calibration = DeviceCalibration.create(cal);
  if (job.source !== 'feedback') {
    if (job.wide === true) importScripts('training-pool.js');
    importScripts(
      'data.js',
      'engine.bundle.js',
      'prior.js',
      'coach.js',
      'forecast-data.js',
      'forecast.js',
      'sim-runtime.js',
      'play-local.js',
    );
    BattleEngine.setData(CHAMPIONS_DATA);
    if (job.source === 'party') job.party = LocalPlay.checkParty(job.party);
    policy = trainer.finish().policy || TurnRL.validate(SP_DATA.model);
  }
}
function step() {
  if (job.source !== 'feedback') {
    const game = LocalPlay.game({
      seed: job.seed + job.done,
      position: job.done,
      wide: job.wide === true,
      party: job.party,
      epsilon: 0.12,
      policy,
      forecast: TURN_FORECAST,
    });
    const split = trainer.addGame(game);
    if (split !== 'skip') calibration.addGame(game.predictions, split);
    job.done++;
  }
  const fit = trainer.finish();
  policy = fit.policy || policy;
  postMessage({
    type: 'checkpoint',
    record: {
      ...fit,
      calibration: calibration.finish(),
      resume: job.done < job.total ? job : null,
      source: job.source,
      wide: job.wide === true,
      lastGames: job.done,
    },
  });
}
self.onmessage = ({ data }) => {
  try {
    if (data.type === 'init') init(data);
    else if (data.type !== 'step' || !job || job.done >= job.total) return;
    step();
  } catch (e) {
    postMessage({
      type: 'error',
      message: String(e.message || '경기를 처리할 수 없습니다.').slice(0, 280),
    });
    self.close();
  }
};
