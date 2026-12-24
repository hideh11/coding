'use strict';
// node selfplay/parties.cjs test.csv teams-ko.md top3.txt
// The Showdown backup format uses EVs for the unscaled Champions Stat Points.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const roster = require('./teams.json');
const entries = roster.filter((t) => t.id.startsWith('C'));
const opponents = roster.filter((t) => t.id.startsWith('H'));
const team = new Map(roster.map((t) => [t.id, t]));
const catalog = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'web', 'data.js'), 'utf8'), catalog, {
  filename: 'data.js',
  contextCodeGeneration: { strings: false, wasm: false },
});
const data = catalog.window.CHAMPIONS_DATA;
const translate = (key) => {
  const map = new Map(data[key].map((x) => [x.name, x.ko]));
  return (name) => {
    const ko = map.get(name);
    assert(ko, '한국어 명칭 누락 · ' + name);
    return ko;
  };
};
const species = translate('species'),
  move = translate('moves'),
  item = translate('items'),
  ability = translate('abilities'),
  nature = translate('natures');
const stats = [
  ['hp', 'HP', 'HP'],
  ['atk', '공격', 'Atk'],
  ['def', '방어', 'Def'],
  ['spa', '특공', 'SpA'],
  ['spd', '특방', 'SpD'],
  ['spe', '스피드', 'Spe'],
];
const recipes = {
  C01: '한카리아스로 상대에게 교체를 유도하고 물·얼음 기술에는 누리레느를 내보냅니다. 마스카나의 기합의띠를 살리려면 상대가 스텔스록을 설치하기 전에 투입하세요.',
  C02: '구애안경 라티오스가 특수 화력을 맡고 핫삼이 불릿펀치로 마무리합니다. 용성군으로 특공이 떨어지거나 상대 페어리타입이 들어오면 교체를 고려하세요.',
  C03: '히드런이 끌어들이는 땅 기술은 부유 라티아스로 받습니다. 풍선이 터지면 히드런을 땅 기술 앞에 남겨 두지 마세요.',
  C04: '맘모꾸리로 스텔스록을 깔거나 얼음뭉치로 체력이 적은 상대를 정리합니다. 갸라도스는 메가진화하면 비행타입을 잃으므로 지진을 피하려면 진화 시점을 늦추세요.',
  C05: '메가리자몽Y의 가뭄으로 이상해꽃의 엽록소를 활용합니다. 상대가 날씨를 바꿀 수 있으면 솔라빔의 준비 턴까지 고려하세요.',
  C06: '패리퍼의 비를 받아 메가대짱이가 쓱쓱으로 먼저 공격하거나 브리두라스가 일렉트로빔을 바로 사용합니다. 대짱이의 풀 약점을 노리는 상대에게는 패리퍼나 브리두라스로 교체하세요.',
  C07: '마기라스가 모래바람을 일으키면 몰드류가 모래헤치기로 스피드를 확보합니다. 상대 격투 기술에는 라티오스를 고려하고 날씨가 끝나기 전 몰드류의 공격 기회를 잡으세요.',
  C08: '고릴타가 그래스필드를 만든 뒤 루차불이 그래스시드를 소비하면 곡예와 애크러뱃을 함께 활용할 수 있습니다. 루차불이 교체되면 곡예의 스피드 상승을 잃습니다.',
  C09: '코바르온은 스텔스록으로 교체를 견제하고 볼트체인지로 보만다의 진입을 돕습니다. 땅타입에게는 볼트체인지가 막히므로 직접 교체를 준비하세요.',
  C10: '레지에레키로 먼저 공격한 뒤 메타그로스의 불릿펀치로 마무리합니다. 상대 땅타입이 남아 있다면 구애안경으로 전기 기술에 묶이기 전에 마스카나나 어써러셔를 활용하세요.',
  C11: '사마자르의 암석액스로 상대 교체에 부담을 주고 메가히드런의 특수 기술로 압박합니다. 지진을 사용할 상대에게는 부유 라티아스를 남겨 두세요.',
  C12: '드래펄트의 특수 공격으로 상대 체력을 깎고 루카리오의 불릿펀치로 마무리합니다. 용성군을 무효화하는 페어리타입이 남아 있으면 섀도볼이나 유턴을 고려하세요.',
};
function tally() {
  return { n: 0, W: 0, D: 0, L: 0 };
}
function add(s, outcome) {
  s.n++;
  s[outcome]++;
}
const pct = (a, b) => (b ? ((100 * a) / b).toFixed(1) + '%' : '—');
const record = (s) => s.W + '승 ' + s.D + '무 ' + s.L + '패';
const title = (id) => id + ' ' + team.get(id).title;
const byWins = (a, b) => b.W * a.n - a.W * b.n || a.id.localeCompare(b.id);
function numbers(lines) {
  const keys = lines[0]
    .replace(/^\uFEFF/, '')
    .split(',')
    .map((s) => s.trim());
  for (const field of ['stage', 'team', 'opp', 'policy', 'pick', 'outcome'])
    assert(keys.includes(field), 'CSV 필수 열 누락 · ' + field);
  assert.equal(new Set(keys).size, keys.length, 'CSV 열 이름 중복');
  const all = new Map(
    entries.map((t) => [
      t.id,
      {
        id: t.id,
        ...tally(),
        used: t.sets.map(tally),
        lead: t.sets.map(tally),
        vs: new Map(),
        combos: new Map(),
      },
    ]),
  );
  const seen = new Set();
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    // run.cjs emits comma-free fields without quotation marks.
    const parts = lines[i].split(',').map((s) => s.trim());
    assert.equal(parts.length, keys.length, 'CSV 열 개수 오류 · ' + (i + 1) + '행');
    const row = Object.fromEntries(keys.map((k, j) => [k, parts[j]]));
    if (row.stage !== 'test' || row.policy !== 'on') continue;
    const { team: id, opp, pick, outcome } = row,
      s = all.get(id);
    assert(s && team.has(opp) && opp.startsWith('H'), '미등록 파티 · ' + (i + 1) + '행');
    assert(/^[1-6]{3}$/.test(pick) && new Set(pick).size === 3, '선출 번호 오류 · ' + (i + 1) + '행');
    assert(/^[WDL]$/.test(outcome), '경기 결과 오류 · ' + (i + 1) + '행');
    if (row.seed && row.side) {
      const k = [id, opp, row.seed, row.side, row.other].join('/');
      assert(!seen.has(k), '평가 경기 중복 · ' + k);
      seen.add(k);
    }
    add(s, outcome);
    for (const pos of pick) add(s.used[Number(pos) - 1], outcome);
    add(s.lead[Number(pick[0]) - 1], outcome);
    const code = pick[0] + [...pick.slice(1)].sort().join('');
    for (const [map, k] of [
      [s.vs, opp],
      [s.combos, code],
    ]) {
      if (!map.has(k)) map.set(k, { id: k, ...tally() });
      add(map.get(k), outcome);
    }
  }
  const sorted = [...all.values()].sort(byWins);
  for (const s of sorted) {
    assert(s.n > 0, '평가 경기 누락 · ' + s.id);
    for (const o of opponents) assert(s.vs.has(o.id), '상대 평가 누락 · ' + s.id + ' / ' + o.id);
    assert.equal(
      s.used.reduce((n, r) => n + r.n, 0),
      3 * s.n,
    );
    assert.equal(
      s.lead.reduce((n, r) => n + r.n, 0),
      s.n,
    );
    assert.equal(
      s.used.reduce((n, r) => n + r.W, 0),
      3 * s.W,
    );
    assert.equal(
      s.lead.reduce((n, r) => n + r.W, 0),
      s.W,
    );
  }
  return sorted;
}
function backup(selected) {
  return (
    selected
      .map(({ id }) => {
        const party = team.get(id);
        const sets = party.sets.map((s) => {
          const evs = stats.filter(([k]) => s.points[k]).map(([k, , en]) => s.points[k] + ' ' + en);
          return [
            s.species + ' @ ' + s.item,
            'Ability: ' + s.ability,
            'Level: 50',
            'EVs: ' + evs.join(' / '),
            s.nature + ' Nature',
            ...s.moves.map((m) => '- ' + m),
          ].join('\n');
        });
        return ['=== [gen9championsbssregmd] ' + title(id) + ' ===', ...sets].join('\n\n');
      })
      .join('\n\n\n') + '\n'
  );
}
function writeGuide(sorted) {
  const out = [];
  const add = (...rows) => out.push(...rows, '');
  function table(headers, rows) {
    const line = (row) => '| ' + row.join(' | ') + ' |';
    add(line(headers), line(headers.map(() => '---')), ...rows.map(line));
  }
  const name = (s, position) => species(team.get(s.id).sets[Number(position) - 1].species);
  const total = sorted.reduce((sum, s) => sum + s.n, 0);
  add('# 포켓몬 챔피언스 M-D 싱글 파티 가이드');
  add(
    '**시뮬레이션 1위는 ' +
      title(sorted[0].id) +
      '**입니다. 시험용 상대 ' +
      opponents.length +
      '팀을 상대로 ' +
      record(sorted[0]) +
      '를 기록했습니다. 아래에서 상위 세 팀의 구성과 선출 예시를 먼저 확인할 수 있습니다.',
  );
  add('## 평가 조건과 순위');
  add(
    '후보 ' +
      sorted.length +
      '팀이 학습 및 검증에서 제외한 상대와 치른 시뮬레이션 중 외부 모델을 켠 시험 경기 ' +
      total.toLocaleString('ko-KR') +
      '판만 집계했습니다. 승률은 승수를 무승부까지 포함한 경기 수로 나눈 값입니다. 동률은 후보 번호순으로 정렬했습니다. 게임 이용자와의 대전 성적을 예측하는 수치는 아닙니다.',
  );
  table(
    ['순위', '파티', '시험 전적', '승률', '최다 선봉'],
    sorted.map((s, i) => {
      const best = Math.max(...s.lead.map((x) => x.n));
      const leads = s.lead.map((a, j) => (a.n === best ? name(s, j + 1) : '')).filter(Boolean);
      return [i + 1, title(s.id), record(s), pct(s.W, s.n), leads.join('·') + ' ' + best + '회'];
    }),
  );
  add('## 파티 등록과 선출');
  add(
    '1. 표 순서대로 6마리를 등록합니다. 각 포켓몬은 총 66포인트를 사용하며 표에 없는 능력치는 0입니다. 메가진화할 포켓몬은 기본 모습으로 등록하고 해당 메가스톤을 지닙니다.',
    '2. 턴코치 1.2.0은 비 파티에 별도 선봉 재시험 결과를 적용합니다. 다른 파티의 첫 선출은 승수가 가장 많은 조합입니다. 사용 빈도가 승수에 영향을 주므로 상대의 6마리를 먼저 보고 바꿔 보세요.',
    '3. Pokémon Showdown에서는 Champions BSS Reg M-D를 선택합니다. 동봉한 상위 3팀 파일에서 원하는 팀의 구분선 다음부터 6마리만 복사해 가져오세요. `EVs` 칸의 숫자가 챔피언스 능력 포인트이므로 배수를 곱하지 않습니다.',
  );
  add(
    '선출은 3마리 중 하나로 고른 경기, 선봉은 첫 번째로 내보낸 경기를 뜻합니다. 두 빈도의 분모는 해당 팀 전체 시험 경기입니다. 승수는 그 포켓몬을 선출했거나 선봉으로 내보낸 경기에서 **팀이** 이긴 횟수입니다. 한 경기에서 세 마리의 선출 승수가 함께 올라갑니다.',
  );
  add(
    '선출 조합은 선봉을 구분하고 나머지 두 마리의 순서를 합쳐 가장 자주 쓴 3가지까지 표시합니다. 상대별로 승수가 패수보다 많으면 우세, 적으면 열세로 구분하고 각 범주에서 승률 기준 최대 두 팀을 소개합니다. 표본이 적은 조합과 상성은 특히 신중하게 해석하세요.',
  );
  sorted.forEach((s, rank) => {
    const party = team.get(s.id);
    add('## ' + (rank + 1) + '위 · ' + title(s.id));
    add('**' + record(s) + ' · ' + pct(s.W, s.n) + '**');
    add(recipes[s.id]);
    const first = [...s.combos.values()].sort(
      (a, b) => b.W - a.W || b.n - a.n || a.id.localeCompare(b.id),
    )[0];
    if (s.id === 'C06' && fs.existsSync(path.join(path.dirname(input), 'repeat.csv'))) {
      const log = fs
        .readFileSync(path.join(path.dirname(input), 'repeat.csv'), 'utf8')
        .trim()
        .split(/\r?\n/)
        .slice(1)
        .map((row) => row.split(','));
      const leads = ['123', '213', '312']
        .map((code) => {
          const games = log.filter((row) => row[2] === code);
          return { code, n: games.length, w: games.filter((row) => row[8] === 'W').length };
        })
        .sort((a, b) => b.w - a.w);
      assert(leads.every((l) => l.n === 1280));
      const trio = leads[0].code;
      add(
        '앱 기본 선출은 **' +
          name(s, trio[0]) +
          '** 선봉, ' +
          name(s, trio[1]) +
          '·' +
          name(s, trio[2]) +
          ' 후속입니다. 세 마리를 고정한 별도 재시험의 결과입니다. 아래 본시험 집계와 구분해서 보세요.',
      );
      table(
        ['선봉', '승수', '재시험 승률'],
        leads.map((l) => [name(s, l.code[0]), l.w + '/' + l.n, pct(l.w, l.n)]),
      );
    } else
      add(
        '본시험에서 가장 많이 이긴 조합은 **' +
          name(s, first.id[0]) +
          '** 선봉, ' +
          name(s, first.id[1]) +
          '·' +
          name(s, first.id[2]) +
          ' 후속입니다. 이 선출은 ' +
          first.n +
          '전 중 ' +
          first.W +
          '승이었습니다.',
      );
    table(
      ['번호 · 포켓몬', '도구', '특성 · 성격', '능력 포인트', '기술 4개'],
      party.sets.map((p, i) => [
        i + 1 + ' · ' + species(p.species),
        item(p.item),
        ability(p.ability) + ' · ' + nature(p.nature),
        stats
          .filter(([k]) => p.points[k])
          .map(([k, ko]) => ko + ' ' + p.points[k])
          .join(' / '),
        p.moves.map(move).join(' · '),
      ]),
    );
    const usage = (r) => r.n + '회 (' + pct(r.n, s.n) + ')';
    table(
      ['포켓몬', '선출 빈도', '선출 시 승수', '선봉 빈도', '선봉 시 승수'],
      party.sets.map((p, i) => [
        species(p.species),
        usage(s.used[i]),
        s.used[i].W + '승',
        usage(s.lead[i]),
        s.lead[i].W + '승',
      ]),
    );
    const picks = [...s.combos.values()]
      .sort((a, b) => b.n - a.n || b.W - a.W || a.id.localeCompare(b.id))
      .slice(0, 3);
    table(
      ['선봉', '후속 2마리', '선출 빈도', '시험 전적'],
      picks.map((p) => [
        name(s, p.id[0]),
        name(s, p.id[1]) + ' · ' + name(s, p.id[2]),
        usage(p),
        record(p),
      ]),
    );
    const results = [...s.vs.values()];
    const group = (all) =>
      all
        .slice(0, 2)
        .map((v) => title(v.id) + ' (' + record(v) + ', ' + pct(v.W, v.n) + ')')
        .join(' / ') || '해당 없음';
    add(
      '- **우세** · ' + group(results.filter((v) => v.W > v.L).sort(byWins)),
      '- **열세** · ' +
        group(
          results
            .filter((v) => v.W < v.L)
            .sort((a, b) => a.W * b.n - b.W * a.n || a.id.localeCompare(b.id)),
        ),
    );
  });
  add('## 시험 상대 찾아보기');
  add('각 상대의 등록 순서대로 6마리를 표시했습니다. 실제 시뮬레이션에서는 이 중 3마리만 출전했습니다.');
  table(
    ['번호', '팀명', '등록 포켓몬 6마리'],
    opponents.map((t) => [t.id, t.title, t.sets.map((s) => species(s.species)).join(' · ')]),
  );
  return out.join('\n');
}
const [input, md, txt] = process.argv.slice(2);
assert(process.argv.length === 5, 'node selfplay/parties.cjs test.csv teams-ko.md top3.txt');
assert(
  new Set([input, md, txt].map((s) => path.resolve(s))).size === 3,
  '입력과 출력 경로를 구분하세요.',
);
const sorted = numbers(fs.readFileSync(input, 'utf8').trimEnd().split(/\r?\n/));
const guide = writeGuide(sorted),
  showdown = backup(sorted.slice(0, 3));
fs.writeFileSync(md, guide);
fs.writeFileSync(txt, showdown);
console.log(
  '상위 3팀 · ' +
    sorted
      .slice(0, 3)
      .map((s) => s.id)
      .join(', '),
);
