#!/usr/bin/env python3
"""Build the small, local TurnCoach matchup prior from public monthly aggregates.

No browser, user logs, screenshots, replay records or third-party libraries required.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
import re
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
SOURCE = 'https://www.smogon.com/stats/2026-11/chaos/gen9championsbssregmc-1500.json'
PIN = 'b1fad15dcc78fb45fc3516630d0a398097a5d87177e9e13e71b7a8bb3e91631a'
STATS = ('hp', 'atk', 'def', 'spa', 'spd', 'spe')
PREFIX = 'window.CHAMPIONS_DATA='
OUTPUT = ROOT / 'web' / 'prior.js'


def read_catalog():
    source = (ROOT / 'web' / 'data.js').read_text(encoding='utf-8').strip()
    if not (source.startswith(PREFIX) and source.endswith(';')):
        raise ValueError('Expected plain JSON in window.CHAMPIONS_DATA')
    return json.loads(source[len(PREFIX):-1])


def source_id(name):
    return re.sub('[^a-z0-9]', '', name.lower())


def select_point_spread(raw, natures):
    for key, weight in sorted(raw.items(), key=lambda pair: (-pair[1], pair[0])):
        if weight <= 0:
            continue
        nature, spread = key.split(':')
        pts = list(map(int, spread.split('/')))
        if (nature in natures and len(pts) == len(STATS) and
                all(0 <= p <= 32 for p in pts) and sum(pts) <= 66):
            return nature, dict(zip(STATS, pts))
    raise ValueError('Missing usable nature and stat point distribution')


def top_key(d):
    return min(d, key=lambda key: (-d[key], key))


def extract(stats, catalog):
    if (stats['info']['metagame'], stats['info']['cutoff'], stats['info']['number of battles']) != (
            'gen9championsbssregmc', 1500, 53645):
        raise ValueError('Unexpected format, weighting or sample size')
    if catalog['meta']['regulation'] != 'M-D':
        raise ValueError('The catalog has changed. Review the input before rebuilding.')
    allowed = catalog['meta']['regulationEligibility']
    species = {r['id']: r for r in catalog['species']
               if r['regulationEligible'] and r['name'] in allowed['species']}
    # The monthly table labels the untransformed Shield form as Aegislash.
    species['aegislash'] = species['aegislashshield']
    moves = {r['id']: r['name'] for r in catalog['moves']}
    abilities = {r['id']: r['name'] for r in catalog['abilities']}
    items = {r['id']: r['name'] for r in catalog['items']
             if r['regulationEligible'] and r['name'] in allowed['items']}
    items['nothing'] = ''
    natures = {r['name'] for r in catalog['natures']}
    out = {}
    for raw_name, entry in sorted(stats['data'].items()):
        mon = species.get(source_id(raw_name))
        weight = math.fsum(entry['Abilities'].values())
        count = entry['Raw count']
        if not mon or count < 30 or weight < 1:
            continue
        name = mon['name']
        ability = abilities[top_key(entry['Abilities'])]
        item = items[top_key(entry['Items'])]
        if not (ability in mon['abilities'] and mon.get('requiredItem', item) == item):
            raise ValueError('Unsupported ability or held item for ' + name)
        nature, points = select_point_spread(entry['Spreads'], natures)
        top_moves = []
        for key, n in sorted(entry['Moves'].items(), key=lambda pair: (-pair[1], pair[0])):
            move = moves.get(key)
            if not move or move not in mon['moves']:
                continue
            # Four moves can coexist, so the individual rates need not sum to 1.
            if n > weight + 1e-6:
                raise ValueError('Invalid move weight for ' + name)
            rate = round(min(n / weight, 1.0), 4)
            if rate <= 0:
                continue
            top_moves.append([move, rate])
            if len(top_moves) == 10:
                break
        if not top_moves or name in out:
            raise ValueError('Empty or duplicate profile for ' + name)
        out[name] = dict(moves=top_moves, ability=ability, item=item,
                         nature=nature, points=points, count=count)
    return out


def render(profiles):
    data = json.dumps(profiles, ensure_ascii=False, separators=(',', ':'), allow_nan=False)
    return ('// Smogon / Pokémon Showdown, Champions BSS M-C, November 2026, 53,645 battles.\n'
            '// Derived 2026-12-24. Cutoff 1500. Weighted move adoption, not action or win probabilities.\n'
            '// ' + SOURCE + '\n'
            'window.TURN_PRIOR=' + data + ';\n')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input', type=Path, help='Use a local copy of the pinned monthly report')
    parser.add_argument('--check', action='store_true', help='Compare without changing prior.js')
    args = parser.parse_args()
    if args.input is None:
        with urlopen(SOURCE, timeout=45) as response:
            raw = response.read()
    else:
        raw = args.input.read_bytes()
    if hashlib.sha256(raw).hexdigest() != PIN:
        raise SystemExit('Monthly file differs from the pinned report. Check the source first.')
    profiles = extract(json.loads(raw), read_catalog())
    if len(profiles) != 315:
        raise SystemExit('Unexpected profile count. Review form mappings and sample filters.')
    payload = render(profiles).encode('utf-8')
    if args.check:
        if OUTPUT.read_bytes() != payload:
            raise SystemExit('The bundled prior differs from the rebuilt result.')
    else:
        OUTPUT.write_bytes(payload)
    print(f"Validated {len(profiles)} profiles, {sum(len(p['moves']) for p in profiles.values())} move rates")
    print('SHA-256', hashlib.sha256(payload).hexdigest())


if __name__ == '__main__':
    main()
