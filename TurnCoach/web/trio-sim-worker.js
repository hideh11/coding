/* This dedicated worker lives for one manual simulation. The panel terminates
 * it on stop, even if a battle is currently in progress. */
'use strict';
self.window = self;

function simulatePreview({ team, preview, picks, rounds, seed }) {
  if (!Array.isArray(team) || team.length < 3 || team.length > 6 ||
      !Array.isArray(preview) || preview.length !== 6 || !Array.isArray(picks) ||
      !picks.length || picks.length > 60 || !Number.isSafeInteger(seed) ||
      !Number.isSafeInteger(rounds) || rounds < 1 || !Number.isSafeInteger(seed + rounds))
    throw Error('모의대전의 파티와 경기 수를 확인하세요.');

  importScripts(
    'rl.js', 'base-policy.js', 'state-models.js', 'data.js', 'engine.bundle.js',
    'prior.js', 'coach.js', 'replacement.js', 'forecast-data.js', 'state-features.js',
    'forecast.js', 'sim-runtime.js', 'training-pool.js', 'play-local.js',
    'trio-roster.js', 'trio-sim-plan.js',
  );
  BattleEngine.setData(CHAMPIONS_DATA);
  const policy = TurnRL.validate(STATE_MODELS.policy);
  const forecast = STATE_MODELS.forecast;
  const species = new Map(CHAMPIONS_DATA.species.map(s => [s.name, s]));
  const party = team.map((p, i) => {
    if (p?.battleBase) p = { ...p, ...p.battleBase };
    let entry = species.get(p?.species);
    if (!entry) throw Error((i + 1) + '번 포켓몬의 이름을 확인하세요.');
    let item = p.baseItem ?? p.item;
    let ability = p.baseAbility ?? p.ability;
    // The party editor also accepts an evolved form. The simulator must
    // see the original species and its stone before turn one.
    if (entry.mega) {
      const stone = CHAMPIONS_DATA.items.find(x => x.name === entry.requiredItem);
      const name = Object.keys(stone?.megaStone || {}).find(s => stone.megaStone[s] === entry.name);
      const base = species.get(name);
      if (!base || base.num !== entry.num || (item && item !== entry.requiredItem))
        throw Error((i + 1) + '번 포켓몬의 기본 폼과 메가스톤을 확인하세요.');
      item = entry.requiredItem;
      entry = base;
      const usual = TURN_PRIOR[name]?.ability;
      ability = entry.abilities.includes(usual) ? usual : entry.abilities[0];
    }
    return {
      species: entry.name,
      item: item === 'none' ? '' : item || entry.requiredItem || '',
      ability: ability || entry.abilities[0],
      nature: p.nature || 'Serious',
      points: p.points || {},
      moves: Array.isArray(p.moves) ? p.moves.filter(m => m != null && m !== '') : [],
    };
  });
  const numbers = new Set(preview.map(n => species.get(n)?.num));
  if (numbers.has(undefined) || numbers.size !== 6) throw Error('상대 여섯 마리의 이름과 중복을 확인하세요.');

  // Every candidate in a round faces the very same opposing sets and seeds.
  // The preview scorer favours the first slots in prebuilt training teams.
  // Shuffle those slots per round to avoid favouring screen order instead.
  const opponents = new Map();
  function opponentFor(round) {
    if (opponents.has(round)) return opponents.get(round);
    const scenario = seed + round;
    const sets = TrioRoster.opponent(preview, scenario).slice();
    const ids = new Set(sets.map(p => species.get(p.species)?.num));
    if (sets.length !== 6 || [...numbers].some(n => !ids.has(n)))
      throw Error('상대 포켓몬의 폼과 기술을 확인하세요.');
    const rng = LocalPS.random('preview-order-' + scenario);
    sets.sort((a, b) => species.get(a.species).num - species.get(b.species).num);
    for (let i = sets.length - 1; i > 0; --i) {
      const j = Math.floor(rng() * (i + 1));
      [sets[i], sets[j]] = [sets[j], sets[i]];
    }
    opponents.set(round, sets);
    return sets;
  }
  TrioSimPlan.run({
    count: picks.length,
    rounds,
    play(index, round) {
      const opponent = opponentFor(round);
      const { outcome, cap, fallback } = LocalPlay.previewGame({
        party, opponent, pick: picks[index], seed: seed + round, policy, forecast,
      });
      postMessage({ type: 'game', index, outcome, cap, fallback });
      return outcome;
    },
    expand: () => postMessage({ type: 'expand' }),
  });
  postMessage({ type: 'done' });
}

self.onmessage = ({ data }) => {
  try {
    simulatePreview(data);
  } catch (e) {
    postMessage({
      type: 'error',
      error: /[가-힣]/.test(e?.message) ? e.message : '모의대전을 진행할 수 없습니다. 파티 정보를 확인하세요.',
    });
  }
};
