/* Standalone worker. One step is one complete, seeded game. The UI only
 * acknowledges a step after its checkpoint was saved successfully. */
'use strict';
self.window = self;
importScripts('rl.js', 'base-policy.js', 'device-fit.js', 'device-calibration.js');
let job, trainer, calibration, policy, baseline;
function init({ spec, state, cal }) {
  job = spec;
  const tracked = job.stateAware === true;
  if (tracked) importScripts('state-models.js');
  const base = tracked ? self.STATE_MODELS?.policy : SP_DATA.model;
  if (!base) throw Error('학습의 기준 모델을 불러오지 못했습니다.');
  trainer = DeviceFit.create({ base, state, feedback: job.feedback });
  calibration = DeviceCalibration.create(cal);
  if (job.source !== 'feedback') {
    if (job.wide === true) importScripts('training-pool.js');
    importScripts(
      'data.js',
      'engine.bundle.js',
      'prior.js',
      'coach.js',
      'replacement.js',
      'forecast-data.js',
      'state-features.js',
      'forecast.js',
      'sim-runtime.js',
      'play-local.js',
    );
    BattleEngine.setData(CHAMPIONS_DATA);
    if (job.source === 'party') job.party = LocalPlay.checkParty(job.party);
    baseline = tracked ? self.STATE_MODELS?.forecast : TURN_FORECAST;
    if (baseline?.width !== (tracked ? 70 : 45) || (tracked && self.StateFeatures?.names?.length !== 25))
      throw Error('기준 모델과 교체 예측 특성 수가 다릅니다.');
    policy = trainer.finish().policy || TurnRL.validate(base);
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
      forecast: baseline,
      baseline,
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
      stateAware: job.stateAware === true,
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
