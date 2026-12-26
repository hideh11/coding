"""Summarize paired battles and probability forecasts on common off-policy decisions."""
from pathlib import Path
from collections import Counter,defaultdict
import csv,gzip,io,json,os,random,sys

OUT=Path(__file__).resolve().parent/'results'
CHECK='--check' in sys.argv
def write_csv(name,fields,rows):
    stream=io.StringIO()
    w=csv.DictWriter(stream,fieldnames=fields,lineterminator='\n')
    w.writeheader()
    w.writerows(rows)
    (OUT/name).write_bytes(gzip.compress(stream.getvalue().encode(),mtime=0))
def get(name):
    with gzip.open(OUT/name,'rt') as inp:
        return list(csv.DictReader(inp))

if not CHECK:
    episodes=sorted([json.loads(s) for p in Path(os.environ['RUN_DIR']).glob('test.*.jsonl')
                     for s in p.read_text().splitlines()],key=lambda g:(g['id'],g['side'],g['variant']))
    rows=[]
    for g in episodes:
        obs=g.pop('observations')
        g.update(decisions=len(obs),changes=sum(r['changed'] for r in obs))
        if g['variant']=='old':
            for r in obs:
                rows.append(dict(t=g['t'],o=g['o'],seed=g['seed'],side=g['side'],turn=r['turn'],
                                 switched=int(r['y']==1),old=r['old'][0],fresh=r['fresh'][0],
                                 oldHit=r['old'][1],freshHit=r['fresh'][1]))
    write_csv('evaluation.csv.gz',list(episodes[0]),episodes)
    write_csv('predictions.csv.gz',list(rows[0]),rows)
games=get('evaluation.csv.gz')
pred=get('predictions.csv.gz')
train=get('training.csv.gz')
assert len(train)==2576 and len(games)==768
fitted=json.loads((OUT/'training.json').read_text())
assert len(train)==fitted['games']
for key in ('forced','locked'):
    assert sum(int(row[key]) for row in train if row['split']=='train')==fitted['events'][key]>0
assert all(fitted['events']['lockedByItem'][k]>0 for k in ('Choice Band','Choice Specs','Choice Scarf'))
assert {int(r['id']) for r in train}==set(range(len(train)))
assert len({tuple(sorted((r['t'],r['o']))) for r in train})==fitted['distinctPairs']
assert Counter(r['split'] for r in train)==dict(train=fitted['trainGames'],valid=fitted['validGames'],skip=fitted['skippedGames'])
assert all(r['split']=='skip' for r in train if int(r['cap']) or int(r['fallback']))
assert len({r[k] for r in train if r['split']=='train' for k in ('t','o')})==fitted['trainingTeams']==262
assert len({r[k] for r in train for k in ('t','o')})==262
assert len({r['o'] for r in games})==96
assert all(r['o'].startswith('V') for r in games)
assert not ({r['o'] for r in games} & {r[k] for r in train for k in ('t','o')})
groups=defaultdict(dict)
for r in games:
    assert r['outcome'] in 'WLD' and r['variant'] in ('old','fresh')
    key=tuple(r[f] for f in ['t','o','seed','side','style','pick','opick'])
    assert r['variant'] not in groups[key]
    groups[key][r['variant']]=r
assert len(groups)==384 and all(len(p)==2 for p in groups.values())
assert sum(int(r['decisions']) for r in games if r['variant']=='old')==len(pred)
def event_key(row):
    return tuple(row[k] for k in ['t','o','seed','side'])
assert Counter(map(event_key,pred))=={event_key(g):int(g['decisions']) for g in games if g['variant']=='old'}
assert len({(event_key(r),int(r['turn'])) for r in pred})==len(pred)
assert all(0<=int(r[n+'Hit'])<=int(r['switched'])<=1 for r in pred for n in ('old','fresh'))
pairs=list(groups.values())
def clean(g):
    return all(int(x['cap'])==int(x['fallback'])==0 for x in g.values())
def wins(g,k):
    return int(g[k]['outcome']=='W')
def summary(rows):
    report={}
    for k in ['old','fresh']:
        c=Counter(g[k]['outcome'] for g in rows)
        report[k]=dict(w=c['W'],d=c['D'],l=c['L'],winRate=c['W']/len(rows),
                       decisions=sum(int(g[k]['decisions']) for g in rows),
                       changed=sum(int(g[k]['changes']) for g in rows),
                       fallback=sum(int(g[k]['fallback'])>0 for g in rows),
                       cap=sum(int(g[k]['cap']) for g in rows))
    deltas=defaultdict(lambda:[0,0])
    for g in rows:
        z=deltas[g['old']['o']]
        z[0]+=wins(g,'fresh')-wins(g,'old')
        z[1]+=1
    rng=random.Random(182612)
    resamples=[]
    for _ in range(10000):
        sample=rng.choices(list(deltas.values()),k=len(deltas))
        resamples.append(sum(q[0] for q in sample)/sum(q[1] for q in sample))
    resamples.sort()
    report.update(pairs=len(rows),change=report['fresh']['winRate']-report['old']['winRate'],
                  boot95=[resamples[249],resamples[9749]])
    return report
p=dict(turns=len(pred),switches=sum(int(r['switched']) for r in pred))
for net in ['old','fresh']:
    assert all(0<=float(r[net])<=1 for r in pred)
    p[net]=dict(brier=sum((float(r[net])-int(r['switched']))**2 for r in pred)/len(pred),
                hits=sum(int(r[net+'Hit']) for r in pred))
    p[net]['targetTop1']=p[net]['hits']/p['switches']
out={'all':summary(pairs),'withoutFallback':summary([g for g in pairs if clean(g)]),'sameStates':p}
if CHECK:
    assert json.loads((OUT/'comparison.json').read_text())==out
else:
    (OUT/'comparison.json').write_text(json.dumps(out,indent=2)+'\n')
print(out)

