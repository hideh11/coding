# Onefolio 1.1.6 업데이트 | 보유 옵션의 상품명과 직접 검색

이제 보유 옵션의 첫 줄에 공백을 제거한 티커가 나오고, 두 번째 줄에는 기초자산 이름, 콜·풋 구분, 만기일, 행사가가 표시됩니다. 기존 앱을 삭제하지 않고 APK를 덮어 설치하면 됩니다.

## 보유 옵션 읽기

예를 들어 기초자산이 ES이고 만기일이 2026년 12월 7일로 조회되는 경우의 표시 예시입니다.

**4EBZ26C7400**  
S&P 선물지수 C, 26-12-07, 7400

C는 콜, P는 풋입니다. 예시 날짜는 서식을 보여주기 위한 값입니다. 실제 만기는 증권사 조회값을 사용합니다. 만기월만 확인되면 ‘26-12 (월)’로, 값이 없으면 ‘—’로 표시합니다. 화면에서 공백을 제거해도 시세 조회와 주문에는 한투의 원래 종목코드를 전달합니다. 같은 티커를 사용하는 미국 개별주식 옵션에는 선물 이름을 붙이지 않습니다.

## 종목 검색

1. 상단 검색창을 누르면 **종목 검색** 창이 열립니다. 창 안의 흰색 입력란에 종목명이나 티커를 입력하세요.
2. 삼성전자, Apple, 금 선물, WTI, S&P 500, ES처럼 입력하면 일치하는 주식과 해외 선물이 나타납니다. 해외 선물은 실제 상장 계약을 대상으로 검색합니다.
3. 원하는 결과를 누르면 해당 종목의 차트 화면으로 이동합니다. 특정 행사가의 옵션을 찾을 때는 해외 선물·옵션 메뉴에서 **해외 옵션**을 선택한 뒤 기초자산과 만기, 행사가를 지정합니다.

한투 마스터에서 앱이 허용하는 선물 37개 코드와 지수옵션 3개 코드를 매핑했습니다. 아래 표는 표시명 목록입니다. 실제 조회 가능 종목은 상장 현황과 계좌 권한에 따라 다릅니다.

| 코드 | 표시명 |
|---|---|
| ES | S&P 선물지수 |
| MES | 마이크로 S&P 선물지수 |
| NQ | 나스닥 100 선물 |
| MNQ | 마이크로 나스닥 100 선물 |
| RTY | 러셀 2000 선물 |
| MRT | 마이크로 러셀 2000 선물 |
| M2K | 마이크로 러셀 2000 선물 |
| CL | WTI |
| MCL | 마이크로 WTI |
| NG | 천연가스 선물 |
| MNG | 마이크로 천연가스 선물 |
| GC | 금 선물 |
| MGC | 마이크로 금 선물 |
| SI | 은 선물 |
| SIL | 마이크로 은 선물 |
| HG | 구리 선물 |
| MHG | 마이크로 구리 선물 |
| ZT | 미국 2년 국채 선물 |
| ZF | 미국 5년 국채 선물 |
| ZN | 미국 10년 국채 선물 |
| ZB | 미국 30년 국채 선물 |
| ZY | 울트라 미국 10년 국채 선물 |
| ZU | 울트라 미국 장기국채 선물 |
| ZC | 옥수수 선물 |
| ZS | 대두 선물 |
| ZW | 밀 선물 |
| ZM | 대두박 선물 |
| ZL | 대두유 선물 |
| 6E | 유로 선물 |
| M6E | 마이크로 유로 선물 |
| 6J | 일본 엔 선물 |
| 6B | 영국 파운드 선물 |
| 6A | 호주 달러 선물 |
| 6C | 캐나다 달러 선물 |
| 6S | 스위스 프랑 선물 |
| DX | 미국 달러지수 선물 |
| VX | VIX 선물 |
| SPX | S&P 500 지수 |
| SPXW | S&P 500 지수(위클리·월말) |
| VIX | VIX 지수 |

## 검증 범위

모의 테스트 11종을 통과했습니다. 한글과 영문 검색, 이전 요청의 지연 응답, 선물·주식 코드 구분, 만기 누락 처리와 기존 자산 기록 등을 확인했습니다. APK 서명 인증서는 1.1.5와 같습니다. 실제 증권사 응답과 Android 실기기 키보드 동작은 확인하지 못했습니다.

## 상품군별 대조 자료

| 코드 | 확인 자료 |
|---|---|
| ES, NQ, RTY, MES, MNQ, MRT, M2K | [한국투자증권 지수선물 공지](https://advisor.koreainvestment.com/main/customer/notice/Notice.jsp?cmd=TF04ga000002&num=47414) · [CME 주가지수](https://www.cmegroup.com/markets/equities/sp-500-and-nasdaq-100-futures) · [CME 마이크로 E-mini](https://www.cmegroup.com/ko/articles/faqs/micro-e-mini-equity-index-futures-frequently-asked-questions.html) |
| CL, MCL, NG, MNG | [CME 에너지 옵션의 기초선물 코드](https://www.cmegroup.com/markets/energy/weekly-energy-options) |
| GC, MGC, SI, SIL, HG, MHG | [한국투자증권 금속](https://advisor.koreainvestment.com/main/bond/foreign/_static/TF03df080100.jsp) · [CME 마이크로 금속](https://www.cmegroup.com/markets/microsuite/metals) |
| ZT, ZF, ZN, ZB, ZY, ZU | [한국투자증권 금리](https://advisor.koreainvestment.com/main/bond/foreign/_static/TF03df050100.jsp) |
| ZC, ZS, ZW, ZM, ZL | [한국투자증권 농산물](https://advisor.koreainvestment.com/main/bond/foreign/_static/TF03df070100.jsp) |
| 6E, 6J, 6B, 6A, 6C, 6S, M6E | [한국투자증권 통화](https://advisor.koreainvestment.com/main/bond/foreign/_static/TF03df030100.jsp) · [CME 마이크로 통화](https://www.cmegroup.com/markets/microsuite/fx) |
| DX | [ICE 달러지수](https://www.ice.com/publicdocs/futures_us/ICE_Dollar_Index_FAQ.pdf) |
| VX | [Cboe VIX 선물](https://www.cboe.com/tradable-products/vix/vix-futures/vendor-symbols) |
| SPX, SPXW, VIX | [Cboe S&P 500 지수옵션](https://www.cboe.com/tradable-products/sp-500/spx-options/spx-specifications) · [Cboe VIX 지수옵션](https://www.cboe.com/tradable_products/vix/vix_options/specifications) |

## 코드 해석 시 주의점

- 한국투자증권의 MRT와 CME의 M2K는 모두 마이크로 E-mini 러셀 2000을 가리킵니다. ZY와 ZU 역시 한국투자증권의 코드에 맞춰 표시합니다.
- [한국투자증권 종목 표기](https://m.koreainvestment.com/main/bond/foreign/_static/TF10da000000.jsp)에 따르면 선물과 옵션의 상품코드가 서로 다를 수 있습니다. 월물만으로 옵션의 정확한 만기일을 정할 수 없습니다.
- ES는 E-mini S&P 500 선물의 약칭으로 앱에서 ‘S&P 선물지수’로 표시합니다. SPX·SPXW는 S&P 500 지수옵션에 사용됩니다. 같은 방식으로 VX 선물과 VIX 지수도 구별합니다.

