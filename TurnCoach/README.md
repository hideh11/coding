# 턴코치 랩 1.14.6

한국어 포켓몬 챔피언스 싱글배틀 연습과 복기용 Android 앱입니다. 내 파티를 등록해 두면 화면에 보이는 이름과 HP 바를 읽고, 현재 기술과 교체 후보를 비교합니다. 게임 조작은 플레이어가 직접 합니다.

**[Android APK 받기](https://raw.githubusercontent.com/hideh11/coding/main/TurnCoach/dist/TurnCoach-1.14.6.apk)** · [처음 사용하는 방법](docs/TurnCoach-1.0.0-KO.md) · [소스 ZIP](https://raw.githubusercontent.com/hideh11/coding/main/TurnCoach/dist/TurnCoach-1.14.6-source.zip)

## 1.14.6 · 수동 데미지 계산

[자동 인식 원리와 수동 계산 사용법](docs/TurnCoach-1.14.6-KO.md) · [APK 체크섬](dist/TurnCoach-1.14.6.apk.sha256)

- **대전 분석 → 수동 계산**에서 현재 대전을 복사해 비교합니다. 내 파티가 비어 있어도 양쪽 포켓몬과 폼을 검색할 수 있습니다. 플로팅에서는 **상세 · 수정**으로 들어가세요.
- 내 공격과 상대 공격을 전환하고 기술을 눌러 변경합니다. 양쪽 능력 포인트와 랭크, 성격, 특성, 도구, HP, 상태 이상, 날씨와 장막을 조정할 수 있습니다.
- 이론 피해, 명중 후 남는 HP, 명중률을 반영한 1타 기절 확률을 구분합니다. 닫으면 계산용 변경이 사라지고 대전은 그대로 유지됩니다.

## 1.14.5 · 사진 파티 저장 후 대전 분석 이어가기

[변경 사항과 사용 방법](docs/TurnCoach-1.14.5-KO.md) · [APK 체크섬](dist/TurnCoach-1.14.5.apk.sha256)

- 사진을 이미 저장했다면 다시 등록할 필요가 없습니다. **대전 분석 → 내 선출 지정**에서 현재 출전 중인 포켓몬을 먼저 고르고 후속 둘을 지정합니다. 상대 이름과 HP를 입력하면 기술과 교체를 비교합니다.
- 선출을 정하지 않고 플로팅을 켜도 대전 화면에서 확인된 내 포켓몬으로 기술을 분석합니다. 아직 출전을 확인하지 못한 나머지 포켓몬은 교체 후보에 포함하지 않습니다.
- 선출 전에는 **상대 6마리 입력**을 누르세요. 상대 명단이 저장되어 있다면 **선출 추천 보기**에서 바로 선봉과 후속을 비교합니다.

## 1.14.4 · 최신 로그 다음 턴으로 자동 보정

[변경 사항과 사용 방법](docs/TurnCoach-1.14.4-KO.md) · [APK 체크섬](dist/TurnCoach-1.14.4.apk.sha256)

- 게임의 **로그 확인**에는 종료된 턴까지 표시됩니다. 최신 로그가 6턴이면 현재 명령 턴은 7턴입니다. 최신 페이지에서 같은 번호를 두 번 확인하면 밀린 만큼만 보정합니다.
- 누락된 장막과 랭크 변화는 로그에 나온 턴에 기록합니다. 같은 기록을 다시 열어도 효과 시간을 더 차감하지 않습니다.
- 직접 입력하는 **현재 게임 턴**은 입력값 그대로 적용합니다.

## 1.14.3 · 메가폼 자동 인식과 턴·랭크 추적 개선

[업데이트 상세와 사용 방법](docs/TurnCoach-1.14.3-KO.md) · [APK 체크섬](dist/TurnCoach-1.14.3.apk.sha256)

- 대전 중 이름표 옆 아이콘과 진화 문구를 함께 읽습니다. 메가한카리아스Z는 상대의 기술이 드러나기 전까지 특수 기술을 우선합니다.
- 명령 화면이 빠르게 돌아오거나 전투 메시지가 뒤늦게 도착한 경우의 턴 누락을 줄였습니다. 필드의 분수는 변화량만 참고합니다.
- 나뉘어 표시되는 랭크 문구를 연결합니다. 메가진화와 실제 교체를 구분하고, 최신 기록에서 발견한 미확인 랭크는 직접 확인할 수 있습니다.

## 1.14.2 · 턴과 장막 추적, 상대 기술 추정 수정

[업데이트 상세와 사용 방법](docs/TurnCoach-1.14.2-KO.md) · [APK 체크섬](dist/TurnCoach-1.14.2.apk.sha256)

- 첫 명령을 놓치거나 기절 후 교체했을 때, 빠른 선택과 HP 표시 지연으로 턴 전환을 놓치는 상황을 보완했습니다.
- 플로팅 하단에 양쪽 장막과 순풍의 남은 턴이 보입니다. 상단 턴 숫자를 누르면 시작과 해제, 남은 턴을 직접 보정할 수 있습니다.
- 보만다를 포함한 11종의 메가스톤 채용률을 갱신했습니다. 선출 모의대전에서도 폼별로 기술과 도구를 함께 뽑습니다. [추정 기준](docs/prior.md)

## 1.14.1 · 대전 기록과 턴 동기화, 모의 승률 표시 개선

[업데이트와 턴 보정 방법](docs/TurnCoach-1.14.1-KO.md) · [APK 체크섬](dist/TurnCoach-1.14.1.apk.sha256)

- 최신 **대전 기록**에서 턴 번호와 양쪽 화살표가 보이게 약 2초간 유지하세요. 두 번 같은 번호를 읽으면 밀린 턴과 추적 중인 날씨·필드 시간을 보정합니다.
- 한쪽의 이름과 HP만 보이는 경우와 명령 버튼을 빠르게 지나친 경우에도 전환을 확인합니다. 턴 자동 추적과 한국어 메시지 자동 인식은 따로 설정할 수 있습니다.
- 플로팅 제목에서 실행 버전을 확인할 수 있습니다. 선출에서 **모의대전**을 누르면 조합별로 전적을 표시하고 10전부터 모의 승률을 함께 보여 줍니다.

## 1.14.0 · 현재 상대와 선출별 모의대전

[사용 방법과 결과 해석](docs/TurnCoach-1.14.0-KO.md) · [APK 체크섬](dist/TurnCoach-1.14.0.apk.sha256)

- 상대 여섯 마리를 확인하고 **모의대전**을 누르면 1순위와 대안 두 개를 각각 10전 또는 30전씩 비교합니다. 누르기 전에는 승률을 계산하지 않습니다.
- 세 조합이 모두 50% 이하일 때만 나머지 선출까지 검사합니다. 전체 검사에서는 목록에서 다른 선봉과 후속을 골라 **이 선출로 시작**을 누를 수 있습니다.
- **중지**를 누르면 같은 화면에서 완료한 경기까지 확인할 수 있습니다. **다시 계산**은 새 표본으로 시작합니다. 상대 기술과 도구는 추정하며, 표시된 승률은 이번 모의대전에서 이긴 비율입니다.

## 1.13.1 · 선출 추천 화면 정리

[업데이트와 승률 계산 소요 시간](docs/TurnCoach-1.13.1-KO.md) · [APK 체크섬](dist/TurnCoach-1.13.1.apk.sha256)

- 선출 추천의 고정 모의대전 승률표와 추천 파티 목록의 12팀 합산 수치를 삭제했습니다. 파티별 시험 기록은 해당 파티의 해설에서 확인할 수 있습니다.
- **1순위 · 대안 1 · 대안 2**를 선택해 추천 근거와 **상대 6마리별 대응**을 비교하세요. 추천 순위와 계산 방법은 유지했습니다.
- 별도 시험 도구로 현재 상대에 맞춘 모의대전 소요 시간을 측정했습니다. 1.13.1에서는 선출 시 모의대전을 실행하지 않습니다.

## 1.13.0 · 선공 마무리와 교체 후 반격 판단

[업데이트와 예시 대전](docs/TurnCoach-1.13.0-KO.md) · [APK 체크섬](dist/TurnCoach-1.13.0.apk.sha256)

- 먼저 상대를 쓰러뜨릴 수 있는 공격을 우선합니다. 피해 난수나 명중 조건에 따라 **선공 1타 예상**과 **선공 1타 가능**을 구분합니다.
- 공격 전에 기절할 수 있으면 교체 후 피격을 버티고 다음 턴에 반격할 포켓몬을 찾습니다. 상세에서 예상 잔여 HP와 반격 기술을 확인하세요.
- 수동 수정과 메시지 인식으로 랭크가 중복 적용되는 경우, 교체 때 남은 이전 랭크와 일부 특성·도구·기술의 피해 계산을 수정했습니다.
- 플로팅에서 **선출 인식**을 누르세요. **일시 정지 → 대전 종료**에서 결과를 확인하고 저장합니다. 기절 알림에 이름과 다음 행동을 표시합니다.

## 1.12.0 · 턴 자동 추적과 복기 기록 개선

[업데이트 설명과 턴 보정 방법](docs/TurnCoach-1.12.0-KO.md) · [APK 체크섬](dist/TurnCoach-1.12.0.apk.sha256)

- 플로팅 중 명령 화면이 사라졌다가 돌아오면 HP, 교체, 대전 메시지와 선택 시간 변화를 비교합니다. 명령 메뉴를 닫거나 화면이 잠시 가려져도 자동으로 턴을 넘기지 않습니다.
- **턴 숫자 → 대전 추적**에서 전환 근거를 확인합니다. 물음표가 표시되면 **현재 턴 유지** 또는 **다음 턴**을 선택합니다. 여러 턴이 밀렸다면 **턴 맞추기**로 보정합니다.
- 기절 후 교체와 일반 교체를 구분합니다. 복기에서는 턴 경계와 기술을 따로 저장해 랭크와 필드의 적용 시점을 보존합니다.

## 1.11.0 · 동명 폼 인식과 행동 전 기절 위험

[변경 사항과 피해 계산 예시](docs/TurnCoach-1.11.0-KO.md) · [APK 체크섬](dist/TurnCoach-1.11.0.apk.sha256)

- 대전 중 로토무처럼 이름이 같은 폼은 아이콘과 선출 명단으로 구분합니다. 명단과 아이콘이 충돌하면 **폼 선택**을 누르세요.
- 내구에 따른 피해 범위와 현재 HP 한도를 표시합니다. **상대 수정 → 상대 성격 · 능력 포인트**에서 배분을 지정할 수 있습니다.
- 행동 전에 먼저 쓰러질 수 있는 기술과 교체 직후 쓰러질 수 있는 후보를 따로 점검합니다. **상세 · 수정**에서 우선도와 스피드, 위협이 되는 기술을 확인하세요.
- 한국어 메시지 자동 인식이 켜져 있으면 상단의 필드 이름과 턴 표시를 확인해 이번 턴의 계산에 적용합니다.

## 1.10.1 · 실전에서 선택할 때 알 수 있었던 정보로 학습

[수정 내용과 다시 학습하는 방법](docs/TurnCoach-1.10.1-KO.md) · [APK 체크섬](dist/TurnCoach-1.10.1.apk.sha256)

같은 턴에 상대가 먼저 교체하거나 공격해도 내 일반 행동은 양쪽의 첫 행동 전 정보를 사용합니다. 기절 후 출전은 별도로 그 출전 직전 상황을 반영합니다. 첫 행동 전 상태를 확인할 수 없는 일반 행동은 제외합니다.

**학습 기록 → 실전 기록으로 학습 → 선택한 경기 확인 → 상대 기술 사용 확인**에서 오인식된 상대 기술을 개별 제외할 수 있습니다. 1.10.0의 내장 모델과 추천 12팀은 유지했습니다. 기존에 실전 기록으로 학습했다면 유지할 경기들을 모두 선택해 다시 학습하고, 결과를 검토한 뒤 적용하세요. 앱 업데이트만으로 기존 모델을 덮어쓰지 않습니다.

## 1.10.0 · 도구 및 기절 후 교체 재학습, 실전 복기 학습과 새 추천 파티

[업데이트와 실전 기록 사용법](docs/TurnCoach-1.10.0-KO.md) · [재학습 재현](renew/README.md) · [행동 모델](renew/results/TurnCoach-MD-Items-MC48.json) · [상대 예측](renew/results/TurnCoach-MD-Items-Forecast.json) · [신규 12팀 구성과 선출 기록](exploration/results/TurnCoach-1.10.0-Parties.csv) · [APK 체크섬](dist/TurnCoach-1.10.0.apk.sha256)

1. 이전 앱을 삭제하지 않고 업데이트하세요. **학습 기록 → 도구·기절 후 교체 모델 → 재학습 모델 두 개 적용**을 선택하면 새 행동 모델과 상대 교체 예측을 함께 사용합니다. 적용 전 설정으로 복원할 수 있습니다.
2. **학습 기록 → 실전 기록으로 학습**에서 승패가 확인된 경기를 고릅니다. 실제로 선택한 행동을 확인하고 상대가 직접 교체한 경우만 체크합니다. 1.9.0 기록은 ‘1.9 기록도 부분 복원’에서 선택합니다. 복원한 행동에는 25% 가중치를 부여합니다. 학습과 적용은 구분되며 실전 데이터는 기기 안에서 처리합니다.
3. **내 파티 → 추천 파티 12팀**에는 이번에 선발한 12팀만 있습니다. 120팀 예선과 36팀 선발전 후 별도 상대 24팀으로 자동·기본·대체 선출을 평가했습니다. 내 파티와 복기는 보존됩니다.

2,576경기 중 1,891경기로 행동 40,019건과 상대 행동 35,088건을 학습했습니다. 472경기는 검증에 사용하고 213경기는 제외했습니다. 동일 조건 384쌍에서 이전 모델은 223승, 새 모델은 220승을 기록했습니다. 교체 대상 적중률은 59.38%에서 60.93%로 올랐고 교체 확률 오차는 0.07929에서 0.08061로 커졌습니다. 승률 개선은 확인되지 않았습니다.

아래 과거 버전 설명은 당시의 화면과 결과입니다. 이전 추천 목록과 선출 기록은 실험 재현을 위해 소스에만 남겼습니다.

## 1.9.0 · 구애 도구의 기술 제한, 기절 후 교체와 대전 복기

[업데이트와 사용법](docs/TurnCoach-1.9.0-KO.md) · [APK 체크섬](dist/TurnCoach-1.9.0.apk.sha256)

1. **구애머리띠·구애안경·구애스카프**는 첫 사용 기술을 확인한 뒤 다른 기술을 제외합니다. 인식을 놓쳤다면 **대전 추적 → 사용 기술 기록**에서 기술을 선택합니다. 교체하거나 도구를 잃으면 고정이 풀립니다. 돌격조끼가 작동하면 변화기를 추천하지 않습니다.
2. **다음 출전 추천**은 내 포켓몬이 기절하면 살아 있는 후속을 비교합니다. 직전 상대만 아는 경우에는 임시 순위임을 표시합니다. 실제로 선택했다면 **이 포켓몬 출전 기록**을 누르세요.
3. **대전 복기**에서는 턴과 장면별로 당시 추천, 실제 행동, 남은 HP와 필드를 확인합니다. 확실한 종료 문구나 선출 3마리의 기절을 확인하면 결과를 저장합니다. 누락된 경기 결과는 **대전 종료**에서 직접 저장합니다. 복기 화면에서 결과·메모 수정, 텍스트 내보내기와 삭제가 가능합니다.

이전 1.8.0 공개 APK에서 바로 업데이트할 수 있습니다. 도구와 기절에 따른 행동 제한은 모델을 바꾸지 않아도 적용됩니다. 262팀 기반 학습 모델은 유지했습니다.

## 1.8.0 · 대전 상태 추적과 교체 예측 재학습

[업데이트와 사용법](docs/TurnCoach-1.8.0-KO.md) · [훈련 기록과 재현](retrain/README.md) · [행동 평가](retrain/results/TurnCoach-MD-State-MC48.json) · [교체 예측](retrain/results/TurnCoach-MD-State-Forecast.json) · [APK 체크섬](dist/TurnCoach-1.8.0.apk.sha256)

1. 이전 공개 APK를 삭제하지 않고 업데이트합니다. **학습 기록 → 상태 추적 모델 → 재학습 모델 두 개 적용**을 선택하세요. 기존 모델로 복원할 수 있습니다. 기절한 포켓몬을 후보에서 제외하는 규칙은 즉시 작동합니다.
2. **대전 분석 → 대전 추적** 또는 작은 플로팅 창의 **턴 숫자**에서 양쪽 HP·기절·능력치 7종·상태 이상·도구·특성·날씨·필드·장막·설치기 변화를 확인합니다. 한국어 메시지를 기기 안에서 판독합니다. 기록 화면과 불확실한 결과는 직접 확인하세요.
3. 턴 번호 인식이 안 되면 **다음 턴**을 누르세요. 지속 시간은 현재 턴을 포함한 추정치이며 ±로 보정합니다. 실시간 문구를 놓치면 상태를 직접 입력하세요. 다음 경기는 **새 대전** 또는 새 선출 적용으로 시작합니다.

262팀으로 2,256경기를 생성했습니다. 이 중 1,483경기로 학습하고 370경기로 검증했으며 자동 대체 행동이 발생한 403경기는 제외했습니다. 별도 상대 96팀을 이용한 384쌍에서 188승에서 199승으로 늘었습니다. 승률 차이 95% 구간은 −1.56%p~+7.55%p입니다. 실제 기기에서의 한국어 실시간 인식률과 실제 대전 승률은 측정하지 않았습니다.

## 1.7.0 · 선출 화면에서 버튼 한 번으로 상대 6마리 인식과 선출 추천

[업데이트와 사용법](docs/TurnCoach-1.7.0-KO.md) · [인식 방법과 검증](docs/preview.md) · [APK 체크섬](dist/TurnCoach-1.7.0.apk.sha256)

1. 내 파티 여섯 마리를 등록하고 **대전 분석 → 플로팅 시작**에서 화면 공유를 허용합니다. 선봉을 미리 선택할 필요가 없습니다.
2. 게임 오른쪽에 상대 아이콘 여섯 개가 보이면 플로팅 창의 **선출 인식**을 누릅니다. 인식이 확실하면 선봉과 후속 두 마리가 바로 나옵니다. **대안 1·2**와 이유를 확인하세요.
3. 잘못 읽은 칸은 **상대 수정**에서 바꾸고 재추천합니다. 불확실한 후보나 중복은 먼저 확인합니다. 앱 안에서 선출을 적용하려면 **이 선출로 시작**을 누르고 확인합니다. 게임 조작은 직접 합니다.

저장된 사진도 **대전 분석 → 선출 화면 불러오기**에서 읽을 수 있습니다. 이전 두 장의 파티 등록, 확장 추천 12팀, 학습 모델과 대전 분석은 유지합니다.

## 1.6.0 · 262팀에서 다시 뽑은 12팀과 사진 등록

[업데이트와 사용법](docs/TurnCoach-1.6.0-KO.md) · [12팀 전원 세팅·선출·전적 CSV](exploration/results/TurnCoach-1.6.0-Parties.csv) · [실험과 재현](exploration/README.md) · [사진 인식](docs/vision.md) · [APK 체크섬](dist/TurnCoach-1.6.0.apk.sha256)

- **내 파티 → 확장 추천 12팀 보기**에서 10개 신규 팀과 기존 C09, C12를 확인하세요. 예선과 선발전 후 별도 상대 48팀으로 시험했습니다. 자동 선출로 새 목록 852승, 이전 목록 829승을 기록했습니다. 각각 1,152경기이며 차이의 95% 재표집 구간은 −3.13%p~+7.03%p입니다. 기존 12팀도 별도 메뉴로 남겼습니다.
- **내 파티 → 사진 두 장으로 파티 등록**에서 같은 파티의 한국어 능력·스테이터스 화면을 선택하세요. 이름과 폼, 특성·도구·기술·성격 보정·포인트를 확인한 뒤 **저장 후 선출 추천**을 누르세요.
- 상대 6마리는 같은 6칸 화면의 사진 한 장으로 읽거나 이름을 입력하세요. **선봉과 후속 2마리 추천**을 누르면 세 조합의 장단점을 보고 적용할 수 있습니다. 아이콘만 보이는 화면은 1.7.0부터 직접 인식할 수 있습니다.

이전 1.5.0과 패키지와 서명이 같습니다. 공개 APK를 설치한 경우 앱을 삭제하지 말고 업데이트하세요. 모의 승률은 내장 M-D 환경에서 측정했습니다.

## 1.5.0 · 상대 6마리별 선출 추천과 262팀 기기 학습

[변경 사항과 사용법](docs/TurnCoach-1.5.0-KO.md) · [12팀 선출별 승률 CSV](exploration/results/TurnCoach-1.5.0-Lineups.csv) · [확장 정책 JSON](exploration/results/TurnCoach-MD-Expanded-v1.json) · [모의대전 기록과 재현](exploration/README.md) · [APK 체크섬](dist/TurnCoach-1.5.0.apk.sha256)

1. **내 파티 → 상대 6마리 입력 · 선출 추천**에서 여섯 종을 입력한다. 내 파티가 6마리이면 최대 60개 선출을 비교한다. 선봉·후속별 선택 이유와 상대별 대응을 살펴보고 세 조합 중 하나를 확인한 뒤 적용한다.
2. **내 파티 → 추천 파티 보기**에서 기본과 가이드 대체 선출을 조건별 8팀, 일반 32팀을 상대로 각각 64전씩 비교한 성적을 확인한다. 12팀 중 6팀에서 조건별 대체 승수가 더 높았다. 자동 추천은 입력 세트로 별도 계산하며 1순위의 일관된 승률 우위는 확인되지 않았다.
3. **학습 기록 → 기기에서 학습**은 기존 22팀에 새 240팀을 포함한다. 확장 자가대전 한 회차를 131경기로 설정하면 262팀이 한 번씩 출전한다. 확장 옵션을 끄면 이전 22팀으로 학습한다. 평가 128팀은 제외했다.
4. **학습 기록 → 확장 모델 비교**에서 240팀 자가대전으로 출력층을 추가 학습한 MC48을 선택할 수 있다. 일반 768전에서 기존 553승, 확장 549승으로 개선을 확인하지 못했다. 사용자 모델을 자동으로 교체하지 않는다.

턴코치 랩 1.4.1과 동일한 패키지와 서명이다. 기존 앱을 삭제하지 않고 업데이트한다. 모든 모의대전 수치는 M-D 가상 환경에서 얻은 결과다.

## 1.4.1 · 추천 파티 해설

**[12팀 구성 의도·선출 가이드](docs/TurnCoach-1.4.1-KO.md)** · [APK 체크섬](dist/TurnCoach-1.4.1.apk.sha256)

- **내 파티 → 추천 파티 보기**에서 팀별 한 줄 전략을 비교하고, 파티를 눌러 기본 선출과 운용 방법, 상대별 대체 선출, 주의할 점을 확인합니다.
- **여섯 마리의 역할**에서 기술·도구·특성을 활용하는 방법을 확인합니다. 이미 사용 중인 추천 파티는 **내 파티 → 파티 해설**로 바로 엽니다.
- 해설은 원본 12팀 기준입니다. 수정한 파티와 진행 중인 대전은 보존됩니다. 1.4.1 당시 전략으로 제안했던 대체 선출은 1.5.0에서 별도로 시험했습니다.
- 턴코치 랩 1.4.0과 동일한 패키지와 서명을 사용해 삭제하지 않고 업데이트할 수 있습니다.

## 1.4.0 · 기기 학습과 한카리아스 아이콘

**[업데이트와 사용법](docs/TurnCoach-1.4.0-KO.md)** · [기기 시뮬레이션](tools/mobile-sim/README.md) · [아이콘 PNG](docs/TurnCoach-Garchomp.png) · [1.4.0 APK 체크섬](dist/TurnCoach-1.4.0.apk.sha256)

이전 APK의 서명 키를 확보하지 못해 별도 패키지 `app.turncoach.lab`을 사용합니다. 턴코치 1.3.0을 지우지 않고 두 앱을 함께 설치할 수 있습니다. 기존 앱에서 **모델 저장**으로 정책 JSON을 내보내고 새 앱에서 **모델 가져오기**로 읽을 수 있습니다. 내 파티와 평가 기록은 자동으로 옮겨지지 않습니다.

1. **학습 기록 → 기기에서 학습**에서 내장 22팀끼리 자가대전을 실행하거나 내 파티 여섯 마리로 모의대전을 진행합니다. 기본값은 30경기입니다. 최근 행동 평가만 반영할 수도 있습니다.
2. 한 경기씩 저장합니다. 일시 정지한 뒤 앱을 다시 열고 이어서 학습할 수 있습니다. 모든 학습은 기기에서 진행합니다.
3. 유효 경기 5개마다 1개를 검증에 남깁니다. 결과를 확인한 후 **행동 모델 비교**와 **교체 예측 검토**에서 두 결과를 각각 적용하고 JSON으로 저장합니다. 처음부터 다시 학습하려면 **기기 학습 결과 삭제**를 사용하세요.
4. 행동 가치는 MC48의 출력층을 다시 맞추고 교체 예측은 내장 모델의 확률을 보정합니다. 모의대전 검증 오차가 실제 승률 개선을 보장하지 않습니다. 기기 학습으로 가져온 임의의 신경망 전체를 재학습할 수는 없습니다.

[1.1.0 변경 내용과 사용법](docs/TurnCoach-1.1.0-KO.md) · [PC 학습 도구](https://raw.githubusercontent.com/hideh11/coding/main/TurnCoach/dist/TurnCoach-1.1.0-training.zip) · [강화학습 지침과 데이터 규약](rl/TurnCoach-RL-v1-KO.md) · [예제 모델](https://raw.githubusercontent.com/hideh11/coding/main/TurnCoach/rl/TurnCoach-demo-v1.json)

## 1.3.0 · 상대 교체를 예상한 추천

[변경 내용과 대전 사례](docs/TurnCoach-1.3.0-KO.md) · [같은 대진에서 예측 끔·켬 비교](anticipation/results/report.md) · [상대 행동 예측 JSON](https://raw.githubusercontent.com/hideh11/coding/main/TurnCoach/anticipation/results/TurnCoach-MD-Forecast-v1.json) · [학습 방법과 규약](anticipation/README.md) · [데이터 ZIP](https://raw.githubusercontent.com/hideh11/coding/main/TurnCoach/dist/TurnCoach-MD-Forecast-data.zip)

1. **학습 기록 → 자가대전 모델 비교 → 모델 적용**으로 MC48을 강도 100%, 기기 선호도 해제로 사용한다. 이 조합이 실험 기준이다. 기존 정책을 유지한 채 예측만 사용해도 된다.
2. **대전 분석 → 상대 파티 · 설정**에서 선출 화면에 보인 종 여섯 마리를 직접 입력하고 **상대 행동 예측을 추천에 반영**을 켠다. 이미 세 마리가 등장했다면 출전 기록만으로도 반영한다. 잘못 읽은 이름이나 이전 HP를 고치고 기절한 상대는 HP 0으로 표시한다.
3. **직접 교체**는 상대가 이번 턴 교체 명령을 내릴 확률이다. **직접 교체한다면**은 그때 들어올 각 후보의 조건부 확률이다. 교체기와 기절 후 교대는 직접 교체에 포함하지 않는다. 상대 후보가 불완전하면 화면에는 간이 추정만 표시하고 기존 순위를 유지한다.
4. **학습 기록 → 모델 가져오기**에서 별도로 학습한 예측 JSON을 선택할 수 있다. 내장 모델과 같은 파일을 가져올 필요는 없다. **새 대전**으로 상대 명단과 출전 기록을 비운다.

**1.3.0 비교 결과** · 7,680쌍에서 MC48 56.94%, 예측을 함께 사용하면 61.05%였다. 차이의 95% 재표집 구간은 +0.94%p~+7.36%p다. 예외 처리가 없는 쌍만 보면 구간에 0을 포함한다. **내 파티 → 추천 파티 보기 → 1.3.0 예측 비교**에서 12팀의 변화를 확인할 수 있다.

![교체를 예상해 스톤샤워를 추천한 시뮬레이션](docs/forecast.png)

## 1.2.0 · 자가대전 모델과 추천 파티

[이번 업데이트와 사용법](docs/TurnCoach-1.2.0-KO.md) · [모델 JSON](https://raw.githubusercontent.com/hideh11/coding/main/TurnCoach/selfplay/results/TurnCoach-MD-SelfPlay-v1.json) · [파티 12팀 세팅](selfplay/results/TurnCoach-MD-Parties-KO.md) · [모의대전 코드와 재현](selfplay/README.md) · [행동 데이터와 전적 ZIP](https://raw.githubusercontent.com/hideh11/coding/main/TurnCoach/dist/TurnCoach-MD-SelfPlay-data.zip)

**내 파티 → 추천 파티 보기**에서 파티를 선택합니다. 내 파티와 대전 상태는 별도 보관됩니다. **학습 기록 → 자가대전 모델 비교 → 모델 적용**으로 모델을 켭니다. 실험과 같은 조건은 강도 100%, 기기 선호도 해제입니다. 이전 버전에서 가져온 파일과 설정은 자동으로 교체되지 않습니다.

모의대전 2,640경기의 행동 58,359개로 학습했습니다. 별도 시험 상대 10팀에 대한 7,680쌍의 승률은 기본 57.01%, 적용 57.72%이고 차이의 95% 재표집 구간은 −0.21%p~+1.63%p입니다. 이 실험으로 랭크배틀 승률 향상을 보장할 수 없습니다.

![추천 파티](docs/selfplay-ranking.png)

## 외부 모델 사용하기

**학습 기록 → 모델 가져오기**에서 턴코치 정책 JSON v1을 선택하세요. **예제 미리보기**는 별도 파일 없이 사용할 수 있습니다. 현재 대면의 기술·교체별 순위 변화를 확인한 다음 **모델 적용**을 누르세요. 꺼 두거나, 반영 강도를 조절하거나, 직전 모델로 복원할 수 있습니다.

PC에서는 Python 3.10 이상으로 기기에서 내보낸 1단계 평가나 별도로 수집한 다단계 대전을 학습합니다. 앱에서는 16개 입력과 단일 점수 출력을 갖는 선형 또는 tanh 은닉층 한 개의 모델을 지원합니다. 아래 명령은 연습용 합성 데이터 파일을 사용합니다. 예제 모델의 실전 성능은 검증하지 않았습니다.

```sh
python3 rl/audit.py rl/synthetic.jsonl
python3 rl/train.py rl/synthetic.jsonl demo.json --demo --name "턴코치 합성 연습"
python3 rl/train.py demo.json --check
```

![가상 예시 파티로 실행한 대전 분석](docs/preview.png)

## 시작하기

1. Android 8.0 이상과 최신 Android System WebView가 필요합니다. 턴코치 랩은 `app.turncoach.lab`으로 설치됩니다. 1.9.0 및 1.10.0 공개판과 서명이 같습니다. 기존 앱을 지우지 않고 업데이트하세요.
2. **내 파티**에서 예시를 수정하거나 지우고 3~6마리를 등록하세요. 각 포켓몬의 실제 기술, 도구, 특성, 성격과 능력 포인트를 맞추세요. 선출은 화면 인식 후 결정할 수 있습니다.
3. **대전 분석 → 캡처 불러오기**에서 한국어 가로 기술 선택 화면을 열어 양쪽 이름과 체력 추정값을 점검하세요. 이름이 틀리면 **수정**을 누르고 원하는 이름으로 학습할 수 있습니다.
4. 허용된 연습에서 **플로팅 시작**을 누르고 다른 앱 위에 표시와 화면 공유를 허용하세요. 가능하면 게임 하나만 공유하세요. 내 포켓몬은 선출한 세 마리에서 찾습니다.
5. 작은 창의 윗부분을 끌어 위치를 바꿀 수 있습니다. **상세 · 수정**으로 다른 후보와 추정 근거를 확인하세요. 수동 적용 후에는 **인식 재개**를 눌러야 합니다. **×** 또는 종료 알림을 누르면 공유가 끝납니다.
6. 게임에서 실제 선택한 행동을 기록한 뒤 **효과적** 또는 **아쉬움**으로 평가하면 기기에서 모델을 갱신합니다.
7. **대전 종료**에서 결과와 메모를 남깁니다. **대전 복기**에서 과거 경기의 장면을 골라 당시 추천과 실제 행동을 비교합니다.

화면 이미지는 파일로 저장하거나 전송하지 않습니다. 앱에 인터넷, 접근성 서비스, 마이크 또는 게임 제어 권한이 없습니다. 파티, 학습에 사용한 축소 글자 특징, 모델과 최근 행동은 앱의 로컬 저장소에 남습니다. 경기별 복기 기록은 기기 내부의 IndexedDB에 저장합니다. 앱 데이터를 지우기 전에 필요한 경기를 내보내세요. 사용자가 이미지를 따로 저장했다면 원래 파일은 기기에 남습니다.

## 지원 범위

- 싱글 M-D 도감 288개 등록 항목과 배틀 중 폼을 포함한 383개 계산 항목을 지원합니다. 같은 이름의 폼은 아이콘과 명단을 대조합니다. 판별이 어려운 폼, 별명, 상태와 필드는 직접 확인하세요. 파티 사진은 이름이 보이는 한국어 6칸 화면에서 읽습니다. 선출 화면은 우측 아이콘과 타입 기호를 읽습니다. 추천은 싱글 3마리 기준입니다.
- 상대 정보가 없으면 2026년 11월 Pokémon Showdown 싱글 M-C 집계 또는 습득 가능 기술로 추정합니다. 개인화는 사용자가 남긴 선택 평가로 학습합니다. 추천 점수는 승률과 다릅니다.
- HP는 바의 길이로 추정하므로 오차가 있습니다. 같은 값을 연속 확인해도 오인식이 반복될 수 있습니다. 이름표가 가려지거나 화면 공유가 차단된 환경에서는 직접 입력하세요.
- 한국어 공개 화면 표본과 브라우저 통합 시험을 거쳤습니다. 실제 Android 휴대폰과 태블릿의 화면 공유·회전·발열·게임 호환성은 검증하지 못했습니다.
- 비공식 도구입니다. [온라인 대전 주의사항](https://web-view.app.pokemonchampions.jp/battle/pages/events/rs179440087330payxlf/ko/event.html)과 대회 규정을 확인하고 외부 조언이 허용된 연습 또는 경기 후 복기에만 사용하세요.

## 검증 및 빌드

Linux x86-64에서 JDK 17 이상과 Python 3.10 이상을 사용합니다. 빌드 스크립트가 공식 Android SDK 35와 Build Tools 35를 내려받아 체크섬을 검증합니다. SDK 사용 조건은 [Android Developers](https://developer.android.com/studio/terms)를 참고하세요. 도감과 모델은 APK에 포함됩니다.

```sh
python3 -m unittest discover -s rl
python3 tests/test_transfer.py
node tests/squad_guides.cjs
node tests/trio.cjs
node tests/trio_sim_plan.cjs
node tests/trio_roster.cjs
node tests/trio_sim_engine.cjs
node tests/wide-pool.cjs
python3 -B exploration/refresh.py --check
JOBS=4 node exploration/refresh-embed.cjs --check
node tests/device-fit.cjs
node tests/device-calibration.cjs
node tests/check_mobile_sim.cjs
node tests/features.cjs
node tests/rl.cjs
node tests/vision.cjs
node tests/coach.cjs --all
python3 tools/check-catalog.py
node anticipation/check.cjs
node anticipation/check-partial.cjs
python3 -m unittest anticipation.test_analysis selfplay.test_analysis
node tests/legality.cjs
node tests/legality-worker.cjs
node tests/event_text.cjs
node tests/choice.cjs
node tests/ranked_damage.cjs
node tests/battle_state.cjs
node tests/turn_watch.cjs
node tests/item-choice.cjs
node tests/replacement.cjs --pool
python3 -B retrain/report.py --check
node tests/mobile-items.cjs
node tests/replay_fit.cjs
python3 -B renew/report.py --check
python3 -B tools/embed_items.py
python3 build_android.py --output local-build/TurnCoach-1.14.6.apk
```

빌드할 때 한국어 문자 인식용 [Tesseract.js-core 6.1.1](https://www.npmjs.com/package/tesseract.js-core/v/6.1.1)과 [tessdata_fast 한국어 모델](https://github.com/tesseract-ocr/tessdata_fast)을 확인된 SHA-256으로 검증하고 APK에 포함합니다. 라이선스는 Apache 2.0이며 앱의 **학습 기록 → 라이선스 보기**에서 확인할 수 있습니다. 기기에서 네트워크 다운로드를 하지 않습니다. 개발용 web 폴더만 열면 이 두 리소스가 없으므로 OCR은 APK로 검사하세요. [한국어 이벤트 규칙](web/event-text.js)은 [공개 다국어 말뭉치](https://github.com/abcboy101/poke-corpus/tree/454bdc303e0b10f24035c36fe6b489b53b1f8513)에서 대전 메시지의 표기와 조사를 확인했습니다.

```sh
export QA_APK=local-build/TurnCoach-1.14.6.apk
python3 -B tests/manual_ui.py
python3 -B tests/photo_match_ui.py
python3 -B tests/photo_live_ui.py
python3 -B tests/trio_sim_ui.py
python3 -B tests/trio_sim_expansion.py
# 선택 사항. 선출 60개를 각 10전씩 검사합니다.
QA_TRIO_FULL=1 python3 -B tests/trio_sim_expansion.py
python3 -B tests/message_ocr.py
python3 -B tests/live_decisions.py
python3 -B tests/battle_ui.py
python3 -B tests/command_vision.py
python3 -B tests/turn_ui.py
python3 -B tests/history_ui.py
# dist에 1.13.0 APK를 두거나 QA_PREVIOUS_130에 지정
python3 -B tests/overlay_upgrade.py
python3 -B tests/turn_replay_ui.py
python3 -B tests/replacement_ui.py
python3 -B tests/replay_ui.py
python3 -B tests/replay_fit_ui.py
python3 -B tests/league_ui.py
# dist에 1.9.0 및 1.10.0 APK를 두거나 각각 QA_PREVIOUS 및 QA_PREVIOUS_110으로 경로 지정
python3 -B tests/upgrade_ui.py
```

현재 목록을 다시 만들려면 [1.10.0 파티 검증](exploration/REFRESH-110.md)을 따르세요. 과거 1.5.0 선출을 대조하는 `node tests/trio_replay.cjs`는 이전부터 480개 중 36개에서 차이가 있어 현재 12팀 검증에는 사용하지 않습니다. `tests/squad_guides.cjs`는 과거 자료 검사용입니다.

상대별 선출과 새 추천 파티 설명은 `python3 -B tests/trio_ui.py`와 `python3 -B tests/squad_guides_ui.py`로 확인합니다. 위의 `QA_APK`와 Python Playwright, Chromium이 필요합니다.

기기 학습은 Python Playwright와 Chromium을 설치한 뒤 `QA_APK=local-build/TurnCoach-1.14.6.apk python3 tests/device_ui.py`로 시험합니다. 같은 환경 변수와 `python3 tests/device_trial.py`를 사용하면 시드 20261225의 확장 60경기를 재현합니다. 기존 22팀은 `QA_LEGACY=1`도 지정합니다.

선택적으로 Python Playwright와 Chromium으로 `python3 tests/ui.py`, `python3 tests/policy_ui.py`, `python3 tests/selfplay_ui.py`, `python3 tests/forecast_ui.py`를 실행합니다. 이미 설치한 Chromium을 사용할 때는 `CHROME` 환경 변수에 실행 파일 경로를 지정하세요. Node.js는 20 이상을 권장합니다. 배포본의 SHA-256은 `dist/TurnCoach-1.14.6.apk.sha256`에서 확인할 수 있습니다.

최초 로컬 빌드는 프로젝트의 `private-signing`에 별도의 서명키를 만듭니다. 이 폴더는 비공개로 두세요. 직접 만든 키로 서명한 파일은 공개 APK와 서명이 달라 덮어쓸 수 없습니다. 서명키와 테스트에 사용한 게임 캡처는 배포본에 포함하지 않습니다.

## 코드와 데이터

- `web/replay-fit.js`가 같은 턴의 첫 행동 전 상태와 실제 선택을 연결하고 기절 후 출전은 별도로 처리합니다. `web/replay-worker.js`가 수치 자료만 받아 학습합니다. 승패·행동·직접 교체를 확인하는 화면은 `web/replay-panel.js`입니다. `renew`의 학습과 `exploration/refresh` 계열의 파티 실험은 사용자 기록을 읽지 않습니다.

- 외부 정책의 평가와 검사는 `web/rl.js`, 가져오기·설정·평가 전송은 `web/policy-panel.js`와 `PolicyFiles.java`가 처리합니다. [정책 스키마](rl/policy.schema.json)와 [전이 스키마](rl/transitions.schema.json)를 제공하며, 합성 예제를 바꾼 뒤에는 `python3 tools/embed-policy.py`를 실행하세요.

- [화면 인식과 보정](docs/vision.md) · [상대 정보 추정](docs/prior.md) · [행동 순위와 학습](docs/model.md) · [검증 내역과 기기 점검표](docs/qa.md)
- `android/src/main`은 MediaProjection과 WebView를 연결합니다. `web/app.js`는 입력과 상태 관리를 담당합니다. 화면 판독은 `web/vision.js`, 기술·교체 비교와 학습은 `web/coach.js`에서 처리합니다.
- 데이터와 계산 엔진은 Battle Assistant 1.11.0의 공개 가능한 도감과 MIT 배포 번들을 재사용했습니다. `web/engine.bundle.js`는 Champions용 @smogon/calc 0.12.0을 포함한 사전 빌드 의존성입니다. 수정한 도감과 출처는 `web/data.js`의 meta에 남겼습니다. 도감은 [공식 M-D 목록](https://champions-news.pokemon-home.com/ko/page/878.html), Pokémon Showdown과 PokeAPI에 기반합니다.
- Noto Sans CJK KR 글자를 렌더링한 뒤 특징량만 생성합니다. 재생성에는 Python Pillow와 해당 글꼴이 필요합니다. 앱 아이콘은 한카리아스의 정면 얼굴을 단순화해 새로 디자인했습니다. 게임 원본 그림·음악·화면을 배포하지 않습니다. Pokémon 관련 명칭과 상표는 각 권리자에게 귀속됩니다. 관련 라이선스는 LICENSE, docs와 앱의 **학습 기록 → 라이선스 보기**에 있습니다.
