"""Onefolio 1.5.8 asset card layout. Keep the snapshot and calculation paths intact."""


def patch(source):
    result = source

    def replace(before, after):
        nonlocal result
        if result.count(before) != 1:
            raise ValueError("Unexpected asset card near " + before[:48])
        result = result.replace(before, after)

    def section(start, stop, replacement=""):
        i = result.index(start)
        j = result.index(stop, i + len(start))
        replace(result[i:j], replacement)

    # The P/L total can be a partial observation. Keep the scope accessible
    # even though the inline badge and footnote were removed from the card.
    replace('return h("div",{className:"pnl151"},',
            '''return h("div",{className:"pnl151",role:"group",
   "aria-description":summary.partial&&value!=null?"평가손익이 확인된 항목의 합계":undefined},''')
    replace(',\n   summary.partial&&value!=null&&h("small",null,"확인분")', '')

    # A historical selection already has a readout and a return action below
    # the plot. Show it only there, leaving the switch above the graph.
    section(' hs("div",{className:"stamp125",children:[',
            ' hs("div",{className:"switch115",children:')
    replace('hs("div",{className:"head115",children:[\n hs("div",{className:"switch115"',
            'h("div",{className:"head115",children:[\n hs("div",{className:"switch115"')
    replace('h("span",{children:(idx===count-1?"저장 기록 · ":"과거 기록 · ")+dateFmt(now.at)})',
            '''h("time",{dateTime:r.timestamp,"aria-live":"polite",children:
   (idx===count-1?"최근 기록 · ":"과거 기록 · ")+dateFmt(now.at)})''')
    replace('hs("div",{className:"nav115",children:[',
            '''hs("div",{className:"nav115",role:"group",
 "aria-description":r.live125?"현재 · "+dateFmt(now.at):undefined,children:[''')
    replace('amounts?h("div",{className:"legend115",children:',
            '''amounts?h("div",{className:"legend115",role:"group",
 "aria-label":"자산 구성","aria-description":r.cash151===true&&notice?notice:undefined,children:''')
    replace('notice&&h("div",{className:"unavailable115",children:notice})',
            'notice&&(!amounts||r.cash151!==true)&&h("div",{className:"unavailable115",children:notice})')

    # Keep history management. Removing the duplicate cash panel and the export
    # actions must not affect background snapshots, settings or the cash series.
    section(',Kv=async()=>{let d=t.snapshots.filter(I=>I.source==="live");', ',Gv=()=>{let d=Number(Ch);')
    section('o.jsxs("div",{className:"portfolio-footer",',
            'o.jsx(History141,{state:t,update:l,unlocked:c,ready:',
            'o.jsx("div",{className:"portfolio-footer",children:')
    replace('historyReal141(t.accounts)||"none")]})]}),gi]})',
            'historyReal141(t.accounts)||"none")})]}),gi]})')
    return result


def styles(css):
    for start, end in (
        ('.a115 .stamp125,.a115 .stamp125>div{', '.a115 .switch115{margin-left:auto}'),
        ('.portfolio-footer .deposit139{', '.recorder141>div{'),
    ):
        i = css.index(start)
        css = css[:i] + css[css.index(end, i):]
    return css+'''
.balance-hero .portfolio-footer{padding:4px 0 0}
.balance-hero .portfolio-footer .history141{border-top:0}
.balance-hero .a115 time{font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
'''
