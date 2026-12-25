# 턴코치 M-D 싱글 자가대전 실험 v1

2026년 12월 24일 기준 [포켓몬 챔피언스 랭크 시즌 M-9](https://champions-news.pokemon-home.com/en/page/884.html) 및 [레귤레이션 M-D](https://champions-news.pokemon-home.com/ko/page/878.html)를 대상으로 했다. 한국어 턴코치 앱의 기존 계산기에 오프라인 환경에서 학습한 행동 가치 보정을 추가하고, 추천 결과로 양쪽이 실제 모의대전을 진행했다. 개인 전적과 게임 화면은 수집하지 않았다.

[정책 JSON](results/TurnCoach-MD-SelfPlay-v1.json) · [파티 12팀과 세팅](results/TurnCoach-MD-Parties-KO.md) · [상위 3팀 텍스트](results/TurnCoach-MD-Top3.txt) · [상대별 성적과 불확실성](results/statistics.md) · [선봉 비교와 민감도](results/diagnostics.md) · [전이 규약](../rl/TurnCoach-RL-v1-KO.md)

## 모의대전 환경과 관측

- 실제 턴 처리는 MIT 라이선스의 [Pokémon Showdown 482fd0b](https://github.com/smogon/pokemon-showdown/tree/482fd0b15b7cbb740e3f9dc35c26d29bf9b613a9)에서 `gen9championsbssregmd`를 지정했다. [포맷](https://github.com/smogon/pokemon-showdown/blob/482fd0b15b7cbb740e3f9dc35c26d29bf9b613a9/config/formats.ts)과 [규칙](https://github.com/smogon/pokemon-showdown/blob/482fd0b15b7cbb740e3f9dc35c26d29bf9b613a9/data/mods/champions/rulesets.ts)을 사용했다. 이 실험 당시 시뮬레이터는 PC에서 실행했다. 턴코치 랩 1.4.0부터는 [기기 학습용 계산 모듈](../tools/mobile-sim/README.md)을 APK에 포함한다.
- 레벨 50, 팀 등록 6마리 중 선출 3마리, 도감 번호 및 도구 중복 금지, 배틀당 메가진화 최대 1회다. 등록에는 기본 폼을 사용했다. 세트당 66포인트, 능력치 하나당 32포인트 이하다. 후보 설계에서는 팀당 메가스톤을 한 개 이내로 정했다. 여러 메가스톤을 등록하는 경우는 시험하지 않았다.
- `teams.json`에는 후보 C01~C12와 시험 전용 H01~H10이 있다. 후보끼리만 학습·검증하고 H팀은 모델과 강도 확정 후 처음 대전시켰다. 검증기는 H팀의 합법성도 학습 전 확인한다. 두 집단은 같은 종을 일부 공유하지만 완전히 같은 파티나 동일 세트는 없다. 사람들의 사용률 비율에 맞춰 추출한 모집단은 아니다. 사람이 설계한 후보 중 우수한 조합을 비교했다.
- 선출은 공개된 상대 여섯 종을 기준으로 정한다. `match`는 가능한 세 마리의 조합을 모두 비교한다. 타입 상성과 공격 범위, 공격 속도, 핵심 멤버 가산점에 시드가 고정된 변동을 넣는다. `wide`는 변동 폭을 키우고 `core`는 앞 세 마리를 고정한다. 선출은 학습 대상에 포함하지 않는다. 메가진화는 해당 포켓몬이 기술을 쓰기로 한 첫 가능한 시점에 시도한다.
- 내 세트와 상태, 상대의 보이는 종과 HP 비율·상태 이상·랭크, 필드 등을 관측한다. 상대의 미공개 기술, 도구, 특성, 포인트나 이후 승패는 추천기에 넘기지 않는다. 상대 기술을 빈칸으로 둔 앱과 같이 11월 M-C 사전 분포 또는 습득기 추정으로 계산한다. 이미 공개된 기술을 턴마다 기억해 갱신하는 모델은 아니다. 상태는 시뮬레이터에서 얻어 화면 인식 오차를 포함하지 않는다.
- 앱에서 생성한 후보 중 시뮬레이터가 허용하는 기술과 교체를 비교한다. 반영 강도에 따른 Q 보정과 동점 처리 순서는 앱과 같다. 실제 턴의 기술 성패, 피해량, 상태, 도구, 교체, 날씨와 선후공은 Showdown에서 결정한다. 대미지 계산 시 한국어 설명과 다중 턴 KO 문구를 생략하고 같은 입력을 캐시한다. `FULL_CALC=1`은 캐시와 생략 처리를 끈다. 별도 12경기에서 전체 경과와 302개 결정, 후보 벡터 1,312개가 일치했다.
- 실제 게임의 초 단위 타이머를 적용하지 않았다. 모의대전은 60턴 또는 140번의 의사결정 단계를 넘겨 중단되면 무승부로 집계한다. 동시 기절 후 상대가 비어 있거나 추천 가능한 행동이 없는 등 예외 시 엔진 기본 행동을 썼다. 학습에서는 해당 시점이 포함된 플레이어 관점 전체와 상한 중단 경기를 제외했다. 상대방 관점에 누락이 없으면 그 관점은 남긴다. 최종 시험은 발생한 예외를 전부 포함하고 추가로 양쪽 비교 쌍을 같이 제외해 점검했다.

## 학습과 검증

| 구분 | 경기 수 | 입력과 목적 |
| --- | ---: | --- |
| 1차 자가대전 | 1,056 | 12 × 11 × 8. 기존 추천에 30% 탐색을 섞었다. 유효 1,924개 에피소드, 23,216행 |
| 2차 자가대전 | 1,584 | 12 × 11 × 12. 1차 선형 모델을 양쪽에 75% 반영하고 탐색을 20%로 줄였다. 유효 2,864개 에피소드, 35,143행 |
| 모델 선택 | 9,504 | 12 × 11 × 4개 시드 × 2개 진영 × 9가지 설정 |
| 주 시험 | 15,360 | 12 × 10 × 32개 시드 × 2개 진영 × 끔·켬 |
| 1위 선봉 탐색 | 1,280 | C06과 같은 상대 10팀, 새 시드 16개 × 2개 진영 × 4가지 선출 |
| 선봉 재시험 | 5,120 | C06과 같은 상대 10팀, 새 시드 64개 × 2개 진영 × 4가지 선출 |

**총 33,904경기 중 모델 학습에 사용한 대전은 앞의 2,640경기다.** 양쪽에서 같은 정책을 사용한다. 탐색을 할 때 80%는 기본 점수가 1위와 55점 이내인 후보에서, 나머지는 전체 후보에서 균일하게 고른다. 탐색으로 현재 1순위를 다시 고를 수도 있다. 한 사람이 한 결정부터 다음 결정까지 경험한 것을 한 행으로 쓴다. 이후 실제로 방문한 상태의 전체 후보가 다음 후보 목록이다. 승리 +1, 패배 −1, 무승부 0을 마지막 결정에 주며 그 전에는 0이다. 할인율은 0.95이고 교체 결정도 별도 단계다.

1차 모델은 `rl/train.py`를 이용한 선형 Fitted Q Iteration이다. 20회 반복, 새 계수 반영 비율 0.7, 규제 계수 0.006으로 정했다. 두 차례 자가대전 자료를 합친 58,359행에서 다음 네 가지를 학습했다.

- `FQIL`과 `FQI48`은 다음 후보들의 최대 Q로 목표를 갱신한다. 반복 24회, 새 계수 반영 비율 0.7이다.
- `MCL`과 `MC48`은 그 시점부터 대전이 끝날 때까지 실제로 받은 보상을 할인해 회귀한다. 이후의 가치가 같더라도 승리까지 결정이 많이 남았으면 목표값이 작아진다.
- `L`은 선형, `48`은 시드 20261224로 초기화한 48개 tanh 은닉 유닛을 고정하고 출력층을 학습한 모델이다. 평균 제곱 오차에 편향도 포함한 L2 규제를 적용했다. 규제 계수는 선형 0.003, 신경망 0.00055다. 입력은 턴코치 정책 규약 v1의 16개 값이다. 종·기술 이름 자체를 특징으로 넣지 않는다.

모델 선택에서는 4개 모델을 강도 50%와 100%로 평가하고, 끈 경우를 따로 기록했다. 학습 모델 중 승수가 가장 많은 설정을 선택했다. 동률이면 낮은 강도, 다시 동률이면 이름 순이다. 검증 승수는 [selection.json](results/selection.json)에 있다. `MC48` 100%가 538승으로 선택됐다. 기본 추천은 521승이다. 검증에서 선택한 뒤 파라미터를 고정했다. 모델 선택에 사용한 승률은 독립 시험과 구분한다.

상대 정책은 기본 추천 `base`, 공격 가산 `rush`, 피격 위험 감점 `safe`, 후보 점수에 0~24점의 균일 변동을 더하는 `varied`이다. 시드 순서대로 이 네 방식을 순환하며 상대 선출은 각각 match, core, wide, match다. 행동 방식만의 인과 효과를 분리하지 않는다. 우리 쪽의 선출은 match다. 모델 사용 전후와 진영 교환 경기의 양쪽 선출은 고정했다. 같은 시드의 결과가 완전히 같을 수도 있으므로 15,360경기를 서로 독립인 관측으로 취급하지 않는다.

## 재현

Node.js 24, Python 3.12, NumPy 2.3.5를 사용했다. 아래는 Linux에서 프로젝트 루트를 기준으로 실행하는 예다. 엔진은 별도 작업 디렉터리에 준비한다. 공개 게임 서버에 접속하지 않는다.

```sh
python3 -m pip install numpy==2.3.5
git clone https://github.com/smogon/pokemon-showdown.git ../showdown-md
git -C ../showdown-md checkout --detach 482fd0b15b7cbb740e3f9dc35c26d29bf9b613a9
export PS_ROOT="$(cd ../showdown-md && pwd)"
mkdir -p ../md-sim-libs
(cd ../md-sim-libs && npm install --ignore-scripts --no-audit --no-fund esbuild@0.25.12 ts-chacha20@1.2.0 preact@10.26.9 preact-render-to-string@6.5.13)
ln -s "$(cd ../md-sim-libs/node_modules && pwd)" "$PS_ROOT/node_modules"
(cd "$PS_ROOT" && node build)
python3 selfplay/reproduce.py ./local-build/replay --workers 8
```

실험에서는 위 커밋의 소스 아카이브와 `esbuild@0.25.12`, `ts-chacha20@1.2.0`, `preact@10.26.9`, `preact-render-to-string@6.5.13`을 격리된 환경에 설치하고 `node build`를 실행했다. PC 메모리가 부족하면 동시 프로세스 수를 낮춘다. 후속 선봉 비교는 별도로 다섯 프로세스를 쓴다. OS와 수치 연산 라이브러리가 달라지면 소수점 이하의 작은 차이가 날 수 있다.

### 기존 전이로 재학습

[데이터 ZIP](https://raw.githubusercontent.com/hideh11/coding/main/TurnCoach/dist/TurnCoach-MD-SelfPlay-data.zip)을 작업 폴더에 푼다. 압축 안의 `MD-data`에 두 학습 파일과 검증 CSV가 있다. 재학습은 `train1.jsonl`, `train2.jsonl`, `valid.csv`만 읽으며, 같은 폴더에 모델을 출력한다. 대전 엔진 없이 Python과 NumPy로 재학습할 수 있다.

```sh
python3 selfplay/reproduce.py ./MD-data --retrain
python3 rl/train.py ./MD-data/TurnCoach-MD-SelfPlay-v1.json --check
python3 selfplay/analyze.py ./MD-data/test.csv ./MD-data/statistics.md
python3 selfplay/diagnostics.py ./MD-data
node selfplay/parties.cjs ./MD-data/test.csv ./MD-data/parties.md ./MD-data/top3.txt
```

- `selfplay/results`에는 학습 단계별 모델, 학습·검증·시험 경기별 CSV 압축본과 집계 문서가 있다. `lead.csv`와 `repeat.csv`는 비 파티에 대한 후속 연구이며 순위에 합산하지 않는다. 실전 사용자가 제공한 원본 화면이나 비공개 데이터가 없다.
- CSV의 `pick`은 팀 번호가 1부터 시작하는 선출 세 자리다. 첫 자리는 선봉, 나머지 두 자리는 후속이다. `outcome`은 team 칸의 파티 시점에서 W·D·L이다. `side`는 해당 팀의 진영 1 또는 2, `cap`은 제한에 따른 중단 여부, `fallback`은 양쪽이 엔진 기본 행동을 선택한 총 횟수다.
- APK의 정적 데이터는 `python3 selfplay/embed.py ./MD-data`로 생성할 수 있다. 이 스크립트는 해당 배포판의 표본 수와 전적 검증 후 `web/selfplay-data.js`를 교체한다. 앱 기존 사용자 파티나 모델은 바꾸지 않는다. 결과를 보고 후보를 골랐으므로 1위 파티의 관측 승률에는 선택 편향이 있다.
