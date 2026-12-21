"""Put the optional pricing widget next to the order form, never inside it."""
def patch(s):
    def one(key):
        assert s.count(key)==1, key
        return s.index(key)
    # Keep visible order errors above the amount and confirmation together.
    start=one('(0,o.jsxs)("div",{className:"order-total",')
    expl=s.index(',!Be(f)&&',start)
    theory=one(',jv,_t&&')
    submit=one(',(0,o.jsx)("button",{className:"order-submit "+kn,')
    assert start<expl<theory<submit
    s=s[:start]+s[theory+4:submit]+','+s[start:expl]+s[submit:]
    book=one(',Yd=(0,o.jsxs)("section",{className:"panel book-panel"')
    watch=one(',$h=o.jsxs("section",{className:"panel watch114"')
    assert book<watch
    s=s[:book]+',book123='+s[book+4:watch]+',Yd=jv?o.jsxs(o.Fragment,{children:[book123,jv]}):book123'+s[watch:]
    # Mid-sized screens previously placed the book and form in the same column.
    key='children:[Yv,(0,o.jsxs)("div",{className:"trading-layout",'
    one(key)
    return s.replace(key,key.replace('className:"trading-layout"','className:Qd?"trading-layout pricing123":"trading-layout"'))
