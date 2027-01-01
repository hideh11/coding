'use strict';
const el = (id) => document.getElementById(id);
const d = CHAMPIONS_DATA,
  db = Object.fromEntries(
    ['species', 'moves', 'abilities', 'items', 'types', 'natures'].map((k) => [
      k,
      new Map(d[k].map((s) => [s.name, s])),
    ]),
  );
const sp = (n) => db.species.get(n),
  ko = (k, n) => db[k].get(n)?.ko || n || '',
  pn = (n) => ko('species', n),
  shortName = (n) => (n?.startsWith('Rotom-') ? pn(n).replace(/^로토무 [（(](.+)[）)]$/, '$1') : pn(n)),
  mn = (n) => ko('moves', n);
const h = (s) =>
  String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const copy = (p) => JSON.parse(JSON.stringify(p)),
  pct = (n) => (Number.isFinite(n) ? n + '%' : '?');
const stats = { hp: 'HP', atk: '공격', def: '방어', spa: '특공', spd: '특방', spe: '스피드' };
const cond = { '': '정상', par: '마비', brn: '화상', psn: '독', tox: '맹독', slp: '잠듦', frz: '얼음' };
const weather = { '': '맑음 (기본)', Sun: '쾌청', Rain: '비', Sand: '모래바람', Snow: '눈' };
const terrain = {
  '': '필드 없음',
  Electric: '일렉트릭',
  Psychic: '사이코',
  Misty: '미스트',
  Grassy: '그래스',
};
const colors = {
  Grass: '#3c9068',
  Dark: '#705d78',
  Fairy: '#bd5387',
  Steel: '#55728e',
  Fire: '#cc5438',
  Dragon: '#694ab8',
  Electric: '#b27822',
  Water: '#347ac2',
  Ice: '#228591',
  Normal: '#757a80',
  Ground: '#ad6c3b',
  Fighting: '#bd5140',
  Rock: '#947438',
  Flying: '#6774a5',
  Ghost: '#715796',
  Poison: '#9450a2',
  Psychic: '#c34470',
  Bug: '#78892e',
};
const symbols = {
  battle: '<path d="m4 4 4 1 12 12-3 3L5 8zM20 4l-4 1-3 3m-5 5-4 4 3 3 4-4m2 2 5-5M6 13l5 5"/>',
  party:
    '<circle cx="9" cy="8" r="4"/><path d="M2 20v-2c0-6 14-6 14 0v2M16 4a4 4 0 0 1 0 8m2 2c3 0 4 2 4 4v2"/>',
  scan: '<path d="M3 8V5q0-2 2-2h3m8 0h3q2 0 2 2v3m0 8v3q0 2-2 2h-3m-8 0H5q-2 0-2-2v-3M2 12h20"/><path d="M9 8h6m-6 8h6"/>',
  brain: '<path d="M3 18V6m0 13h18m-14-5 4-5 4 3 6-8M16 4h5v5"/>',
  arrow: '<path d="m9 6 6 6-6 6"/>',
  switch: '<path d="M3 8h17l-4-4M21 16H4l4 4"/>',
  edit: '<path d="m4 16 12-12 4 4L8 20H4zm10-10 4 4"/>',
  again: '<path d="M4 11a8 8 0 1 1 3 7M4 4v7h7"/>',
  photo:
    '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="m4 17 5-5 3 3 4-4 5 5"/><circle cx="9" cy="9" r="1"/>',
  bolt: '<path d="M14 2 4 14h7l-1 8 10-13h-7z"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  tick: '<path d="m4 12 5 5 11-11"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  field: '<path d="M3 6h12a2 2 0 1 0-2-2M2 12h17a2 2 0 1 0-2-2M5 17h8a2 2 0 1 1-2 2"/>',
  play: '<path d="m7 4 12 8-12 8z"/>',
};
const icon = (key, w = 20) =>
  `<svg width="${w}" height="${w}" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9">${symbols[key]}</svg>`;
const btn = (action, label, cl = '', idx = '') =>
  `<button class="${cl}" data-a="${action}" data-i="${idx}">${label}</button>`;
const badge = (s, c = '') => `<span class="tag ${c}">${h(s)}</span>`;
const typed = (t) => `<span class="type" style="--type:${colors[t]}">${ko('types', t)}</span>`;
const types = (n) => (sp(n)?.types || []).map(typed).join('');
const hpbar = (v) =>
  `<div class="meter"><i style="width:${v || 0}%;background:${v > 50 ? '#23ab81' : v > 20 ? '#eea041' : '#ea5764'}"></i></div>`;
const section = (title, extra = '') => `<div class="row sec"><h2>${title}</h2>${extra}</div>`;
const label = (s, inpt) => `<label><span>${s}</span>${inpt}</label>`;
const select = (id, opts, val) =>
  `<select id="${id}">${Object.entries(opts)
    .map(([k, s]) => `<option value="${h(k)}" ${k === val ? 'selected' : ''}>${h(s)}</option>`)
    .join('')}</select>`;
const key = 'turncoach.1',
  live = location.search.includes('live'),
  native = window.Turn;
const exampleTeam = () =>
  [
    {
      species: 'Garchomp',
      moves: ['Earthquake', 'Dragon Claw', 'Rock Slide', 'Swords Dance'],
      ability: 'Rough Skin',
      item: 'Life Orb',
      nature: 'Jolly',
      points: { hp: 2, atk: 32, spe: 32 },
    },
    {
      species: 'Primarina',
      moves: ['Moonblast', 'Sparkling Aria', 'Ice Beam', 'Aqua Jet'],
      ability: 'Torrent',
      item: 'Assault Vest',
      nature: 'Modest',
      points: { hp: 32, spa: 32, def: 2 },
    },
    {
      species: 'Meowscarada',
      moves: ['Flower Trick', 'Knock Off', 'U-turn', 'Triple Axel'],
      ability: 'Protean',
      item: 'Focus Sash',
      nature: 'Jolly',
      points: { hp: 2, atk: 32, spe: 32 },
    },
  ].map((p) => ({ ...p, selected: true, hpPercent: 100 }));
const blank = (n = '', hp = null) => ({ species: n, hpPercent: hp, ability: '', item: '', moves: [] });
function defaults() {
  return {
    team: exampleTeam(),
    active: 0,
    foe: blank('Lucario', 76),
    example: true,
    source: '예시',
    field: {},
    regions: {},
    history: [],
    model: null,
    seen: {},
    preview: [],
    forecastOn: false,
    pin: false,
  };
}
let S = defaults();
try {
  S = JSON.parse(localStorage.getItem(key)) || S;
} catch {}
S.preview = ForecastPanel.names(S.preview);
S.forecastOn = S.forecastOn === true;
S.seen = ForecastPanel.observed(S.seen, S.foe);
BattleState.init(S);
let page = 0,
  timer,
  modal = '',
  chooser = null,
  result,
  editing = null,
  focusSide = '',
  lastFrame = null,
  reading = null,
  regionKey = 'foeName';
let waiting = live,
  held = false,
  busy = false,
  lastStamp = 0,
  notice = '이름과 체력바를 찾는 중',
  lastObserved = '',
  lastOwn = '',
  repeat = 0;
let ranksKey = '',
  pendingRegion,
  previousFoe = S.tracker.lastFoe || null;
function tip(s) {
  el('toast').textContent = s;
  el('toast').classList.add('up');
  clearTimeout(timer);
  timer = setTimeout(() => el('toast').classList.remove('up'), 2600);
}
function save(options = {}) {
  let entry = null;
  const t = BattleState.info(S);
  const oldBook = t.book ? copy(t.book) : null;
  try {
    if (!options.skip && (!t.archivedDeleted || options.finish?.via === '직접 종료')) {
      if (options.finish) delete t.archivedDeleted;
      entry = MatchBook.prepare(options);
    }
  } catch (e) {
    if (oldBook) t.book = oldBook;
    else delete t.book;
    console.error(e);
    tip('대전 기록을 만들 수 없습니다.');
  }
  try {
    localStorage.setItem(key, JSON.stringify(S));
  } catch {
    if (oldBook) t.book = oldBook;
    else delete t.book;
    tip('저장 공간이 부족합니다.');
    return Promise.resolve(false);
  }
  const pending = MatchBook.submit(entry);
  if (options.finish || options.reopen)
    return pending.catch(() => {
      if (S.tracker === t) {
        if (oldBook) t.book = oldBook;
        else delete t.book;
        save({ skip: true });
        render();
      }
      return false;
    });
  return pending;
}
function team() {
  return S.team.filter((x) => x.selected);
}
function mine() {
  return S.team[S.active];
}
// A photo contains the full roster, not the three chosen for this battle.
// While the lineup is incomplete, identify only the visible participants.
function photoPending() {
  return S.spSlot === 'photos' && S.team.length >= 3 && team().length < 3;
}
function scanRoster() {
  return photoPending() ? S.team : team();
}
function canJoin(p) {
  return p && !BattleState.dead(p) && (p.selected ||
    (photoPending() && (!sp(p.species)?.mega || !team().some((x) => sp(x.species)?.mega))));
}
function joinBattle(i, via) {
  const p = S.team[i];
  if (!canJoin(p)) return false;
  p.selected = true;
  return activate(i, via);
}
function forgetFrame() {
  if (S.foe.species && S.source !== '예시') previousFoe = BattleState.info(S).lastFoe = copy(S.foe);
  S.foe = blank();
  waiting = true;
}
function seenFoe(n) {
  const dex = sp(n)?.officialId;
  return (
    [S.foe, previousFoe, ...Object.values(S.seen)].find((p) => p?.species && p.species === n) ||
    (dex && [S.foe, previousFoe, ...Object.values(S.seen)].find((p) => sameSlot(p?.species, n)))
  );
}
function observeHP(p, hp, side) {
  const was = BattleState.dead(p);
  const ok = BattleState.hp(p, hp);
  if (!was && ok && hp === 0) {
    BattleState.note(S, side + ' ' + pn(p.species) + ' 기절', 'HP 바');
    TrackPanel.hpFaint(side === '내' ? 'own' : 'foe', p.species);
  }
  return ok;
}
function recall(n, hp) {
  if (previousFoe && !S.foe.species) S.foe = previousFoe;
  previousFoe = null;
  delete S.tracker.lastFoe;
  const old = S.foe,
    prior = seenFoe(n);
  const number = sp(n)?.num;
  // The battle allows only one entry per Pokédex number. A different
  // appliance or regional form read from the HUD cannot revive a KO.
  const down = number && hp !== undefined && [old, ...Object.values(S.seen)]
    .some(p => sp(p?.species)?.num === number && BattleState.dead(p));
  if (old.species && sp(old.species)?.num !== sp(n)?.num && S.source !== '예시') {
    RivalPanel.leave(old);
    const left = copy(old);
    BattleState.exit(left);
    S.seen[left.species] = left;
    TrackPanel.depart('foe', left);
  }
  if (old.species !== n) {
    const correcting = old.formGuess && sp(n)?.num === sp(old.species)?.num;
    const same = sameSlot(old.species, n) || correcting;
    if (!same) { TrackPanel.resetRanks('foe'); RivalPanel.reset(); }
    S.foe = prior ? copy(prior) : correcting ? { ...copy(old), species: n, ability: '' } : blank(n);
    if (prior && prior.species !== n) applyForm(S.foe, n, false);
    if (sp(n)?.mega) {
      S.foe.item = sp(n).requiredItem;
      S.foe.ability ||= sp(n).abilities[0];
    }
    BattleState.note(
      S,
      '상대 ' + pn(n) + (same ? ' 폼 변화' : ' 출전'),
      hp === undefined ? '직접' : '화면',
      old.species && !same ? 'foeSwitch' : '',
    );
  }
  S.seen = ForecastPanel.observed(S.seen, S.foe);
  if (down) BattleState.hp(S.foe, 0);
  if (hp === null && !BattleState.dead(S.foe)) S.foe.hpPercent = null;
  else if (hp !== undefined) observeHP(S.foe, hp, '상대');
}
function activate(i, via = '직접') {
  if (i !== S.active) {
    const next = S.team[i];
    if (next && (!next.selected || BattleState.dead(next))) return false;
    const tracker = BattleState.info(S);
    if (BattleState.dead(mine()) && tracker.downAtBoundary !== S.active) tracker.afterFaint = i;
    else delete tracker.afterFaint;
    delete tracker.downAtBoundary;
    if (mine()) {
      TrackPanel.depart('own', mine());
      clearSelections(mine());
    }
    TrackPanel.resetRanks('own');
    RivalPanel.reset();
    S.active = i;
    if (next) {
      next.boosts = {};
      next.firstTurn = true;
      BattleState.note(S, '내 ' + pn(next.species) + ' 출전', via, 'ownSwitch');
    }
  }
  return true;
}
function resetBattle() {
  MatchBook.retire(S.tracker?.book?.id);
  S.team.forEach(BattleState.fresh);
  if (!mine()?.selected) S.active = S.team.findIndex((x) => x.selected);
  previousFoe = null;
  S.seen = {};
  S.preview = [];
  S.foe = blank();
  S.field = {};
  delete S.tracker;
  BattleState.init(S);
  TrackPanel.reset();
  S.source = '대기';
  held = false;
  waiting = live;
  reading = lastFrame = null;
  repeat = 0;
  lastObserved = lastOwn = '';
  lastStamp = 0;
}
function rank() {
  const a = {
    ...RivalPanel.decorate({ ...ForecastPanel.context(), lastFoe: S.tracker?.lastFoe || previousFoe }),
    timers: S.tracker?.timers,
    hudTerrain: S.tracker?.hudTerrain,
  };
  let k = JSON.stringify([a, S.forecastOn, PolicyPanel.revision]);
  if (ranksKey !== k) {
    try {
      result = Replacement.rank(a, PolicyPanel.apply);
    } catch (e) {
      result = { actions: [], threat: '계산에 실패했습니다. 파티 설정을 확인해 주세요.' };
      console.error(e);
    }
    ranksKey = k;
  }
  return result;
}
function vs(p, side) {
  const own = side === 'own';
  return `<button class="mon" data-a="state" data-i="${side}"><div class="row"><span class="caps ${own ? '' : 'rival'}">${own ? '내 포켓몬' : '상대'}</span>${icon('edit', 14)}</div>
 <strong>${h(pn(p?.species) || '이름 선택')}</strong><div class="types">${types(p?.species)}${p?.status ? badge(cond[p.status]) : ''}</div>
 <div class="hp"><b>HP</b><strong>${TrackPanel.health(p)}</strong></div>${hpbar(p?.hpPercent)}</button>`;
}
function suggestion(a, i) {
  const top = !i;
  const reason = result.forecast?.enabled ? a.reason.replace(/^예상 피해 /, '현재 상대 피해 ') : a.reason;
  return `<article class="${top ? 'hero' : 'alt'}">
 ${top ? `<div class="row"><span class="inline">${icon(a.kind === 'move' ? 'bolt' : 'switch', 17)} ${result.forcedReplacement ? '다음 출전 추천' : '이번 턴 추천'}</span>${badge(a.kind === 'move' ? '기술' : '교체')}</div>` : ''}
 <div class="row"><h3>${top ? '' : `<i class="nr">${i + 1}</i>`}${h(a.title)}</h3>${top ? '' : btn('log', '기록', 'plain', i)}</div>
 ${a.riskSummary ? `<b class="order-alert">${h(a.riskSummary)}</b>` : ''}<p>${h(reason)}</p><small>${h(a.detail)}</small>${PolicyPanel.scoreLabel(a)}
 ${top ? btn('log', icon('tick', 17) + (a.kind === 'move' ? ' 이 기술 사용 기록' : ' 이 포켓몬 출전 기록'), 'heroBtn', 0) : ''}</article>`;
}
function recent() {
  const j = S.history.findIndex((x) => x.good == null);
  if (j < 0) return '';
  return `<div class="card mini">${badge('평가 대기', 'violet')}<b>${h(S.history[j].action.title)}</b>${grade(j)}</div>`;
}
function grade(i) {
  return `<div class="pair">${btn('good', '효과적', 'sub', i)}${btn('bad', '아쉬움', 'soft', i)}</div>`;
}
function manualRow() {
  return `<div class="pair">${btn('state', icon('party', 16) + ' 출전 · HP', 'soft', 'own')}${btn('state', icon('edit', 16) + ' 상대 수정', 'soft', 'foe')}</div>`;
}
function limitBanner() {
  if (ReplayPanel.phase()) return '';
  const rows = [
    ...Coach.restrictions(mine(), S.field).map((v) => '내 ' + v),
    ...Coach.restrictions(S.foe, S.field).map((v) => '상대 ' + v),
  ];
  return rows.length
    ? '<div class="rp-rules">' + rows.map((v) => '<div>' + h(v) + '</div>').join('') + '</div>'
    : '';
}
function photoActions() {
  if (!photoPending() || ReplayPanel.phase()) return '';
  const count = team().length;
  return `<section class="card photo-setup"><div class="row"><b>사진 파티 · ${S.team.length}마리</b>${badge('선출 ' + count + '/3', 'violet')}</div>
    <p>${count ? '출전이 확인된 포켓몬만 분석합니다. 후속을 지정하면 교체도 비교합니다.' :
      '대전 화면에서 출전한 포켓몬을 자동으로 찾습니다. 선봉과 후속을 직접 골라도 됩니다.'}</p>
    <div class="pair">${btn('lineup', count ? '내 선출 완성' : '내 선출 지정', 'primary')}
    ${S.preview.length === 6 ? btn('savedTrio', '선출 추천 보기', 'sub') : btn('photoOpponent', '상대 6마리 입력', 'sub')}</div></section>`;
}
function analysis() {
  const r = rank(),
    a = r.actions[0];
  const control = live
    ? `<div class="pair">${btn('unfold', '작게 보기', 'soft')}${btn('hold', held ? '인식 재개' : '일시 정지', 'sub')}</div>`
    : '';
  const speed = r.speedText
    ? `<small>${h(r.speedText)}</small>`
    : r.speed
      ? `<small>스피드 · 내 ${r.speed.attacker} / 상대 ${r.speed.defender} (추정)</small>`
      : '';
  const head = `<div class="row head mc-head"><h1>대전 분석</h1><div class="inline">
    ${btn('manualCalc', '수동 계산', 'sub')}${btn('reset', icon('again', 16) + ' 새 대전', 'plain')}</div></div>`;
  const bar = `<div class="row tools">${btn('field', icon('field', 17) + ' ' + (S.field.weather ? weather[S.field.weather] : '필드 설정') + (S.field.isTrickRoom ? ' · 트릭룸' : ''), 'plain')}${badge(live ? (held ? '고정' : waiting ? '미확인' : S.source) : S.source, 'violet')}</div>`;
  const problem = live && waiting && !held && !r.forcedReplacement;
  const inStatus = problem && notice.startsWith('상태 확인 · ');
  const hero = ReplayPanel.phase()
    ? `<div class="card empty"><b>종료된 대전입니다.</b>${btn('bookCurrent', '대전 복기', 'primary wide')}</div>`
    : photoPending() && !mine()?.selected
      ? ''
    : inStatus
      ? `<div class="card empty"><b>${h(notice)}</b>${TrackPanel.canReviewStatus() ? btn('reviewStatus','적용 대상 확인','primary') : '<p>상태 확인을 닫으면 기술 추천을 다시 표시합니다.</p>'}</div>`
    : problem || !a
      ? `<div class="card empty"><b>${h(problem ? notice : r.threat)}</b><p>${r.forcedReplacement ? '후속의 HP와 상대 출전 기록을 확인하세요.' : '출전 중인 내 포켓몬과 상대의 이름·HP를 확인하세요.'}</p>${manualRow()}</div>`
      : suggestion(a, 0);
  const more =
    !problem && a && !ReplayPanel.phase()
      ? `<div class="card risk"><b>${r.forcedReplacement ? '교체 기준' : '상대가 공격할 경우'}</b><p>${h(r.threat)}</p>${speed}${r.warning ? `<small>${h(r.warning)}</small>` : ''}
 ${r.candidates?.length ? `<small>후보 · ${r.candidates.map(mn).join(' / ')}</small>` : ''}</div>
 ${
   r.actions.length > 1
     ? `${section('다른 선택지', badge(r.actions.length - 1 + '개'))}<div class="card altList">${r.actions
         .slice(1)
         .map((x, i) => suggestion(x, i + 1))
         .join('')}</div>`
     : ''
 }`
      : '';
  return `${control}${live ? IconPanel.launch('선출 인식 · 선봉과 후속 추천') : ''}${head}${ReplayPanel.status()}${live ? `<p class="tip">${h(held ? '직접 입력 상태 · 재개하면 화면을 다시 읽습니다.' : notice)}</p>` : ''}
 <div class="cols fc-layout"><div>${photoActions()}<div><section class="card versus"><div class="duo">${vs(mine(), 'own')}${vs(S.foe, 'foe')}</div>${bar}${TrackPanel.card()}${ReplayPanel.buttons()}</section>
 ${!live ? `<div class="pair startbar">${btn('start', icon('scan', 18) + ' 플로팅 시작', 'primary')}${btn('photo', icon('photo', 18) + ' 캡처 불러오기', 'outline')}</div>` : manualRow()}
 ${!live ? IconPanel.launch('선출 화면 불러오기 · 상대 6마리 인식') : ''}
 ${S.example && !live ? `<div class="example">${btn('party', '예시 파티 사용 중 · 내 파티 등록하기 ' + icon('arrow', 15), 'plain')}</div>` : ''}
 ${live ? btn('scan', '인식 결과 · 이름 학습', 'wide soft') + (photoPending() ? '' : btn('lineup', '선출 변경', 'wide soft')) : ''}
 </div>${ForecastPanel.summary(problem ? null : r.forecast)}</div>
 <div>${limitBanner()}${hero}<div class="fc-follow">${recent()}${more}</div></div></div>`;
}
function compactReason(a) {
  if (!a) return result.threat;
  const finish = a.choice === 'finish' || a.choice === 'chance';
  const label = finish ? (a.choice === 'finish' ? '선공 1타 예상' : '선공 1타 가능') : '';
  const lock = mine()?.choiceMove && Coach.itemActive(mine(), S.field) ? mn(mine().choiceMove) + ' 고정' : '';
  const reason = finish ? a.reason.replace(/ · 선공 1타 (예상|가능)$/, '') : a.reason;
  return [a.riskSummary, label, lock, reason || result.threat].filter(Boolean).join(' · ');
}
function compact() {
  if (ReplayPanel.phase())
    return `<div class="compact"><div class="row"><b>대전 종료</b>${badge(MatchBook.labels[S.tracker.book.result], 'violet')}</div>${btn('bookCurrent', '복기 보기', 'primary wide')}<div class="pair">${btn('reset', '새 대전', 'soft')}${btn('iconScan', '선출 인식', 'sub')}</div></div>`;
  if (!mine()?.selected || (team().length !== 3 && !photoPending())) {
    return `<div class="compact pv-standby">
    <div class="row"><b>내 파티 · ${S.team.length}마리</b>${badge('선출 전', 'violet')}</div>
    <button class="recommend" data-a="iconScan">${icon('scan', 24)}<span><b>선출 인식</b><small>상대 6마리로 선봉과 후속 추천</small></span></button>
    ${photoPending() ? `<div class="triple">${btn('lineup', '내 선출', 'sub')}${S.preview.length === 6 ? btn('savedTrio', '추천', 'sub') : btn('fcOpen', '상대 입력', 'soft')}${btn('unfold', '상세 · 수정', 'soft')}</div>
    <div class="foot">대전 중에는 출전 포켓몬을 자동으로 찾습니다.</div>` :
    `<div class="pair">${btn('fcOpen', '상대 직접 입력', 'sub')}${btn('unfold', '상세 · 수정', 'soft')}</div>
    <div class="foot">상대 여섯 마리가 보일 때 눌러 주세요.</div>`}
    </div>`;
  }
  const a = rank().actions[0],
    inLog = waiting && !held && notice.startsWith('대전 기록 · '),
    inStatus = waiting && !held && notice.startsWith('상태 확인 · '),
    ribbon = !inLog && !inStatus && TrackPanel.ribbon(),
    problem = inLog || inStatus || (waiting && !held && !result.forcedReplacement),
    rival = !problem && !ribbon && !held && !result.forcedReplacement && RivalPanel.compact(result);
  return `<div class="compact"><div class="row smallNames">${btn('state', h(pn(mine()?.species).replace(/^메가/, 'M')) + ' ' + TrackPanel.health(mine()), 'plain', 'own')}${TrackPanel.mini()}${btn('state', problem && !(inStatus && S.foe.species) ? (reading?.foe?.formAmbiguous ? '폼 선택' : '상대 확인') : h(shortName(S.foe.species).replace(/^메가/, 'M') || '상대') + (S.foe.formGuess ? '? ' : ' ') + TrackPanel.health(S.foe), 'plain', 'foe')}</div>
 <button data-a="${inStatus && TrackPanel.canReviewStatus() ? 'reviewStatus' : 'unfold'}" class="recommend"><b>${inStatus ? '상태 확인 · 랭크' : inLog ? '대전 기록' : problem ? '화면 확인 중' : h(a?.title || (result.forcedReplacement ? '출전 후보 없음' : '대전 정보 확인'))}</b><small>${h(inStatus ? notice.slice('상태 확인 · '.length) : inLog ? notice.slice('대전 기록 · '.length) : problem ? notice : compactReason(a))}</small></button>
 <div class="triple">${btn('hold', held ? '인식 재개' : '일시 정지', 'soft')}${btn('iconScan', '선출 인식', 'sub pv-trigger')}${held ? btn('finish', '대전 종료', 'soft tc-finish') : btn('unfold', '상세 · 수정', 'sub')}</div>
 <div class="foot">${!problem && a ? btn('log', '기록', 'plain pv-log', 0) : ''}${photoPending() ? btn('lineup', '선출 ' + team().length + '/3', 'plain pv-log') : ''}${ribbon || rival || `${problem ? '' : ForecastPanel.compact(result.forecast)}${a?.q != null ? h(PolicyPanel.marker()) + ' · ' : ''}${S.example ? '예시 파티 · ' : ''}${h(held ? '입력 고정' : inStatus ? '상태 확인을 닫으면 추천을 다시 표시합니다' : inLog ? '기록을 닫으면 대전 화면을 다시 읽습니다' : notice)}`}</div></div>`;
}
function party() {
  const n = team().length;
  return `<div class="row head"><h1>내 파티</h1>${badge('선출 ' + n + ' / 3', 'violet')}</div>
 <p class="lead">${S.example ? '예시 파티입니다. 아래 세트를 수정하거나 새로 등록하세요.' : '플로팅에서 선출 인식을 누르거나 직접 세 마리를 골라 선봉을 지정하세요.'}</p>
 ${SquadPanel.banner()}
 ${btn('sheetOpen', icon('photo', 18) + ' 사진 두 장으로 파티 등록', 'primary wide si-open')}
 ${photoActions()}
 ${photoPending() && S.preview.length !== 6 ? '' : btn('fcOpen', icon('party', 18) + ' 상대 6마리 입력 · 선출 추천 ' + icon('arrow', 14), 'trio-start wide')}
 <div class="squad">${S.team
   .map(
     (p, i) => `<article class="card member"><div class="row">
 ${btn('choose', p.selected ? icon('tick', 18) : '+', 'check ' + (p.selected ? 'on' : ''), i)}
 <button class="grow" data-a="edit" data-i="${i}"><strong>${h(pn(p.species))}</strong><div class="types">${types(p.species)}</div></button>
 ${btn('edit', icon('edit', 16) + ' 수정', 'plain', i)}</div>
 <small>${h(ko('items', p.item) || '도구 없음')} · ${h(ko('abilities', p.ability))} · ${h(ko('natures', p.nature))}</small>
 <div class="movelist">${p.moves.map((m) => `<span><i style="background:${colors[db.moves.get(m)?.type]}"></i>${h(mn(m))}</span>`).join('')}</div>
 <div class="row">${btn('state', `HP ${TrackPanel.health(p)} · 수정`, 'plain', 't' + i)}${p.selected && BattleState.dead(p) ? badge('기절') : p.selected ? btn('active', i === S.active ? '현재 출전 중' : '출전시키기', i === S.active ? 'sub' : 'soft', i) : badge('미선출')}</div></article>`,
   )
   .join('')}
 ${S.team.length < 6 ? btn('edit', icon('plus') + ' 포켓몬 추가', 'add', -1) : ''}</div>
 <div class="pair bottom">${S.example ? btn('fresh', '예시 지우고 등록', 'soft') : ''}${btn('home', '대전 분석으로', 'primary')}</div>`;
}
function journal() {
  const count = S.model?.count || 0;
  return `<div class="row head"><h1>학습 기록</h1>${btn('wipe', '행동·이름 초기화', 'plain')}</div>
 ${ReplayPanel.launch()}
 ${PolicyPanel.statePanel()}
 ${DevicePanel.sectionHTML()}
 ${PolicyPanel.sectionHTML()}
 <div class="card lesson"><div class="pair"><div><span>행동 평가</span><b>${count}회</b></div><div><span>이름 학습</span><b>${window.Vision?.count() || 0}개</b></div></div>
 <p>실제로 선택한 행동을 기록하고 결과를 평가하세요. 비슷한 상황에서 추천 순위가 조금씩 달라집니다.</p><small>이전 시즌의 기술 채용률과 대미지 계산을 활용합니다. 평가 횟수는 승률이 아닙니다.</small></div>
 ${section('최근 행동', badge('최대 50건'))}
 ${
   S.history
     .map(
       (
         x,
         i,
       ) => `<div class="card log"><div class="row"><strong>${h(x.action.title)}</strong>${x.good == null ? badge('평가 대기') : badge(x.good ? '효과적' : '아쉬움', x.good ? 'green' : '')}</div>
 <p>${h(x.match)}</p><small>${h(x.action.reason)} · ${h(x.date)}</small>${x.good == null ? grade(i) + btn('discard', '기록 취소', 'plain', i) : ''}</div>`,
     )
     .join('') || '<div class="card empty">대전 분석에서 선택한 행동을 기록해 보세요.</div>'
 }
 ${section('데이터와 사용 범위')}<div class="card info"><b>턴코치 랩 1.14.10 · 비공식 연습 도구</b><p>싱글 M-D · 2026.12.09 데이터<br>상대 추정은 11월 M-C 폼별 표본에 12월 27일 싱글 도구 통계 일부와 보만다의 기술 순위를 반영합니다. 상대 행동 확률은 M-D 모의대전으로 추정합니다.</p>
 <small>화면 공유 중에도 이미지를 저장하거나 전송하지 않습니다. 파티와 대전 기록은 기기에 저장됩니다. 모델·평가 데이터와 복기 파일은 직접 내보낼 수 있습니다.</small>
 <p>공식 대회 및 랭크배틀 등 외부 조언이 허용되지 않는 환경에서는 사용하지 마세요.</p>
 ${btn('license', '라이선스 보기', 'plain')}</div>`;
}
const regionNames = {
  foeName: '상대 이름',
  foeBar: '상대 HP 바',
  ownName: '내 이름',
  ownBar: '내 HP 바',
};
const options = () => ({ ...S.regions, preview: S.preview, team: scanRoster().map((p) => p.species) });
function okName(p) {
  return p?.name && p.confidence >= 0.72;
}
function okHp(p) {
  return Number.isFinite(p?.hp) && p.hpConfidence >= 0.65;
}
function slotId(name) {
  return sp(name)?.officialId || name;
}
function sameSlot(a, b) {
  const linked = (from, to) => db.items.get(sp(to)?.requiredItem)?.megaStone?.[from] === to;
  return !!a && !!b && (slotId(a) === slotId(b) || linked(a, b) || linked(b, a));
}
function teamIndex(name) {
  return S.team.findIndex((p) => (p.selected || photoPending()) && sameSlot(p.species, name));
}
function applyForm(p, name, own) {
  const from = sp(p?.species), to = sp(name);
  if (!from || !to || from === to || !sameSlot(from.name, name)) return false;
  if (own) {
    if ((p.moves || []).some((n) => n && !to.moves.includes(n))) return false;
    p.battleBase ??= { species: from.name, ability: p.baseAbility ?? p.ability, item: p.baseItem ?? p.item };
  }
  p.species = name;
  if (!to.abilities.includes(p.ability)) p.ability = to.abilities[0];
  if (to.requiredItem) {
    p.item = to.requiredItem;
    for (const k of ['choiceMove','choiceHint','itemConsumed','itemLost','itemState']) delete p[k];
  } else if (from.requiredItem) p.item = '';
  return true;
}
// A Mega Evolution keeps its registration, HP and ranks until the Pokémon
// actually switches out. A text-only name cannot revoke a seen evolution.
function resolvePlate(r, own) {
  if (!r) return;
  const group = r.formAmbiguous ? r.candidates || [] : okName(r) ? [r.name] : [];
  const first = sp(group[0]);
  if (!first || !group.every((n) => sp(n)?.num === first.num)) return;
  const num = first.num;
  const prior = own ? scanRoster().find((p) => sp(p.species)?.num === num) :
    [TrackPanel.activeFoe(), ...Object.values(S.seen)].find((p) => sp(p?.species)?.num === num);
  const put = (name, source) => {
    if (!name || !sp(name)) return;
    Object.assign(r, { name, formSource: source, formAmbiguous: false, confidence: Math.max(0.73, r.confidence || 0),
      candidates: [name, ...(r.candidates || []).filter((n) => n !== name)].slice(0, 6) });
  };
  const manual = !own && S.tracker.confirmedForms?.[num];
  if (manual && (group.includes(manual) || sameSlot(manual, first.name) ||
      (sp(manual)?.num === num && r.candidates?.includes(manual))) &&
      (sp(manual)?.mega || !sp(r.name)?.mega)) return put(manual, 'confirmed');
  if (prior && sp(prior.species)?.mega && group.some((n) => sameSlot(n, prior.species)) &&
      (!sp(r.name)?.mega || r.formSource !== 'icon')) return put(prior.species, 'retained');
  if (r.name) return;
  if (!own && r.conflictIcon && group.includes(r.conflictIcon) && (!prior || prior.formGuess))
    return put(r.conflictIcon, 'estimate');
  if (prior && group.includes(prior.species)) {
    return put(prior.species, own ? 'team' : prior.formGuess ? 'estimate' : 'retained');
  }
  if (own) return;
  const listed = group.filter((n) => S.preview?.includes(n));
  if (listed.length === 1) return put(listed[0], 'preview');
  // Continue on an explicitly labelled estimate when only the shared
  // species name is legible. Replace it as soon as a real icon is read.
  const base = group.filter((n) => !sp(n).mega);
  const candidate = base.sort((a,b) => (window.TURN_PRIOR?.[b]?.count || 0) -
    (window.TURN_PRIOR?.[a]?.count || 0))[0];
  if (candidate) put(candidate, 'estimate');
}
function confirmForm(name, force = false) {
  const s = sp(name), f = reading?.foe;
  if (!s || (!force && !f?.candidates?.includes(name))) return;
  (S.tracker.confirmedForms ??= {})[s.num] = name;
}
// Require an explicit transformation, a current combatant and a legal
// species/stone relation. Never infer a form from the attack type alone.
function readEvolution(text) {
  const line = text.normalize('NFKC').replace(/\s/g, '').replace(/[!.。]+$/, '');
  const m = line.match(/^(상대)?([가-힣A-Za-z0-9]+?)[은는](메가[가-힣A-Za-z0-9]+?)(?:으)?로메가진화(?:했다|하였다)$/);
  if (!m) return false;
  const own = !m[1], p = own ? mine() : TrackPanel.activeFoe(), base = sp(p?.species);
  if (!base || base.mega || BattleState.dead(p) || base.ko.split(' (')[0] !== m[2]) return false;
  const evolved = d.species.find((s) => s.mega && s.ko === m[3].replace(/[2z]$/, 'Z') &&
    db.items.get(s.requiredItem)?.megaStone?.[base.name] === s.name);
  if (!evolved || !applyForm(p, evolved.name, own)) return false;
  if (!own) {
    delete p.formGuess;
    if (!S.foe.species) previousFoe = p;
  }
  BattleState.note(S, (own ? '내 ' : '상대 ') + pn(p.species) + ' 메가진화', '기술 메시지');
  save();
  render();
  return true;
}
function analyze() {
  if (!lastFrame) return;
  reading = Vision.scan(lastFrame, options());
  const f = reading.foe,
    o = reading.own;
  resolvePlate(f, false);
  resolvePlate(o, true);
  const ownIndex = okName(o) ? teamIndex(o.name) : -1;
  const key = okName(f) && okHp(f) && !reading.multiple ? [f.name, f.hp].join('/') : '';
  // Each bar stabilizes independently. An animation can obscure only the other side.
  const ownKey = ownIndex !== -1 && okHp(o) && !reading.multiple ? [o.name, o.hp].join('/') : '';
  const stableOwn = live ? !!ownKey && lastOwn === ownKey : ownIndex !== -1 && !reading.multiple;
  const checking = live ? TrackPanel.pendingBench() : [];
  const heldOwn = ownIndex >= 0 && ownIndex !== S.active && checking.includes(S.team[ownIndex]);
  if (live && !reading.multiple) {
    if (ownKey && ownIndex === S.active) TrackPanel.healthPlate('own', o);
    if (key && sameSlot(f.name, TrackPanel.activeFoe()?.species)) TrackPanel.healthPlate('foe', f);
  }
  lastOwn = ownKey;
  let ownChanged = false;
  if (stableOwn && !heldOwn) {
    const p = S.team[ownIndex];
    // Do not commit a reserve on a transient name, a zero-HP plate, or
    // an unrelated menu. Live discovery needs two agreeing battle frames.
    if (p.selected || (okHp(o) && o.hp > 0 && (!live || (key && key === lastObserved)))) {
      ownChanged = ownIndex !== S.active || (okHp(o) && p.hpPercent !== o.hp);
      if (joinBattle(ownIndex, '화면')) {
        if (o.formSource === 'icon' && applyForm(p, o.name, true)) {
          ownChanged = true;
          BattleState.note(S, '내 ' + pn(o.name) + ' 폼 변화', '아이콘');
        }
        if (okHp(o)) observeHP(p, o.hp, '내');
      }
    }
  }
  if (live && (reading.multiple || (okName(o) && ownIndex !== S.active) ||
      (okName(f) && !sameSlot(f.name, TrackPanel.activeFoe()?.species)))) RivalPanel.reset();
  if (live && (ownKey || reading.multiple || (okName(o) && ownIndex !== S.active)))
    TrackPanel.statusPlate('own', stableOwn && ownIndex === S.active);
  repeat = key === lastObserved ? repeat + 1 : 1;
  lastObserved = key;
  const recognized = okName(f) && okHp(f) && !reading.multiple;
  const returning = live && recognized && f.hp > 0 &&
    Object.values(S.seen).find(p => sp(p.species)?.num === sp(f.name)?.num);
  if (heldOwn || (returning && (BattleState.dead(returning) || checking.includes(returning)))) {
    // A repeated stale plate must not overwrite the new active, drop a
    // pending knockout, or silently revive an old slot in another form.
    waiting = true;
    notice = heldOwn || checking.includes(returning) ? '기절 여부 확인 필요 · 상단 확인' : '기절 기록 유지 · HP 직접 확인';
    if (ownChanged) save();
    return;
  }
  if (live && (reading.multiple || (key && repeat < 2) ||
      (okName(f) && !sameSlot(f.name, TrackPanel.activeFoe()?.species))))
    TrackPanel.statusPlate('foe', false);
  if (live && (!recognized || repeat < 2)) {
    forgetFrame();
    if (ownChanged) save();
    notice = reading.multiple
      ? '더블배틀은 지원하지 않습니다'
      : recognized
        ? '한 번 더 확인 중'
        : okName(f)
          ? '상대 HP를 확인하세요'
          : f.formAmbiguous
            ? '이름이 같은 폼이 있습니다. 위의 폼 선택을 누르세요.'
            : '이름과 HP가 보이는 화면을 기다립니다';
    return;
  }
  if (!live && !recognized) {
    if (S.foe.species && S.source !== '예시') previousFoe = S.tracker.lastFoe = copy(S.foe);
    if (okName(f)) {
      recall(f.name);
      if (!BattleState.dead(S.foe)) S.foe.hpPercent = null;
    } else S.foe = blank('', okHp(f) ? f.hp : null);
    S.source = '확인 필요';
  }
  if (recognized) {
    recall(f.name, f.hp);
    if (live) TrackPanel.statusPlate('foe', true);
    if (f.formSource === 'estimate') S.foe.formGuess = true;
    else if (f.formSource) delete S.foe.formGuess;
    S.source = '화면 인식';
    waiting = false;
  }
  if (live && photoPending() && (!mine()?.selected || (ownIndex >= 0 && ownIndex !== S.active))) {
    waiting = true;
    notice = '내 출전 포켓몬 확인 중';
    return;
  }
  if (live && ownIndex !== -1 && ownIndex !== S.active && !stableOwn) {
    waiting = true;
    notice = '내 출전 포켓몬 확인 중';
    return;
  }
  if (ownIndex === -1 || !okHp(o)) {
    notice = ownIndex === -1 ? '내 출전 정보 확인 필요' : '내 HP는 입력값 사용';
    if (recognized) S.source = '상대 인식 · 내 정보 확인';
  } else {
    const boosts = mine()?.boosts;
    const summary = Object.keys(BattleState.stats).filter(k => boosts?.[k])
      .map(k => BattleState.stats[k] + (boosts[k] > 0 ? '+' : '') + boosts[k]).join(' · ');
    notice = S.foe.formGuess ? '상대 폼 추정 · 아이콘 확인 중' : summary ? '내 ' + summary : '양쪽 인식 · HP 추정';
  }
  if (
    (ownIndex !== -1 && BattleState.dead(S.team[ownIndex]) && o.hp > 0) ||
    (recognized && BattleState.dead(S.foe) && f.hp > 0)
  ) {
    notice = '기절 기록 유지 · HP 직접 확인';
  }
  if (live && stableOwn && ownIndex === S.active && recognized && o.hpConfidence >= .8 && f.hpConfidence >= .8)
    RivalPanel.plate();
  save();
}
async function readTerrain(c, auto) {
  const t = S.tracker,
    turn = t.turn,
    foe = S.foe.species,
    active = S.active;
  const valid = () =>
    S.tracker === t &&
    t.turn === turn &&
    !t.ignoreHudTerrain &&
    !remoteState &&
    !modal &&
    !ReplayPanel.phase() &&
    S.autoMessages !== false &&
    (!auto || (!waiting && !held && page === 0)) &&
    S.foe.species === foe &&
    S.active === active;
  if (!valid() || !foe || reading?.multiple || !okName(reading?.foe) || !okHp(reading.foe)) return;
  const found = await MessageReader.terrain(c, reading.regions.foeName, !auto);
  if (found && valid()) {
    if (found.screen) TrackPanel.screenHud(found);
    else {
      if (auto) TrackPanel.counter(found);
      if (!S.field.terrain) TrackPanel.applyTerrain(found, auto);
    }
  }
}
async function loadFrame(url, auto) {
  if (
    auto &&
    (ReplayPanel.phase() || busy || held || modal || page !== 0 ||
     (!photoPending() && (!mine()?.selected || team().length !== 3)))
  )
    return;
  busy = true;
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    if (auto && (ReplayPanel.phase() || held || modal || page !== 0 || remoteState)) return;
    const before = auto ? JSON.stringify([S.foe, S.active, mine(), waiting, notice, S.source]) : null;
    const c = document.createElement('canvas');
    const k = Math.min(1, 1440 / Math.max(img.naturalWidth, img.naturalHeight));
    c.width = Math.round(k * img.naturalWidth);
    c.height = Math.round(k * img.naturalHeight);
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const frame = ctx.getImageData(0, 0, c.width, c.height);
    const status = StatusRanks.scan(frame);
    if (status) {
      // A status screen contains neither a clock boundary nor two HP
      // plates. Never reuse it as a command, dialogue, or history frame.
      if (!auto) return TrackPanel.reviewStatus(status);
      lastStamp = Date.now();
      lastFrame = reading = null;
      lastObserved = lastOwn = '';
      repeat = 0;
      waiting = true;
      const prior = notice;
      RivalPanel.reset();
      notice = '상태 확인 · ' + TrackPanel.statusFrame(status);
      if (notice !== prior) render();
      return;
    }
    TrackPanel.endStatus();
    lastFrame = frame;
    lastStamp = Date.now();
    if (auto) {
      const history = HistoryVision.scan(lastFrame);
      if (history) {
        if (photoPending() && !mine()?.selected) return;
        // The log hides both HP bars. Do not clear the previous combatants
        // or feed old messages into the ordinary battle/turn detector.
        waiting = true;
        reading = null;
        lastObserved = lastOwn = '';
        repeat = 0;
        const prior = notice;
        RivalPanel.reset();
        notice = '대전 기록 · ' + TrackPanel.historyFrame(history, c);
        if (notice !== prior) render();
        return;
      }
      TrackPanel.historyFrame(null);
    }
    analyze();
    if (auto) {
      if (photoPending() && !mine()?.selected) return;
      TrackPanel.watchFrame(lastFrame, reading);
      // Check the small counter first on a stable menu. A busy worker
      // retains only the latest distinct dialogue strip in memory.
      void readTerrain(c, true);
      TrackPanel.frame(c);
    } else await readTerrain(c, false);
    if (!auto) {
      page = 2;
      window.scrollTo(0, 0);
    }
    if (!auto || before !== JSON.stringify([S.foe, S.active, mine(), waiting, notice, S.source])) render();
  } catch (e) {
    notice = '이미지를 인식할 수 없습니다.';
    if (auto) {
      TrackPanel.interrupt(true);
      forgetFrame();
      render();
    } else tip(notice);
    console.error(e);
  } finally {
    busy = false;
    flushRemote();
  }
}
window.liveFrame = (s) => loadFrame('data:image/jpeg;base64,' + s, true);
window.lostFrame = () => {
  RivalPanel.reset();
  TrackPanel.interrupt(true);
  if (!held && page === 0 && !modal) {
    forgetFrame();
    notice = '화면 공유 상태 확인';
    lastOwn = lastObserved = '';
    repeat = 0;
    reading = lastFrame = null;
    render();
  }
};
el('image').onchange = async (e) => {
  const f = e.target.files?.[0];
  e.target.value = '';
  if (!f) return;
  if (f.size > 30000000) return tip('30MB 이하의 캡처를 선택하세요.');
  const u = URL.createObjectURL(f);
  try {
    await loadFrame(u, false);
  } finally {
    URL.revokeObjectURL(u);
  }
};
function scanPage() {
  const head = live
    ? btn('home', '분석으로', 'plain')
    : btn('photo', icon('photo', 16) + ' 캡처 선택', 'plain');
  const top = `<div class="row head"><h1>화면 인식</h1>${head}</div>${IconPanel.launch()}`;
  const how = `${lastFrame ? btn('track', '대전 추적 · 이 캡처의 메시지 확인', 'soft wide') : ''}<div class="card info"><h2>화면을 읽는 방법</h2>
 <p><b>1</b> 선출 화면에서는 오른쪽 아이콘 6개를 읽어 추천합니다. 대전 중에는 아래 방법으로 이름과 체력을 읽습니다.</p>
 <p><b>2</b> 연습 화면의 오른쪽 위 상대 이름과 HP, 왼쪽 아래 내 이름과 HP를 모두 보이게 합니다.</p>
 <p><b>3</b> 이름이 틀리면 정답을 선택하고 학습하세요. HP는 색이 채워진 길이로 추정합니다.</p>
 <p><b>4</b> 게임의 ‘상태 확인’ 캡처를 불러오면 선택된 쪽의 랭크를 확인하고 적용할 수 있습니다.</p>
 <small>한국어 가로 화면 전용입니다. 같은 이름의 폼은 아이콘과 선출 명단을 대조합니다. 판독이 어려우면 후보를 눌러 주세요. 새 이미지를 읽으면 자동 판독된 정보가 바뀝니다.</small></div>`;
  if (!lastFrame)
    return (
      top +
      `<div class="card onboarding">${icon('scan', 52)}<h2>대전 중 캡처를 불러오세요</h2><p>화면을 기기 안에서 분석합니다.</p>
 ${!live ? btn('photo', '캡처 불러오기', 'primary wide') + btn('start', '실시간 플로팅 시작', 'soft wide') : btn('home', '돌아가기', 'sub wide')}</div>` +
      how
    );
  const readout = (side, title) => {
    const x = reading[side],
      own = side === 'own',
      n = own ? mine()?.species : S.foe.species;
    const picks = own ? scanRoster().map((x) => x.species) : x.candidates || [];
    return `<article class="card detection"><div class="row"><h2>${title}</h2>${badge(okName(x) && okHp(x) ? '인식됨' : '확인 필요', okName(x) && okHp(x) ? 'green' : '')}</div>
  <div class="row"><strong>${h(pn(x.name) || '이름 미확인')} · ${pct(x.hp)}</strong>${btn('state', '수정', 'sub', side)}</div>
  ${x.formAmbiguous ? '<small>이름이 같은 폼 중 아래에서 선택하세요.</small>' : x.formSource ? `<small>판별 근거 · ${{ estimate: '폼 추정 · 아이콘 확인 대기', retained: '이번 대전에서 확인한 폼', icon: '이름 옆 아이콘', preview: '상대 선출 명단', team: '내 선출 명단', confirmed: '이번 대전 직접 선택' }[x.formSource]}</small>` : ''}
  <small>적용값 · ${h(pn(n) || '미지정')} ${pct((own ? mine() : S.foe)?.hpPercent)}</small>
  <div class="chips">${picks.map((p, i) => btn('candidate', h(shortName(p)), 'soft', side + ':' + i)).join('')}</div>
  ${btn('teach', '이 화면의 이름을 ' + h(pn(n) || '직접 선택') + '(으)로 학습', 'plain', side)}</article>`;
  };
  return (
    top +
    `<div class="card capture"><canvas id="preview"></canvas>
 <div class="row">${btn('calibrate', '영역 직접 지정', 'sub')}${btn('clearRect', '자동 영역 복원', 'plain')}</div></div>
 <div class="squad">${readout('foe', '상대')}${readout('own', '내 포켓몬')}</div>
 ${S.tracker.hudTerrain ? `<p class="tip">상단 표시 · ${terrain[S.field.terrain]}필드 ${h(S.tracker.hudTerrain.counter)} · 이번 턴에 반영</p>` : ''}
 ${btn('apply', '현재 값으로 대전 분석', 'primary wide')}${how}`
  );
}
function preview(c, frame, regions, selected) {
  c.width = frame.width;
  c.height = frame.height;
  const ctx = c.getContext('2d');
  ctx.putImageData(frame, 0, 0);
  for (const [k, r] of Object.entries(regions)) {
    if (!r || (selected && k !== selected)) continue;
    ctx.strokeStyle = k.endsWith('Name') ? '#00ffea' : '#ffbc3e';
    ctx.lineWidth = Math.max(2, c.width / 360);
    ctx.strokeRect(r.x * c.width, r.y * c.height, r.w * c.width, r.h * c.height);
  }
}
function calibrate() {
  pendingRegion = S.regions[regionKey] || reading.regions[regionKey];
  sheet(
    'calibrate',
    '인식 영역 지정',
    `${select('region', regionNames, regionKey)}
 <p>두 모서리를 드래그해 ${regionKey.endsWith('Bar') ? '비어 있는 부분까지 HP 바 전체 길이와 얇은 높이' : '흰색 이름 글자만'}를 선택하세요.</p>
 <canvas id="crop"></canvas><canvas id="detail"></canvas><div class="pair">${btn('revert', '이 영역 자동', 'soft')}${btn('setRect', '이 영역 저장', 'primary')}</div>`,
  );
  const c = el('crop'),
    zoom = el('detail'),
    foe = regionKey.startsWith('foe');
  const src = document.createElement('canvas');
  preview(src, lastFrame, {});
  const sx = foe ? 0.49 : 0,
    sy = foe ? 0 : 0.62,
    sw = 0.51,
    sh = 0.38;
  c.width = Math.floor(src.width * sw);
  c.height = Math.floor(src.height * sh);
  function draw() {
    const ctx = c.getContext('2d');
    ctx.drawImage(src, -src.width * sx, -src.height * sy);
    const r = pendingRegion;
    if (!r) {
      zoom.hidden = true;
      return;
    }
    ctx.strokeStyle = '#12ffee';
    ctx.lineWidth = 2;
    ctx.strokeRect((r.x - sx) * src.width, (r.y - sy) * src.height, r.w * src.width, r.h * src.height);
    zoom.hidden = false;
    zoom.width = Math.ceil(r.w * src.width);
    zoom.height = Math.ceil(r.h * src.height);
    zoom.getContext('2d').drawImage(src, -r.x * src.width, -r.y * src.height);
  }
  let start;
  function point(e) {
    const q = c.getBoundingClientRect();
    return [
      sx + sw * Math.max(0, Math.min(1, (e.clientX - q.left) / q.width)),
      sy + sh * Math.max(0, Math.min(1, (e.clientY - q.top) / q.height)),
    ];
  }
  c.onpointerdown = (e) => {
    start = point(e);
    c.setPointerCapture(e.pointerId);
  };
  c.onpointermove = (e) => {
    if (!start) return;
    let [x, y] = point(e),
      [a, b] = start;
    if (Math.abs(x - a) > 0.008 && Math.abs(y - b) > 0.002) {
      pendingRegion = { x: Math.min(a, x), y: Math.min(b, y), w: Math.abs(x - a), h: Math.abs(y - b) };
      draw();
    }
  };
  c.onpointerup = c.onpointercancel = () => {
    start = null;
  };
  el('region').onchange = (e) => {
    regionKey = e.target.value;
    calibrate();
  };
  draw();
}
let expanded = false;
function sync() {
  if (!live) return;
  native?.expand(expanded || page !== 0 || !!modal);
  const paused = ReplayPanel.phase() || held || page !== 0 || !!modal;
  if (paused) { TrackPanel.interrupt(true); RivalPanel.reset(); }
  native?.pause(paused);
}
function render() {
  let root = el('app');
  if (live) {
    document.body.className = 'live';
    root.innerHTML = page === 2 ? scanPage() : expanded ? analysis() : compact();
    sync();
  } else {
    const tabs = [
      ['battle', '대전 분석'],
      ['party', '내 파티'],
      ['scan', '화면 인식'],
      ['brain', '학습 기록'],
    ];
    root.innerHTML = `<header><div class="row brand"><div class="inline"><img width="35" height="35" src="icon.png" style="border-radius:11px" alt="">턴코치 랩</div><span>싱글 배틀 <b>M-D</b></span></div></header>
  <main>${[analysis, party, scanPage, journal][page]()}</main>
  <nav><div>${tabs.map(([ic, s], i) => btn('nav', icon(ic, 22) + s, i === page ? 'active' : '', i)).join('')}</div></nav>`;
  }
  if (el('preview') && reading) preview(el('preview'), lastFrame, reading.regions);
}
function go(n) {
  page = n;
  closeSheet();
  render();
  window.scrollTo(0, 0);
}
function sheet(kind, title, html) {
  if (kind !== 'trio' && kind !== 'trioAsk' && kind !== 'trioWait') TrioPanel.dispose();
  modal = kind;
  el('veil').hidden = false;
  el('veil').innerHTML =
    `<section class="sheet" role="dialog" aria-label="${h(title)}"><div class="row sheetHead"><h2>${h(title)}</h2>${btn('back', icon('close'), 'plain')}</div><div class="sheetBody">${html}</div></section>`;
  sync();
}
function closeSheet() {
  TrioPanel.dispose();
  modal = '';
  chooser = null;
  el('veil').hidden = true;
  el('veil').innerHTML = '';
  native?.keyboard?.(false);
  sync();
  if (remoteState) queueMicrotask(flushRemote);
}
function ask(title, desc, yes, label = '확인') {
  sheet(
    'ask',
    title,
    `<p class="desc">${desc}</p><div class="pair">${btn('back', '취소', 'soft')}${btn(yes, label, 'primary')}</div>`,
  );
}
window.appBack = () => {
  if (chooser) {
    const b = chooser.back;
    chooser = null;
    b();
    return true;
  }
  if (modal === 'rvForm') {
    if (remoteState) closeSheet();
    else RivalPanel.commands.rival();
    return true;
  }
  if (ManualPanel.back()) return true;
  if (ReplayPanel.back()) return true;
  if (ForecastPanel.back()) return true;
  if (SheetPanel.back()) return true;
  if (TrioPanel.back()) return true;
  if (IconPanel.back()) return true;
  if (modal) {
    closeSheet();
    return true;
  }
  if (page !== 0) {
    go(0);
    return true;
  }
  return false;
};
function pick(kind, title, names, selected, onPick, back, empty = '') {
  chooser = { kind, names, selected, onPick, back, empty };
  sheet(
    'pick',
    title,
    `<input id="search" type="search" placeholder="한글 또는 영어로 검색" autocomplete="off"><div id="results"></div>`,
  );
  el('search').oninput = matches;
  matches();
  el('search').focus();
}
function matches() {
  const { kind, names, selected, empty } = chooser,
    clean = (s) => s.toLowerCase().replace(/[^0-9a-z가-힣]/g, '');
  const q = clean(el('search').value),
    ks = names
      .map((n, i) => [n, i])
      .filter(([n]) => clean(ko(kind, n)).includes(q) || clean(n).includes(q))
      .sort(([a], [b]) => ko(kind, a).localeCompare(ko(kind, b), 'ko'));
  el('results').innerHTML =
    (empty ? btn('pick', empty, 'choice', -1) : '') +
    ks
      .map(([n, i]) => {
        const t = db[kind].get(n);
        let sub =
          kind === 'species'
            ? types(n)
            : kind === 'moves'
              ? typed(t.type) +
                ' ' +
                (t.category === 'Status'
                  ? '변화'
                  : (t.category === 'Physical' ? '물리 ' : '특수 ') + (t.basePower || '–'))
              : '';
        return btn(
          'pick',
          `<span>${h(ko(kind, n))}${n === selected ? ' ✓' : ''}</span><span>${sub}</span>`,
          'choice',
          i,
        );
      })
      .join('') +
    (ks.length ? '' : '<p>검색 결과가 없습니다.</p>');
}
function currentOptions(names, k) {
  return Object.fromEntries(names.map((n) => [n, ko(k, n)]));
}
function editButton(a, title, value, i = '', k = '') {
  return label(title, btn(a, `<span>${h(value || '선택')}</span>${icon('arrow', 15)}`, 'input ' + k, i));
}
function moveButtons(p) {
  return `<div class="pair moves">${Array.from({ length: 4 }, (_, i) => editButton('pickMove', '기술 ' + (i + 1), mn(p.moves[i]) || '비어 있음', i)).join('')}</div>`;
}
function initEdit(i) {
  const p =
    i < 0
      ? { ...blank('', 100), selected: team().length < 3, nature: 'Serious', points: {} }
      : copy(S.team[i]);
  if (p.battleBase) {
    Object.assign(p, p.battleBase);
    delete p.battleBase;
  }
  if (p.baseItem !== undefined) p.item = p.baseItem;
  if (p.baseAbility !== undefined) p.ability = p.baseAbility;
  editing = { p, i };
  if (i < 0) chooseSpecies();
  else editor();
}
function chooseSpecies() {
  const p = editing.p,
    back = p.species ? editor : editing.review ? SheetPanel.review : closeSheet;
  pick(
    'species',
    '포켓몬 선택',
    d.species.map((s) => s.name),
    p.species,
    (n) => {
      if (n !== p.species) BattleState.fresh(p);
      if (n !== p.species)
        Object.assign(p, {
          ...blank(n, 100),
          ability: sp(n).abilities[0],
          item: sp(n).requiredItem || '',
          nature: 'Serious',
          points: {},
          status: '',
          boosts: {},
        });
      editor();
    },
    back,
  );
}
function editor() {
  const p = editing.p,
    s = sp(p.species);
  sheet(
    'edit',
    editing.review ? '사진 인식 수정' : editing.i < 0 ? '새 포켓몬' : '포켓몬 수정',
    `${editing.review ? SheetPanel.source() : ''}${editButton('species', '포켓몬 · 계산할 폼', pn(p.species))}
 <div class="pair">${editButton('pickItem', '도구', ko('items', p.item) || '없음')}${label('특성', select('ability', currentOptions(s.abilities, 'abilities'), p.ability))}</div>
 ${moveButtons(p)}
 <div class="pair">${label(
   '성격',
   select(
     'nature',
     currentOptions(
       d.natures.map((n) => n.name),
       'natures',
     ),
     p.nature,
   ),
 )}<div class="total">능력 포인트 <b id="sum"></b></div></div>
 <div class="stats">${Object.entries(stats)
   .map(([k, v]) =>
     label(
       v,
       `<input data-stat="${k}" type="number" min="0" max="32" inputmode="numeric" value="${p.points?.[k] || 0}">`,
     ),
   )
   .join('')}</div>
 <p class="tip">한 능력당 0~32, 합계 66까지. 메가진화 후의 능력치를 쓰려면 해당 폼을 직접 선택하세요.</p>
 ${btn('saveEdit', editing.review ? '수정 완료' : '파티에 저장', 'wide primary')}${!editing.review && editing.i >= 0 ? btn('remove', '파티에서 삭제', 'wide danger') : ''}`,
  );
  if (editing.review) SheetPanel.paint(el('veil'), editing.i);
  const sum = () => (el('sum').textContent = Object.values(p.points).reduce((a, b) => a + b, 0) + ' / 66');
  sum();
  el('ability').onchange = (e) => (p.ability = e.target.value);
  el('nature').onchange = (e) => (p.nature = e.target.value);
  document.querySelectorAll('[data-stat]').forEach(
    (input) =>
      (input.oninput = () => {
        p.points[input.dataset.stat] = Number(input.value);
        sum();
      }),
  );
}
function saveEdit() {
  const { p, i } = editing,
    pairs = S.team.filter((_, j) => i !== j),
    nums = Object.values(p.points);
  if (nums.some((v) => !Number.isInteger(v) || v < 0 || v > 32) || nums.reduce((a, b) => a + b, 0) > 66)
    return tip('능력 포인트 범위를 확인하세요.');
  if (editing.review) return SheetPanel.commitEdit();
  if (pairs.some((x) => sp(x.species).num === sp(p.species).num))
    return tip('같은 도감 번호의 포켓몬이 있습니다.');
  if (sp(p.species).mega && p.selected && pairs.some((x) => x.selected && sp(x.species).mega))
    return tip('선출에는 메가진화 후의 폼을 하나만 선택하세요.');
  if (p.item && pairs.some((x) => x.item === p.item)) return tip('이미 사용 중인 도구입니다.');
  p.moves = p.moves.filter(Boolean);
  if (!p.moves.includes(p.lockedMove)) p.lockedMove = '';
  if (!p.moves.includes(p.choiceMove) || p.item !== S.team[i]?.item) {
    delete p.choiceMove;
    delete p.choiceHint;
  }
  if (!p.moves.length) return tip('기술을 하나 이상 선택하세요.');
  if (i >= 0 && p.species === S.team[i].species) {
    const prior = S.team[i];
    if (prior.baseItem !== undefined) {
      p.baseItem = p.item;
      p.item = prior.item;
      p.itemState = prior.itemState;
    }
    if (prior.baseAbility !== undefined) {
      p.baseAbility = p.ability;
      p.ability = prior.ability;
    }
  }
  if (i < 0) S.team.push(p);
  else S.team[i] = p;
  if (!mine()?.selected) S.active = S.team.findIndex((x) => x.selected && !BattleState.dead(x));
  S.example = false;
  save();
  go(1);
}
function pickItem() {
  const self = modal === 'edit',
    p = editing.p,
    back = self ? editor : stateSheet;
  if (sp(p.species)?.requiredItem) return tip('메가진화 폼에는 전용 도구가 필요합니다.');
  pick(
    'items',
    '도구 선택',
    d.items.map((x) => x.name),
    p.item,
    (n) => {
      const prev = p.item;
      p.item = n;
      delete p.itemState;
      if (!prev) Coach.observeItem(p, 'revealed');
      else if (n !== prev) Coach.observeItem(p, 'acquired');
      delete p.baseItem;
      back();
    },
    back,
    self ? '도구 없음' : '통계로 추정',
  );
}
function pickMove(i) {
  const self = modal === 'edit',
    p = editing.p,
    back = self ? editor : stateSheet;
  if (!p.species) return tip('포켓몬을 먼저 선택하세요.');
  const names = sp(p.species).moves.filter(
    (n) => db.moves.has(n) && (!p.moves.includes(n) || n === p.moves[i]),
  );
  pick(
    'moves',
    '기술 ' + (i + 1) + ' 선택',
    names,
    p.moves[i],
    (n) => {
      p.moves[i] = n;
      back();
    },
    back,
    '비우기',
  );
}
function openState(side) {
  const foe = side === 'foe',
    i = side.startsWith('t') ? Number(side.slice(1)) : S.active;
  if (side === 'own' && !mine()?.selected && S.team.length >= 3) return actions.lineup();
  if (!foe && !S.team[i]) {
    tip('내 파티를 먼저 등록하세요.');
    return;
  }
  if (foe && reading?.foe?.formAmbiguous && !S.foe.species) {
    const x = reading.foe;
    return sheet(
      'forms',
      '상대 폼 선택',
      `<p class="tip">상대 HP ${pct(x.hp)} · 이름과 아이콘을 확인하세요.</p>
      <div class="chips">${x.candidates.map((p, j) => btn('candidate', h(shortName(p)), 'soft', 'foe:' + j)).join('')}</div>
      ${btn('formSearch', '다른 포켓몬 검색', 'sub wide')}`,
    );
  }
  editing = { i, foe, fieldOnly: side === 'own', p: copy(foe ? TrackPanel.activeFoe() : S.team[i]) };
  if (foe && !editing.p.species) {
    if (waiting && okHp(reading?.foe)) editing.p.hpPercent = reading.foe.hp;
    chooseFoe();
  } else stateSheet();
}
function chooseFoe() {
  pick(
    'species',
    '상대 포켓몬',
    d.species.map((s) => s.name),
    editing.p.species,
    (n) => {
      const p = editing.p;
      if (n !== p.species) {
        editing.p = copy(seenFoe(n) || blank(n));
        if (editing.p.species !== n) applyForm(editing.p, n, false);
        if (BattleState.dead(editing.p)) return stateSheet();
        // Correcting a same-name live reading leaves the measured HP and ranks intact.
        if (live && !waiting && sp(p.species)?.num === sp(n)?.num && !BattleState.dead(p)) {
          if (Number.isFinite(p.hpPercent)) editing.p.hpPercent = p.hpPercent;
          editing.p.boosts = copy(p.boosts || {});
          editing.p.status = p.status || '';
        }
        if (!p.species && Number.isFinite(p.hpPercent)) editing.p.hpPercent = p.hpPercent;
        if (page === 2 && okHp(reading?.foe)) editing.p.hpPercent = reading.foe.hp;
      }
      stateSheet();
    },
    editing.p.species ? stateSheet : closeSheet,
  );
}
const toggle = (id, text, on) =>
  `<label class="toggle"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}>${text}</label>`;
function opponentStats(p) {
  const inferred = Coach.opponent(RivalPanel.informed(p), S.field, S.seen).foe.points;
  const options = currentOptions(
    d.natures.map((n) => n.name),
    'natures',
  );
  return `<details id="opponentStats"${p.points || p.nature ? ' open' : ''}>
    <summary>상대 성격 · 능력 포인트</summary>
    ${label('성격', select('foeNature', { '': '통계로 추정', ...options }, p.nature || ''))}
    ${toggle('foePoints', '포인트 직접 지정', !!p.points)}
    <div id="foeSpread" ${p.points ? '' : 'hidden'}>
      <div class="stats">${Object.entries(stats)
        .map(([k, v]) =>
          label(
            v,
            `<input data-foe-stat="${k}" type="number" min="0" max="32" inputmode="numeric" value="${Number(inferred[k]) || 0}">`,
          ),
        )
        .join('')}</div>
      <p class="tip">각 0~32 · 합계 <b id="foeSum"></b> / 66</p>
    </div>
    <p class="tip">포인트를 지정하면 입력한 배분으로만 계산합니다. 처음에는 추정값이 채워집니다.</p>
  </details>`;
}
function bindOpponentStats(p) {
  el('foeNature').onchange = (e) => {
    if (e.target.value) p.nature = e.target.value;
    else delete p.nature;
  };
  const fields = [...document.querySelectorAll('[data-foe-stat]')];
  const update = () => {
    const manual = el('foePoints').checked;
    el('foeSpread').hidden = !manual;
    if (!manual) {
      delete p.points;
      return;
    }
    p.points = Object.fromEntries(
      fields.map((x) => [x.dataset.foeStat, x.value === '' ? null : Number(x.value)]),
    );
    const values = Object.values(p.points);
    el('foeSum').textContent = values.includes(null) ? '?' : values.reduce((a, b) => a + b, 0);
  };
  el('foePoints').onchange = update;
  for (const field of fields) field.oninput = update;
  update();
}
function stateSheet() {
  const { p, i, foe, fieldOnly } = editing;
  const slots = S.team.map((t, j) => [j, t]).filter(([, t]) => t.selected);
  const skills = p.moves.filter(Boolean);
  if (foe && sp(p.species)?.requiredItem) p.item = sp(p.species).requiredItem;
  const list = foe
    ? editButton('foeSpecies', '상대', pn(p.species))
    : fieldOnly
      ? `<div class="chips">${slots.map(([j, t]) => btn('changeSlot', h(pn(t.species)) + ' ' + pct(t.hpPercent), i === j ? 'sub' : 'soft', j)).join('')}</div>`
      : `<strong>${h(pn(p.species))}</strong>`;
  const hp = p.hpPercent;
  sheet(
    'state',
    foe ? '상대 정보' : fieldOnly ? '출전 포켓몬 · 상태' : 'HP와 상태',
    `${list}
 <div class="hpEdit"><b>HP</b><input type="range" id="bar" min="0" max="100" value="${hp ?? 100}"><input type="number" min="0" max="100" inputmode="numeric" id="hp" placeholder="?" value="${hp ?? ''}"><b>%</b></div>
 <div class="pair">${btn('faint', '기절 · 0%', 'soft')}${btn('full', '전부 회복 · 100%', 'soft')}</div>
 ${label('상태 이상', select('status', cond, p.status || ''))}
 ${
   foe
     ? `<div class="pair">${label('특성', select('ability', { '': '통계로 추정', ...currentOptions(sp(p.species).abilities, 'abilities') }, p.ability || ''))}${editButton('pickItem', '지닌 도구', p.item === 'none' ? '도구 없음' : ko('items', p.item) || '통계로 추정')}</div>
 ${btn('noItem', '도구 없음으로 설정', 'plain')}
 ${opponentStats(p)}<p class="tip">직접 선택한 기술만 상대 후보로 봅니다. 모두 비우면 자동으로 추정합니다.</p>${moveButtons(p)}`
     : `<div class="pair checks">${toggle('trapped', '교체 불가', p.trapped)}${toggle('taunted', '도발 상태', p.taunted)}${toggle('firstTurn', '첫 턴', p.firstTurn)}</div>
 ${label('별도 기술 고정 · 앵콜 등', select('lockedMove', { '': '고정 안 함', ...currentOptions(skills, 'moves') }, p.lockedMove || ''))}`
 }
 ${label('도구 상태 · ' + h(p.item === 'none' ? '없음' : ko('items', p.item) || '미확인'), select('itemState', { '': '기본 상태', used: '사용·소모됨', removed: '제거됨' }, p.itemState || ''))}
 ${['Choice Band', 'Choice Scarf', 'Choice Specs'].includes(p.item) ? label('구애 고정 기술', select('choiceMove', { '': '아직 사용하지 않음', ...currentOptions(foe ? sp(p.species).moves.filter((n) => db.moves.has(n)) : skills, 'moves') }, p.choiceMove || '')) : ''}
 ${toggle('suppressed', '특성 효과 억제', p.abilityState === 'suppressed')}
 ${foe ? `<div class="pair checks">${toggle('trapped', '교체 불가', p.trapped)}${toggle('taunted', '도발 상태', p.taunted)}</div>` : ''}
 ${!foe && i !== S.active ? '<p class="tip">교체로 출전할 때 랭크가 초기화됩니다. 출전 후 랭크를 조정하세요.</p>' : `
 <details><summary>능력치 랭크 조정</summary><div class="stats ranks">${Object.entries(BattleState.stats)
   .map(([k, v]) =>
     label(
       v,
       select(
         'rank' + k,
         Object.fromEntries(Array.from({ length: 13 }, (_, i) => [i - 6, i > 6 ? '+' + (i - 6) : i - 6])),
         String(p.boosts?.[k] || 0),
       ),
     ),
   )
   .join('')}</div></details>`}
 ${btn('saveState', !foe && fieldOnly && i !== S.active ? '이 포켓몬으로 교체' : '적용', 'primary wide')}`,
  );
  if (foe) bindOpponentStats(p);
  const setHp = (v) => {
    el('bar').value = v;
    el('hp').value = v;
    p.hpPercent = v === '' ? null : Number(v);
  };
  el('hp').oninput = (e) => {
    p.hpPercent = e.target.value === '' ? null : Number(e.target.value);
    el('bar').value = e.target.value;
  };
  el('bar').oninput = (e) => setHp(e.target.value);
  el('suppressed').onchange = (e) => (p.abilityState = e.target.checked ? 'suppressed' : '');
  for (const id of [
    'status',
    'itemState',
    'ability',
    'trapped',
    'taunted',
    'firstTurn',
    'lockedMove',
    'choiceMove',
  ]) {
    const input = el(id);
    if (input) input.onchange = () => (p[id] = input.type === 'checkbox' ? input.checked : input.value);
  }
  if (!foe && i !== S.active) return;
  for (const id of Object.keys(BattleState.stats))
    el('rank' + id).onchange = (e) => {
      (p.boosts ??= {})[id] = Number(e.target.value);
    };
}
function setState() {
  const { p, foe, fieldOnly, i } = editing;
  if (!Number.isInteger(p.hpPercent) || p.hpPercent < 0 || p.hpPercent > 100)
    return tip('HP를 0~100 사이의 정수로 입력하세요.');
  if (foe && p.points) {
    const values = Object.values(p.points);
    if (
      values.some((v) => !Number.isInteger(v) || v < 0 || v > 32) ||
      values.reduce((a, b) => a + b, 0) > 66
    ) {
      el('opponentStats').open = true;
      return tip('상대 포인트는 항목별 0~32의 정수, 합계 66 이하로 입력하세요.');
    }
  }
  if (!foe && fieldOnly && i !== S.active && p.hpPercent === 0)
    return tip('기절한 포켓몬은 출전할 수 없습니다.');
  const old = foe ? seenFoe(p.species) : S.team[i];
  if (p.itemState === 'used' && p.item === 'White Herb' && old?.itemState !== 'used') {
    for (const k of Object.keys(p.boosts || {})) if (p.boosts[k] < 0) p.boosts[k] = 0;
  }
  if (p.itemState) Coach.observeItem(p, p.itemState);
  if (p.lockedMove) p.separateLock = true;
  else delete p.separateLock;
  if (!p.choiceMove) delete p.choiceMove;
  delete p.itemConsumed;
  BattleState.hp(p, p.hpPercent, true);
  if (foe) {
    p.moves = p.moves.filter(Boolean);
    if (p.species !== TrackPanel.activeFoe()?.species || p.formGuess || reading?.foe?.formAmbiguous)
      confirmForm(p.species, true);
    delete p.formGuess;
    recall(p.species);
    S.foe = p;
    BattleState.checkClay(S, p);
  } else {
    const entering = fieldOnly && i !== S.active;
    S.team[i] = p;
    if (entering) activate(i);
  }
  const changed = Object.entries(BattleState.stats)
    .filter(([k]) => (old?.boosts?.[k] || 0) !== (p.boosts?.[k] || 0))
    .map(([k, n]) => n + ' ' + (p.boosts?.[k] || 0));
  if (old?.status !== p.status) changed.push(cond[p.status || '']);
  if (old?.itemState !== p.itemState)
    changed.push({ removed: '도구 제거', used: '도구 소모' }[p.itemState] || '도구 복원');
  if (old?.choiceMove !== p.choiceMove)
    changed.push(p.choiceMove ? mn(p.choiceMove) + ' 구애 고정' : '구애 고정 해제');
  if (old?.abilityState !== p.abilityState) changed.push(p.abilityState ? '특성 억제' : '특성 복원');
  BattleState.note(
    S,
    (foe ? '상대 ' : '내 ') + pn(p.species) + ' ' + [TrackPanel.health(p), ...changed].join(' · '),
  );
  if (live && (foe || !waiting)) held = true;
  if (foe || S.source !== '예시') S.source = '직접 입력';
  if (foe || i === S.active)
    TrackPanel.edited(foe ? 'foe' : 'own', p.species, old?.boosts, p.boosts);
  if (BattleState.dead(p) && !BattleState.dead(old))
    TrackPanel.hpFaint(foe ? 'foe' : 'own', p.species);
  save();
  closeSheet();
  render();
}
function fieldSheet() {
  const f = S.field;
  const sides = (side, title) =>
    `<h3>${title}</h3><div class="pair checks">${Object.entries(BattleState.sideKeys)
      .map(([k, n]) => {
        const limit = k === 'spikes' ? 3 : k === 'toxicSpikes' ? 2 : 0;
        return limit
          ? label(
              n,
              select(
                side + k,
                Object.fromEntries(Array.from({ length: limit + 1 }, (_, i) => [i, i ? i + '겹' : '없음'])),
                String(f[side]?.[k] || 0),
              ),
            )
          : toggle(side + k, n, f[side]?.[k]);
      })
      .join('')}</div>`;
  sheet(
    'field',
    '필드 설정',
    `<div class="pair">${label('날씨', select('weather', weather, f.weather))}${label('필드', select('terrain', terrain, f.terrain))}</div>
 <div class="pair checks">${toggle('trick', '트릭룸', f.isTrickRoom)}${toggle('isGravity', '중력', f.isGravity)}${toggle('isMagicRoom', '매직룸', f.isMagicRoom)}</div>
 ${sides('attackerSide', '내 진영')}${sides('defenderSide', '상대 진영')}
 ${btn('applyField', '적용', 'primary wide')}${btn('clearField', '필드 초기화', 'plain wide')}`,
  );
}
function saveField() {
  const t = BattleState.info(S);
  if (el('terrain').value !== (S.field.terrain || '')) {
    delete t.hudTerrain;
    t.ignoreHudTerrain = true;
  }
  for (const path of BattleState.paths) {
    const elem = el(path === 'isTrickRoom' ? 'trick' : path.replace('.', ''));
    const val =
      elem.type === 'checkbox' ? elem.checked : path.includes('.') ? Number(elem.value) : elem.value;
    BattleState.change(S, path, val, '직접');
  }
  save();
  closeSheet();
  render();
}
function training(side) {
  const n = side === 'own' ? mine()?.species : S.foe.species;
  if (!n) return tip('먼저 수정에서 이름을 지정하세요.');
  focusSide = side;
  ask(
    '이름 학습',
    `현재 캡처의 ${side === 'own' ? '내' : '상대'} 이름을 <b>${h(pn(n))}</b>(으)로 기억합니다. 화면과 이름이 일치할 때만 저장하세요. 원본 이미지는 저장하지 않습니다.`,
    'teachYes',
    '학습',
  );
}
function applyTraining() {
  const n = focusSide === 'own' ? mine().species : S.foe.species;
  const ok = Vision.learn(lastFrame, options(), focusSide, n);
  closeSheet();
  if (ok) reading = Vision.scan(lastFrame, options());
  render();
  tip(ok ? '이름의 글자 모양을 학습했습니다.' : '인식 영역을 지정하고 다시 시도하세요.');
}
function candidate(id) {
  const [side, j] = id.split(':');
  if (side === 'own') {
    const p = scanRoster()[j];
    if (!p) return;
    if (BattleState.dead(p)) return tip('기절 기록이 있습니다. 먼저 HP를 직접 수정하세요.');
    if (!joinBattle(S.team.indexOf(p), '직접 선택')) return tip('선출과 메가진화 폼을 확인하세요.');
    if (okHp(reading.own)) observeHP(p, reading.own.hp, '내');
  } else {
    const n = reading.foe.candidates[j];
    if (!sp(n)) return;
    confirmForm(n);
    recall(n, okHp(reading.foe) ? reading.foe.hp : null);
    delete S.foe.formGuess;
  }
  if (modal === 'forms') closeSheet();
  S.source = '직접 선택';
  if (live && (side === 'foe' || !waiting)) held = true;
  save();
  render();
}
function openLive() {
  if (S.team.length < 3) return tip('내 파티에 세 마리 이상 등록하세요.');
  if (!native?.start) return tip('플로팅은 Android 앱에서 지원합니다.');
  ask(
    '화면 공유로 분석하기',
    `${S.example ? '<b>현재 예시 파티입니다.</b><br>' : ''}다른 앱 위에 표시 권한을 허용하세요. 가능하면 공유할 앱으로 게임 하나만 선택하세요.<br><br>선출 화면에서 플로팅 창의 <b>선출 인식</b>을 누르면 상대 아이콘 6개를 읽고 선봉과 후속을 추천합니다.<br><br>이름과 HP, 한국어 대전 메시지를 빠르면 약 0.42초마다 확인합니다. 짧은 문구는 놓칠 수 있습니다. 이미지를 저장하거나 전송하지 않습니다.<br><br>허용된 연습에서만 사용하세요. 랭크배틀·대회에서 비인가 도구 사용은 제재 대상이 될 수 있습니다. 창의 ×를 누르면 공유가 끝납니다.`,
    'begin',
    '공유 요청',
  );
}
function clearSelections(p) {
  BattleState.exit(p);
}
function logAction(i) {
  const r = rank(),
    action = r.actions[+i];
  if (!action || ReplayPanel.phase() || (live && waiting && !held && !r.forcedReplacement)) return;
  const before = MatchBook.point(),
    a = mine(),
    b = TrackPanel.activeFoe();
  const match =
    pn(a.species) +
    ' ' +
    TrackPanel.health(a) +
    ' vs ' +
    (pn(b?.species) || '상대 미확인') +
    ' ' +
    TrackPanel.health(b);
  if (action.kind === 'switch') {
    const next = S.team[action.index];
    if (!next?.selected || BattleState.dead(next) || next.species !== action.name || !activate(action.index))
      return tip('출전 가능한 후보를 다시 확인하세요.');
  } else {
    if (!Coach.canUseMove(a, action.name, S.field)) return tip('현재 사용할 수 없는 기술입니다.');
    if (!BattleState.apply(S, { kind: 'move', species: a.species, side: 'own', value: action.name }, '직접'))
      return tip('이미 기록한 기술입니다. 같은 기술을 다시 썼다면 턴을 먼저 확인하세요.');
    a.firstTurn = false;
  }
  if (action.features) {
    S.history.unshift({
      action: copy(action),
      match,
      date: new Date().toLocaleDateString('ko-KR'),
      good: null,
    });
    S.history = S.history.slice(0, 50);
  }
  save({ before });
  render();
  tip(
    action.kind === 'switch'
      ? '출전을 기록했습니다.'
      : a.choiceMove && Coach.itemActive(a, S.field)
        ? mn(a.choiceMove) + ' 고정 · 교체하면 해제됩니다.'
        : '사용한 기술을 기록했습니다.',
  );
}
function gradeAction(i, good) {
  const a = S.history[i];
  if (!a || a.good != null) return;
  S.model = Coach.learn(S.model, a.action, good);
  a.good = good;
  save();
  render();
  tip('평가를 학습에 반영했습니다.');
}
function assignSelected(i) {
  let p = S.team[i];
  if (!p.selected && sp(p.species).mega && team().some((x) => sp(x.species).mega))
    return tip('메가진화 후의 폼은 한 마리만 선출하세요.');
  if (!p.selected && team().length >= 3) return tip('현재 선출된 한 마리를 먼저 해제하세요.');
  p.selected = !p.selected;
  if (!mine()?.selected) activate(S.team.findIndex((x) => x.selected && !BattleState.dead(x)));
  save();
  render();
}
function removeRow() {
  const i = editing.i;
  S.team.splice(i, 1);
  if (S.active === i) S.active = S.team.findIndex((x) => x.selected && !BattleState.dead(x));
  else if (i < S.active) S.active--;
  S.example = false;
  save();
  go(1);
}
function applyRegions() {
  closeSheet();
  repeat = 0;
  if (live) {
    reading = Vision.scan(lastFrame, options());
    held = true;
    tip('저장했습니다. 인식을 재개하면 자동 적용됩니다.');
  } else analyze();
  save();
  render();
}
let line = [];
function lineup() {
  const fill = photoPending() && !ReplayPanel.phase();
  sheet(
    'lineup',
    (fill ? '내 선출 지정' : '선출 변경') + ' · ' + line.length + ' / 3',
    `<p class="tip">${fill ? '첫 번째는 현재 출전, 나머지 둘은 후속입니다. 상대 정보와 HP는 유지됩니다.' :
      '첫 번째가 선봉입니다. 저장하면 새 대전으로 시작합니다.'}</p>
    <div class="quick photo-line">${S.team.map((t, i) => {
      const j = line.indexOf(i);
      return btn('slot', (j < 0 ? '' : j ? '후속 ' + j + ' · ' : fill ? '출전 · ' : '선봉 · ') +
        h(shortName(t.species)), j < 0 ? 'soft' : 'sub', i);
    }).join('')}</div>
    ${btn('lineupSave', fill ? '선출 적용 · 분석하기' : '새 대전 시작', 'primary wide')}`,
  );
}
const actions = {
  ...RivalPanel.commands,
  ...ManualPanel.commands,
  ...ReplayPanel.commands,
  ...TrackPanel.commands,
  ...ForecastPanel.commands,
  ...TrioPanel.commands,
  ...IconPanel.commands,
  ...SheetPanel.commands,
  ...PolicyPanel.commands,
  ...DevicePanel.commands,
  ...SquadPanel.commands,
  photoOpponent: () => ForecastPanel.commands.fcOpen(),
  savedTrio: () => TrioPanel.open(S.preview, S.forecastOn, ForecastPanel.commands.fcOpen),
  lineup: () => {
    line = S.team.map((x, i) => (x.selected ? i : -1)).filter((i) => i >= 0);
    if (line.includes(S.active)) line = [S.active, ...line.filter((i) => i !== S.active)];
    lineup();
  },
  slot: (i) => {
    i = +i;
    if (line.includes(i)) line = line.filter((j) => j !== i);
    else if (line.length < 3) line.push(i);
    else return tip('기존 선출을 먼저 해제하세요.');
    lineup();
  },
  lineupSave: () => {
    if (line.length !== 3 || line.filter((i) => sp(S.team[i].species).mega).length > 1)
      return tip('메가진화 폼 최대 한 마리, 총 세 마리를 선택하세요.');
    const fill = photoPending() && !ReplayPanel.phase();
    if (fill && BattleState.dead(S.team[line[0]])) return tip('출전할 수 있는 포켓몬을 먼저 선택하세요.');
    S.team.forEach((p, i) => (p.selected = line.includes(i)));
    if (fill) {
      activate(line[0], '내 선출 지정');
      save();
      go(0);
      return;
    }
    S.active = line[0];
    actions.resetYes();
  },
  nav: (i) => go(+i),
  home: () => go(0),
  party: () => go(1),
  scan: () => go(2),
  back: () => appBack(),
  start: openLive,
  begin: () => {
    DevicePanel.suspend();
    save();
    closeSheet();
    native.start();
  },
  photo: () => el('image').click(),
  state: openState,
  foeSpecies: chooseFoe,
  saveState: setState,
  changeSlot: (i) => {
    editing.i = +i;
    editing.p = copy(S.team[+i]);
    stateSheet();
  },
  faint: () => {
    editing.p.hpPercent = 0;
    stateSheet();
  },
  full: () => {
    editing.p.hpPercent = 100;
    stateSheet();
  },
  noItem: () => {
    if (sp(editing.p.species)?.requiredItem) return tip('전용 도구가 필요합니다.');
    editing.p.item = 'none';
    Coach.observeItem(editing.p, 'removed');
    stateSheet();
  },
  formSearch: () => {
    editing = { foe: true, p: blank('', okHp(reading.foe) ? reading.foe.hp : null) };
    chooseFoe();
  },
  field: fieldSheet,
  applyField: saveField,
  clearField: () => {
    S.field = {};
    S.tracker.timers = {};
    delete S.tracker.hudTerrain;
    S.tracker.ignoreHudTerrain = true;
    BattleState.note(S, '날씨와 필드 초기화');
    save();
    closeSheet();
    render();
  },
  reset: () =>
    ask(
      '새 대전',
      '현재 대전의 기록은 복기에 보관합니다. HP, 상태, 필드와 상대 정보를 초기화하고 선출은 유지합니다.',
      'resetYes',
      '새 대전',
    ),
  resetYes: () => {
    resetBattle();
    if (mine()?.selected) mine().firstTurn = true;
    save();
    go(0);
  },
  active: (i) => {
    if (!activate(+i)) return tip('기절했거나 선출하지 않은 포켓몬입니다.');
    save();
    render();
  },
  choose: (i) => assignSelected(+i),
  edit: (i) => initEdit(+i),
  species: chooseSpecies,
  pickItem,
  pickMove: (i) => pickMove(+i),
  pick: (i) => {
    const f = chooser;
    chooser = null;
    f.onPick(+i < 0 ? '' : f.names[+i]);
  },
  saveEdit,
  remove: () => ask('포켓몬 삭제', '이 포켓몬을 내 파티에서 삭제할까요?', 'removeYes', '삭제'),
  removeYes: removeRow,
  fresh: () => ask('내 파티 만들기', '예시 세 마리를 지우고 직접 등록합니다.', 'freshYes', '등록 시작'),
  freshYes: () => {
    S.team = [];
    S.active = -1;
    S.example = false;
    resetBattle();
    save();
    go(1);
    initEdit(-1);
  },
  log: (i) => logAction(+i),
  good: (i) => gradeAction(+i, true),
  bad: (i) => gradeAction(+i, false),
  discard: (i) => {
    if (S.history[i]?.good == null) S.history.splice(+i, 1);
    save();
    render();
  },
  wipe: () =>
    ask(
      '학습 기록 초기화',
      '기록한 행동, 평가 모델과 직접 학습한 이름을 지웁니다. 내 파티와 별도로 학습·적용한 모델은 유지됩니다.',
      'wipeYes',
      '초기화',
    ),
  wipeYes: () => {
    Vision.clear();
    S.history = [];
    S.model = null;
    save();
    go(3);
  },
  teach: training,
  teachYes: applyTraining,
  candidate,
  calibrate,
  clearRect: () => {
    S.regions = {};
    applyRegions();
  },
  revert: () => {
    delete S.regions[regionKey];
    applyRegions();
  },
  setRect: () => {
    if (!pendingRegion) return tip('영역을 드래그하세요.');
    S.regions[regionKey] = pendingRegion;
    applyRegions();
  },
  apply: () => {
    if (!S.foe.species || !Number.isFinite(S.foe.hpPercent)) return tip('상대 이름과 HP를 먼저 확인하세요.');
    if (live) held = true;
    go(0);
  },
  hold: () => {
    held = !held;
    if (!held) {
      forgetFrame();
      lastObserved = lastOwn = '';
      repeat = 0;
      notice = '다시 인식 중';
      lastStamp = Date.now();
    }
    render();
  },
  unfold: () => {
    expanded = !expanded;
    go(0);
  },
  license: () => sheet('license', '라이선스와 출처', '<pre id="lic"></pre>'),
};
document.addEventListener('click', (e) => {
  if (e.target === el('veil')) return appBack();
  const b = e.target.closest('button[data-a]');
  if (!b) return;
  if (
    remoteState &&
    modal &&
    [
      'bookFinish',
      'bookResume',
      'bookEdited',
      'bookDeleted',
      'usedMove',
      'saveState',
      'rvSave',
      'rvToggle',
      'rvRemove',
      'applyField',
      'trackAccept',
      'screenYes',
      'toggleScreen',
      'screenHud',
      'timerDown',
      'timerUp',
      'nextTurn',
      'syncTurn',
      'trackUndo',
      'fcSave',
      'saveEdit',
      'trioConfirm',
      'lineupSave',
    ].includes(b.dataset.a)
  ) {
    closeSheet();
    flushRemote();
    tip('다른 창에서 대전 기록이 바뀌었습니다. 최신 상태를 확인하세요.');
    return;
  }
  const fn = actions[b.dataset.a];
  if (fn) fn(b.dataset.i);
  if (b.dataset.a === 'license') el('lic').textContent = window.NOTICES;
});
document.addEventListener('focusin', (e) => {
  if (e.target.matches('input[type=search],input[type=number],textarea')) native?.keyboard?.(true);
});
document.addEventListener('focusout', () =>
  setTimeout(() => {
    if (!document.activeElement.matches('input[type=search],input[type=number],textarea'))
      native?.keyboard?.(false);
  }, 80),
);
if (live) {
  document.addEventListener(
    'click',
    (e) => {
      if (e.target.matches('select')) e.preventDefault();
    },
    true,
  );
  // Use an in-page menu because an overlay WebView may lack an Activity token.
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.target.matches('select')) return;
      e.preventDefault();
      const target = e.target;
      const menu = document.createElement('div');
      menu.className = 'dropdown';
      menu.innerHTML =
        `<div class="row"><b>선택</b>${btn('cancelDrop', icon('close'), 'plain')}</div>` +
        [...target.options]
          .map((op, i) => btn('drop', (op.selected ? '✓ ' : '') + h(op.text), 'choice', i))
          .join('');
      menu.onclick = (event) => {
        const b = event.target.closest('button');
        if (!b) return;
        if (b.dataset.a === 'drop') {
          target.selectedIndex = Number(b.dataset.i);
          target.dispatchEvent(new Event('change'));
        }
        menu.remove();
      };
      document.body.appendChild(menu);
    },
    true,
  );
  held = false;
  waiting = true;
  if (S.foe.species && S.source !== '예시') previousFoe = S.tracker.lastFoe = copy(S.foe);
  S.foe = blank();
  S.source = '대기';
  setInterval(() => {
    if (!held && !modal && page === 0 && !waiting && lastStamp && Date.now() - lastStamp > 6500) lostFrame();
  }, 1500);
}
// The main activity and the overlay run in separate WebViews on the same
// origin. Pick up a confirmed lineup without requiring an app restart.
let remoteState = null;
window.addEventListener('storage', (e) => {
  if (e.key !== key || !e.newValue) return;
  remoteState = e.newValue;
  flushRemote();
});
function flushRemote() {
  if (!remoteState || modal || busy) return;
  try {
    const raw = remoteState;
    remoteState = null;
    if (localStorage.getItem(key) !== raw) return;
    const next = JSON.parse(raw);
    if (!Array.isArray(next.team) || !Array.isArray(next.history)) return;
    S = next;
    BattleState.init(S);
    TrackPanel.reset();
    previousFoe = S.tracker.lastFoe || null;
    reading = lastFrame = null;
    ranksKey = lastObserved = lastOwn = '';
    lastStamp = repeat = 0;
    if (live) {
      waiting = true;
      held = false;
      notice = '이름과 체력바를 찾는 중';
    }
    render();
  } catch {}
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') appBack();
});
render();
if (live) native?.ready();
