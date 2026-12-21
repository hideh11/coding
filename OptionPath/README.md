# OptionPath 1.0.0

종목·현재가·행사가·만기를 입력해 블랙–숄즈 옵션 가격과 그릭을 계산하고, 목표 옵션 수익률을 얻는 데 필요한 기초자산 가격을 날짜별로 확인하는 앱입니다. 안드로이드와 PC 브라우저에서 같은 계산 엔진을 사용합니다.

## 시작하기

1. Android: `dist/OptionPath-1.0.0.apk`를 설치합니다.
2. PC: Python 3 설치 후 `python serve.py`를 실행하거나 Windows에서 `Start-OptionPath.bat`를 실행합니다. 브라우저 주소는 `http://127.0.0.1:8765/`입니다.
3. 미국 주식·ETF 티커, 콜/풋, 행사가, 만기를 입력하고 데이터를 조회합니다. 기본 Market Data 공급원에서 AAPL은 키 없이 주가·IV 조회가 가능합니다. 다른 종목에는 무료 개인 키가 필요합니다.
4. 관측된 현재가·변동성의 출처와 기준 시각을 확인합니다. 현재가를 직접 수정해 시나리오를 계산할 수 있습니다.
5. 목표 수익률과 기준 프리미엄을 설정합니다. 기본 기준은 계산 시점의 이론가이며, 실제 매수 프리미엄도 직접 입력할 수 있습니다.

인터넷 연결은 데이터 조회에만 필요합니다. 숫자를 직접 입력한 계산은 오프라인에서도 가능합니다. 최초 화면의 빈 입력은 데이터 조회 또는 수동 입력으로 채워야 합니다. 예시 버튼은 실제 시세가 아닌 계산용 예시입니다.

## 결과의 의미

**곡선은 미래 주가 예측이 아닙니다.** 변동성·금리·배당수익률이 일정하다는 가정에서, 각 날짜에 옵션 프리미엄이 목표값에 도달하려면 필요한 주가를 역산합니다. 목표 수익률은 기초자산 수익률이 아닌 **매수한 옵션의 기준 프리미엄 대비 수익률**입니다. 수수료·세금·매수/매도 호가 차이는 제외합니다.

- 실선: 날짜별 잔여 만기로 블랙–숄즈 가격을 다시 계산해 역산한 필요 주가.
- 비교선: 현재 Delta·Gamma·Theta를 고정한 근삿값. 장기간·큰 주가 변화·만기 부근에서는 오차가 커질 수 있습니다.
- 가격은 기초자산 1단위당 프리미엄입니다. 계약 승수를 곱한 전체 계약 금액과 구분해야 합니다.
- Theta는 달력일 1일, Vega와 Rho는 각각 변동성·금리 1%p 변화 기준입니다.

블랙–숄즈는 유럽형 옵션 모형입니다. 미국 주식·ETF의 미국형 옵션에 적용한 값은 근사치이며 조기 행사와 이산 배당 효과를 완전히 반영하지 않습니다. 공급자가 제공한 IV의 모형은 앱의 블랙–숄즈와 다를 수 있습니다. 미래 경로에는 변동성 곡면 변화가 반영되지 않습니다.

## 무료 데이터

| 경로 | 범위 | 제한 |
| --- | --- | --- |
| OnclickMedia 공개 아카이브 | 미국 주식·ETF의 제공된 종가 옵션·IV 자료 | 키 없음. 일자·종목·계약에 따라 누락·조회 거부 가능. 현재가는 직접 입력. 실시간 아님 |
| Market Data | 미국 주가·옵션 시세·제공자 IV | 무료 개인 키 선택 입력. Free Forever는 24시간 이상 지연, 하루 100크레딧. AAPL 공개 시험 범위는 키 없이 사용 가능 |
| 수동 입력 | 임의 기초자산의 BS 시나리오 | 실제 데이터와 구분해서 표시. 한국 옵션 자동 시세·IV 연동 미지원 |

공급자가 제공하는 최신 **완료된** 관측치를 사용합니다. 오래된 자료와 조회 실패를 실시간 데이터로 표시하지 않습니다. 정확히 일치하는 종목·만기·행사가·콜/풋의 IV가 없으면 다른 계약 IV나 과거변동성으로 몰래 대체하지 않습니다. 금리는 미국 재무부 공개 국채 수익률에서 잔여기간에 가까운 만기를 골라 연속복리로 환산한 대용값을 자동 조회할 수 있습니다. 정확한 제로금리 곡선은 아닙니다. 실패 시 입력값을 유지하고 실패를 표시합니다. 배당수익률은 직접 확인해 입력하는 가정값이며 자동 조회하지 않습니다.

개인 키는 선택한 공급자에게 직접 전송하고 앱이 영구 저장하지 않습니다. 앱 배포물에는 키와 시장 데이터 사본이 들어 있지 않습니다. 공개 데이터 이용은 공급자의 개인·교육용 이용조건을 따릅니다.

## 시간과 만기

연간 시간은 ACT/365(365일)입니다. 만기 날짜 외에 시각과 시간대를 확인하세요. 미국 옵션의 AM/PM 결제, 단축 거래일, 마지막 거래일과 최종 결제 시점의 차이를 사용자가 확인해야 합니다. 자료 관측 시점과 시나리오 평가 시점은 별개입니다. 시세가 오래되면 현재 평가 시점에 과거 시장 상태를 대입한 계산입니다.

## 검증과 소스

`npm test` 또는 `node --test tests/*.test.cjs`로 계산·데이터 파서 테스트를 실행합니다. 외부 npm 패키지가 필요하지 않습니다. Android 빌드 설명은 `android/` 및 `tools/`의 문서를 참고하세요.

- [계산 근거](docs/math.md)
- [개발 과정 및 사용 방법](docs/OptionPath-1.0.0-KO.md)
- [OnclickMedia API](https://www.onclickmedia.com/documentation)
- [OnclickMedia 무료 범위](https://www.onclickmedia.com/pricing)
- [Market Data 무료 요금제](https://www.marketdata.app/docs/account/plans/free-forever/)
- [Market Data 공개 시험과 인증](https://www.marketdata.app/docs/api/authentication/)
- [OIC: Black–Scholes](https://www.optionseducation.org/advancedconcepts/black-scholes-formula)
- [미국 재무부 공개 금리 XML](https://home.treasury.gov/treasury-daily-interest-rate-xml-feed)
- [OIC: Greeks](https://www.optionseducation.org/advancedconcepts/understanding-options-greeks)

## English

OptionPath is a personal Black–Scholes calculator with free public EOD/delayed data, manual overrides, option Greeks, and target-return underlying price curves. The curves solve for the stock price required to achieve a target **long-option premium return** at each future date; they are not stock forecasts. The main curve uses full repricing, with an optional fixed-Greeks approximation for comparison. The model is European-style and assumes constant volatility, interest rate and continuous dividend yield. Data coverage is US-centric; Korean options require manual inputs. Run `python serve.py` for the web version, or install the Android APK. No broker API is used.
