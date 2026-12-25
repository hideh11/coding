"""Aggregate paired simulated battles. Rebuild from the released CSV with --check."""
from pathlib import Path
import csv
import gzip
import io
import json
import os
import random
import sys
from collections import Counter, defaultdict

ROOT = Path(__file__).resolve().parent
DIR = ROOT / 'results'
RAW = Path(os.getenv('RUN_DIR', ROOT / 'work'))
PLANS = json.loads((ROOT / 'plans.json').read_text())
GUIDES = json.loads((ROOT.parent / 'web/squad-guides.js').read_text().split('window.SQUAD_GUIDES = ')[1].strip().rstrip(';'))
FIELDS = 't o seed side style otherMode group variant pick opick outcome turns cap fallback'.split()
FILE = DIR / 'evaluation.csv.gz'
CHECK = '--check' in sys.argv


def merge():
    rows = []
    for mode, variants in [('pairs', ['base','alt']), ('trios',['trio']), ('options',['second','third']), ('policy',['expanded'])]:
        for f in sorted(RAW.glob(mode+'.*.jsonl')):
            for record in map(json.loads, f.read_text().splitlines()):
                games = record.pop('games')
                for v,g in zip(variants, games, strict=True):
                    rows.append({**record, 'variant':v, **g})
    assert len(rows)==8448
    text=io.StringIO()
    writer=csv.DictWriter(text,FIELDS,lineterminator='\n')
    writer.writeheader()
    writer.writerows(sorted(rows,key=lambda r:tuple(r[k] for k in FIELDS[:8])))
    FILE.write_bytes(gzip.compress(text.getvalue().encode(),mtime=0))


def read():
    groups=defaultdict(dict)
    with gzip.open(FILE,'rt') as src:
        for r in csv.DictReader(src):
            t,o = r['t'],r['o']
            assert t in PLANS and 1<=int(o[1:])<=128 and o.startswith('E')
            i,j = int(t[1:])-1, int(o[1:])-1
            assert j>=96 or j//8==i
            assert r['group']==('target' if j<96 else 'general')
            assert 0 <= int(r['seed'])-1520000-4*(128*i+j) < (4 if j<96 else 1)
            assert r['side'] in ('1','2')
            for p in (r['pick'],r['opick']):
                assert len(p)==len(set(p))==3 and set(p)<=set('123456')
            assert r['outcome'] in ('W','L','D')
            d=groups[t,o,r['seed'],r['side']]
            assert r['variant'] not in d
            d[r['variant']]=r
    assert len(groups)==1536
    for (t,o,seed,side),d in groups.items():
        assert (t,o,seed,'2' if side=='1' else '1') in groups
        assert set(d)==({'base','alt','trio','second','third','expanded'} if d['base']['group']=='general' else {'base','alt','trio','second','third'})
        for k in ('style','otherMode','opick','group'):
            assert len({r[k] for r in d.values()})==1
        assert d['base']['pick']==GUIDES[t]['pick'] and d['alt']['pick']==PLANS[t][0]
        if 'expanded' in d: assert d['expanded']['pick']==d['base']['pick']
        assert len({d[v]['pick'] for v in ['trio','second','third']})==3
        for choice in ['trio','second','third']:
            for v in ['alt','base']:
                if d[v]['pick']==d[choice]['pick']:
                    for k in ['outcome','turns','cap','fallback']:
                        assert d[v][k]==d[choice][k], (k,d)
    return list(groups.values())


def win(r):
    return int(r['outcome']=='W')


def clean(r):
    return int(r['cap'])==int(r['fallback'])==0


def describe(rows, v):
    by_team=defaultdict(lambda:defaultdict(list))
    changed=Counter()
    clean_rows=[]
    for d in rows:
        g=d['base']
        strat=g['t'] if g['group']=='target' else 'shared'
        diff=win(d[v])-win(g)
        by_team[strat][g['o']].append(diff)
        changed[diff]+=1
        if clean(d[v]) and clean(g):
            clean_rows.append(diff)
    blocks=[]
    for by_opp in by_team.values():
        assert len({len(x) for x in by_opp.values()})==1
        blocks.append([sum(group) for group in by_opp.values()])
    rng=random.Random(151225)
    boot=sorted(sum(sum(rng.choices(g,k=len(g))) for g in blocks) for _ in range(10000))
    pp=lambda value:round(value*100/len(rows),3)
    out=Counter(r[v]['outcome'] for r in rows)
    return dict(w=out['W'],d=out['D'],l=out['L'],n=len(rows),winsAdded=changed[1],winsLost=changed[-1],
        diff=pp(changed[1]-changed[-1]),ci95=[pp(boot[249]),pp(boot[9749])],cleanN=len(clean_rows),
        cleanDiff=round(100*sum(clean_rows)/len(clean_rows),3) if clean_rows else None,
        cap=sum(int(r[v]['cap']) for r in rows),fallbackGames=sum(int(r[v]['fallback'])>0 for r in rows))


def emit(path,text):
    if CHECK: assert path.read_text()==text, str(path)
    else: path.write_text(text)


def main():
    if not CHECK: merge()
    groups=read()
    summary={}
    cards={}
    for t in [*PLANS,'all']:
        sr=summary[t]={}
        if t!='all':
            cards[t]=dict(main=GUIDES[t]['pick'], alt=PLANS[t][0],condition=PLANS[t][1])
        for kind in ['target','general']:
            rows=[d for d in groups if (t=='all' or d['base']['t']==t) and d['base']['group']==kind]
            assert len(rows)==(768 if t=='all' else 64)
            sr[kind]={v:describe(rows,v) for v in ('base','alt','trio','second','third','expanded') if v in rows[0]}
            if t!='all':
                cards[t][kind]=dict(base=sr[kind]['base']['w'],alt=sr[kind]['alt']['w'],n=len(rows))
            else:
                for k,r in sr[kind].items():print(kind,k,r)
    trials={g:{v:[r['w'],r['n']] for v,r in values.items()} for g,values in summary['all'].items()}
    emit(ROOT.parent/'web/pick-results.js','window.PICK_RESULTS = '+json.dumps(cards,ensure_ascii=False)+';\nwindow.TRIO_TRIALS = '+json.dumps(trials)+';\n')
    emit(DIR/'statistics.json',json.dumps(summary,indent=2)+'\n')


if __name__=='__main__':
    main()
