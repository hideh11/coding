"""Summarize paired policies and paired initial-lineup experiments."""
import csv
from collections import Counter, defaultdict
from pathlib import Path
import sys
import analyze


def check_leads(path):
    by = defaultdict(dict)
    with path.open(encoding="utf8") as f:
        for row in csv.DictReader(f):
            k = (row["opp"],row["other"],row["seed"],row["side"])
            m = row["preview"]
            assert row["team"]=="C06" and (m=="match" or m==row["pick"])
            assert m not in by[k]
            by[k][m] = row
    assert len(by)==(320 if path.name=="lead.csv" else 1280)
    for g in by.values():
        assert set(g)=={"123","213","312","match"} and len({r["opick"] for r in g.values()})==1
    return by


def run(work):
    pairs=analyze.read_pairs(work/'test.csv')['test']
    summary=analyze.summarize(pairs)
    assert summary["pick_change"]==summary["opick_change"]==0
    good=[p for p in pairs if all(not g.cap and not g.fallback for g in [p.off,p.on])]
    text=["# 모델과 선봉에 따른 차이", "",
          "## 모델 비교", "",
          "기본 행동 처리가 한 번이라도 있었거나 턴 제한에 도달한 경기가 있으면 해당 비교 쌍 전체를 제외해 민감도를 점검했다. 정책이 바뀌면 제외 여부도 달라질 수 있어 전체 집계가 주된 결과다. 각 상대 행동 방식에는 선출 방식도 함께 지정했다.", "",
          "| 비교 조건 | 쌍 | 끔 | 켬 | 승률 차이 |", "| --- | ---: | ---: | ---: | ---: |"]
    groups=[("전체",pairs),("예외가 없던 쌍",good)]
    groups.extend((name,[p for p in pairs if p.on.other==name]) for name in ["base","rush","safe","varied"])
    for label,group in groups:
        a=analyze.summarize(group)
        text.append(f"| {label} | {len(group):,} | {100*a['off']['rate']:.2f}% | {100*a['on']['rate']:.2f}% | {100*a['diff']:+.2f}%p |")
    text.extend(["","## 비 파티의 선봉 비교","",
            "파티 순위 집계를 마친 뒤 C06만 다시 시험했다. 같은 상대·선출·시드·진영에서 세 마리를 고정하고 선봉만 바꿨다. 비교를 위해 상대의 6마리를 보고 멤버까지 다시 고르는 기존 방식도 실행했다. 상대 10팀은 순위 시험과 같고 시드는 모두 새로 뽑았다. 모델과 반영 강도는 고정했다. 각 칸은 승수/경기 수와 승률을 표시한다."])
    for fname,title in [('lead.csv','탐색'),('repeat.csv','새 시드로 재시험')]:
        by=check_leads(work/fname)
        text.extend(["","### "+title,"","| 상대 | 패리퍼 선봉 | 대짱이 선봉 | 브리두라스 선봉 | 선출도 변경 |",
                    "| --- | ---: | ---: | ---: | ---: |"])
        for opp in ['전체']+sorted({k[0] for k in by}):
            cohort=[g for k,g in by.items() if k[0]==opp or opp=='전체']
            cells=[]
            for mode in ['123','213','312','match']:
                wins=sum(g[mode]["outcome"]=="W" for g in cohort)
                cells.append(f"{wins}/{len(cohort)} ({100*wins/len(cohort):.2f}%)")
            text.append('| '+opp+' | '+' | '.join(cells)+' |')
    text.extend(["","선봉이 같더라도 상대 파티 구성에 따라 차이가 크다. 두 진영의 대전은 짝지어져 있고 같은 상대를 여러 번 재사용했다. 실전 플레이어를 무작위로 만난 독립 표본처럼 해석할 수 없다."])
    (work/'diagnostics.md').write_text('\n'.join(text)+'\n',encoding='utf8')


if __name__=="__main__":
    run(Path(sys.argv[1]))
