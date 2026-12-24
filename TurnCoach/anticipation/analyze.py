"""Paired MC48 vs switch-aware evaluation. Run from the TurnCoach root with Python 3.10+."""
from __future__ import annotations

import argparse
import csv
from collections import defaultdict
from dataclasses import dataclass, replace
import json
import math
from pathlib import Path
import random
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from selfplay import analyze as paired

PREDICTION_FIELDS = "team opp seed side other policy turn y p hit uniform prob changed".split()
KINDS = ("기타 공격기", "직접 교체", "교체 기술", "기타 변화기")
LABELS = {"off": "기존 MC48", "on": "교체 예측 반영"}


@dataclass(frozen=True, slots=True)
class Forecast:
    opp: str
    seed: int
    other: str
    y: int
    p: float
    hit: int | None
    uniform: float | None
    prob: float | None
    changed: int
    candidates: int | None
    kind: int | None
    probs: tuple[float, ...]
    identity: tuple[str, str, int, int, int]


def game_key(g):
    return g.team, g.opp, g.seed, g.side, g.other, g.policy


def read_games(path):
    stages = paired.read_pairs(path)
    if set(stages) != {"test"}:
        raise ValueError("test 단계의 비교 경기만 입력하세요.")
    pairs = stages["test"]
    by_seed, picks = {}, {}
    for pair in pairs:
        a, b = pair.off, pair.on
        if (a.pick, a.opick) != (b.pick, b.opick):
            raise ValueError(f"모델별로 선출이 다릅니다. {game_key(a)}")
        fixture = (a.team, a.opp, a.seed, a.other)
        if picks.setdefault(fixture, (a.pick, a.opick)) != (a.pick, a.opick):
            raise ValueError(f"진영 교환 시 선출이 달라졌습니다. {fixture}")
        for g in (a, b):
            if g.cap not in (0, 1) or (g.cap and g.outcome != "D") or g.turns == 0:
                raise ValueError(f"턴 수 또는 상한 무승부 기록 오류 {game_key(g)}")
        if by_seed.setdefault(a.seed, a.other) != a.other:
            raise ValueError(f"시드 {a.seed}에 상대 정책이 여러 개입니다.")
    return pairs


def read_forecasts(path, pairs):
    games = {game_key(g): g.turns for pair in pairs for g in (pair.off, pair.on)}
    seen = defaultdict(dict)
    with Path(path).open(encoding="utf-8-sig", newline="") as fp:
        rows = csv.DictReader(fp, strict=True)
        with_count = "candidates" in (rows.fieldnames or [])
        fields = PREDICTION_FIELDS + (["candidates"] if with_count else [])
        four_way = "kind" in (rows.fieldnames or [])
        if four_way:
            fields += ["kind", "pivot", "status"]
        if sorted(rows.fieldnames or []) != sorted(fields):
            raise ValueError("predictions.csv 헤더 오류")

        def check(ok, message):
            if not ok:
                raise ValueError(f"predictions.csv {rows.line_num}행 · {message}")

        def probability(name):
            x = float(row[name])
            check(0 <= x <= 1, f"{name} 확률 범위 오류")
            return x

        for row in rows:
            check(None not in row and None not in row.values(), "열 수 오류")
            for name in ("seed", "side", "turn"):
                check(row[name].isascii() and row[name].isdigit(), f"{name} 정수 오류")
            seed, turn = int(row["seed"]), int(row["turn"])
            key = row["team"], row["opp"], seed, int(row["side"]), row["other"], row["policy"]
            check(key in games, "비교 경기 누락 또는 정책 불일치")
            check(1 <= turn <= games[key], "턴 번호 범위 오류")
            check(turn not in seen[key], "동일 턴의 예측 중복")
            check(row["y"] in ("0", "1") and row["changed"] in ("0", "1"), "이진 표지 오류")
            p, y = probability("p"), int(row["y"])
            kind, probs = None, ()
            if four_way:
                check(row["kind"] in ("0", "1", "2", "3"), "행동 범주 오류")
                kind = int(row["kind"])
                check((kind == 1) == bool(y), "자발 교체와 범주 불일치")
                pivot, status = probability("pivot"), probability("status")
                attack = 1 - p - pivot - status
                check(attack >= -1e-9, "행동 확률 합계 오류")
                probs = (max(0, attack), p, pivot, status)
            count = None
            if with_count:
                check(row["candidates"] in ("0", "1", "2", "3", "4", "5"), "후보 수 오류")
                count = int(row["candidates"])
                check(count or (p == 0 and not y), "후보가 없는 턴의 교체 기록")
            hit = uniform = prob = None
            if y:
                check(row["hit"] in ("0", "1"), "교체 대상 적중 여부 오류")
                hit, uniform, prob = int(row["hit"]), probability("uniform"), probability("prob")
                check(any(abs(uniform - 1 / n) < 1e-4 for n in range(1, 6)), "후보 수 오류")
                check(count is None or abs(uniform - 1 / count) < 1e-4, "균등 확률과 후보 수 불일치")
                check(uniform < 1 or (hit and abs(prob - 1) < 1e-4), "단일 후보 적중 오류")
                check((not hit or prob + 1e-4 >= uniform) and (hit or prob <= 0.5001),
                      "대상 순위와 확률 불일치")
            else:
                check(not any(row[k] for k in ("hit", "uniform", "prob")), "비교체 턴의 대상 정보")
            seen[key][turn] = Forecast(row["opp"], seed, row["other"], y, p, hit, uniform, prob,
                                       int(row["changed"]), count, kind, probs, (*key[:4], turn))
    missing = games.keys() - seen.keys()
    if missing:
        raise ValueError(f"예측이 없는 경기 {min(missing)}")
    return {policy: [seen[k][i] for k in sorted(seen) if k[-1] == policy for i in sorted(seen[k])]
            for policy in LABELS}


def roc_auc(rows):
    """Probability of ranking a switch higher than a stay. Ties count for half."""
    by_p = defaultdict(lambda: [0, 0])
    for r in rows:
        by_p[r.p][r.y] += 1
    pos = neg = wins = 0
    for p in sorted(by_p):
        n, y = by_p[p]
        wins += y * (neg + n / 2)
        neg += n
        pos += y
    return wins / (pos * neg) if pos and neg else None


def avg(values):
    return math.fsum(values) / len(values) if values else None


def nll(prob):
    return -math.log(max(1e-12, prob))


def targets(rows):
    return {
        "n": len(rows),
        "hits": sum(r.hit for r in rows),
        "accuracy": avg([r.hit for r in rows]),
        "uniform": avg([r.uniform for r in rows]),
        "logloss": avg([nll(r.prob) for r in rows]),
        "uniform_logloss": avg([nll(r.uniform) for r in rows]),
    }


def diagnostic_ci(rows, prior, replicates, reference=None):
    # Draw the same opponent and seed clusters as the W/D/L comparison. Within a
    # cluster retain every turn, including all teams and both sides together.
    sums = defaultdict(lambda: defaultdict(lambda: [0, 0., 0, 0.]))
    for i, r in enumerate(rows):
        cell = sums[r.opp][r.seed]
        cell[0] += 1
        baseline = prior if reference is None else reference[i].p
        cell[1] += (r.p - r.y) ** 2 - (baseline - r.y) ** 2
        if r.y and r.uniform < 1:
            cell[2] += 1
            cell[3] += r.hit - r.uniform
    blocks = [[sums[o][s] for s in sorted(sums[o])] for o in sorted(sums)]
    brier, accuracy = [], []
    if sum(map(len, blocks)) >= 2:
        draw = random.Random(paired.RNG_SEED).choices
        for _ in range(replicates):
            n = d = t = h = 0
            for opp in draw(blocks, k=len(blocks)):
                for m, x, k, y in draw(opp, k=len(opp)):
                    n += m
                    d += x
                    t += k
                    h += y
            brier.append(d / n)
            if t:
                accuracy.append(h / t)
    return {"brier_diff": paired._interval(brier) if brier else None,
            "multiple_target_diff": paired._interval(accuracy) if len(accuracy) == replicates else None}


def binary_scores(rows):
    return {
        "mean_p": avg([r.p for r in rows]),
        "auc": roc_auc(rows),
        "brier": avg([(r.p - r.y) ** 2 for r in rows]),
        "logloss": avg([nll(r.p if r.y else 1 - r.p) for r in rows]),
    }


def partial_preview(path, baseline, replicates):
    # The six-species preview has 5 alternatives until one opponent is known to
    # have fainted. Revealing all three picks reduces the candidate count to <=2.
    full = [r for r in baseline if r.candidates in (4, 5)]
    expected = {r.identity: r for r in full}
    if not expected:
        raise ValueError("상대 선출이 전부 공개되기 전의 예측이 없습니다.")
    partial = {}
    with path.open(encoding="utf-8-sig", newline="") as fp:
        reader = csv.DictReader(fp, strict=True)
        if sorted(reader.fieldnames or []) != sorted("team opp seed side turn y p".split()):
            raise ValueError("partial.csv 헤더 오류")
        for row in reader:
            if None in row or None in row.values():
                raise ValueError(f"partial.csv {reader.line_num}행 · 열 수 오류")
            key = row["team"], row["opp"], int(row["seed"]), int(row["side"]), int(row["turn"])
            if key not in expected or key in partial:
                raise ValueError(f"partial.csv {reader.line_num}행 · 미공개 조건 불일치 또는 중복 턴")
            p = float(row["p"])
            if not 0 <= p <= 1 or row["y"] != str(expected[key].y):
                raise ValueError(f"partial.csv {reader.line_num}행 · 확률 오류 또는 정답 불일치")
            partial[key] = p
    if len(partial) != len(expected):
        raise ValueError("partial.csv 미공개 턴 누락")
    limited = [replace(r, p=partial[r.identity]) for r in full]
    a, b = binary_scores(limited), binary_scores(full)
    return {"n": len(full), "switches": sum(r.y for r in full), "frequency": avg([r.y for r in full]),
            "without_preview": a, "with_preview": b,
            "brier_diff": b["brier"] - a["brier"],
            "ci95": {"brier_diff": diagnostic_ci(full, None, replicates, limited)["brier_diff"]}}


def forecast_stats(rows, prior, replicates=0):
    n = len(rows)
    switches = [r for r in rows if r.y]
    bins = defaultdict(list)
    for r in rows:
        bins[min(9, int(r.p * 10))].append(r)
    result = {
        "n": n, "switches": len(switches), "frequency": len(switches) / n,
        **binary_scores(rows),
        "prior_brier": avg([(prior - r.y) ** 2 for r in rows]),
        "prior_logloss": avg([nll(prior if r.y else 1 - prior) for r in rows]),
        "targets": targets(switches),
        "multiple_targets": targets([r for r in switches if r.uniform < 1]),
        "changed": sum(r.changed for r in rows),
        "changed_switches": sum(r.changed for r in switches),
        "calibration": [{"bin": k, "n": len(group), "mean_p": avg([r.p for r in group]),
                         "frequency": sum(r.y for r in group) / len(group)}
                        for k, group in sorted(bins.items())],
    }
    if replicates:
        result["ci95"] = diagnostic_ci(rows, prior, replicates)
    return result


def classify(rows):
    # Original class order wins exact ties. Rows are true classes and columns are predictions.
    confusion = [[0] * 4 for _ in KINDS]
    assigned = [0.] * 4
    for r in rows:
        winner = max(range(4), key=r.probs.__getitem__)
        confusion[r.kind][winner] += 1
        for i, p in enumerate(r.probs):
            assigned[i] += p
    n, metrics = len(rows), []
    for k, name in enumerate(KINDS):
        actual = sum(confusion[k])
        predicted = sum(row[k] for row in confusion)
        hits = confusion[k][k]
        metrics.append({"kind": k, "name": name, "n": actual, "predicted": predicted,
                        "mean_p": assigned[k] / n, "frequency": actual / n,
                        "precision": hits / predicted if predicted else None,
                        "recall": hits / actual if actual else None})
    return {"n": n, "confusion": confusion, "classes": metrics,
            "accuracy": sum(confusion[k][k] for k in range(4)) / n,
            "all_attack_accuracy": metrics[0]["frequency"],
            "brier": math.fsum((p - (r.kind == k)) ** 2 for r in rows for k, p in enumerate(r.probs)) / n,
            "logloss": math.fsum(nll(r.probs[r.kind]) for r in rows) / n}


def training_prior(source):
    """x[14] counts publicly observed KOs. Two KOs leave no candidate in this singles format."""
    n = switches = 0
    with source.open(encoding="utf8") as fp:
        for line_no, line in enumerate(fp, 1):
            row = json.loads(line)
            x = row.get("x") if isinstance(row, dict) else None
            if (not isinstance(x, list) or len(x) < 16 or x[14] not in (0, 1, 2)
                    or row.get("y") not in (0, 1, 2, 3) or (x[14] == 2 and row["y"] == 1)):
                raise ValueError(f"train.jsonl {line_no}행 · 공개 기절 수 또는 행동 오류")
            if x[14] < 2:
                n += 1
                switches += row["y"] == 1
    if not n:
        raise ValueError("후보가 있는 학습 턴이 없습니다.")
    return switches / n


def evaluate(folder, prior, replicates=paired.REPLICATES, eligible_prior=None):
    if not 0 <= prior <= 1:
        raise ValueError("학습 교체율은 0~1 사이여야 합니다.")
    pairs = read_games(folder / "test.csv")
    rows = read_forecasts(folder / "predictions.csv", pairs)

    has_count = rows["off"][0].candidates is not None
    if has_count and eligible_prior is None:
        eligible_prior = training_prior(folder / "train.jsonl")
    if eligible_prior is not None and (not 0 <= eligible_prior <= 1 or not has_count):
        raise ValueError("조건부 학습 교체율은 0~1이고 candidates 열이 있어야 합니다.")

    def comparison(group):
        return {**paired.summarize(group), "ci95": paired.bootstrap(group, replicates)}

    teams = sorted({p.off.team for p in pairs})
    styles = sorted({p.off.other for p in pairs})
    clean = [p for p in pairs if not (p.off.cap or p.on.cap or p.off.fallback or p.on.fallback)]
    report = {
        "prior": prior, "replicates": replicates, "bootstrap_seed": paired.RNG_SEED,
        "seeds": sorted({p.off.seed for p in pairs}),
        "opponents": sorted({p.off.opp for p in pairs}),
        "overall": comparison(pairs), "clean": comparison(clean) if clean else None,
        "teams": {k: comparison([p for p in pairs if p.off.team == k]) for k in teams},
        "styles": {k: comparison([p for p in pairs if p.off.other == k]) for k in styles},
        "predictions": {k: forecast_stats(rows[k], prior, replicates) for k in LABELS},
        "predictions_by_style": {
            k: {s: forecast_stats([r for r in rows[k] if r.other == s], prior) for s in styles}
            for k in LABELS
        },
    }
    if (folder / "partial.csv").exists():
        report["partial"] = partial_preview(folder / "partial.csv", rows["off"], replicates)
    if rows["off"][0].kind is not None:
        report["actions"] = {k: classify(rows[k]) for k in LABELS}
    if has_count:
        report["eligible_prior"] = eligible_prior
        report["eligible_predictions"] = {}
        report["candidate_counts"] = {}
        for k in LABELS:
            eligible = [r for r in rows[k] if r.candidates]
            report["eligible_predictions"][k] = (forecast_stats(eligible, eligible_prior, replicates)
                                                  if eligible else None)
            counts = defaultdict(list)
            for r in rows[k]:
                counts[r.candidates].append(r)
            report["candidate_counts"][k] = [
                {"candidates": count, "n": len(group), "mean_p": avg([r.p for r in group]),
                 "frequency": sum(r.y for r in group) / len(group),
                 "targets": targets([r for r in group if r.y])}
                for count, group in sorted(counts.items())]
    return report


def percent(x):
    return paired.percent(x) if x is not None else "—"


def decimal(x):
    return f"{x:.5f}" if x is not None else "—"


def render(r):
    all_pairs = r["overall"]
    wdl, ci, delta = paired.wdl, paired.interval, paired.change
    titles = {t["id"]: t["title"] for t in json.loads((ROOT / "selfplay/teams.json").read_text(encoding="utf8"))}
    bounds = all_pairs["ci95"]["diff"]
    if bounds is None:
        interpretation = "차이의 방향을 판단할 표본이 부족하다."
    elif bounds[0] <= 0 <= bounds[1]:
        interpretation = "구간에 0이 포함돼 승률이 개선됐다고 단정하기 어렵다."
    else:
        interpretation = "이 모의대전에서는 승률이 " + ("올랐다." if bounds[0] > 0 else "내렸다.")
    lines = [
        "# 상대의 교체를 고려한 모의대전 결과", "",
        f"기존 MC48과 교체 예측을 반영한 정책을 같은 조건에서 {all_pairs['n']:,}쌍 비교했다. "
        f"전체 승률은 {percent(all_pairs['off']['rate'])}에서 {percent(all_pairs['on']['rate'])}로 바뀌었다. "
        f"승률 차이는 {delta(all_pairs['diff'])}다. 95% 재표집 구간은 {ci(bounds, delta)}로 나타났다. {interpretation}", "",
        f"후보 {len(r['teams'])}팀, 상대 {len(r['opponents'])}팀, 시드 {len(r['seeds'])}개를 사용했다. "
        "같은 후보와 상대 파티, 선출, 상대 정책, 시드, 진영에서 정책만 바꿨다. "
        "같은 시드여도 처음으로 다른 행동을 고른 뒤에는 전개가 달라질 수 있다. "
        "승률은 무승부를 포함한 전체 경기 중 승리 비율이다. 실제 랭크 대전의 승률로 해석할 수 없다.", "",
        "## 승패 비교", "",
    ]
    paired.table(lines, ["정책", "승 / 무 / 패", "승률", "95% 구간", "평균 턴", "상한 무승부", "기본 행동 대체 횟수"],
                 [(label, wdl(s), percent(s["rate"]), ci(all_pairs["ci95"][k]), f"{s['turns']:.2f}",
                   s["cap"], s["fallback"]) for k, label in LABELS.items() for s in [all_pairs[k]]])
    lines.extend([
        f"기존에 이기지 못한 경기에서 {all_pairs['gain']:,}승을 얻었고, 기존 승리 중 {all_pairs['loss']:,}승을 잃었다. "
        "양쪽 중 한 경기라도 턴 상한이나 기본 행동 대체가 있으면 쌍 전체를 뺀 결과도 확인했다. "
        "정책이 달라지면 제외 대상도 바뀔 수 있어 전체 결과를 기준으로 삼는다.", "",
    ])

    def group_table(labels):
        paired.table(lines, ["구분", "경기 쌍", "기존 승 / 무 / 패", "기존 승률", "예측 승 / 무 / 패",
                             "예측 승률", "승률 차이", "차이의 95% 구간"],
                     [(paired.text(k), f"{g['n']:,}", wdl(g["off"]), percent(g["off"]["rate"]),
                       wdl(g["on"]), percent(g["on"]["rate"]), delta(g["diff"]), ci(g["ci95"]["diff"], delta))
                      for k, g in labels if g])

    group_table([("전체", all_pairs), ("예외 없음", r["clean"]), *r["styles"].items()])
    lines.extend(["### 파티별 성적", "", "교체 예측을 반영한 승률순이다. 파티별 차이는 탐색 결과다.", ""])
    group_table([(f"{k} {titles.get(k, '')}", g) for k, g in sorted(r["teams"].items(),
                 key=lambda item: (-item[1]["on"]["rate"], item[0]))])
    lines.extend([
        "## 상대 행동 예측", "",
        "평가 단위는 양쪽이 행동을 정하는 일반 턴이다. 같은 경기에서도 예측하는 턴이 많을수록 집계에 더 많이 반영된다. "
        "기존 MC48을 쓴 경기에서도 새 모델로 예측값을 기록해 같은 상황에서 비교했다. "
        "기존 경기는 그 예측에 따라 행동을 바꾸지 않았다. 아래 두 행은 방문한 상황이 달라 따로 집계했다. "
        "일반 행동 턴에서 상대가 직접 교체를 선택했는지 평가했다. 기절 뒤의 강제 교체와 기술을 쓴 뒤의 교체는 적중으로 세지 않는다. "
        "공개 정보로 교체 후보가 없으면 교체 확률을 0으로 둔다.", "",
        "### 자발적 교체 여부", "",
        f"비교 기준은 모든 턴에 학습 자료의 교체 빈도 {percent(r['prior'])}를 적용하는 고정 예측이다. "
        "브라이어 점수는 예측 확률과 실제 0 또는 1의 차이를 제곱한 평균이다. 로그 손실은 실제 결과에 부여한 확률의 "
        "자연로그에 음수를 붙여 평균했다. 계산할 때 확률 하한을 10⁻¹²로 뒀다. 두 점수 모두 낮을수록 좋다. "
        "AUC는 교체 턴의 예측값이 비교체 턴보다 높을 확률이며 동점은 절반으로 센다.", "",
    ])
    predictions = [(LABELS[k], r["predictions"][k]) for k in LABELS]
    paired.table(lines, ["경기 정책", "예측 턴", "자발 교체", "교체율", "평균 예측", "AUC", "브라이어", "고정 기준",
                         "로그 손실", "고정 기준"],
                 [(label, f"{s['n']:,}", f"{s['switches']:,}", percent(s["frequency"]), percent(s["mean_p"]),
                   decimal(s["auc"]), decimal(s["brier"]), decimal(s["prior_brier"]),
                   decimal(s["logloss"]), decimal(s["prior_logloss"])) for label, s in predictions])
    paired.table(lines, ["경기 정책", "브라이어 차이", "차이의 95% 구간", "추천이 바뀐 턴", "그중 상대가 교체한 턴"],
                 [(label, decimal(s["brier"] - s["prior_brier"]), ci(s["ci95"]["brier_diff"], decimal),
                   f"{s['changed']:,} ({percent(s['changed']/s['n'])})", f"{s['changed_switches']:,}")
                  for label, s in predictions])
    lines.extend(["추천 변화는 해당 턴에서 두 정책의 첫 번째 선택이 달랐다는 뜻이다. 승패가 달라진 경기 수와는 구분한다.", ""])
    if "eligible_predictions" in r:
        lines.extend([
            "### 공개된 교체 후보가 있을 때", "",
            "상대 두 마리의 기절이 확인되면 교체 확률이 0임을 바로 알 수 있다. 이런 턴을 제외해 예측력을 다시 확인했다. "
            f"비교 기준도 학습 중 공개 후보가 있었던 턴의 교체율 {percent(r['eligible_prior'])}로 바꿨다. "
            "미등장 후보는 상대가 선출했는지 아직 알 수 없어 실제 교체 가능 여부와 다를 수 있다.", "",
        ])
        paired.table(lines, ["경기 정책", "예측 턴", "교체율", "평균 예측", "AUC", "브라이어", "조건부 기준",
                             "차이의 95% 구간"],
                     [(LABELS[k], f"{s['n']:,}", percent(s["frequency"]), percent(s["mean_p"]),
                       decimal(s["auc"]), decimal(s["brier"]), decimal(s["prior_brier"]),
                       ci(s["ci95"]["brier_diff"], decimal))
                      for k, s in r["eligible_predictions"].items() if s])
    if "partial" in r:
        sub = r["partial"]
        lines.extend(["### 상대 6종을 입력하면 얼마나 달라질까", "",
                      f"기존 정책 경기 중 상대 선출 3종이 모두 드러나기 전인 {sub['n']:,}턴을 골랐다. "
                      f"자발 교체는 {sub['switches']:,}턴({percent(sub['frequency'])})이었다. "
                      "같은 턴에서 상대 6종을 입력한 모델과 후보 평가 특성 4개를 빼고 별도로 학습한 모델을 비교했다. "
                      "이 비교는 교체 여부의 예측력만 평가한다. 행동이나 승패는 다시 계산하지 않았다.", ""])
        paired.table(lines, ["상대 6종", "평균 예측", "AUC", "브라이어", "로그 손실"],
                     [(label, percent(s["mean_p"]), decimal(s["auc"]), decimal(s["brier"]), decimal(s["logloss"]))
                      for label, s in (("미입력", sub["without_preview"]), ("입력", sub["with_preview"]))])
        lines.extend([f"입력 시 브라이어 점수에서 미입력 시 점수를 뺀 차이는 {decimal(sub['brier_diff'])}다. "
                      f"차이의 95% 구간은 {ci(sub['ci95']['brier_diff'], decimal)}로 나타났다.", ""])
    lines.extend([
        "### 교체 대상", "",
        "상대가 실제로 자발 교체한 턴에서 교체 대상 1순위 적중률을 계산했다. "
        "균등 기준은 매번 공개된 후보 수의 역수를 평균한 값이다. 후보가 한 마리면 누구나 맞힐 수 있어 여러 후보가 있을 때를 따로 집계했다. "
        "대상 로그 손실은 교체가 일어났다는 조건에서 계산했다.", "",
    ])
    paired.table(lines, ["경기 정책", "후보", "적중 / 교체", "1순위 적중률", "균등 기준", "대상 로그 손실", "균등 로그 손실"],
                 [(label, name, f"{t['hits']:,} / {t['n']:,}", percent(t["accuracy"]), percent(t["uniform"]),
                   decimal(t["logloss"]), decimal(t["uniform_logloss"])) for label, s in predictions
                  for key, name in (("targets", "전체"), ("multiple_targets", "2개 이상")) for t in [s[key]]])
    for label, s in predictions:
        m = s["multiple_targets"]
        if m["n"]:
            lines.extend([f"{label} 경기에서 후보가 여러 개일 때 균등 기준 대비 적중률 차이는 "
                          f"{delta(m['accuracy'] - m['uniform'])}다. "
                          f"차이의 95% 구간은 {ci(s['ci95']['multiple_target_diff'], delta)}다.", ""])
    if "candidate_counts" in r:
        lines.extend(["### 기존 정책에서 공개 후보 수에 따른 예측", ""])
        paired.table(lines, ["후보 수", "예측 턴", "평균 예측", "실제 교체율", "적중 / 교체", "대상 적중률", "균등 기준"],
                     [(s["candidates"], f"{s['n']:,}", percent(s["mean_p"]), percent(s["frequency"]),
                       f"{t['hits']:,} / {t['n']:,}", percent(t["accuracy"]), percent(t["uniform"]))
                      for s in r["candidate_counts"]["off"] for t in [s["targets"]]])
    if "actions" in r:
        lines.extend(["### 공격·교체·변화기 구분", "",
                      "교체 기술은 교체 효과가 있는 기술을 선택한 경우다. 실제 교체 성공 여부와는 구분한다. "
                      "4개 범주 중 확률이 가장 높은 것을 예측으로 삼았다. 브라이어 점수는 턴마다 4개 범주의 제곱 오차를 합쳐 평균했다.", ""])
        paired.table(lines, ["경기 정책", "4분류 적중률", "항상 기타 공격기", "4분류 브라이어", "4분류 로그 손실"],
                     [(LABELS[k], percent(s["accuracy"]), percent(s["all_attack_accuracy"]),
                       decimal(s["brier"]), decimal(s["logloss"])) for k, s in r["actions"].items()])
        lines.extend(["기존 정책 경기에서 범주별로 확인했다. 정밀도는 그 범주로 예측한 턴 중 맞힌 비율이고 "
                      "재현율은 실제 그 범주인 턴 중 맞힌 비율이다. 분모가 없으면 대시로 표시했다.", ""])
        paired.table(lines, ["상대 행동", "실제 턴", "실제 비율", "평균 예측", "1순위로 예측한 턴", "정밀도", "재현율"],
                     [(s["name"], f"{s['n']:,}", percent(s["frequency"]), percent(s["mean_p"]),
                       f"{s['predicted']:,}", percent(s["precision"]), percent(s["recall"]))
                      for s in r["actions"]["off"]["classes"]])
    lines.extend(["### 기존 정책에서 교체 확률과 실제 빈도 비교", "",
                  "각 구간은 하한을 포함한다. 마지막 구간만 상한도 포함한다. 표본이 없는 구간은 생략했다.", ""])
    paired.table(lines, ["예측 구간", "예측 턴", "평균 예측", "실제 교체율"],
                 [(f"{b['bin']*10}~{(b['bin']+1)*10}%", f"{b['n']:,}", percent(b["mean_p"]),
                   percent(b["frequency"])) for b in r["predictions"]["off"]["calibration"]])
    lines.extend(["### 기존 정책에서 상대 유형별 예측", ""])
    paired.table(lines, ["상대", "교체 / 예측", "실제 교체율", "평균 예측", "브라이어", "고정 기준", "복수 후보 적중률"],
                 [(paired.text(name), f"{s['switches']:,} / {s['n']:,}", percent(s["frequency"]),
                   percent(s["mean_p"]), decimal(s["brier"]), decimal(s["prior_brier"]),
                   percent(s["multiple_targets"]["accuracy"])) for name, s in r["predictions_by_style"]["off"].items()])
    lines.extend([
        "## 불확실성", "",
        f"상대 파티를 복원추출한 뒤 뽑힌 상대마다 시드를 다시 복원추출했다. 원래의 파티 수와 시드 수를 유지했다. "
        f"같은 상대와 시드에 해당하는 두 진영, 정책 비교 쌍, 후보 및 턴을 함께 묶었다. "
        f"난수 시드 {r['bootstrap_seed']}로 {r['replicates']:,}회 반복하고 2.5~97.5백분위수를 구했다. "
        "표본이 부족해 구간을 계산할 수 없으면 산출을 보류했다.", "",
        "정해진 상대 파티와 정책에 대한 변동만 반영했다. 상대 유형에는 선출 방식과 행동 방식이 함께 반영된다. "
        "파티·상대 유형별 여러 비교에서 좋은 결과를 고르는 효과는 보정하지 않았다. "
        "예측 지표와 승률은 서로 다른 목표다. 예측이 더 정확하더라도 행동이 달라지지 않거나 상대의 잔류를 잘못 판단하면 승수는 늘지 않을 수 있다.", "",
    ])
    return "\n".join(lines)


def cli(argv=None):
    parser = argparse.ArgumentParser(description="기존 MC48과 교체 예측 정책의 같은 조건 대전 평가")
    parser.add_argument("folder", type=Path)
    parser.add_argument("--prior", type=float, required=True, help="학습 데이터의 자발적 교체율 (0~1)")
    parser.add_argument("--eligible-prior", type=float, help="공개된 교체 후보가 있는 학습 턴의 자발적 교체율. 생략하면 train.jsonl에서 계산")
    args = parser.parse_args(argv)
    try:
        report = evaluate(args.folder, args.prior, eligible_prior=args.eligible_prior)
        encoded = json.dumps(report, indent=2, ensure_ascii=False, allow_nan=False)
        article = render(report)
        (args.folder / "report.json").write_text(encoded + "\n", encoding="utf-8")
        (args.folder / "report.md").write_text(article, encoding="utf-8")
        print(json.dumps(report["overall"], ensure_ascii=False))
    except (OSError, ValueError, ArithmeticError, csv.Error) as exc:
        print("평가 실패 ·", exc, file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(cli())
