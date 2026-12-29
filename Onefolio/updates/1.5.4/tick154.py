"""Wire the verified option tick lookup into the read-only KIS dispatcher."""
from pathlib import Path


def patch(source):
    start = 'async function ov(e,a){'
    candles = 'if(r==="candles"&&l.volume152===true)return volumeRequest152(n,t,a);'
    if source.count(start) != 1 or source.count(candles) != 1 or 'function tickRequest154(' in source:
        raise ValueError("Unexpected KIS read dispatcher")
    impl = Path(__file__).with_name('tick154.js').read_text(encoding='utf-8')
    return source.replace(start, impl+'\n'+start).replace(
        candles, 'if(r==="candles"&&l.tick154===true)return tickRequest154(n,t,a);'+candles)
