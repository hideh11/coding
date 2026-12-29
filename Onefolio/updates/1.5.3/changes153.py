"""Apply Onefolio 1.5.3 to the previous signed release."""
from pathlib import Path
import orders153,cash153,spot153

def part(filename):
    return Path(__file__).with_name(filename).read_text(encoding='utf-8')+'\n'

def patch(source):
    s=spot153.patch(orders153.patch(cash153.patch(source)))
    def sub(old,new):
        nonlocal s
        if s.count(old)!=1: raise ValueError(old[:55])
        s=s.replace(old,new)
    sub('function Desk152(',part('mp153.js')+part('iv153.js')+'function Desk152(')
    sub('expiry&&h(Study152,{key:root+expiry', '''expiry&&h(Mp153,{root,groups,books:chain.books,expiry,price:stock?.price,onSelect:choose}),
   expiry&&h(Study152,{key:root+expiry''')
    sub('paragraph("MP 맥스페인",', '''paragraph("만기별 맥스페인 그래프","가로축에는 현재 조회한 종목의 상장 만기일을 순서대로 같은 간격에 배치합니다. 오늘 조회한 만기별 차이이므로 과거 날짜별 가격 변화와 구별하세요. 노란 선은 현재가입니다. 원하는 점을 누르거나 끌어 선택하면 아래 OI와 GEX도 그 만기로 바뀝니다. 확대하면 인접한 5개 만기를 볼 수 있습니다. 빈 구간은 OI가 부족한 경우입니다."),
   paragraph("MP 맥스페인",''')
    sub('paragraph("감마 부호와 헤지",', '''paragraph("체결 주도와 신규 계약","매도호가에서 매수자가 체결하면 공격적 매수일 수 있습니다. 호가와 체결 시각이 다르거나 여러 옵션을 한꺼번에 거래하면 판정이 어렵습니다. 매수자가 숏을 청산해도 상대가 신규 매도라면 OI는 그대로입니다. OI 감소에는 양쪽 청산이나 행사·만기 등이 영향을 줍니다."),
   paragraph("콜과 풋을 나눠 읽기","주가 상승과 콜 OI 증가가 겹치면 상승 참여 가능성과 커버드콜 매도를 함께 봅니다. 풋 가격과 풋 OI가 같이 오르면 하락 대비 수요, 보유 주식 헤지, 변동성 확대가 모두 가능합니다. 위의 네 가지 조합에서 가격은 기초자산 종가입니다. 옵션 프리미엄 변화와 구별하세요."),
   paragraph("IV와 거래량","내재변동성(IV)은 옵션 가격이 반영하는 변동성입니다. 거래량과 IV가 함께 오르면 이벤트 위험이나 옵션 수요 증가를 살펴보세요. 양방향 변동 가능성이 커지거나 호가 간격만 넓어진 경우도 있습니다. 매수 주도나 상승 방향이 확정되는 것은 아닙니다."),
   paragraph("헤지와 감마 스퀴즈","딜러가 콜을 순매도해 전체 포지션이 음의 감마이고 델타 중립을 유지한다면, 상승할수록 기초자산을 더 사면서 상승을 키울 수 있습니다. 반대 포지션으로 위험을 상쇄하거나 헤지 시점을 조절할 수도 있습니다. 콜 OI가 크다는 이유만으로 강제 매수를 예상하기 어렵습니다."),
   paragraph("감마 부호와 헤지",''')
    sub('상승과 함께 미결제 계약이 늘었습니다. 상승 베팅과 보호용 풋이 함께 늘 수 있습니다.', '상승 추세 강화 가능성이 있습니다. 콜 매수, 커버드콜 매도와 보호용 풋 모두 OI를 늘릴 수 있습니다.')
    sub('하락과 함께 계약이 늘었습니다. 하락 베팅이나 보유 주식의 헤지일 수 있습니다.', '하락 추세 강화 가능성이 있습니다. 풋 매수나 보유 주식의 헤지일 수 있습니다.')
    sub("function Flow152({root,expiry,history,strike,account,read,onJump})","function Flow152({root,expiry,history,strike,account,read,onJump,market})")
    sub('h(Flow152,{history,strike:selected,account,read,root,expiry,onJump:jump})','h(Flow152,{history,strike:selected,account,read,root,expiry,market,onJump:jump})')
    sub('조회일만 비교합니다."));','조회일만 비교합니다."),h(Iv153,{root,expiry,strike,account,read,market,lines,refDay:ref}));')
    sub('paragraph("매매 전 확인",','paragraph("선택 행사가의 IV","한투 해외파생 계좌에서 정확히 일치하는 표준 계약만 조회합니다. 미국 정규장의 최우선 매수·매도 가격 평균과 시점 차이가 15분 이내인 기초자산 가격을 사용해 배당률 0으로 IV를 역산합니다. 당일과 전 거래일의 마지막 관측값 차이는 퍼센트포인트(%p)입니다. 호가 간격은 매도·매수 가격 차이를 두 가격의 평균으로 나눈 비율입니다. 최근 관측값을 최대 1,024개 보관하며 기록이 없으면 과거 값을 채우지 않습니다."),paragraph("세 지표의 날짜 맞추기","외가격 거래량과 다음 OI가 함께 증가하면 해당 거래량 기준일의 IV도 전 거래일보다 상승했는지 확인합니다. 호가 간격이 두 날 중 한 번이라도 10%를 넘으면 판정을 보류합니다. 서로 다른 시점의 OI와 오늘의 IV를 섞지 않습니다."),paragraph("매매 전 확인",')
    return s

def styles(css):
    return orders153.styles(css)+part('mp153.css')+part('iv153.css')
