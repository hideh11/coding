# 턴코치 랩 1.14.10 Android 업데이트

[APK 다운로드](https://raw.githubusercontent.com/hideh11/coding/main/TurnCoach/dist/TurnCoach-1.14.10.apk) · [계산 예시](https://github.com/hideh11/coding/blob/main/TurnCoach/docs/TurnCoach-1.14.10-KO.md) · [프로젝트](https://github.com/hideh11/coding/tree/main/TurnCoach)

## 기존 앱에서 업데이트하기

1.14.9를 사용하고 있다면 기존 앱을 그대로 둔 채 위 APK를 열고 **업데이트**를 선택하세요. 설치 후 앱의 **데이터와 사용 범위**에서 버전이 1.14.10인지 확인할 수 있습니다. 설치 화면에서 서명 충돌이 나타나면 기존 앱을 삭제하기 전에 설치된 버전과 다운로드한 파일을 확인하세요.

## 첫 대면부터 실전 관측까지

이번 버전은 상대의 HP·방어·특방을 추정할 때 해당 폼에서 성격과 능력 포인트가 함께 가장 많이 쓰인 조합으로 시작합니다. 초기 표본은 2026년 11월 Pokémon Showdown의 챔피언스 싱글 53,645전에서 추린 315개 폼입니다. 현재 게임에서 만나는 상대의 배분은 이 통계와 다를 수 있습니다.

예를 들어 상대 갸라도스의 HP가 33% 남았다고 가정해 보겠습니다. 테스트에서 망나뇽의 신속은 첫 대면에 23.8~28.3%의 피해를 주므로 갸라도스가 버팁니다. 앞서 드래곤클로로 상대 HP가 100%에서 48%로 줄었다는 기록을 추가하면 추정 내구가 낮아져 신속으로 마무리할 수 있는 경우가 생깁니다. 이때 **선공 1타 가능**으로 표시합니다.

플로팅 창의 **상대 예상**을 누르고 **노력치·성격·도구**에서 계산에 사용한 포인트를 확인하세요. 잘못 읽힌 기록은 **제외**로 빼고, 빠진 피해와 행동 순서는 **관측 추가**로 보완할 수 있습니다. 직접 입력한 값이 있으면 해당 항목에 우선 적용합니다.

## 배포 확인

- 앱 ID는 `app.turncoach.lab`이며 버전 코드는 27에서 28로 올렸습니다.
- 1.14.9의 서명 인증서와 일치하며 APK의 v2·v3 서명과 파일 정렬을 검증했습니다.
- APK에 포함된 화면 자원과 합성 전투 기록으로 자동 검사 60개를 통과했습니다. 실제 Android 기기의 설치와 플레이는 시험하지 않았습니다.
- [APK SHA-256 확인](https://raw.githubusercontent.com/hideh11/coding/main/TurnCoach/dist/TurnCoach-1.14.10.apk.sha256) · [빌드에 사용한 소스](https://raw.githubusercontent.com/hideh11/coding/main/TurnCoach/dist/TurnCoach-1.14.10-source.zip)
