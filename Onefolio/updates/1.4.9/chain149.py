"""Read-only contract list and option quote adapter for 1.4.8."""
from pathlib import Path

def patch(js):
    def once(old,new):
        nonlocal js
        if js.count(old)!=1:
            raise ValueError("Unexpected Onefolio source near "+old[:60])
        js=js.replace(old,new)
    module=Path(__file__).with_name("chain149.js").read_text(encoding="utf-8")
    once("function ih(){",module+"\nfunction ih(){")
    # Use only the registered master scale, avoiding a full master decompression per quote.
    once('let c=r==="book"&&s&&u&&l.option148===true?',
         'let chainReq149=r==="quote"&&s&&u&&l.chain149===true&&t.broker==="kis"&&t.productCode==="08"&&t.environment==="real";'
         'let c=chainReq149?contractScale149(n):r==="book"&&s&&u&&l.option148===true?')
    once('m=da(i.output1??i.output);if(Da(m.last_price)==null)',
         'm=da(i.output1??i.output);if(chainReq149)return contractQuote149(n,m,c);if(Da(m.last_price)==null)')
    return js
