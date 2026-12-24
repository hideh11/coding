"""Lock model selection before the ten unseen parties are evaluated."""
from pathlib import Path
from collections import Counter, defaultdict
import csv
import json
import shutil
import sys


def select(folder):
    scores = defaultdict(Counter)
    cases = defaultdict(dict)
    with (folder/"valid.csv").open(encoding="utf8") as f:
        for row in csv.DictReader(f):
            name = row["policy"]
            key = (row["team"], row["opp"], row["seed"], row["side"])
            assert key[0].startswith("C") and key[1].startswith("C") and key[0]!=key[1]
            assert name not in cases[key]
            cases[key][name] = (row["pick"], row["opick"], row["other"])
            scores[name][row["outcome"]] += 1
    assert len(cases) == 12*11*4*2 and len(scores)==9
    assert all(len(plays)==9 and len(set(plays.values()))==1 for plays in cases.values())
    ranking = sorted((p for p in scores if p!='off'),
                     key=lambda p:(-scores[p]["W"], int(p.split('_')[1]),p))
    best = ranking[0]
    source, strength = best.split('_')
    results = {"selected":source,"strength":int(strength), "per_policy":len(cases),
               "standings":{p:{v:scores[p][v] for v in "WDL"} for p in ["off",*ranking]}}
    for k,v in results["standings"].items():
        print(k, v)
    shutil.copyfile(folder/(source+".json"),folder/"TurnCoach-MD-SelfPlay-v1.json")
    (folder/"selection.json").write_text(json.dumps(results,indent=2)+"\n",encoding="utf8")


if __name__=="__main__":
    select(Path(sys.argv[1]))
