# 턴코치 기기 내 M-D 모의대전

기기 학습을 시작하면 전용 Web Worker가 [모의대전 계산기](../../web/sim-runtime.js)와 [행동 선택 및 관측 코드](../../web/play-local.js)를 읽는다. 계산에 필요한 데이터는 앱에 포함한다. 경기 도중 인터넷, 게임 계정, 화면 인식은 사용하지 않는다.

## 모의대전 규칙

- [Pokémon Showdown 482fd0b](https://github.com/smogon/pokemon-showdown/tree/482fd0b15b7cbb740e3f9dc35c26d29bf9b613a9)의 싱글 `gen9championsbssregmd` 규칙을 고정했다. 레벨 50으로 6마리 중 3마리를 선출한다. 실제 게임의 초 단위 타이머와 화면 인식 오차는 모사하지 않는다. 앱 데이터가 업데이트되기 전까지 규칙이 자동 변경되지 않는다.
- 내장 팀끼리 학습할 때는 [22팀](../../selfplay/teams.json)에서 서로 다른 두 팀을 균등하게 뽑는다. 내 파티 학습에서는 사용자의 여섯 마리와 내장 팀 하나를 대전시킨다. 양쪽의 행동과 결과를 기록한다. 데스크톱의 [기존 실험](../../selfplay/README.md)에서 시험용이던 H01~H10도 기기 학습에 참여한다. 기기 학습 결과를 그 팀들로 평가하면 독립 팀 시험으로 해석할 수 없다.
- 내 파티에는 서로 다른 도감 번호 6개, 각자 습득 가능한 기술 1~4개, 특성, 성격, 중복 없는 도구를 등록한다. 빈 도구는 여러 마리에게 허용한다. 능력 포인트는 항목당 정수 0~32, 합계 66 이하로 설정한다. 메가진화는 기본 폼에 메가스톤을 주면 되며 기술을 쓰는 첫 가능 시점에 시도한다. 전투 중에만 등장하는 폼은 초기 파티에서 제외한다. 편집기의 현재 HP와 선출 여부는 무시한다. 앱 도감과 계산기를 기준으로 입력을 점검하므로 공식 게임의 모든 세부 등록 규칙을 검증하지는 않는다.
- 선출은 [기존 시뮬레이터](../../selfplay/sim.cjs)의 `match` 방식을 공유한다. 행동 정책은 내 팀 상태, 상대의 공개된 여섯 종, 현재와 이전에 나온 상대의 종과 HP 비율, 상태 이상, 현재 능력 변화, 필드를 입력받는다. 상대의 실제 선출 세 마리와 미공개 기술·특성·도구는 보이지 않는다. 일루전은 화면에 보이는 종을 사용한다. 변신, 일루전 등으로 공개 정보가 불완전하면 예측 대상이 누락될 수 있다.
- 양측의 행동을 먼저 계산하고 그다음 두 명령을 확정한다. 탐색률은 12%이며 탐색 시 추천 후보 중 엔진에서 허용하는 행동 하나를 균등하게 뽑는다. 직전 경기까지의 정책을 사용하며 강제 교체도 행동으로 기록한다. 기술을 사용한 뒤 발생하는 교체와 기절 후 교체는 일반 턴의 직접 교체 정답에 넣지 않는다.
- 60턴 또는 140회의 결정 단계를 초과하면 경기를 중단한다. 행동 후보가 없으면 엔진 기본 명령을 선택하고 횟수를 기록한다. 중단과 기본 행동의 처리 및 훈련·검증 분할은 [학습기](../../web/device-fit.js)가 담당한다.

## 개발 및 검증

외부 의존성을 설치하지 않고 배포본을 검사하려면 프로젝트 루트에서 `node tests/check_mobile_sim.cjs`를 실행한다. 아래 절차는 계산기 번들을 다시 만들고 기존 CLI 결과와 비교할 때 사용한다. Linux와 Node.js 24에서 확인했다.

```sh
set -eu
work=$(mktemp -d)
export PS_ROOT="$work/ps"
mkdir "$PS_ROOT" "$work/deps"
commit=482fd0b15b7cbb740e3f9dc35c26d29bf9b613a9
curl -fLsS "https://codeload.github.com/smogon/pokemon-showdown/tar.gz/$commit" -o "$work/ps.tgz"
echo "9a663672cd57787e23d5f34385f6dc65216a20ac450c09e3f82a84d1ec955801  $work/ps.tgz" | sha256sum -c -
tar -xzf "$work/ps.tgz" --strip-components=1 -C "$PS_ROOT"
npm install --prefix "$work/deps" --no-audit --no-fund --ignore-scripts \
  esbuild@0.25.12 ts-chacha20@1.2.0 preact@10.26.9 preact-render-to-string@6.5.13
ln -s "$work/deps/node_modules" "$PS_ROOT/node_modules"
node tools/mobile-sim/build.cjs
sha256sum web/sim-runtime.js
(cd "$PS_ROOT" && node build)
node tests/check_mobile_sim.cjs
```

[빌드 스크립트](build.cjs)는 파일 시스템에서 표를 찾는 코드를 정적 모듈로 교체하고 M-D 포맷과 네 정수 시드를 쓰는 난수 생성 경로만 남긴다. 서버, 임의 팀 생성기, 별도 기술 습득표와 도감 설명문을 제외한다. 계산 캐시는 종류별 1,024개로 제한한다. 상위 소스의 MIT 고지를 번들 앞부분과 앱의 라이선스 화면에 포함한다. 생성된 파일의 SHA-256은 `bc28cac285bf15b8859d1a95b1bf306a6bcf51ce89908984486a9aa86be9beca`이다.

[검증 코드](../../tests/check_mobile_sim.cjs)는 내장 팀 일치 여부, 잘못된 사용자 입력, 일루전, 시드 재현, 양측 보상과 행동 특성 16개, 교체 대상이 없는 턴, 교체 확률 합계, 보정 전 예측 기록을 점검한다. `PS_ROOT`가 설정되어 있으면 탐색과 교체 보정을 끈 시드 4에서 양쪽 MC48 정책의 선출, 턴 수, 승패 및 행동별 특성이 원본 CLI와 일치하는지 검사한다. 이는 실행 경로를 검증하는 회귀 테스트이며 실전 승률의 검증은 별도로 필요하다.
