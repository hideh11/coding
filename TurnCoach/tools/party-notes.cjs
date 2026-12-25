/* Regenerate the Korean release article from the same 12 guides shown in 1.4.1. */
'use strict';
const path = require('node:path');
const fs = require('node:fs');
global.window = global;
require('../web/data.js');
require('../web/selfplay-data.js');
require('../web/squad-guides.js');
const rows = SP_DATA.teams;
const name = (p) => CHAMPIONS_DATA.species.find((x) => x.name === p.species).ko;
const short = (p) => (p.species === 'Rotom-Wash' ? '워시로토무' : name(p).split(' (')[0]);
const notes = [
  `# 턴코치 랩 1.4.1 · 추천 파티 12팀의 구성 의도와 선출 가이드

2026년 12월 25일

그래스필드 파티를 골랐는데 첫 선출에 고릴타와 루차불이 없다면 어떻게 해야 할까요? 이 파티의 기본 선출은 에이스번·타부자고·워시로토무입니다. 에이스번의 유턴과 워시로토무의 볼트체인지로 상대를 확인하고, 유리한 순간에 타부자고를 내보내는 조합입니다. 스피드가 빠르고 비행 기술에 약한 상대를 만났다면 고릴타와 루차불을 함께 고르는 방법도 있습니다.

이번 업데이트에서는 추천 파티 12팀에 이런 판단 근거를 담았습니다. 한 팀을 고르면 여섯 마리를 함께 둔 이유부터 상대를 보고 세 마리를 바꾸는 방법까지 확인할 수 있습니다.

[Android APK 받기](https://raw.githubusercontent.com/hideh11/coding/main/TurnCoach/dist/TurnCoach-1.4.1.apk) · [전체 소스 받기](https://raw.githubusercontent.com/hideh11/coding/main/TurnCoach/dist/TurnCoach-1.4.1-source.zip) · [GitHub 프로젝트](https://github.com/hideh11/coding/tree/main/TurnCoach)

## 앱에서 읽는 방법

1. **내 파티 → 추천 파티 보기**에서 팀 이름 아래의 한 줄 설명을 비교합니다. 승률 순과 교체 예측 비교 양쪽에서 모두 확인할 수 있습니다.
2. 파티를 누르면 **구성 의도**, **기본 선출과 운용**, **상대에 따른 대체 선출 제안**, **주의할 점**이 나옵니다. 설명을 읽는 동안에는 현재 파티가 유지됩니다.
3. **여섯 마리의 역할**을 펼치면 각 포켓몬이 어떤 기술·특성·도구를 활용하는지 볼 수 있습니다. 아래의 모의대전 기록과 실제 세트도 함께 확인하세요.
4. 원하는 파티를 적용한 뒤에는 **내 파티 → 파티 해설**로 다시 열 수 있습니다. 파티를 편집했다면 원본을 기준으로 작성한 해설이라는 안내가 표시됩니다. 대체 선출은 자동 적용되지 않으므로 내 파티에서 직접 선택합니다.

턴코치 랩 1.4.0과 패키지 이름 및 서명이 같아 기존 앱 위에 설치할 수 있습니다. 버전 1.3.0 이하의 턴코치와는 별도로 설치됩니다.

## 어떤 파티부터 연습할까

표는 앱에서 교체 예측을 끈 모의대전 승률 순서입니다. 첫 번째 포켓몬이 선봉이고 나머지 두 마리가 후속입니다.

| 추천 파티 | 기본 선출 | 핵심 전략 |
| --- | --- | --- |
${rows.map((t) => `| ${t.id} ${t.title} | ${[...t.pick].map((n) => short(t.sets[n - 1])).join(' · ')} | ${SQUAD_GUIDES[t.id].summary} |`).join('\n')}

## 기본 선출과 대체 선출을 구분한 이유

기존 모의대전에서 기본 선출을 정한 방식은 두 가지입니다. C06은 세 마리를 고정하고 선봉을 바꾼 별도 재시험에서 패리퍼 선봉이 1,280전 898승을 기록했습니다. 다른 11팀은 팀마다 640경기 중 승리 횟수가 가장 많았던 선출을 사용했습니다. 자주 선택된 조합이 승수에서 유리할 수 있으므로 이 기록만으로 모든 상대에게 가장 좋은 조합을 결정할 수는 없습니다.

이 가이드의 구성 의도와 대체 선출은 등록된 세트와 상성을 바탕으로 작성한 전략 해설입니다. 대체 선출별 승률을 새로 측정하지 않았습니다. 기존 모의대전 결과, 파티 세트와 학습 모델은 유지했습니다.

## 파티별 운용과 여섯 마리의 역할`,
];
for (const t of rows) {
  const g = SQUAD_GUIDES[t.id];
  const picks = [...t.pick].map((n) => +n - 1);
  const label = (i) => (i === picks[0] ? '선봉' : picks.includes(i) ? '후속' : '대체');
  notes.push(`### ${t.id} · ${t.title}

${g.intent}

**기본 선출**　${short(t.sets[picks[0]])} 선봉 · ${picks
    .slice(1)
    .map((i) => short(t.sets[i]))
    .join('·')} 후속

${g.opening}

**대체 선출**　${g.swap}

**주의할 점**　${g.warning}

| 포켓몬 | 기본 배치 | 역할 |
| --- | --- | --- |
${t.sets.map((p, i) => `| ${name(p)} | ${label(i)} | ${g.roles[i]} |`).join('\n')}`);
}
notes.push(`## 업데이트 검증

파티 ID와 기본 선출을 대전 기록에 대조하고 72개 역할 설명을 각 포켓몬의 기술·도구·특성과 비교했습니다. 목록의 정렬을 바꾸고 원본 파티를 편집한 뒤에도 설명과 실제 저장 상태가 섞이지 않는지 검사했습니다. 화면 검증은 APK의 웹 자산과 Chromium을 사용해 320·390·1024픽셀 너비에서 진행했습니다. 실제 Android 기기의 설치와 동작, 실전 승률은 별도로 확인해야 합니다.

[기존 모의대전 집계](https://github.com/hideh11/coding/blob/main/TurnCoach/selfplay/results/statistics.md) · [선봉 비교](https://github.com/hideh11/coding/blob/main/TurnCoach/selfplay/results/diagnostics.md) · [파티별 기술과 능력 포인트](https://github.com/hideh11/coding/blob/main/TurnCoach/selfplay/results/TurnCoach-MD-Parties-KO.md)`);
fs.writeFileSync(path.join(__dirname, '../docs/TurnCoach-1.4.1-KO.md'), notes.join('\n\n') + '\n');
