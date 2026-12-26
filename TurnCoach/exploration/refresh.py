"""Recompute the current recommendation set. The held-out results only sort the final 12."""
import csv, gzip, io, json, os, sys
from collections import Counter, defaultdict
from pathlib import Path

here = Path(__file__).resolve().parent
folder = Path(os.getenv('RUN_DIR', '.'))
data = here / 'results'
result = data / 'refresh-110.json'
raw = data / 'refresh-110.csv.gz'
fields = "stage t o seed side style otherMode method pick opick outcome turns cap fallback decisions".split()
goal = sys.argv[1]
check = goal == '--check'
assert goal in ['screen', 'select', 'test', '--check']
if check:
    with gzip.open(raw, 'rt') as f:
        saved = list(csv.DictReader(f))


def stats(rows):
    counts = Counter(r['outcome'] for r in rows)
    return dict(w=counts['W'], d=counts['D'], l=counts['L'],
                fallback=sum(int(r['fallback']) > 0 for r in rows),
                cap=sum(int(r['cap']) for r in rows),
                decisions=sum(int(r['decisions']) for r in rows))


def evaluate(stage, prior):
    if check:
        rows = [r for r in saved if r['stage'] == stage]
    else:
        rows = [r for f in folder.glob(stage + '.*.csv')
                for r in csv.DictReader(f.read_text().splitlines(), fieldnames=fields)]
    start, end = {'screen': (0, 8), 'select': (8, 24), 'test': (24, 48)}[stage]
    by = defaultdict(list)
    for row in rows:
        assert row['stage'] == stage and row['outcome'] in 'WDL'
        for key in ['pick', 'opick']:
            assert len(row[key]) == len(set(row[key])) == 3 and set(row[key]) <= set('123456')
        by[row['t']].append(row)
    assert set(by) == set(prior)
    methods = {'screen': ['match'], 'select': ['auto'], 'test': ['auto','main','alt']}[stage]
    summary = []
    for t, group in sorted(by.items()):
        pairs = defaultdict(list)
        for row in group:
            j = int(row['o'][1:]) - 1
            assert row['o'] == 'R%03d' % (j+1) and start <= j < end
            assert int(row['seed']) == 2100000+j
            assert row['style'] == ('base','rush','safe','varied')[j % 4]
            assert row['otherMode'] == ('match' if j % 8 < 4 else 'wide')
            assert int(row['side']) in ([1,2] if stage == 'test' else [1 + (j//2+j) % 2])
            pairs[j, row['side']].append(row)
        assert len(pairs) == (end-start) * (2 if stage == 'test' else 1)
        for bundle in pairs.values():
            assert sorted(r['method'] for r in bundle) == sorted(methods)
            assert len({r['opick'] for r in bundle}) == 1
        auto = [r for r in group if r['method'] == methods[0]]
        item = dict(id=t, **stats(auto))
        if stage == 'select':
            choices = defaultdict(list)
            for r in auto:
                choices[r['pick']].append(r)
            order = sorted(choices, key=lambda p: (-len(choices[p]),-stats(choices[p])['w'],p))
            main = order[0]
            alt = next((p for p in order if set(p) != set(main)), None)
            if not alt:
                continue
            item.update(main=main,alt=alt,screen=prior[t])
        if stage == 'test':
            item['selection'] = prior[t]
            for key in ('main','alt'):
                cohort = [r for r in group if r['method'] == key]
                assert all(r['pick'] == prior[t][key] for r in cohort)
                item[key] = dict(pick=prior[t][key], **stats(cohort))
        summary.append(item)
    summary.sort(key=lambda x: (-x['w'], -x['d'], x['fallback'], x['id']))
    limit = {'screen':36, 'select':12, 'test':12}[stage]
    summary = summary[:limit]
    assert len(summary) == limit
    if not check:
        (folder/(stage+'.json')).write_text(json.dumps(summary, indent=2)+'\n')
    print(stage, len(rows), 'games', stats(rows), 'qualifiers', [x['id'] for x in summary], flush=True)
    return {x['id']:x for x in summary}, rows


prior = {t['id']: t for t in json.loads((here/'refresh-pool.json').read_text())['candidates']}
records = []
for stage in ['screen','select','test']:
    prior, rows = evaluate(stage, prior)
    records.extend(rows)
    if goal == stage and stage != 'test':
        sys.exit()
assert len(records) == 120*8 + 36*16 + 12*24*2*3
text = json.dumps(list(prior.values()), indent=2)+'\n'
if check:
    assert len(saved) == len(records) and result.read_text() == text
else:
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fields, lineterminator='\n')
    writer.writeheader()
    writer.writerows(sorted(records, key=lambda r: tuple(r[k] for k in fields)))
    raw.write_bytes(gzip.compress(buf.getvalue().encode(), mtime=0))
    result.write_text(text)
print('Verified',len(records),'games')
