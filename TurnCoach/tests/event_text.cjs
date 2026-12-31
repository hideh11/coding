'use strict';
// All inputs are synthetic Korean battle notices. No screenshots are required.
const assert = require('node:assert/strict');
global.window = global;
require('../web/data.js');
require('../web/event-text.js');
const { parse } = EventText;
const ctx = {
  team: [{ species: 'Garchomp', item: 'Life Orb', selected: true }],
  active: 0,
  foe: { species: 'Gengar' },
};
const snapshot = JSON.stringify(ctx);
let checked = 0;
function expect(text, events, context = ctx) {
  const got = parse(text, context);
  assert.deepEqual(
    got.map((e) => [
      e.kind,
      e.side,
      e.species,
      e.key,
      e.value,
      ...(e.item ? [e.item] : []),
      ...(e.absolute ? ['absolute'] : []),
    ]),
    events,
    String(text),
  );
  assert(got.every((e) => e.text?.length > 0));
  checked++;
}
const own = (kind, value, key = '', ...extra) => [kind, 'own', 'Garchomp', key, value, ...extra];
const foe = (kind, value, key = '', ...extra) => [kind, 'foe', 'Gengar', key, value, ...extra];
const field = (kind, value, key = '') => [kind, '', '', key, value];
const side = (who, key, value) => ['side', who, '', key, value];

expect('한 카 리 아 스 의\n공 격 과 스피드가 크게 올 라 갔 다！', [
  own('boost', 2, 'atk'),
  own('boost', 2, 'spe'),
]);
expect(
  '상대 팬 텀의\n특수공격과 특수방어, 명중률,\r\n회피율이 매우 크게 떨어졌다!',
  ['spa', 'spd', 'accuracy', 'evasion'].map((k) => foe('boost', -3, k)),
);
expect('한카리아스는 공격이 최고치까지 올라갔다!', [own('boost', 6, 'atk', 'absolute')]);
expect('한카리아스의 방어가 떨어졌다!', [own('boost', -1, 'def')]);
expect('상대 팬텀의 방어가 2단계 떨어졌다!', [foe('boost', -2, 'def')]);
expect('상대 팬텀의\n능력 변화가 원래대로 되돌아왔다!', [foe('clearBoosts', true)]);
expect('모든 상태가 원래대로 되돌아왔다!', [['clearBoosts', 'both', '', '', true]]);
expect('턴 ０３', [field('turn', 3)]);
expect('12턴째', [field('turn', 12)]);
for (const text of [
  '제 ２ 턴',
  '제2턴!',
  '제\n2 턴',
  '2번째 턴',
  '턴：02',
  '턴 # 2',
  '2턴 시작',
  '2턴이 시작되었다!',
  '제 2 턴이 시작됐습니다.',
  '턴 2 시작!',
  '제 2 턴이 시작됩니다.',
  ['턴 ２', '시작'],
  ['제 2', '턴이', '시작되었습니다!'],
])
  expect(text, [field('turn', 2)]);
expect('제999턴', [field('turn', 999)]);
for (const text of [
  '2턴 종료!',
  '턴 2 종료',
  '2턴째 종료',
  '제 2 턴 끝',
  '제 ２ 턴이 종료되었습니다.',
  '２턴이 끝났습니다!',
  '턴#02 종료됐다.',
  ['턴 2', '종료'],
  ['2 턴이', '끝났다!'],
])
  expect(text, [field('turnEnd', 2)]);
for (const text of [
  '턴 종료!',
  '턴이 종료되었습니다.',
  '턴이 종료됐다!',
  '이번 턴이 끝났다!',
  '이번 턴 종료',
  ['턴이', '종료되었습니다!'],
  '턴이\n끝났습니다.',
])
  expect(text, [field('turnEnd', null)]);
expect('턴 종료! 2턴 종료! 제 2 턴 종료!', [field('turnEnd', 2)]);
expect('2턴 종료! 제 3 턴 시작!', [field('turnEnd', 2), field('turn', 3)]);
expect('제2턴 시작! 2턴 종료!', [field('turn', 2), field('turnEnd', 2)]);
expect(['2턴', '종료', '턴 3', '시작'], [field('turnEnd', 2), field('turn', 3)]);
expect('턴이 종료되었습니다. 승부에서 이겼다!', [field('turnEnd', null), field('end', 'win')]);
expect('제 2 턴\n상대 팬텀의 섀도볼!', [field('turn', 2), foe('move', 'Shadow Ball')]);
expect('비가 그쳤다!\n턴이 종료되었습니다.', [field('weather', ''), field('turnEnd', null)]);
expect('대전 로그\n제 2 턴\n비가 그쳤다!', [field('weather', '')]);
for (const text of [
  '턴',
  '이번 턴',
  '다음 턴',
  '턴 시작',
  '턴이 시작되었습니다.',
  '시작',
  '종료',
  '끝',
  '2턴',
  '0턴 시작',
  '제 000 턴',
  '턴:0 종료',
  '턴 -2',
  '1000턴 종료',
  '턴 1000',
  '턴 2.5',
  '턴 1\n2',
  '제 2 턴?',
  '턴 종료?!',
  '제 2 턴이 끝났습니까?',
  '턴이 종료되지 않았다.',
  '0.2턴 종료',
  '턴 2…',
  '제2턴 시작\n4턴 종료',
  '2턴 종료! 제4턴 시작!',
  '턴 종료까지 8초',
  '이번 턴 종료 시',
  '2턴 종료 예정',
  '턴이 끝나면',
  '턴 종료를 선택합니다.',
  '그라스필드 상태 3/5',
  '트릭룸 2턴',
  '날씨\n2턴',
  '효과 종료까지\n2턴째',
  '남은 턴 2',
  '남은\n턴 2',
  '턴 2\n남음',
  '턴 2/5',
  '2턴\n후 종료',
  '2턴 종료\n후 회복',
  '대전 시간 06:38',
  '턴 2:00',
  'COMMAND 26',
  '대전 종료',
  '제한 시간이 종료되었습니다.',
  '이전 턴 종료',
  '직전 턴이 끝났다!',
  '지난\n턴 종료',
  '이전 턴\n제 2 턴',
  '대전 로그\n턴 2 시작!',
  '리플레이. 제 2 턴!',
  '배틀 기록\n턴 종료!',
  '제 2 턴\n다시보기',
  '턴 2\n턴 3',
  '2턴 종료! 3턴 종료!',
  '한카리아스의 HP가 회복되었다!',
  '한카리아스는 먹다남은음식으로 HP를 조금 회복했다!',
  '그라스필드로 체력을 회복했다!',
])
  expect(text, []);
expect(['상 대', '팬 텀이', '쓰러졌다!'], [foe('faint', true)]);
expect('상대 팬텀이 쓰러졌다!\n상대 팬텀이 쓰러졌다!', [foe('faint', true)]);
expect('한카리아스가 쓰러졌다!', [own('faint', true)]);
expect('한카리아스 HP 82% → 0%', [own('faint', true)]);
expect('팬텀\nHP 100% → 0%', [foe('faint', true)]);
expect('팬텀 HP 100% → 10%', []);
expect('팬텀 HP 0% → 0%', []);
expect('팬텀 HP 0% → 50%', []);
expect('팬텀 HP 0%', []);
expect('한카리아스 HP 50% → 0%', [], { ...ctx, foe: { species: 'Garchomp' } });
expect('상대 팬텀의 풍선이 터졌다.', [foe('item', 'used', '', 'Air Balloon')]);
expect('한카리아스는 상대 팬텀의\n기합의띠를 탁 쳐서 떨구었다!', [foe('item', 'removed', '', 'Focus Sash')]);
expect('상대 팬텀은 한카리아스의 생명의구슬을 탁 쳐서 떨구었다!', [own('item', 'removed', '', 'Life Orb')]);
expect('한카리아스는 상대 팬텀으로부터\n돌격조끼를 빼앗았다!', [
  foe('item', 'removed', '', 'Assault Vest'),
  own('item', 'acquired', '', 'Assault Vest'),
]);
expect('상대 팬텀은 자뭉열매를 손에 넣었다!', [foe('item', 'acquired', '', 'Sitrus Berry')]);
expect('상대 팬텀은\n기합의띠로 버텼다!', [foe('item', 'used', '', 'Focus Sash')]);
expect('상대 팬텀은\n기합의머리띠로 버텼다!', [foe('item', 'revealed', '', 'Focus Band')]);
expect('상대 팬텀의\n기합의띠', [foe('item', 'revealed', '', 'Focus Sash')]);
expect('한카리아스는 도구를 잃었다!', [own('item', 'removed', '', 'Life Orb')]);
expect('상대 팬텀의 풍선', [foe('item', 'revealed', '', 'Air Balloon')]);
expect('상대 팬텀은 풍선 때문에 떠 있다!', [foe('item', 'revealed', '', 'Air Balloon')]);
expect('상대 팬텀은 리샘열매로\n마비가 풀렸다!', [foe('item', 'used', '', 'Lum Berry'), foe('status', '')]);
expect('한카리아스는 하양허브로 상태를 원래대로 되돌렸다!', [own('item', 'used', '', 'White Herb')]);
expect('한카리아스는 맹독구슬 때문에 맹독에 중독됐다!', [
  own('item', 'revealed', '', 'Toxic Orb'),
  own('status', 'tox'),
]);
expect('상대 팬텀은 화염구슬 때문에 화상을 입었다!', [
  foe('item', 'revealed', '', 'Flame Orb'),
  foe('status', 'brn'),
]);
expect('한카리아스의\n까칠한피부', [own('ability', 'Rough Skin')]);
expect('상대 팬텀의 저주받은바디가 발동했다!', [foe('ability', 'Cursed Body')]);
for (const [message, status] of [
  ['팬텀의 몸에 맹독이 퍼졌다', 'tox'],
  ['팬텀의 몸에 독이 퍼졌다', 'psn'],
  ['팬텀은 화상을 입었다', 'brn'],
  ['팬텀은 마비되어\n기술이 나오기 어려워졌다', 'par'],
  ['팬텀은 얼어붙었다', 'frz'],
  ['팬텀은 잠들어 버렸다', 'slp'],
  ['팬텀의 얼음이 녹았다', ''],
  ['팬텀의 몸저림이 풀렸다', ''],
  ['팬텀의 화상이 나았다', ''],
  ['팬텀의 독은 말끔하게 해독됐다', ''],
  ['팬텀은 눈을 떴다', ''],
])
  expect('상대 ' + message + '!', [foe('status', status)]);
expect('한카리아스는 도발에 넘어가 버렸다!', [own('volatile', true, 'taunted')]);
expect('상대 팬텀은 도발의 효과가 풀렸다!', [foe('volatile', false, 'taunted')]);
expect('한카리아스는\n이제 도망칠 수 없다!', [own('volatile', true, 'trapped')]);
expect('한카리아스는 모래지옥에 붙잡혔다!', [own('volatile', true, 'trapped')]);
expect('한카리아스는 모래지옥으로부터 풀려났다!', [own('volatile', false, 'trapped')]);

for (const [kind, start, end, v, key] of [
  ['weather', '비가 내리기 시작했다', '비가 그쳤다', 'Rain'],
  ['weather', '모래바람이 불기 시작했다', '모래바람이 가라앉았다', 'Sand'],
  ['weather', '햇살이 강해졌다', '햇살이 원래대로 되돌아왔다', 'Sun'],
  ['weather', '눈이 내리기 시작했다', '눈이 그쳤다', 'Snow'],
  ['terrain', '발밑에 풀이 무성해졌다', '발밑의 풀이 사라졌다', 'Grassy'],
  ['terrain', '발밑에 전기가 흐르기 시작했다', '발밑의 전기가 사라졌다', 'Electric'],
  ['terrain', '발밑에서 이상한 느낌이 든다', '발밑의 이상한 느낌이 사라졌다', 'Psychic'],
  ['terrain', '발밑이 안개로 자욱해졌다', '발밑의 안개가 사라졌다', 'Misty'],
  ['field', '한카리아스가 시공을 뒤틀었다', '뒤틀린 시공이 원래대로 되돌아왔다', true, 'isTrickRoom'],
  ['field', '중력이 강해졌다', '중력이 원래대로 되돌아왔다', true, 'isGravity'],
  [
    'field',
    '지니게 한 도구의 효과가 없어지는 공간을 만들어 냈다',
    '매직룸이 해제되어 도구의 효과가 원래대로 되돌아왔다',
    true,
    'isMagicRoom',
  ],
])
  expect(start + '!\n' + end + '!', [field(kind, v, key), field(kind, key ? false : '', key)]);
for (const [key, start, end] of [
  ['isSR', '의 주변에 뾰족한 바위가 떠다니기 시작했다', ' 주변의 스텔스록이 사라졌다'],
  ['isStickyWeb', ' 발밑에 끈적끈적네트가 펼쳐졌다', ' 발밑의 끈적끈적네트가 사라졌다'],
  ['spikes', '의 발밑에 압정이 뿌려졌다', ' 발밑의 압정이 사라졌다'],
  ['toxicSpikes', '의 발밑에 독압정이 뿌려졌다', ' 발밑의 독압정이 사라졌다'],
  ['isTailwind', '에게 순풍이 불기 시작했다', '의 순풍이 멈췄다'],
  ['isReflect', '는 리플렉터로 물리공격에 강해졌다', '의 리플렉터가 없어졌다'],
  ['isLightScreen', '는 빛의장막으로 특수공격에 강해졌다', '의 빛의장막이 없어졌다'],
  ['isAuroraVeil', '는 오로라베일로 물리공격과 특수공격에 강해졌다', '의 오로라베일이 없어졌다'],
])
  for (const [label, id] of [
    ['상대', 'foe'],
    ['우리 편', 'own'],
  ])
    expect(label + (id === 'own' ? start.replace(/^는/, '은') : start) + '!\n' + label + end + '!', [
      side(id, key, true),
      side(id, key, false),
    ]);

// Screen announcements name the caster. Only the following result sets
// the effect, even if OCR captured both notices at once.
const ice = {
  team: [{ species: 'Abomasnow', moves: ['Aurora Veil'], selected: true }],
  active: 0,
  foe: { species: 'Ninetales-Alola' },
};
const veil = side('foe', 'isAuroraVeil', true);
const usedVeil = ['move', 'foe', 'Ninetales-Alola', '', 'Aurora Veil'];
const announced = '상대 나인테일의\n오로라 베일!';
const resultLine = '물리공격과 특수공격에 강해졌다!';
expect(announced, [usedVeil], ice);
expect('눈설왕의 오로라베일!', [['move', 'own', 'Abomasnow', '', 'Aurora Veil']], ice);
expect([announced, '상대는 오로라 베일로', resultLine], [usedVeil, veil], ice);
expect(announced + '\n그러나 실패하고 말았다!!', [usedVeil], ice);
expect('상대 측은 오로라 베일로\n물리공격과 특수공격 강해졌다！', [veil]);
expect('상대는 오로라베일을 펼쳤다!', [veil]);
expect('상대는 빚의장막으로\n특수공격에 강해졌다!', [side('foe', 'isLightScreen', true)]);
expect('우리 팀의 리플렉터가 깨졌다!', [side('own', 'isReflect', false)]);
expect('상대방의 오로라 베일이\n해제되었다!', [side('foe', 'isAuroraVeil', false)]);
expect('아군의 순풍이 그쳤다!', [side('own', 'isTailwind', false)]);
for (const text of [
  resultLine,
  '상대는 오로라베일로',
  '상대의 오로라베일 3/5',
  '오로라베일 상태',
  '우리 편은 오로라베일로 강해지지 않았다!',
  '상대는 오로라베일로 특수공격에 강해졌다!',
  '상대의 오로라베일이 없어지지 않았다!',
  '상대의 신비의 베일이 없어졌다!',
  '상대는 오로라베일로\n그러나 실패하고 말았다!!',
  '상대 나인테일의 오로라베일?',
])
  expect(text, [], ice);
for (const line of [
  '그러나 실패하고 말았다!!',
  '송 +아[11\n그러나 실패하고 말았다!!',
  ['그러나 상대 나인테일에게는', '실패하고 말았다!'],
  ['그러나 실패하고', '말았다!!'],
  announced + ' 그러나 실패하고 말았다!!',
  '오로라베일이 실패했다!',
])
  assert.ok(EventText.failed(line), String(line));
for (const line of [null, [], {}, announced, resultLine, '실패했을 때', '실패했다?', '캐시 삭제에 실패했습니다.'])
  assert.ok(!EventText.failed(line), String(line));
const pending = { kind: 'side', side: 'foe', key: 'isAuroraVeil', value: true, species: '' };
assert.deepEqual(EventText.screenResult(resultLine, pending), pending);
assert.equal(EventText.screenResult(resultLine, null), null);
assert.equal(EventText.screenResult(resultLine, { ...pending, key: 'isReflect' }), null);
assert.equal(EventText.screenResult('우리 편은 오로라베일로\n' + resultLine, pending), null);
assert.equal(EventText.screenResult('그러나 실패하고 말았다!!', pending), null);

// False positives can wrongly eliminate a replacement or consume an item.
for (const text of [
  null,
  [],
  {},
  '',
  '1턴',
  '턴 0',
  '상대\n한카리아스가 쓰러졌다!',
  '상대 쓰러졌다!',
  '상대 팬텀의 공격이 떨어지지 않는다!',
  '상대 팬텀의 능력은 떨어지지 않는다!',
  '한카리아스의 특수방어가 올라가지 않는다!',
  '팬텀이 쓰러졌다!',
  '상대 팬텀이 쓰러졌다?',
  '한카리아스에게는 효과가 없는 것 같다...',
  '상대 팬텀은 반동으로 데미지를 입었다.',
  '상대 팬텀은 도구를 잃었다!',
  '한카리아스의 생명이 조금 깎였다!',
  '상대 팬텀은 화상을 입지 않는다!',
  '상대 팬텀은 기합의띠로 버티지 못했다!',
  '상대 팬텀은 이미 잠들어 있다.',
  '상대 팬텀은 도발당한 상태라서 방어를 쓸 수 없다!',
  '상대 팬텀의 지진!',
  '한카리아스의 저주받은바디',
  '상대 팬텀의 리플렉터!',
  '자뭉열매의 효과로 체력이 회복되었다!',
  '비가 내리는 동안',
  '한카리아스의 공격과 공격이 크게 올라갔다!',
  '상대 마기라스가 쓰러졌다!',
  '상대 팬텀은 도구를 빼앗을 수 없다!',
  '상대 팬텀은 공격을 버텼다!',
])
  expect(text, []);

const preview = ['Gengar', 'Dragonite', 'Garchomp', 'Tyranitar', 'Primarina', 'Rillaboom'];
expect('상대 팬텀이 쓰러졌다!', [foe('faint', true)], { ...ctx, foe: {}, preview });
expect('상대 팬텀이 쓰러졌다!', [], { ...ctx, foe: {}, preview: preview.slice(0, 5) });
expect('팬텀의 풍선', [], { ...ctx, foe: {}, preview });
expect('상대 팬텀이 쓰러졌다!', [foe('faint', true)], {
  ...ctx,
  foe: {},
  seen: { Gengar: { species: 'Gengar' } },
});
expect('한카리아스가 쓰러졌다!', [], { ...ctx, foe: { species: 'Garchomp' } });
expect('상대 한카리아스가 쓰러졌다!', [['faint', 'foe', 'Garchomp', '', true]], {
  ...ctx,
  foe: { species: 'Garchomp' },
});
expect('상대 팬텀이 쓰러졌다!', [], { ...ctx, foe: { species: 'Tyranitar' }, preview });
expect('상대 팬텀이 쓰러졌다!', [['faint', 'foe', 'Gengar-Mega', '', true]], {
  ...ctx,
  foe: { species: 'Gengar-Mega' },
});
const choice = (item = 'Choice Scarf', other = {}) => ({
  ...ctx,
  team: [{ ...ctx.team[0], item, moves: ['Earthquake', 'Swords Dance', 'Protect', 'Dragon Claw'], ...other }],
});
expect('한카리아스의\n지진!', [own('move', 'Earthquake')], choice());
expect('한카리아스의\n칼 춤！', [own('move', 'Swords Dance')], choice());
expect('한카리아스의 방어!', [own('move', 'Protect')], choice());
expect('상대 팬텀의\n섀도볼!', [foe('move', 'Shadow Ball')]);
expect('상대 팬텀의 섀도볼!', [foe('move', 'Shadow Ball')], {
  ...ctx,
  foe: { species: 'Gengar', moves: ['Protect'] },
});
expect('상대 팬텀의 섀도볼!', [['move', 'foe', 'Gengar-Mega', '', 'Shadow Ball']], {
  ...ctx,
  foe: { species: 'Gengar-Mega' },
});
expect('상대 한카리아스의 지진!', [['move', 'foe', 'Garchomp', '', 'Earthquake']], {
  ...ctx,
  foe: { species: 'Garchomp' },
});
expect('한카리아스의 지진!', [], { ...ctx, foe: { species: 'Garchomp' } });
expect('상대 팬텀의 도깨비불!', [], { ...ctx, foe: {}, preview });
expect('상대 팬텀의 방어!', [], { ...ctx, foe: { species: 'Gengar', fainted: true } });
expect('한카리아스의 지진!', [], choice(undefined, { selected: false }));
expect('한카리아스의 지진!', [], choice(undefined, { hpPercent: 0 }));
expect(
  '한카리아스의 지진! 상대 팬텀이 쓰러졌다!\n연습생과의\n승부에서 이겼다!',
  [own('move', 'Earthquake'), foe('faint', true), field('end', 'win')],
  choice(),
);
expect('한카리아스의 지진! 한카리아스의 지진!', [own('move', 'Earthquake')], choice());
for (const [korean, english] of [
  ['구애스카프', 'Choice Scarf'],
  ['구애머리띠', 'Choice Band'],
  ['구애안경', 'Choice Specs'],
]) {
  const text = korean + '의 효과로\n지진밖에 쓸 수 없다!';
  const expected = [own('lock', 'Earthquake', '', english)];
  expect(text, expected, choice(english));
  expect(text, [], ctx);
  expect(text, [], choice(english, { itemState: 'used' }));
  expect(text, [], choice(english, { itemState: 'removed' }));
  expect(text, [], choice(english, { ability: 'Klutz' }));
  expect(text, expected, choice(english, { ability: 'Klutz', abilityState: 'suppressed' }));
  expect(text, [], { ...choice(english), field: { isMagicRoom: true } });
  expect(text, [], choice(english, { moves: ['Rock Slide'] }));
}
for (const text of [
  '지진!',
  '추천 기술 · 지진!',
  '상대의 지진!',
  '팬텀의 섀도볼!',
  '한카리아스의 화염방사!',
  '한카리아스의 지진?',
  '한카리아스의 지진',
  '한카리아스의 지진은 실패했다!',
  '한카리아스의 방어\n가 올라가지 않는다!',
  '한카리아스의 지진\n밖에 쓸 수 없다!',
  '한카리아스의 지진이 봉인되었다!',
  '한카리아스의 지진의 PP를 회복했다!',
  '상대\n한카리아스의 지진!',
  '구애스카프 / 지진!',
  '구애스카프의 효과로\n지진!',
  '구애스카프의 효과로\n지진밖에 쓸 수 없다?',
  '구애머리띠의 효과로\n지진밖에 쓸 수 없다!',
  '한카리아스는\n지진밖에 쓸 수 없다!',
  '구애스카프의 효과로 변화 기술을 쓸 수 없다!',
  '승리!',
  '패배!',
  '무승부!',
  '승리 포즈!',
  '패배로 처리됩니다만 괜찮겠습니까?',
  '승부에서 졌다?',
  '승부에서 이겼다고 생각했다!',
  '대전을 종료합니다!',
  '승부에서 이겼다! 승부에서 졌다!',
  '한카리아스의 지진!?',
  '승부에서 졌다!?',
  '상대는\n승부에서 이겼다!',
])
  expect(text, [], choice());
expect('승부에서 이겼다!', [field('end', 'win')]);
expect('연습생과의\n승부에서 졌다!', [field('end', 'loss')]);
expect('상대와의\n승부에서 비겼다!', [field('end', 'draw')]);
expect('승부가 무효가 되었습니다.\n대전을 종료합니다.', [field('end', 'unknown')]);
expect('항복으로 대전이 중지되었습니다.', [field('end', 'unknown')]);
expect('상대의 제한 시간이 되었습니다!\n대전을 종료합니다!', [field('end', 'unknown')]);
expect('당신의 제한 시간이 되었습니다!\n대전을 종료합니다!\n승부에서 졌다!', [field('end', 'loss')]);
assert.deepEqual(
  parse('테스트닉네임과의\n승부에서 이겼다!', ctx).map((e) => e.text),
  ['승리'],
);
// Names stay short during battle even when the HUD resolves a Mega or
// regional form. The event must point to the active form, not its base.
const z = {
  team: [{ species: 'Rillaboom', selected: true }],
  active: 0,
  foe: { species: 'Garchomp-Mega-Z' },
};
const specialDrop = [['boost', 'foe', 'Garchomp-Mega-Z', 'spa', -2]];
for (const name of ['한카리아스', '메가한카리아스Z', '한카리아스Z', '메가 한카리아스 2', '한카리아스ｚ']) {
  expect('상대 ' + name + '의\n특수 공격이 크게 떨어졌다!', specialDrop, z);
}
expect('상대 한카리아스2의 특수공격이 크게 떨어졌다!', [], { ...z, foe: { species: 'Garchomp' } });
expect('상대 한카리아스Z의 특공이 하락했다!', [], { ...z, foe: { species: 'Garchomp-Mega' } });
expect('상대 메가한카리아스Z의 용성군!', [['move', 'foe', 'Garchomp-Mega-Z', '', 'Draco Meteor']], z);
expect('상대 메가한카리아스Z의 용성군! 그러나 실패하고 말았다!!',
  [['move', 'foe', 'Garchomp-Mega-Z', '', 'Draco Meteor']], z);
expect('상대 메가한카리아스Z의 용성군! 상대 한카리아스의 특공이 ２랭크 내려갔다!',
  [['move', 'foe', 'Garchomp-Mega-Z', '', 'Draco Meteor'], ...specialDrop], z);
expect('상대 한카리아스는 특수공격이 크게 떨어지고 스피드가 상승했다!',
  [...specialDrop, ['boost', 'foe', 'Garchomp-Mega-Z', 'spe', 1]], z);
expect('상대 한카리아스의 특수공격이 최저치까지 떨어졌다!',
  [['boost', 'foe', 'Garchomp-Mega-Z', 'spa', -6, 'absolute']], z);
for (const [label, name] of [
  ['히트로토무', 'Rotom-Heat'], ['워시로토무', 'Rotom-Wash'],
  ['알로라 나인테일', 'Ninetales-Alola'], ['리자몽X', 'Charizard-Mega-X'],
]) {
  expect('상대 ' + label + '의 스피드가 1랭크 하락하였다!',
    [['boost', 'foe', name, 'spe', -1]], { ...z, foe: { species: name } });
}
for (const [label, stat] of [
  ['공격', 'atk'], ['방어', 'def'], ['특수공격', 'spa'], ['특수방어', 'spd'],
  ['스피드', 'spe'], ['명중률', 'accuracy'], ['회피율', 'evasion'],
]) {
  for (const [step, modifier] of [[1, ''], [2, '크게 '], [3, '매우 크게 ']]) {
    for (const [end, direction] of [['올라갔다', 1], ['떨어졌다', -1]]) {
      const particle = /방어|스피드/.test(label) ? '가' : '이';
      const msg = label + particle + ' ' + modifier + end + '!';
      expect('한카리아스의\n' + msg, [own('boost', step * direction, stat)]);
      expect('상대 팬텀의\n' + msg, [foe('boost', step * direction, stat)]);
    }
  }
}
// Incomplete labels and results can meet only when the active actor
// matches the retained first line, never by consulting the last move.
const prefix = EventText.rankPrefix('상대 한카리아스의', z);
assert.deepEqual(EventText.rankResult('특수공격이 크게 떨어졌다!', z, prefix).map(
  (e) => [e.kind, e.side, e.species, e.key, e.value]), specialDrop);
const ours = EventText.rankPrefix('고릴타의', z);
assert.deepEqual(EventText.rankResult('공격과 스피드가 올라갔다!', z, ours).map(
  (e) => [e.side, e.key, e.value]), [['own', 'atk', 1], ['own', 'spe', 1]]);
for (const line of ['상대 한카리아스', '상대 한카리아스의 용성군!', '한카리아스의',
  '상대 한카리아스의 특수공격이', '고릴타의 공격이 떨어졌다!', '상대 팬텀의', '상대의']) {
  assert.equal(EventText.rankPrefix(line, z), null);
}
for (const line of ['떨어졌다!', '공격이 올라가지 않는다!', '방어가 떨어졌다?',
  '상대 고릴타의 공격이 올라갔다!', '용성군!', '상대 한카리아스의 특공이 떨어졌다!',
  '특수공격이 크게 떨어졌다! 그러나 실패했다!', '공격이 아마 내려갔다!']) {
  assert.deepEqual(EventText.rankResult(line, z, prefix), []);
}
for (const changed of [
  { ...z, foe: { species: 'Garchomp' } }, { ...z, foe: { species: 'Dragonite' } },
  { ...z, foe: { ...z.foe, hpPercent: 0 } }, { ...z, foe: {}, seen: { 'Garchomp-Mega-Z': z.foe } },
]) assert.deepEqual(EventText.rankResult('공격이 떨어졌다!', changed, prefix), []);
assert.equal(EventText.rankPrefix('한카리아스의', { ...ctx, foe: z.foe }), null);
assert.deepEqual(EventText.rankResult('공격이 올라갔다!', ctx, null), []);
for (const noisy of ['상대 펌의', '상대 팸의', '상대 팬터', '상대 팬텀의\n=느 ㅁㅁ']) {
  const got = parse(noisy + '\n특수공격이 크게 떨어졌다!', ctx);
  assert.deepEqual(got.map((e) => [e.side, e.key, e.value, e.review]), [['foe', 'spa', -2, true]]);
}
assert.equal(parse('상대 팬텀의 회피율이 떨어셨다!', ctx)[0].review, true);
const clearer = parse('상대 펌의\n방어가 떨어졌다!\n상대 팬텀의 방어가 떨어졌다!', ctx);
assert.equal(clearer.length, 1);
assert(!clearer[0].review);
for (const ignored of [
  '상대 팬텀의\n그러나 실패했다\n특수공격이 떨어졌다!',
  '상대 팬텀의\n크게\n공격이 떨어졌다!',
  '상대 팬텀의\n지진\n특수공격이 떨어졌다!',
  '상대 팬텀의 공격과 공격이 내려갔다!',
  '상대 팬텀의 공격이 떨어지고 공격이 올라갔다!',
  '상대 팬텀의 공격이 올라가고 방어가 더 떨어지지 않는다!',
  '상대 팬텀의 공격이 최고치까지 떨어졌다!',
  '상대 펌의\n스피드가 더 내려가지 않는다!',
  '상대 팬텀의\n능력 변화가 막혔다!',
  '상대 팬텀의 특수공격이 크게 떨어졌을 때',
  '상대 한카리아스의\n특공이 내려갔다!',
  '팬텀의\n특수공격이 떨어졌다!',
  '특수공격이 크게 떨어졌다!',
]) expect(ignored, []);

// A ceiling is a measurement, not another +1. Only the named stats
// belong to the result, even if the announced move usually raises two.
const floette = {
  team: [{ species: 'Floette-Mega', selected: true, moves: ['Calm Mind', 'Moonblast'] }],
  active: 0, foe: { species: 'Gyarados' },
};
const calm = ['move', 'own', 'Floette-Mega', '', 'Calm Mind'];
const raise = (key) => ['boost', 'own', 'Floette-Mega', key, 1];
const max = (key) => ['boost', 'own', 'Floette-Mega', key, 6, 'absolute'];
expect('플라엣테의 명상!', [calm], floette);
expect('플라엣테의 명상! 그러나 실패하고 말았다!', [calm], floette);
expect('플라엣테의 명상! 플라엣테의 특수공격이 올라갔다!', [calm, raise('spa')], floette);
for (const result of [
  '특수공격과 특수방어가 함께 올라갔다',
  '특수 공격 및 특수 방어가 각각 1단계 상승했다',
  '특수공격이 오르고 특수방어도 올랐다',
  '특공이 상승하고 특방이 상승하였다',
]) expect('플라엣테의\n' + result + '!', [raise('spa'), raise('spd')], floette);
expect('플라엣테의 특수공격과 특수방어가 함께 올랐다!\n메가플라엣테의 특공이 올랐다!',
  [raise('spa'), raise('spd')], floette);
for (const result of [
  '특수공격과 특수방어가 더 이상 올라가지 않는다',
  '특수공격과 특수방어는 더 이상은 오르지 않는다',
  '특공과 특방은 더는 올라갈 수 없다',
  '특공과 특방은 이 이상 오를 수 없다',
]) expect('메가플라엣테의\n' + result + '!', [max('spa'), max('spd')], floette);
expect('플라엣테의 특수공격은 더 이상 올라가지 않는다! 플라엣테의 특수방어가 올랐다!',
  [max('spa'), raise('spd')], floette);
expect('플라엣테의 특수방어가 더 올라가지 않는다! 플라엣테의 특수방어는 더 이상 올라가지 않는다!',
  [max('spd')], floette);
expect('한카리아스의 특수방어가 더 올라가지 않는다!', [own('boost', 6, 'spd', 'absolute')]);
expect('한카리아스의 방어\n가 더 올라가지 않는다!', [own('boost', 6, 'def', 'absolute')], choice());
expect('상대 팬텀의 공격이 더 떨어지지 않는다!', [foe('boost', -6, 'atk', 'absolute')]);
expect('상대 팬텀의 방어는 더 이상 내려가지 않는다!', [foe('boost', -6, 'def', 'absolute')]);
assert.deepEqual(EventText.rankResult('공격이 더 올라가지 않는다!', z, prefix).map(
  (e) => [e.side, e.species, e.key, e.value, e.absolute]), [['foe', 'Garchomp-Mega-Z', 'atk', 6, true]]);
for (const ignored of [
  '플라엣테의 명상은 더 이상 올라가지 않는다!',
  '플라엣테의 능력은 더 이상 올라가지 않는다!',
  '특수공격과 특수방어가 더 이상 올라가지 않는다!',
  '플라엣테의 특공과 특수공격이 더 이상 올라가지 않는다!',
  '플라엣테의 특수방어가 더 이상 올라가지 않는다?',
  '플라엣테의 특수방어가 더 이상 올라가지 않을 때',
  '플라엣테의 특수공격이 더 이상',
  '상대 플라엣테의 특수방어는 더 오르지 않는다!',
  '갸라도스의 공격이 더 올라가지 않는다!',
  '상대 갸라도스의 위협으로 공격이 더 떨어지지 않는다!',
]) expect(ignored, [], floette);
expect('플라엣테의 특수공격은 더 이상 올라가지 않는다!', [],
  { ...floette, team: [{ ...floette.team[0], hpPercent: 0 }] });
expect('상대 팬텀의 공격이 더 떨어지지 않는다!', [], { ...ctx, foe: {}, preview });

assert.equal(JSON.stringify(ctx), snapshot);
console.log('Korean battle message cases passed:', checked);
