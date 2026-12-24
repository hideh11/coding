"""Matched evaluation and nested cluster resampling for TurnCoach. Python 3.10+."""
from __future__ import annotations

import argparse
from collections import Counter, defaultdict
import csv
from dataclasses import dataclass
import html
import math
from pathlib import Path
import random
import re
import sys

FIELDS = "stage team opp policy other seed side pick opick outcome turns cap fallback".split()
REPLICATES = 2000
RNG_SEED = 20261224


@dataclass(frozen=True, slots=True)
class Game:
    stage: str
    team: str
    opp: str
    policy: str
    other: str
    seed: int
    side: int
    pick: str
    opick: str
    outcome: str
    turns: int
    cap: int
    fallback: int


@dataclass(frozen=True, slots=True)
class Pair:
    off: Game
    on: Game


def pick_id(pick):
    """Preserve the lead, treating the two reserves as unordered."""
    return pick[0] + "".join(sorted(pick[1:]))


def parse_game(raw, line):
    def check(ok, reason):
        if not ok:
            raise ValueError(f"{line}행 · {reason}")

    check(None not in raw and all(isinstance(raw[k], str) for k in FIELDS), "열 수가 다릅니다.")
    row = {k: raw[k].strip() for k in FIELDS}
    for key, value in row.items():
        check(value and value.isprintable(), f"{key} 값이 비어 있거나 제어 문자가 있습니다.")
    check(row["policy"] in ("on", "off"), "policy는 on 또는 off여야 합니다.")
    check(row["outcome"] in ("W", "D", "L"), "outcome은 W, D, L 중 하나여야 합니다.")
    check(row["side"] in ("1", "2"), "side는 1 또는 2여야 합니다.")
    for key in ("pick", "opick"):
        code = row[key]
        check(re.fullmatch("[1-6]{3}", code) and len(set(code)) == 3,
              f"{key}는 1~6 중 서로 다른 세 자리여야 합니다.")
    for key in ("seed", "side", "turns", "cap", "fallback"):
        check(re.fullmatch(r"-?[0-9]+" if key == "seed" else r"[0-9]+", row[key]),
              f"{key} 정수 형식이 올바르지 않습니다.")
        row[key] = int(row[key])
    return Game(**row)


def read_pairs(path):
    """Require complete policy pairs, reversed sides, and a common evaluation grid."""
    matches = defaultdict(dict)
    with Path(path).open("r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f, strict=True)
        if sorted(reader.fieldnames or []) != sorted(FIELDS):
            raise ValueError("CSV 헤더의 필수 열, 추가 열 또는 중복 열을 확인하세요.")
        for raw in reader:
            g = parse_game(raw, reader.line_num)
            key = (g.stage, g.team, g.opp, g.seed, g.other, g.side)
            if g.policy in matches[key]:
                raise ValueError(f"{reader.line_num}행 · 중복 경기 {key} {g.policy}")
            matches[key][g.policy] = g
    if not matches:
        raise ValueError("평가할 경기가 없습니다.")

    groups = defaultdict(list)
    grid = defaultdict(lambda: defaultdict(set))
    for key in sorted(matches):
        stage, team, opp, seed, other, side = key
        cell = matches[key]
        if len(cell) != 2:
            missing = "on" if "off" in cell else "off"
            raise ValueError(f"비교 쌍 누락 · {key} {missing}")
        if (*key[:-1], 3 - side) not in matches:
            raise ValueError(f"반대 진영 누락 · {key}")
        grid[stage][team].add((opp, seed, other))
        groups[stage].append(Pair(cell["off"], cell["on"]))

    for stage, by_team in grid.items():
        settings = set().union(*by_team.values())
        for team, covered in by_team.items():
            if covered != settings:
                raise ValueError(f"후보 파티별 평가 조건 누락 · {stage} {team} {min(settings - covered)}")
        all_seeds = {seed for _, seed, _ in settings}
        by_opp = defaultdict(set)
        for opp, seed, _ in settings:
            by_opp[opp].add(seed)
        for opp, covered in by_opp.items():
            if covered != all_seeds:
                raise ValueError(f"상대별 시드 누락 · {stage} {opp} {min(all_seeds - covered)}")
    return dict(groups)


def summarize(pairs):
    n = len(pairs)
    result = {"n": n}
    for policy in ("off", "on"):
        games = [getattr(p, policy) for p in pairs]
        counts = Counter(g.outcome for g in games)
        result[policy] = {
            "wdl": tuple(counts[k] for k in "WDL"),
            "rate": counts["W"] / n,
            "turns": sum(g.turns for g in games) / n,
            "cap": sum(g.cap for g in games),
            "fallback": sum(g.fallback for g in games),
        }
    result["gain"] = sum(p.off.outcome != "W" and p.on.outcome == "W" for p in pairs)
    result["loss"] = sum(p.off.outcome == "W" and p.on.outcome != "W" for p in pairs)
    result["diff"] = (result["gain"] - result["loss"]) / n
    result["pick_change"] = sum(pick_id(p.off.pick) != pick_id(p.on.pick) for p in pairs)
    result["opick_change"] = sum(pick_id(p.off.opick) != pick_id(p.on.opick) for p in pairs)
    return result


def _interval(values):
    values.sort()

    def quantile(p):
        k = (len(values) - 1) * p
        i, j = math.floor(k), math.ceil(k)
        return values[i] + (values[j] - values[i]) * (k - i)

    return quantile(0.025), quantile(0.975)


def bootstrap(pairs, replicates=REPLICATES):
    """Resample opponents, then seeds within each sampled opponent.

    A cluster retains both sides, both policies, all opponent strategies and
    all evaluated teams in the specified subset. Repeated opponent draws make
    independent seed draws. Use total wins / total games in every replicate.
    """
    counts = defaultdict(lambda: defaultdict(lambda: [0, 0, 0]))
    for pair in pairs:
        c = counts[pair.off.opp][pair.off.seed]
        c[0] += 1
        c[1] += pair.off.outcome == "W"
        c[2] += pair.on.outcome == "W"
    clusters = [[counts[o][s] for s in sorted(counts[o])] for o in sorted(counts)]
    if sum(map(len, clusters)) < 2:
        return {"off": None, "on": None, "diff": None}
    rng = random.Random(RNG_SEED)
    take = rng.choices
    rates_off, rates_on, deltas = [], [], []
    for _ in range(replicates):
        total = off = on = 0
        for opponent in take(clusters, k=len(clusters)):
            for n, a, b in take(opponent, k=len(opponent)):
                total += n
                off += a
                on += b
        rates_off.append(off / total)
        rates_on.append(on / total)
        deltas.append((on - off) / total)
    return {"off": _interval(rates_off), "on": _interval(rates_on), "diff": _interval(deltas)}


def top_picks(pairs, count=3):
    outcomes = defaultdict(Counter)
    for pair in pairs:
        outcomes[pick_id(pair.on.pick)][pair.on.outcome] += 1
    used = [(k, c["W"], sum(c.values())) for k, c in outcomes.items() if c["W"]]
    return sorted(used, key=lambda row: (-row[1], -row[2], row[0]))[:count]


def text(value):
    # All external labels are rendered as text, including inside Markdown tables.
    return re.sub(r"([\\*_|\[\]`<>])", r"\\\1", html.escape(str(value), quote=False))


def table(lines, headers, rows):
    lines.append("| " + " | ".join(headers) + " |")
    lines.append("| " + " | ".join(["---"] * len(headers)) + " |")
    lines.extend("| " + " | ".join(map(str, row)) + " |" for row in rows)
    lines.append("")


def percent(value):
    return f"{value * 100:.2f}%"


def change(value):
    return f"{value * 100:+.2f}%p" if value else "0.00%p"


def interval(bounds, fmt=percent):
    return f"{fmt(bounds[0])}~{fmt(bounds[1])}" if bounds is not None else "산출 보류"


def wdl(stats):
    return " / ".join(map(str, stats["wdl"]))


def pick_text(code):
    return f"{code[0]} + {code[1]}·{code[2]}"


def format_stage(stage, pairs):
    by_team, matchups = defaultdict(list), defaultdict(list)
    opponents = set()
    seeds, other = set(), set()
    for pair in pairs:
        g = pair.off
        by_team[g.team].append(pair)
        opponents.add(g.opp)
        matchups[g.team, g.opp].append(pair)
        seeds.add(g.seed)
        other.add(g.other)
    teams = sorted(by_team)
    lines = [
        f"## {text(stage)} 평가", "",
        f"후보 {len(teams)}팀과 상대 {len(opponents)}팀이 상대별 시드 {len(seeds)}개로 "
        f"총 {2 * len(pairs):,}경기를 치렀다. 모델을 끈 경기와 켠 경기를 묶은 비교 쌍은 {len(pairs):,}개다. "
        f"상대 정책으로 {', '.join(text(k) for k in sorted(other))} 등을 사용했다.", "",
        "### 전체와 파티별 승률", "",
    ]
    basic, changes, diagnostics = [], [], []
    for label, group in [("전체", pairs)] + [(text(k), by_team[k]) for k in teams]:
        summary = summarize(group)
        bounds = bootstrap(group)
        for key, title in (("off", "끔"), ("on", "켬")):
            x = summary[key]
            basic.append((label, title, len(group), *x["wdl"], percent(x["rate"]), interval(bounds[key])))
            diagnostics.append((label, title, f"{x['turns']:.2f}", x["cap"], x["fallback"]))
        changes.append((label, len(group), summary["gain"], summary["loss"],
                        change(summary["diff"]), interval(bounds["diff"], change),
                        summary["pick_change"], summary["opick_change"]))
    table(lines, ["후보", "모델", "경기", "승", "무", "패", "승률", "95% 재표집 구간"], basic)
    lines.extend([
        "### 같은 평가 조건에서 바뀐 결과", "",
        "추가 승리는 모델을 끄면 무승부 또는 패배, 켜면 승리한 쌍이다. 상실한 승리는 반대로 바뀐 쌍이다. "
        "승률 차이는 추가 승리에서 상실한 승리를 뺀 뒤 전체 비교 쌍 수로 나눈 값이다. "
        "선출 변화는 같은 쌍에서 선봉이나 선출 구성이 바뀐 횟수다.", "",
    ])
    table(lines, ["후보", "비교 쌍", "추가 승리", "상실한 승리", "켬 − 끔", "차이의 95% 구간",
                  "내 선출 변화", "상대 선출 변화"], changes)
    lines.extend([
        "### 모델을 켰을 때 자주 이긴 선출", "",
        "선봉을 먼저 쓰고 뒤의 두 마리는 순서를 구분하지 않았다. 파티당 승리 횟수 상위 3개까지 제시한다. "
        "동률이면 사용 횟수가 많은 선출을 먼저 썼다. 파티 등록 순서의 1~6번을 사용한다. "
        "상대에 따라 선출과 사용 횟수가 달라지므로 선출 자체의 우열을 검증한 결과로 볼 수 없다.", "",
    ])
    picks = []
    for team in teams:
        winners = top_picks(by_team[team])
        if not winners:
            picks.append((text(team), "승리한 선출 없음", "—", "—", "—"))
        for code, wins, n in winners:
            picks.append((text(team), pick_text(code), n, wins, percent(wins / n)))
    table(lines, ["후보", "선봉 + 후속", "사용", "승", "사용 시 승률"], picks)
    lines.extend(["### 상대 파티별 상성", ""])
    head = ["후보", "상대", "끔 승 / 무 / 패", "끔 승률", "켬 승 / 무 / 패", "켬 승률",
            "켬 − 끔", "차이의 95% 구간", "최다 승리 선출과 승 / 사용"]
    rows = []
    for (team, opp), group in sorted(matchups.items()):
        s = summarize(group)
        ci = bootstrap(group)["diff"]
        best = top_picks(group, 1)
        hint = "승리 없음"
        if best:
            code, victories, n = best[0]
            hint = f"{pick_text(code)} ({victories}/{n})"
        rows.append((text(team), text(opp), wdl(s["off"]), percent(s["off"]["rate"]),
                     wdl(s["on"]), percent(s["on"]["rate"]), change(s["diff"]), interval(ci, change), hint))
    table(lines, head, rows)
    lines.extend(["### 경기 진행 점검", "",
                  "진행 상한에 도달해 끝나지 않은 경기는 무승부에 포함했다. 기본 행동 대체 횟수는 시뮬레이터가 선택한 명령을 사용할 수 없어 기본 행동으로 대신한 양측 횟수의 합이다.", ""])
    table(lines, ["후보", "모델", "평균 턴", "상한 도달 경기", "기본 행동 대체 횟수"], diagnostics)
    return lines


def report(groups):
    lines = [
        "# 턴코치 시뮬레이션 평가", "",
        "승률은 승리 수를 무승부까지 포함한 전체 경기 수로 나눈 값이다. 전체 승률은 모든 후보의 경기를 합쳐 구했다. "
        "이 수치는 지정한 시뮬레이터와 상대 조합에 한정하며 실제 게임 승률을 예측하지 않는다.", "",
    ]
    for stage in sorted(groups):
        lines.extend(format_stage(stage, groups[stage]))
    lines.extend([
        "## 비교 방법과 한계", "",
        "후보 파티, 상대 파티, 상대 정책, 시드, 진영이 같은 경기끼리 모델 사용 전후를 비교했다. "
        "모델이 선출을 바꾼 경우 그 영향도 포함된다. 같은 시드여도 행동과 이후 전개는 달라질 수 있다.", "",
        f"먼저 상대 파티를 원래 팀 수만큼 복원추출하고, 뽑힌 상대마다 해당 시드를 원래 개수만큼 다시 복원추출했다. "
        "같은 상대와 시드 안의 두 진영 및 켬·끔 쌍을 항상 함께 뽑았다. 해당 조합의 상대 정책과 후보 팀도 한 묶음으로 유지했다. "
        f"이 절차를 고정 시드 {RNG_SEED}로 {REPLICATES:,}회 반복한 분포의 2.5~97.5백분위수를 표시했다. "
        "차이의 구간은 매 반복에서 두 승률을 직접 뺀 값으로 구했다.", "",
        "상대 한 팀에 대한 구간은 그 팀을 고정하고 시드만 재표집한다. 상대와 시드의 조합이 하나뿐이면 구간을 보류한다. "
        "상대나 시드가 적으면 구간이 불안정하며 모든 관측이 같으면 양 끝이 같아질 수 있다. "
        "구간은 개별 비교 기준이며 여러 후보 중 가장 좋은 결과를 고른 효과를 보정하지 않았다. "
        "훈련 자료와 평가 자료의 분리는 이 CSV만으로 확인할 수 없다.", "",
    ])
    return "\n".join(lines)


def cli(argv=None):
    parser = argparse.ArgumentParser(description="턴코치 시뮬레이션 모델 켬·끔 쌍 검증 및 분석")
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args(argv)
    try:
        if args.input.resolve() == args.output.resolve():
            raise ValueError("입력과 출력 경로를 구분하세요.")
        groups = read_pairs(args.input)
        args.output.write_text(report(groups), encoding="utf-8")
        print(f"평가 {len(groups)}개 · 비교 {sum(map(len, groups.values())):,}쌍 · {args.output}")
        return 0
    except (OSError, ValueError, csv.Error, ArithmeticError) as exc:
        print("분석 실패 ·", exc, file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(cli())
