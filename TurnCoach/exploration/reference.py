"""Compare the frozen selections to the former roster list against the same 48 teams."""
from pathlib import Path
from collections import defaultdict
import csv,io,json,gzip,os,random,sys

ROOT=Path(__file__).resolve().parent
OUT=ROOT/'results'
WORK=Path(os.getenv('RUN_DIR',ROOT/'work'))
CHECK='--check' in sys.argv
final=[t['id'] for t in json.loads((OUT/'league.json').read_text())]
former=['C%02d'%k for k in range(1,13)]
with gzip.open(OUT/'league.csv.gz','rt') as f:
    reader=csv.DictReader(f)
    selected=[r for r in reader if r['stage']=='test' and r['method']=='trio']
    fields=reader.fieldnames
if CHECK:
    with gzip.open(OUT/'reference.csv.gz','rt') as f:
        baseline=list(csv.DictReader(f))
else:
    baseline=[r for p in sorted(WORK.glob('reference.*.csv')) for r in csv.DictReader(p.read_text().splitlines(),fieldnames=fields)]
    output=io.StringIO()
    writer=csv.DictWriter(output,fieldnames=fields,lineterminator='\n')
    writer.writeheader()
    writer.writerows(sorted(baseline,key=lambda r:tuple(r[f] for f in fields)))
    (OUT/'reference.csv.gz').write_bytes(gzip.compress(output.getvalue().encode(),mtime=0))
assert set(r['t'] for r in baseline)==set(former)-set(final)
rows=selected+baseline
result={}
for t in set(final+former):
    g=[r for r in rows if r['t']==t]
    assert len(g)==96
    for i in range(49,97):
        ss=[r for r in g if r['o']=='V%03d'%i]
        assert len(ss)==2 and set(r['side'] for r in ss)=={'1','2'}
        assert all(r['method']=='trio' and int(r['seed'])==1609999+i for r in ss)
    result[t]={k:sum(r['outcome']==k for r in g) for k in 'WDL'}
    assert sum(result[t].values())==96
def group(ids):
    return {k:sum(result[t][k] for t in ids) for k in 'WDL'}
def sum_wins(o,ls):
    return sum(r['outcome']=='W' for r in rows if r['o']==o and r['t'] in ls)
diffs=[sum_wins(o,final)-sum_wins(o,former) for o in sorted({r['o'] for r in rows})]
rng=random.Random(161226)
draws=sorted(100*sum(rng.choices(diffs,k=48))/1152 for _ in range(10000))
obj={'new':group(final),'previous':group(former),'overlap':sorted(set(final)&set(former)),
     'additionalGames':len(baseline),'totalGames':10720+len(baseline),
     'changePP':100*sum(diffs)/1152,'intervalPP':[draws[249],draws[9749]],
     'perTeam':dict(sorted(result.items()))}
print({k:v for k,v in obj.items() if k!='perTeam'})
p=OUT/'reference.json'
if CHECK: assert json.loads(p.read_text())==obj
else:p.write_text(json.dumps(obj,indent=2)+'\n')
