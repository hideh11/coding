"""Offline fitted Q iteration for TurnCoach v1. Python 3.10+, standard library only."""
from __future__ import annotations

import argparse
import json
import math
import os
from pathlib import Path
import random
import re
import sys
import tempfile

FEATURES = [
    "attack", "switch", "status", "impact", "ko", "priority", "miss", "risk",
    "hp", "activeHp", "foeHp", "alive", "forced", "trickRoom", "activeStatus", "foeStatus",
]
REGULATION = "M-D"
MAX_BYTES = 256 * 1024
LIMIT = 16
DEMO_PREFIX = "synthetic:"
INVALID_LABEL = re.compile(
    r"[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ud800-\udfff\ufeff]"
)
BASE = {"format", "version", "regulation"}
FIELDS = BASE | {"episode", "step", "x", "reward", "done", "next"}


def require(test, message):
    if not test:
        raise ValueError(message)


def keys(obj, expected, label):
    require(type(obj) is dict and obj.keys() == expected,
            f"{label} 필수 항목이 없거나 허용되지 않은 항목이 있습니다.")


def number(x, lo, hi, label):
    # bool is a subclass of int. Never accept true/false as numeric values.
    require(type(x) in (int, float) and lo <= x <= hi, f"{label} 값은 {lo}~{hi} 사이의 유한한 수여야 합니다.")


def integer(x, lo, hi, label):
    require(type(x) is int and lo <= x <= hi, f"{label} 값은 {lo}~{hi} 사이의 정수여야 합니다.")


def title(text, label):
    require(type(text) is str and text.strip() and len(text) <= 60, f"{label} 길이는 1~60자여야 합니다.")
    require(not INVALID_LABEL.search(text), f"{label}에 제어 문자를 사용할 수 없습니다.")


def version(obj, fmt):
    require(obj["format"] == f"turncoach.{fmt}" and type(obj["version"]) is int and
            obj["version"] == 1 and obj["regulation"] == REGULATION, "형식, 버전 또는 규정이 일치하지 않습니다.")


def vector(v, size, label, lo=0, hi=1):
    require(type(v) is list and len(v) == size, f"{label} 원소가 {size}개여야 합니다.")
    for i, value in enumerate(v):
        number(value, lo, hi, f"{label}[{i}]")


def strict_json(text):
    def no_repeat(pairs):
        result = {}
        for field, value in pairs:
            require(field not in result, "같은 키가 JSON 안에 두 번 이상 있습니다.")
            result[field] = value
        return result

    def invalid(_):
        raise ValueError("NaN 또는 Infinity는 허용되지 않습니다.")

    def numeric(token):
        value = float(token)
        require(math.isfinite(value), "유한한 숫자만 사용할 수 있습니다.")
        # JS Number.isInteger and JSON Schema accept 1.0 and 1e0 as integers.
        return int(value) if value.is_integer() and abs(value) < 2**53 else value

    return json.loads(text, object_pairs_hook=no_repeat, parse_constant=invalid, parse_float=numeric)


def validate_rows(rows):
    ended = set()
    prev = None
    for pos, row in enumerate(rows, 1):
        try:
            keys(row, FIELDS, "전이")
            version(row, "transition")
            episode, step = row["episode"], row["step"]
            require(type(episode) is str and episode.strip(), "episode는 비어 있지 않은 문자열이어야 합니다.")
            episode.encode("utf-8")
            require(type(step) is int and step >= 0, "step은 0 이상의 정수여야 합니다.")
            vector(row["x"], len(FEATURES), "x")
            number(row["reward"], -1, 1, "reward")
            nxt = row["next"]
            require(type(nxt) is list and len(nxt) <= 6, "next는 길이가 0~6인 배열이어야 합니다.")
            require(type(row["done"]) is bool and row["done"] == (len(nxt) == 0),
                    "종료 행에서만 done이 true이고 next가 비어야 합니다.")
            for i, candidate in enumerate(nxt):
                vector(candidate, len(FEATURES), f"next[{i}]")
            if prev is None or prev["done"]:
                require(episode not in ended, "이미 종료된 episode가 다시 나왔습니다.")
                require(step == 0, "각 episode는 step 0부터 시작해야 합니다.")
            else:
                require(episode == prev["episode"], "직전 episode가 종료되기 전에 다른 episode가 나왔습니다.")
                require(step == prev["step"] + 1, "step은 한 행마다 1씩 증가해야 합니다.")
                require(row["x"] in prev["next"], "현재 x가 직전 행의 next에 없습니다.")
            if row["done"]:
                ended.add(episode)
            prev = row
        except ValueError as exc:
            raise ValueError(f"{pos}행 · {exc}") from exc
    require(prev is not None, "학습 자료가 비어 있습니다.")
    require(prev["done"], "마지막 episode가 종료되지 않았습니다.")
    integer(len(rows), 1, 10**9, "표본 수")


def read_rows(path):
    rows = []
    with Path(path).open("rb") as source:
        for line, raw in enumerate(source, 1):
            try:
                rows.append(strict_json(raw.decode("utf-8")))
            except (ValueError, RecursionError) as exc:
                raise ValueError(f"{line}행 · 올바른 UTF-8 JSON 한 행이 필요합니다.") from exc
    validate_rows(rows)
    return rows


def validate_policy(policy):
    keys(policy, BASE | {"features", "name", "training", "network"}, "모델")
    version(policy, "policy")
    require(policy["features"] == FEATURES, "특징 이름이나 순서가 다릅니다.")
    title(policy["name"], "이름")
    meta = policy["training"]
    keys(meta, {"algorithm", "samples", "demo"}, "학습 정보")
    title(meta["algorithm"], "알고리즘 이름")
    integer(meta["samples"], 1, 10**9, "표본 수")
    require(type(meta["demo"]) is bool, "demo는 불리언 값이어야 합니다.")
    net = policy["network"]
    require(type(net) is dict and net.get("type") in ("linear", "mlp-tanh"), "지원하지 않는 네트워크입니다.")
    fields = {"type", "weights", "bias"}
    width = len(FEATURES)
    if net["type"] == "mlp-tanh":
        keys(net, fields | {"hiddenWeights", "hiddenBias"}, "은닉층 모델")
        hidden = net["hiddenWeights"]
        require(type(hidden) is list and 1 <= len(hidden) <= 64, "은닉층의 크기는 1~64여야 합니다.")
        for i, unit in enumerate(hidden):
            vector(unit, width, f"hiddenWeights[{i}]", -LIMIT, LIMIT)
        width = len(hidden)
        vector(net["hiddenBias"], width, "hiddenBias", -LIMIT, LIMIT)
    else:
        keys(net, fields, "선형 모델")
    vector(net["weights"], width, "weights", -LIMIT, LIMIT)
    number(net["bias"], -LIMIT, LIMIT, "bias")


def encode_policy(policy):
    validate_policy(policy)
    data = (json.dumps(policy, ensure_ascii=False, allow_nan=False, indent=2) + "\n").encode("utf-8")
    require(len(data) <= MAX_BYTES, "모델이 256 KiB를 초과합니다.")
    return data


def read_policy(path):
    with Path(path).open("rb") as f:
        raw = f.read(MAX_BYTES + 1)
    require(len(raw) <= MAX_BYTES, "모델이 256 KiB를 초과합니다.")
    policy = strict_json(raw.decode("utf-8-sig"))
    validate_policy(policy)
    return policy


def dot(a, b):
    return math.fsum(x * y for x, y in zip(a, b, strict=True))


def basis(network, x):
    if network["type"] == "linear":
        return tuple(x)
    return tuple(math.tanh(dot(row, x) + b) for row, b in
                 zip(network["hiddenWeights"], network["hiddenBias"], strict=True))


def q_value(policy, x):
    """Score a validated policy before the app applies the final tanh adjustment."""
    vector(x, len(FEATURES), "x")
    net = policy["network"]
    return dot(net["weights"], basis(net, x)) + net["bias"]


def cholesky(rows, ridge):
    # The design is constant across all Bellman backups. Include the intercept
    # in the regularizer, so the normal matrix stays SPD on collinear features.
    cols = list(zip(*rows))
    size = len(cols)
    lower = [[0.0] * size for _ in cols]
    for i in range(size):
        for j in range(i + 1):
            value = dot(cols[i], cols[j]) / len(rows) - dot(lower[i][:j], lower[j][:j])
            if i == j:
                require(value + ridge > 0, "수치적으로 불안정합니다. ridge를 늘리세요.")
                lower[i][i] = math.sqrt(value + ridge)
            else:
                lower[i][j] = value / lower[j][j]
    return lower, cols


def solve(lower, cols, targets):
    rhs = [dot(column, targets) / len(targets) for column in cols]
    for i, row in enumerate(lower):
        rhs[i] = (rhs[i] - dot(row[:i], rhs[:i])) / row[i]
    for i in reversed(range(len(lower))):
        tail = math.fsum(lower[j][i] * rhs[j] for j in range(i + 1, len(lower)))
        rhs[i] = (rhs[i] - tail) / lower[i][i]
    return rhs


def fit(rows, *, name="TurnCoach FQI", demo=False, network="linear", hidden=16,
        seed=42, epochs=32, alpha=0.5, gamma=0.9, ridge=0.01):
    """Damped batch fitted Q iteration, optionally in a fixed tanh feature basis."""
    validate_rows(rows)
    title(name, "이름")
    require(type(demo) is bool, "demo는 불리언 값이어야 합니다.")
    require(demo or not any(row["episode"].startswith(DEMO_PREFIX) for row in rows),
            "합성 연습 데이터가 있습니다. --demo 옵션을 사용하세요.")
    require(network in ("linear", "mlp-tanh"), "지원하지 않는 네트워크입니다.")
    require(type(seed) is int, "seed는 정수여야 합니다.")
    integer(hidden, 1, 64, "hidden")
    integer(epochs, 1, 10000, "epochs")
    number(gamma, 0, 1, "gamma")
    number(alpha, 0, 1, "alpha")
    require(alpha > 0, "alpha는 0보다 커야 합니다.")
    require(type(ridge) in (float, int) and 0 < ridge < math.inf, "ridge는 유한한 양수여야 합니다.")

    net = {"type": network}
    if network == "mlp-tanh":
        # Reproducible fixed random nonlinear features. Only the readout is fit.
        rng = random.Random(seed)
        span = math.sqrt(6 / (len(FEATURES) + hidden))
        net["hiddenWeights"] = [[round(rng.uniform(-span, span), 12) for _ in FEATURES]
                                for _ in range(hidden)]
        net["hiddenBias"] = [round(-0.5 * math.fsum(row) + rng.uniform(-0.15, 0.15), 12)
                             for row in net["hiddenWeights"]]

    cache = {}

    def phi(x):
        key = tuple(x)
        if key not in cache:
            cache[key] = basis(net, x) + (1.0,)
        return cache[key]

    design = [phi(r["x"]) for r in rows]
    choices = [[phi(x) for x in r["next"]] for r in rows]
    lower, cols = cholesky(design, ridge)
    theta = [0.0] * len(cols)
    constant_targets = gamma == 0 or not any(choices)
    for epoch in range(epochs):
        # Freeze the entire previous model until every target has been formed.
        if epoch == 0 or not constant_targets:
            targets = [row["reward"] + (gamma * max(dot(theta, x) for x in nxt) if nxt else 0)
                       for row, nxt in zip(rows, choices, strict=True)]
            fitted = solve(lower, cols, targets)
        theta = [(1 - alpha) * old + alpha * new for old, new in zip(theta, fitted, strict=True)]
        require(all(math.isfinite(v) and abs(v) <= LIMIT for v in theta),
                "계수가 앱의 범위 ±16을 벗어났습니다. --ridge를 늘리거나 --gamma를 낮추세요.")

    net["weights"] = [round(v, 12) for v in theta[:-1]]
    net["bias"] = round(theta[-1], 12)
    policy = {
        "format": "turncoach.policy", "version": 1, "regulation": REGULATION,
        "features": FEATURES.copy(), "name": name,
        "training": {
            "algorithm": "Ridge FQI" if network == "linear" else "Ridge FQI (fixed random tanh features)",
            "samples": len(rows), "demo": demo,
        },
        "network": net,
    }
    validate_policy(policy)
    return policy


def save(path, data):
    # Do not leave a partial model if the process or storage fails.
    filename = None
    try:
        with tempfile.NamedTemporaryFile(dir=path.parent, mode="wb", delete=False) as f:
            filename = f.name
            f.write(data)
        os.replace(filename, path)
    finally:
        if filename:
            Path(filename).unlink(missing_ok=True)


def cli(argv=None):
    parser = argparse.ArgumentParser(description="TurnCoach 오프라인 FQI 학습 및 형식 검증")
    parser.add_argument("input", type=Path, help="전이 JSONL 파일 또는 --check로 검사할 모델 JSON")
    parser.add_argument("output", type=Path, nargs="?", help="모델 JSON을 저장할 경로")
    parser.add_argument("--name", default="TurnCoach FQI", help="모델 이름 1~60자")
    parser.add_argument("--demo", action="store_true", help="합성 또는 연습 모델로 표시")
    parser.add_argument("--check", action="store_true", help="입력 검증 또는 재학습 결과 비교만 수행")
    parser.add_argument("--network", choices=["linear", "mlp-tanh"], default="linear")
    parser.add_argument("--hidden", type=int, default=16, help="고정 tanh 은닉층 너비, 기본 16")
    parser.add_argument("--seed", type=int, default=42, help="은닉층 초기화 난수 시드, 기본 42")
    parser.add_argument("--epochs", type=int, default=32, help="FQI 반복 횟수, 기본 32")
    parser.add_argument("--alpha", type=float, default=0.5, help="새 회귀 계수 반영 비율, 기본 0.5")
    parser.add_argument("--gamma", type=float, default=0.9, help="다음 턴 보상의 할인율, 기본 0.9")
    parser.add_argument("--ridge", type=float, default=0.01, help="평균 제곱 오차의 L2 규제 계수, 기본 0.01")
    args = parser.parse_args(argv)
    try:
        if args.output is None:
            require(args.check, "모델을 저장할 출력 경로가 필요합니다.")
            if args.input.suffix.lower() == ".json":
                model = read_policy(args.input)
                print("모델 형식 확인 완료 ·", model["name"], "·", "연습용" if model["training"]["demo"] else "일반")
            else:
                rows = read_rows(args.input)
                print(f"전이 {len(rows)}행 · 종료된 에피소드 {sum(r['done'] for r in rows)}개")
            return 0
        require(args.input.resolve() != args.output.resolve(), "입력과 출력 경로를 구분하세요.")
        rows = read_rows(args.input)
        policy = fit(rows, name=args.name, demo=args.demo, network=args.network, hidden=args.hidden,
                     seed=args.seed, epochs=args.epochs, alpha=args.alpha, gamma=args.gamma, ridge=args.ridge)
        data = encode_policy(policy)
        if args.check:
            require(read_policy(args.output) == policy, "지정한 설정으로 다시 학습한 모델과 파일의 내용이 다릅니다.")
            print("재학습 결과 일치")
        else:
            save(args.output, data)
            print("모델 저장 완료 ·", args.output)
        if args.demo:
            print("연습용 모델입니다. 실전 성능을 검증하지 않았습니다.")
        if all(row["done"] for row in rows):
            print("모든 표본이 1단계 종료 자료입니다. 즉시 보상만 학습했습니다.")
        print(f"{len(rows)}행 · {sum(r['done'] for r in rows)}개 에피소드 · {args.network} · {len(data)}바이트")
        return 0
    except (ValueError, OSError, ArithmeticError, RecursionError) as exc:
        print("처리 실패 ·", exc, file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(cli())
