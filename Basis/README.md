# Basis

S&P 500 기준가와 E-mini S&P 500 선물의 추정가를 나란히 보는 개인용 웹 대시보드입니다. 현재 버전은 1.0.0입니다. 브라우저에서 계산하며 주문 기능은 없습니다.

## 실행

`dist` 폴더를 HTTPS 정적 사이트로 배포하거나 개발용 로컬 서버로 실행하세요. ES 모듈을 사용하므로 파일을 직접 여는 방식은 지원하지 않습니다.

```sh
python -m http.server 8080 --bind 127.0.0.1 --directory dist
```

브라우저에서 [로컬 대시보드](http://127.0.0.1:8080/)를 여세요. 인터넷 연결이 필요합니다.

## 시세

| 선택 | 추정에 사용하는 값 |
| --- | --- |
| 자동 선택 | Deriv US 500의 최신 틱을 우선하고, 휴장 또는 시세 지연 시 XYZ 오라클 사용 |
| OANDA | 사용자가 브라우저에서 직접 연결한 SPX500_USD의 최우선 매수·매도 호가 중간값 |
| Deriv | OTC_SPC 장외 지수. 휴장 시 마지막 가격 및 시각 표시 |
| XYZ | Hyperliquid xyz:SP500의 oraclePx. 공급 시각이 없어 브라우저 수신 시각 표시 |
| 직접 입력 | 입력한 값으로 한 번 계산 |

자동 선택은 SPX500 대체 지표를 사용합니다. **FXCM 시세**를 누르면 TradingView의 FX:SPX500을 별도 비교 창에서 볼 수 있습니다. TradingView 위젯의 내용은 읽거나 추출하지 않습니다. 정확한 브로커별 가격을 추정에 사용하려면 OANDA의 해당 상품을 연결하거나 별도로 사용 권한이 있는 기준가를 입력하세요.

OANDA는 SPX500_USD를 지원하는 v20 계정과 토큰이 필요합니다. 계좌 유형을 확인하고 본인의 기기에서만 연결하세요. 토큰은 주문 등 넓은 권한을 가질 수 있습니다. 이 프로그램은 해당 계정의 호가 스트림과 시세 조회에만 사용합니다. 인증 헤더를 OANDA의 지정한 호스트로만 전송하고 리디렉션은 거부합니다. 소스, 브라우저 저장소, 로그에 인증정보를 기록하지 않습니다. 계정을 해제하려면 **시세 연결**에서 다른 출처를 적용하거나 새로고침하세요. 브라우저 저장소에는 테마만 남습니다.

## 계산과 제한

기본 식은 `기준가 × [1 + (연 금리 − 연 배당수익률) × 잔여일 / 360]`입니다. 두 이율은 소수로 환산합니다. 배당은 만기까지 균등 발생한다고 가정합니다. 뉴욕 연은의 최신 SOFR을 단기금리 대용으로 사용하고, 최근 공시를 얻지 못하면 4.00%를 가정합니다. 배당수익률 기본 가정은 1.20%입니다. 두 값은 사용자가 바꿀 수 있습니다.

직접 보정에서는 `현재 기준가 + 같은 시각에 관측한 선물과 기준가의 차이`를 씁니다. 두 방식 모두 0.25포인트로 반올림합니다. 화면의 베이시스는 반올림한 결과에서 원시 기준가를 뺀 값입니다. 공급자나 기준 월물이 바뀌면 직접 보정을 해제합니다.

자동 월물은 CME의 통상 롤 날짜인 월요일 거래 세션 시작을 따릅니다. 미국 동부 시간 일요일 18시에 전환하며 실제 거래량이나 TradingView의 전환일을 읽어 오지는 않습니다. 2025~2028년은 공시 일정을 반영하고 이후에는 셋째 금요일을 가정합니다. 휴장·조기 종료 등 일정 변경은 따로 확인하세요. 선물 시세와 추정가는 다를 수 있으며 오차의 통계적 상한을 보장하지 않습니다.

차트는 공급자별 시세를 구분합니다. XYZ 접속 전 부분은 무기한 선물 1분봉에 첫 오라클 가격과 동시 중간가의 차이를 적용한 근사입니다. 실제 과거 오라클이 아닙니다. 자동 전환 시 출처를 확인하세요. 시세는 탭의 메모리에서만 관리합니다.

## 검증

Node.js 22 이상에서 별도 의존성 없이 실행합니다.

```sh
node --test tests/basis.test.mjs
```

추정식, 반올림, 월물 교체, 미국 서머타임, 시세 전환, 지연 판정, 데이터 검증과 모의 OANDA 스트림을 검사합니다. 실제 OANDA 계정이 필요하지 않습니다.

## 참고

- [사용법과 계산 예시](Basis-1.0.0-KO.md)
- [CME 이론가](https://www.cmegroup.com/trading/equity-index/fairvalue.html) · [월물 교체일](https://www.cmegroup.com/trading/equity-index/rolldates.html) · [계약 명세](https://www.cmegroup.com/markets/equities/sp/e-mini-sandp500/specs)
- [뉴욕 연은 SOFR](https://www.newyorkfed.org/markets/reference-rates/sofr) · [Deriv](https://developers.deriv.com/docs/workflows/) · [OANDA](https://developer.oanda.com/rest-live-v20/pricing-ep/)
- [XYZ 지수 산정](https://docs.trade.xyz/perpetuals/markets/equity-indices/) · [Hyperliquid](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/websocket/subscriptions) · [TradingView 위젯](https://www.tradingview.com/widget-docs/widgets/tickers/single-ticker/)

소스에 시장 데이터나 시세 재배포 권리는 포함되지 않습니다. 각 서비스의 이용 조건과 계정별 시세 권한을 확인하세요.
