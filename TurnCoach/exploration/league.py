"""Three-stage M-D roster search. Run with league.sh or --check to replay the summaries."""
import os,sys,csv,gzip,json,io
from collections import defaultdict,Counter
from pathlib import Path
ROOT=Path(__file__).resolve().parent
folder=Path(os.getenv('RUN_DIR', ROOT/'work'))
data=ROOT/'results'
fields='stage t o seed side style otherMode method pick opick outcome turns cap fallback'.split()
presets=json.loads((ROOT.parent/'selfplay/teams.json').read_text())+json.loads((ROOT/'train.json').read_text())
teams={x['id']:x['sets'] for x in presets}
assert len(teams)==262
check=sys.argv[1]=='--check'
def read(stage):
    if check:
        with gzip.open(data/'league.csv.gz','rt') as f:
            return [r for r in csv.DictReader(f) if r['stage']==stage]
    return [r for f in folder.glob(stage+'.*.csv') for r in csv.DictReader(f.read_text().splitlines(),fieldnames=fields)]
def stats(rows):
    c=Counter(r['outcome'] for r in rows)
    return dict(w=c['W'],d=c['D'],l=c['L'],fallback=sum(int(r['fallback'])>0 for r in rows),cap=sum(int(r['cap']) for r in rows))
def rank(x):
    return -x['w'],-x['d'],x['fallback'],x['id']
def order(rows):
    groups=defaultdict(list)
    for r in rows:groups[r['pick']].append(r)
    # Prefer recurring first choices. Win count breaks frequency ties.
    return sorted(groups,key=lambda p:(-len(groups[p]),-stats(groups[p])['w'],p))
def evaluate(stage,prior):
    rows=read(stage)
    by=defaultdict(list)
    for r in rows:
        assert r['outcome'] in ['W','D','L'] and len(set(r['pick']))==len(r['pick'])==3
        by[r['t']].append(r)
    assert set(by)==set(prior)
    result=[]
    start,end={'screen':(1,16),'select':(17,48),'test':(49,96)}[stage]
    methods={'screen':['match'],'select':['trio'],'test':['trio','main','alt']}[stage]
    for t,g in sorted(by.items()):
        assert len(g)==len(methods)*(end-start+1)*(1 if stage=='screen' else 2)
        assert {r['o'] for r in g}=={'V%03d'%i for i in range(start,end+1)}
        assert {r['method'] for r in g}==set(methods)
        bundles=defaultdict(list)
        for r in g:
            assert int(r['seed'])==1609999+int(r['o'][1:])
            bundles[r['o'],r['side']].append(r)
        for _,b in bundles.items():
            assert sorted(r['method'] for r in b)==sorted(methods)
            assert len({r['opick'] for r in b})==1
        base=[r for r in g if r['method']==methods[0]]
        x=dict(id=t,**stats(base))
        if stage=='select':
            picks=order(base)
            main=picks[0]
            alt=next((p for p in picks if set(p)!=set(main)),None)
            if alt is None:
                alt=main[:2]+next(n for n in '123456' if n not in main)
            x.update(main=main,alt=alt)
        if stage=='test':
            x['selection']=prior[t]
            for name in ['main','alt']:
                sub=[r for r in g if r['method']==name]
                assert all(r['pick']==prior[t][name] for r in sub)
                x[name]=dict(pick=prior[t][name],**stats(sub))
        result.append(x)
    result.sort(key=rank)
    if stage=='screen': result=result[:48]
    if stage=='select': result=result[:12]
    if not check:
        (folder/(stage+'.json')).write_text(json.dumps(result,indent=2)+'\n')
        print(stage,[(x['id'],x['w']) for x in result], flush=True)
    return {x['id']:x for x in result},rows

prior=teams
rows=[]
for stage in ['screen','select','test']:
    prior,part=evaluate(stage,prior)
    rows.extend(part)
    if sys.argv[1]==stage and stage!='test':sys.exit()
assert len(rows)==10720
out=io.StringIO()
writer=csv.DictWriter(out,fields,lineterminator='\n')
writer.writeheader()
writer.writerows(sorted(rows,key=lambda x:tuple(x[k] for k in fields)))
summary=json.dumps(list(prior.values()),indent=2)+'\n'
if check:
    assert (data/'league.json').read_text()==summary
else:
    (data/'league.csv.gz').write_bytes(gzip.compress(out.getvalue().encode(),mtime=0))
    (data/'league.json').write_text(summary)
print('Verified',len(rows),'league games')
