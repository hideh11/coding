"""Check TurnCoach feature semantics and summarize selected actions without training."""
from __future__ import annotations

import argparse
from collections import Counter
import math
import sys

if __package__:
    from . import train
else:
    import train

KINDS = ("attack", "switch", "status")
BITS = KINDS + ("priority", "forced", "trickRoom", "activeStatus", "foeStatus")
EPS = 1e-6


def check_vector(vector, where):
    """Input lengths, numeric bounds and episode links were checked by read_rows."""
    x = dict(zip(train.FEATURES, vector, strict=True))

    def check(ok, msg):
        if not ok:
            raise ValueError(f"{where} · {msg}")

    for key in BITS:
        check(x[key] in (0, 1), f"{key} 값은 0 또는 1이어야 합니다.")
    check(sum(x[key] for key in KINDS) == 1, "attack, switch, status 중 정확히 하나만 1이어야 합니다.")
    count = round(3 * x["alive"])
    check(1 <= count <= 3 and abs(x["alive"] - count / 3) <= EPS,
          "alive는 생존 선출 수 1~3을 3으로 나눈 값이어야 합니다.")
    check(x["forced"] == (x["activeHp"] == 0), "forced와 activeHp가 일치하지 않습니다.")
    check(not x["forced"] or x["switch"], "기절한 상태에서는 교체만 가능합니다.")
    check(x["foeHp"] > 0 and x["hp"] > 0, "행동 후보의 hp와 상대 foeHp는 양수여야 합니다.")
    if x["switch"]:
        check(x["forced"] or count >= 2, "자발적으로 교체하려면 살아 있는 다른 선출이 필요합니다.")
    else:
        check(abs(x["hp"] - x["activeHp"]) <= EPS, "교체 외 행동은 hp와 activeHp가 같아야 합니다.")
    if x["attack"]:
        check(x["ko"] <= 1 - x["miss"] + EPS, "ko가 명중 가능성을 초과합니다.")
        check(x["ko"] != 1 or abs(x["impact"] - 1) <= EPS, "ko가 1이면 impact도 1이어야 합니다.")
    else:
        check(all(x[k] == 0 for k in ("ko", "priority", "miss")), "교체·변화기의 ko, priority, miss는 0입니다.")
        check(not x["status"] or x["impact"] == 0, "변화기의 impact는 0입니다.")
    # Active status may remain set on a fainted member. A forced switch's hp
    # denotes the incoming member after hazards, not the fainted member.
    return next(kind for kind in KINDS if x[kind])


def audit(path):
    rows = train.read_rows(path)
    actions, rewards = Counter(), []
    single = multi = 0
    for num, row in enumerate(rows, 1):
        actions[check_vector(row["x"], f"{num}행 x")] += 1
        for i, choice in enumerate(row["next"]):
            where = f"{num}행 next[{i}]"
            check_vector(choice, where)
            # The first nine features refer to this particular action. Only
            # the remaining seven describe the shared next-turn context.
            for j in range(9, len(train.FEATURES)):
                if abs(choice[j] - row["next"][0][j]) > EPS:
                    raise ValueError(f"{where} · 후보 간 {train.FEATURES[j]} 값이 일치하지 않습니다.")
        rewards.append(row["reward"])
        if row["done"]:
            if row["step"] == 0:
                single += 1
            else:
                multi += 1
    return {
        "samples": len(rows), "actions": {k: actions[k] for k in KINDS},
        "single": single, "multi": multi,
        "synthetic": sum(r["episode"].startswith(train.DEMO_PREFIX) for r in rows),
        "negative": sum(v < 0 for v in rewards), "zero": rewards.count(0),
        "positive": sum(v > 0 for v in rewards), "mean": math.fsum(rewards) / len(rewards),
        "min": min(rewards), "max": max(rewards),
    }


def cli(argv=None):
    parser = argparse.ArgumentParser(description="턴코치 학습 전이의 특징과 보상 분포 점검")
    parser.add_argument("input", help="UTF-8 JSONL 파일")
    args = parser.parse_args(argv)
    try:
        r = audit(args.input)
    except (ValueError, OSError, ArithmeticError, RecursionError) as exc:
        print("검사 실패 ·", exc, file=sys.stderr)
        return 2
    a = r["actions"]
    print(f"형식·특징 검사 통과 · {r['samples']}행 · 합성 표시 {r['synthetic']}행")
    print(f"기록된 행동 · 공격 {a['attack']}회 · 교체 {a['switch']}회 · 변화기 {a['status']}회")
    print(f"에피소드 · 1단계 {r['single']}개 · 다단계 {r['multi']}개")
    print(f"보상 분포 · 음수 {r['negative']}개 · 0 {r['zero']}개 · 양수 {r['positive']}개")
    print(f"보상 범위 {r['min']:.6g}~{r['max']:.6g} · 평균 {r['mean']:.6g}")
    if r["synthetic"]:
        print("합성 연습 자료가 포함되어 있습니다. 학습할 때 --demo를 사용하세요.")
    if not r["multi"]:
        print("모든 에피소드가 1단계입니다. 다음 턴의 가치는 추정할 수 없습니다.")
    return 0


if __name__ == "__main__":
    raise SystemExit(cli())
