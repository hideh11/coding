"""Add opt-in Toss stock chart reads to Onefolio 1.5.5."""

from pathlib import Path


def patch(source: str) -> str:
    helper = Path(__file__).with_name("toss156.js").read_text(encoding="utf-8")
    dispatcher = 'async function hv(e){'
    entry = 'case"candles":{let i=l.instrument,m=i?.kind==="index",p=m?i.symbol:Yu(i);'
    if source.count(dispatcher) != 1 or source.count(entry) != 1 or 'tossRead156(' in source:
        raise ValueError("Toss chart dispatcher changed or already patched")
    source = source.replace(dispatcher, "\n" + helper + "\n" + dispatcher)
    return source.replace(
        entry,
        entry + 'if(!m&&l.chart156===true){c=await tossRead156(l,n);Xa(a);break;}',
    )
