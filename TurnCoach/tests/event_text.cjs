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
  '상대 팬텀의 공격이 더 떨어지지 않는다!',
  '상대 팬텀의 능력은 떨어지지 않는다!',
  '한카리아스의 특수방어가 더 올라가지 않는다!',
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
assert.equal(JSON.stringify(ctx), snapshot);
console.log('Korean battle message cases passed:', checked);
