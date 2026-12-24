#!/usr/bin/env python3
"""Check the bundled M-D catalog and derived priors. --official adds public site checks."""
import argparse
import hashlib
import html
import json
import re
from pathlib import Path
from urllib.request import urlopen

WEB = Path(__file__).resolve().parents[1] / 'web'
RULES = 'https://web-view.app.pokemonchampions.jp/battle/pages/events/rs179440087330payxlf'
EXTRA = {'Power Shift', 'Soft-Boiled', 'Spore'}


def check(condition, problem):
    if not condition:
        raise ValueError(problem)


def read_assignment(file, target):
    raw = (WEB / file).read_bytes().split(('window.' + target + '=').encode(), 1)[1]
    check(raw.endswith(b';\n'), file + ' must end in a single JSON assignment')
    return raw[:-2]


def compact(data):
    return json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode()


def fetch(page, lang='ko'):
    with urlopen(f'{RULES}/{lang}/{page}.html', timeout=35) as response:
        return response.read().decode('utf-8')


def check_official(species, items, moves):
    source = fetch('pokemon')
    roster = json.loads(re.search(r'const pokemons\s*=\s*(\[.*?\]);', source, re.S)[1])
    check({s['officialId'] for s in species.values()} == {r[0] for r in roster}, 'roster ID mismatch')

    def names(page):
        def column(lang):
            return [html.unescape(entry).strip() for entry in re.findall(
                r'<p>・?([^<]+)</p>', fetch(page, lang))]
        ko, en = column('ko'), column('en')
        check(len(ko) == len(en), 'different lengths for ' + page)
        return {(re.sub('[^a-z0-9]', '', a.lower()), b) for a, b in zip(en, ko)}

    local_items = {(r['id'], r['ko']) for r in items.values()}
    local_moves = {(r['id'], r['ko']) for r in moves.values() if r['name'] not in EXTRA}
    check(local_items == names('item'), 'official item mismatch')
    check(local_moves == names('waza'), 'official move mismatch')
    print(f'Official cross-check OK for {len(roster)} entries, {len(local_items)} items, {len(local_moves)} moves')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--official', action='store_true', help='Read Korean and English M-D lists online')
    args = parser.parse_args()
    raw = read_assignment('data.js', 'CHAMPIONS_DATA')
    if (WEB / 'data.json').is_file():
        check((WEB / 'data.json').read_bytes() == raw, 'the two local catalogs have diverged')
    data = json.loads(raw)
    prior = json.loads(read_assignment('prior.js', 'TURN_PRIOR'))
    meta = data.pop('meta')
    check(meta['regulation'] == 'M-D', 'unexpected regulation')
    check(hashlib.sha256(compact(data)).hexdigest() == meta['turnCoachCatalog']['catalogSha256'],
          'catalog content hash mismatch')
    groups = {k: {row['name']: row for row in rows} for k, rows in data.items()}
    for k, n in meta['counts'].items():
        check(len(groups[k]) == n == len({r['id'] for r in data[k]}), 'duplicate entry in ' + k)
    species, items, moves = (groups[k] for k in ('species', 'items', 'moves'))
    check(len({s['num'] for s in species.values()}) == 254, 'species count')
    check(len({s['officialId'] for s in species.values()}) == 288, 'team form count')
    check(sum(s['mega'] for s in species.values()) == meta['megaForms'] == 88, 'mega count')
    check(EXTRA <= set(moves), 'extra move names changed')
    for s in species.values():
        name = s['name']
        check(s['regulationEligible'] and s['num'] == int(s['officialId'][:4]), 'species ID ' + name)
        check(set(s['moves']) <= set(moves) - EXTRA, 'learnset ' + name)
        check(s['mega'] == bool(s.get('requiredItem')), 'mega flag ' + name)
        if s['mega']:
            parents = items[s['requiredItem']]['megaStone']
            check(any(child == name and species[parent]['officialId'] == s['officialId']
                      for parent, child in parents.items()), 'mega form ' + name)
    for name, fields in meta['runtimeSourceMinimum']['moves'].items():
        check(all(moves[name][k] == v for k, v in fields.items()), 'move update ' + name)
    check(moves['Rock Slide']['secondaries'] == [{'chance': 20, 'volatileStatus': 'flinch'}], 'Rock Slide')
    for name, new_moves in meta['runtimeSourceMinimum']['learnsets'].items():
        check(set(new_moves) <= set(species[name]['moves']), 'missing extra moves for ' + name)
    check(len(prior) == 315, 'prior coverage')
    for name, p in prior.items():
        s = species[name]
        check(p['count'] >= 30 and p['ability'] in s['abilities'], 'profile ' + name)
        check(not p['item'] or p['item'] in items, 'item ' + name)
        check(s.get('requiredItem', p['item']) == p['item'], 'stone ' + name)
        check(p['nature'] in groups['natures'], 'nature ' + name)
        points = p['points']
        check(set(points) == {'hp','atk','def','spa','spd','spe'} and sum(points.values()) <= 66
              and all(isinstance(i, int) and 0 <= i <= 32 for i in points.values()), 'SP ' + name)
        opts = p['moves']
        check(1 <= len(opts) <= 10 and len({x[0] for x in opts}) == len(opts), 'move count ' + name)
        check(all(m in s['moves'] and 0 < w <= 1 for m, w in opts), 'candidate ' + name)
        check(opts == sorted(opts, key=lambda x: -x[1]), 'move order ' + name)
    print(f'Local catalog OK for {len(species)} forms, {len(prior)} profiles')
    if args.official:
        check_official(species, items, moves)


if __name__ == '__main__':
    main()
