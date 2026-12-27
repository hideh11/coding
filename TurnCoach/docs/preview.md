# 선출 아이콘 인식 구현과 검증

[사용 방법](TurnCoach-1.7.0-KO.md) · [기존 이름·체력 판독](vision.md) · [선출 순위 계산](../exploration/README.md)

## 화면 한 장이 추천으로 이어지는 과정

1. `CaptureService`에서 사용자가 허용한 [Android MediaProjection](https://developer.android.com/media/grow/media-projection) 세션을 사용한다. `requestPreview` 호출 시 창을 투명하게 만들고 터치를 받지 않게 한다. 120ms 후 기존 가상 디스플레이에 새 이미지 버퍼를 연결한다. 버튼을 누르기 전의 프레임은 사용하지 않는다.
2. 프레임 한 장을 JPEG로 전달하고 창을 복원한다. 촬영 제한은 2.4초다. 창 회전·공유 중단·시간 초과 시 해당 요청을 취소한다. 요청마다 일련번호를 부여해 뒤늦게 도착한 프레임은 무시한다. 일반 대전 판독의 일시 정지와 단일 촬영을 분리한다.
3. `web/preview-vision.js`는 우측 영역에서 흰색 기호가 같은 간격으로 여섯 번 나타나는 위치를 찾는다. 작은 정사각형과 그 바깥 테두리의 밝기 차이를 적분 영상으로 계산한다. 후보 위치와 줄 간격을 기준으로 두 가지 타입 표시 배치를 시험하고 아이콘 일치도가 높은 위치를 고른다.
4. 칸마다 주변색을 추정하고 16×16격자에서 색상 차이를 계산한다. 기준 특징은 색상과 불투명도를 각각 4비트로 양자화해 저장한다. 전체 후보를 비교한 뒤 점수가 높은 후보는 중심을 조금씩 이동해 재평가한다. 같은 종의 여러 외형은 가장 높은 점수만 남긴다. 동일 그림을 쓰는 유대변화 개굴닌자는 일반 개굴닌자로 묶는다.
5. 유사도 0.64 초과, 서로 다른 후보의 점수 차 0.036 초과가 자동 판독 조건이다. 같은 도감 번호가 겹치면 두 칸 모두 확인을 요청한다. 약한 신호만 있으면 화면 전체를 거부한다. 이 수치는 개발 표본에 맞춘 판정 기준이며 확률이 아니다. 일부 칸만 불확실하면 `web/preview-panel.js`가 확인 화면과 대체 후보를 표시한다.
6. 여섯 칸을 모두 읽으면 `Trio.rank`에 현재 파티의 세트와 상대 종명 여섯 개를 전달한다. 세 조합과 근거를 표시하고 사용자가 적용을 확인해야 대전 상태를 갱신한다. 캡처와 확인용 썸네일은 메모리에서만 처리한다. 앱에는 인터넷 권한이 없다.

## 선출 추천과 모의대전

1.14.0부터 먼저 대면 평가를 통해 선봉과 후속 두 마리를 추천한다. [모의대전](TurnCoach-1.14.0-KO.md)은 사용자가 버튼을 누를 때만 별도 워커에서 실행한다. 상대 명단 여섯 마리를 유지하고 경기마다 세팅과 선출을 추정한다. 같은 회차의 모든 후보는 동일한 상대와 난수 시드를 사용한다.

추천 세 조합을 차례로 한 경기씩 진행한다. [1.14.1](TurnCoach-1.14.1-KO.md)부터는 조합별로 10전 미만이면 승수와 경기 수를, 10전 이상이면 모의 승률도 함께 표시한다. 조합당 10전 또는 30전을 모두 마치고 세 조합의 승수가 각각 경기 수의 절반 이하일 때만 남은 조합을 계산한다. 승률의 분모에는 무승부도 포함한다. 전체 검사 중에는 목록 순서를 고정하고, 중지하거나 완료하면 승률순으로 보여 준다. 재실행하면 첫 세 조합부터 새로 계산한다.

추천 결과는 확인 창에서 확정해야 실제 대전에 적용된다. 모의대전은 실전 기록이나 기기 학습에 추가하지 않는다. `tests/trio_sim_plan.cjs`로 경계 조건을, `tests/trio_sim_ui.py`와 `tests/trio_sim_expansion.py`로 APK의 실행·중지·확장 및 선출 적용을 점검한다.

## 분류 자료

도감 이름과 외형의 대응표는 [preview-labels.json](../tools/preview-labels.json)에 들어 있다. 기준 이미지는 [KevinToodlepoot/pokemon-champions-sprites의 고정 리비전](https://github.com/KevinToodlepoot/pokemon-champions-sprites/tree/fcec89878b963d58f6d0185df4a6847c09e55bde)의 sprites 디렉터리와 하위 shiny 디렉터리에서 읽는다. 원본 자료의 출처 표기는 해당 저장소를 참조한다. 포켓몬과 원화의 권리는 각 권리자에게 있으며 프로젝트의 코드 라이선스가 원화에 적용되지는 않는다. 이 앱은 비공식 도구다.

288개 도감 항목에 외형 44개를 더하고 기본 색상 및 색이 다른 모습까지 총 664개를 읽는다. 같은 이름 안에서 중복되는 특징을 제거한 656개를 앱에 넣는다. 원본 그림 파일, 검증용 게임 화면과 개인 입력은 배포하지 않는다.

## 재현 방법

Python 3.10 이상, Pillow, Python Playwright와 Chromium을 준비한다. 프로젝트 루트에서 고정 자료와 APK의 위치를 지정한다. 이미 설치한 브라우저를 쓰려면 `CHROME`을 지정한다. APK를 지정하지 않으면 테스트가 현재 웹 소스를 읽는다. 배포된 앱을 사용하는 데 이 과정은 필요하지 않다.

```sh
curl -fL https://codeload.github.com/KevinToodlepoot/pokemon-champions-sprites/zip/fcec89878b963d58f6d0185df4a6847c09e55bde -o /tmp/preview-source.zip
echo 'f1faf3dbb23ead42c9f11cd6829dfe3a827f2052955f81d71f217d04e096cbce  /tmp/preview-source.zip' | sha256sum --check
python3 tools/make_preview_features.py /tmp/preview-source.zip --check
export QA_APK=dist/TurnCoach-1.14.1.apk
python3 tests/icon_catalog.py /tmp/preview-source.zip
```

실제 화면은 아래처럼 본인에게 사용 권한이 있는 파일로 별도 시험한다. `--expected`에는 앱 영문 도감 이름 여섯 개를 화면 위에서 아래 순서대로 쉼표로 연결한다. `--uncertain`에는 한두 칸의 확인이 필요한 화면을 선택적으로 지정한다. 일괄 판독은 `tests/preview_frames.py`의 설명대로 이미지 폴더에 `info.json`과 `negatives.json`을 준비한다.

```sh
python3 tests/icon_ui.py --image "$SCREEN" --expected "$EXPECTED_NAMES"
python3 tests/preview_frames.py "$SCREEN_DIRECTORY" --variants
```

## 결과 해석

실제 화면은 공개된 선택 중 10장과 대기 중 7장으로 구성했다. 대조군은 대전 중 교체 등 10장과 초기 UI 2장이다. 같은 표본을 조정과 최종 검증에 사용했다. 여백을 넣은 재압축 시험도 같은 원본을 쓴다. 원자료와 합성 자료를 합쳐 인식률을 계산하지 않는다. 한국어·일본어 모바일 화면을 포함하지만 실제 기기에서 화면 공유가 이루어지는 과정은 별도로 확인해야 한다.

안드로이드 실기기에서는 먼저 여섯 마리를 등록하고 선출하지 않은 상태에서 공유를 시작한다. 작은 창과 펼친 창, 대전 판독을 일시 정지한 상태에서 각각 촬영한다. 촬영 중 다른 앱으로 전환하거나 공유를 중단하면 이전 선출이 유지되어야 한다. 캡처가 차단되거나 경쟁 규정상 외부 조언이 허용되지 않는 환경에서는 사용하지 않는다.
