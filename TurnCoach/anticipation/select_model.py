"""Choose policy parameters by terminal battle reward on C teams only."""
import csv, json, sys
from collections import Counter,defaultdict
from pathlib import Path


def select(root):
    model=json.loads((root/'fitted.json').read_text())
    pool=model.pop('cases')
    counts=defaultdict(Counter)
    pairs=defaultdict(set)
    chosen={}
    with (root/'search.csv').open() as f:
        for r in csv.DictReader(f):
            assert r['stage']=='search' and r['team'][0]==r['opp'][0]=='C' and r['team']!=r['opp']
            assert 130000<=int(r['seed'])<131000
            assert r['outcome'] in ('W','L','D') and r['policy'] in pool
            key=tuple(r[k] for k in ('team','opp','seed','side'))
            assert r['policy'] not in pairs[key]
            pairs[key].add(r['policy'])
            gr=(r['pick'],r['opick'],r['other'])
            assert chosen.setdefault(key,gr)==gr
            counts[r['policy']][r['outcome']]+=1
    assert len(pairs)==12*11*4*2 and all(m==set(pool) for m in pairs.values())
    def score(name):
        c=counts[name]
        return (c['W']-c['L'], c['W'], -sum(abs(v) for v in pool[name]))
    best=max((k for k,v in pool.items() if v),key=score)
    model.update(theta=pool[best],profile=best)
    out=dict(teams='C01~C12',parameters=pool,rewards={k:d['W']-d['L'] for k,d in counts.items()},counts=counts,profile=best)
    print(out)
    (root/'selection.json').write_text(json.dumps(out,indent=2)+'\n')
    (root/'TurnCoach-MD-Forecast-v1.json').write_text(json.dumps(model,separators=(',',':'))+'\n')


if __name__=='__main__':
    select(Path(sys.argv[1]))
