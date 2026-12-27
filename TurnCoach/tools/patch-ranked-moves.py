"""Apply the Champions stat-stage fix to the prebuilt 1.12.0 calculator.

Run with Python 3.9+ after restoring web/engine.bundle.js from TurnCoach
1.12.0. The checked-in bundle already has the changes. Keep accuracy and
evasion out of ordinary attack/defense stats and EV validation, but pass
them through the input adapter and count them for the two scaling moves.
When Foul Play borrows the target's Attack, its own Unaware ability must
not suppress its own Attack stage.
"""
from pathlib import Path


def patch(text):
    changes = (
        (
            'boosts:Object.fromEntries(pa.map(r=>[r,Math.min(6,Oe(i.boosts?.[r])',
            'boosts:Object.fromEntries([...pa,"accuracy","evasion"].map(r=>[r,Math.min(6,Oe(i.boosts?.[r])',
        ),
        (
            'case"Stored Power":case"Power Trip":n=20+20*(0,H.countBoosts)(i,e.boosts)',
            'case"Stored Power":case"Power Trip":n=20+20*((0,H.countBoosts)(i,e.boosts)'
            '+Math.max(0,e.boosts.accuracy||0)+Math.max(0,e.boosts.evasion||0))',
        ),
        (
            'a.hasAbility("Unaware")?(l=h.rawStats[n],r.defenderAbility=a.ability):(l=(0,H.getModifiedStat)',
            'a.hasAbility("Unaware")&&h!==a?(l=h.rawStats[n],r.defenderAbility=a.ability):(l=(0,H.getModifiedStat)',
        ),
    )
    for previous, current in changes:
        if text.count(current) == 1 and previous not in text:
            continue
        if text.count(previous) != 1 or current in text:
            raise ValueError("The calculator layout has changed. Review the Champions adapter first.")
        text = text.replace(previous, current, 1)
    return text


if __name__ == '__main__':
    file = Path(__file__).resolve().parents[1] / 'web' / 'engine.bundle.js'
    original = file.read_text(encoding='utf-8')
    updated = patch(original)
    if updated != original:
        file.write_text(updated, encoding='utf-8')
