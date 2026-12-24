"""Embed only the paired 1.3.0 test outcomes. Party presets and previous lead studies stay intact."""
import csv
import json
import sys
from collections import Counter
from pathlib import Path

teams = [f"C{n:02}" for n in range(1, 13)]
stats = {t: {p: Counter(w=0,d=0,l=0) for p in ("off","on")} for t in teams}
games = {}
with Path(sys.argv[1]).open(encoding="utf-8") as f:
    for row in csv.DictReader(f):
        key=(row["team"], row["opp"], int(row["seed"]), int(row["side"]))
        assert row["stage"]=="test" and 160000<=key[2]<160032 and key[3] in (1,2)
        assert key[1] in {f"H{n:02}" for n in range(1,11)}
        assert row["outcome"] in ("W","D","L")
        p=row["policy"]
        g=games.setdefault(key, {})
        assert p not in g
        g[p]=(row["pick"],row["opick"],row["other"])
        stats[key[0]][p][row["outcome"].lower()]+=1
assert len(games)==7680 and all(g["off"]==g["on"] for g in games.values())
for key in sorted(stats, key=lambda k:-stats[k]["on"]["w"]):
    pair=stats[key]
    assert all(sum(row.values())==640 for row in pair.values())
    print(key,pair["off"]["w"],pair["on"]["w"],round(pair["on"]["w"]*100/640,2))
output=Path(__file__).resolve().parents[1]/"web"/"forecast-records.js"
output.write_text("window.FC_RECORDS="+json.dumps(stats,separators=(",",":"))+";\n",encoding="utf-8")
