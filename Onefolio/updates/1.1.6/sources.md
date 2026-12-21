# Onefolio 1.1.6 상품명 사전

한국투자증권의 상품 코드와 거래소 기초자산을 대조해 앱에서 지원하는 선물 코드 37개와 지수옵션 관련 코드 3개에 표시명과 검색어를 붙였습니다. 사전은 종목의 이름을 표시하고 검색하는 데만 사용합니다. 상장 여부, 기초자산, 콜·풋, 행사가와 만기는 실제 계약 데이터에서 확인합니다.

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
