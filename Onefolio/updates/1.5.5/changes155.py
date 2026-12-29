"""Account selection on the Onefolio equity order ticket."""
from pathlib import Path


def part(filename):
    return Path(__file__).with_name(filename).read_text(encoding='utf-8')


def patch(source):
    def sub(old, new):
        nonlocal source
        if source.count(old) != 1:
            raise ValueError("Unexpected 1.5.4 order panel near "+old[:55])
        source = source.replace(old, new)

    # This panel is shared with options. Only the stock route replaces its
    # header and selector. Keep the original buying power checks and errors.
    anchor='Zd=(0,o.jsxs)("section",{className:"panel order-panel",style:{scrollMarginTop:70},children:['
    sub(anchor, anchor+'e!=="trading"&&')
    start=source.index('    fromHolding151&&Be(f)&&o.jsx("strong",{className:"holding-order151"')
    end=source.index('pi,Be(f)&&',start)+3
    sub(source[start:end], '    e==="trading"?Zv:pi,')
    sub('e==="trading"&&Zv,(0,o.jsxs)("div",{className:"order-side"', '(0,o.jsxs)("div",{className:"order-side"')
    sub('refresh:()=>{Kh();Ud(d=>d+1)},settings:jd', '''refresh:()=>{Kh();Ud(d=>d+1)},fromHolding:fromHolding151,
      busy:_r||!!pe,selectAccount:id=>{
        if(e!=="trading"||_r||pe||id===W?.id||!uo.some(row=>row.id===id))return;
        El("");Vh(id);
      }''')
    sub('orderPrice,read,refresh,settings}){','orderPrice,read,refresh,fromHolding,busy,selectAccount}){')
    # Use the identical disambiguation in the list and the confirmation.
    sub("function StockSummary153(",part("label155.js")+"\nfunction StockSummary153(")
    sub('Wd?.name??', 'Wd&&Be(pe.draft.instrument)?label155(uo,Wd):Wd?.name??')
    start=source.index(' const metric=(label,value,attr)=>h("div",{"data-holding":attr},')
    end=source.index('// End stock order summary 153.',start)
    sub(source[start:end],part('ticket155.js')+'\n')
    return source


def styles(css):
    start=css.index('.stock153{font-variant-numeric:')
    end=css.index('.info149 .mp153{', start)
    if 'stock153' in css[end:]:
        raise ValueError("Unrecognized stock styles")
    return css[:start]+part('ticket155.css')+'\n'+css[end:]
