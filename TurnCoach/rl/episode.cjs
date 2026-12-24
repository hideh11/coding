'use strict';
const { candidates } = require('./features.cjs');

// One completed trajectory, in decision order, from the same player's viewpoint.
// All observations must have been taken BEFORE applying the corresponding action.
function episodeRows(episode, turns) {
  if (typeof episode !== 'string' || !episode.trim() || !Array.isArray(turns) || !turns.length)
    throw new Error('에피소드 ID와 완료된 행동 목록이 필요합니다.');
  const snapshots = turns.map((turn, i) => {
    const { ctx, kind, index, reward, done } = turn;
    if (done !== (i === turns.length - 1))
      throw new Error(`${i}번 결정 · 마지막 결정만 done=true로 기록하세요.`);
    if (!Number.isFinite(reward) || Math.abs(reward) > 1)
      throw new Error(`${i}번 결정 · 보상 범위를 확인하세요.`);
    const options = candidates(ctx);
    const matches = options.filter((a) => a.kind === kind && a.index === index);
    if (matches.length !== 1) throw new Error(`${i}번 결정 · 선택한 행동을 후보에서 찾을 수 없습니다.`);
    return { options, chosen: matches[0], reward, done };
  });
  return snapshots.map(({ chosen, reward, done }, step) => ({
    format: 'turncoach.transition',
    version: 1,
    regulation: 'M-D',
    episode,
    step,
    x: chosen.x,
    reward,
    done,
    next: done ? [] : snapshots[step + 1].options.map((a) => a.x),
  }));
}
module.exports = { episodeRows };
