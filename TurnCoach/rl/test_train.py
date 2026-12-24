"""Regression tests for the standalone learner. Run python3 rl/test_train.py."""
import contextlib
from copy import deepcopy
import io
import json
from pathlib import Path
import tempfile
import unittest

if __package__:
    from . import train as t
else:
    import train as t

ROOT = Path(__file__).resolve().parent
DEMO = ROOT / "TurnCoach-demo-v1.json"
DATA = ROOT / "synthetic.jsonl"
ZERO = [0.0] * 16
FIRST = [1.0] + [0.0] * 15


def row(x=ZERO, reward=1, nxt=(), episode="round", step=0):
    return dict(format="turncoach.transition", version=1, regulation="M-D", episode=episode, step=step,
                x=list(x), reward=reward, done=not nxt, next=list(nxt))


def cli(*args):
    out = io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
        rc = t.cli([str(x) for x in args])
    return rc, out.getvalue()


class TestFQI(unittest.TestCase):
    def test_closed_form_and_damping(self):
        # With only an intercept and ridge 1, fitting y=1 returns exactly 1/2.
        model = t.fit([row()], alpha=0.5, ridge=1, epochs=2)
        self.assertFalse(model["training"]["demo"])
        self.assertAlmostEqual(t.q_value(model, ZERO), 3 / 8)
        self.assertEqual(model["network"]["weights"], ZERO)

    def test_terminal_rewards_ignore_gamma(self):
        rows = [row(episode="a"), row(FIRST, -1, episode="b")]
        self.assertEqual(t.fit(rows, gamma=0), t.fit(rows, gamma=1))
        self.assertGreater(t.q_value(t.fit(rows), ZERO), 0)
        self.assertLess(t.q_value(t.fit(rows), FIRST), 0)

    def test_frozen_targets_and_maximum(self):
        # Normal matrix in the nonzero coordinate and bias is [[1.5,.5],[.5,2]].
        # First solve gives (w,b)=(3/11,2/11), then target 5/22 for row zero.
        rows = [row(reward=0, nxt=[ZERO, FIRST]), row(FIRST, 1, step=1)]
        params = dict(ridge=1, alpha=1, gamma=0.5)
        net = t.fit(rows, epochs=1, **params)["network"]
        self.assertAlmostEqual(net["weights"][0], 3 / 11)
        self.assertAlmostEqual(net["bias"], 2 / 11)
        net = t.fit(rows, epochs=2, **params)["network"]
        self.assertAlmostEqual(net["weights"][0], 61 / 242)
        self.assertAlmostEqual(net["bias"], 59 / 242)
        # The logged action is now worse than the other candidate. The maximum
        # is negative, so inserting an implicit zero action would also fail.
        rows[1]["reward"] = -1
        net = t.fit(rows, epochs=2, **params)["network"]
        self.assertAlmostEqual(net["weights"][0], -32 / 121)
        self.assertAlmostEqual(net["bias"], -25 / 121)
        rows[0]["next"].reverse()
        self.assertEqual(t.fit(rows, epochs=2, **params)["network"], net)

    def test_synthetic_data_and_reproduction(self):
        rows = t.read_rows(DATA)
        self.assertEqual(len(rows), 17)
        self.assertEqual(sum(r["done"] for r in rows), 8)
        with self.assertRaisesRegex(ValueError, "--demo"):
            t.fit(rows)
        model = t.fit(rows, name="턴코치 합성 연습", demo=True)
        self.assertEqual(t.read_policy(DEMO), model)
        self.assertEqual(t.encode_policy(model), t.encode_policy(t.read_policy(DEMO)))
        self.assertAlmostEqual(t.q_value(model, rows[0]["x"]), 0.95283203757268)

    def test_synthetic_feature_meanings(self):
        for obs in t.read_rows(DATA):
            for v in [obs["x"], *obs["next"]]:
                self.assertEqual(sum(v[:3]), 1)
                self.assertIn(v[11], (1 / 3, 2 / 3, 1))
                self.assertTrue(all(v[i] in (0, 1) for i in (0, 1, 2, 5, 12, 13, 14, 15)))
                self.assertEqual(v[12], int(v[9] == 0))
                if v[12]:
                    self.assertEqual(v[1], 1)
                    self.assertEqual(v[14], 0)
                if not v[1]:
                    self.assertEqual(v[8], v[9])
                if v[0]:
                    self.assertLessEqual(v[4], 1 - v[6])
                    self.assertLessEqual(v[3], 1 - v[6])
                    if v[4] == 1:
                        self.assertEqual(v[3], 1)
                elif v[2]:
                    self.assertEqual(v[3:7], [0, 0, 0, 0])
            if obs["next"]:
                self.assertTrue(all(v[9:] == obs["next"][0][9:] for v in obs["next"]))

    def test_fixed_tanh_basis(self):
        rows = t.read_rows(DATA)
        opts = dict(demo=True, network="mlp-tanh", hidden=16)
        a = t.fit(rows, **opts)
        b = t.fit(rows, seed=42, **opts)
        c = t.fit(rows, seed=43, **opts)
        self.assertEqual(a, b)
        self.assertNotEqual(a["network"]["hiddenWeights"], c["network"]["hiddenWeights"])
        self.assertAlmostEqual(t.q_value(a, rows[0]["x"]), 0.7232234905354303)
        self.assertLess(len(t.encode_policy(t.fit([row()], network="mlp-tanh", hidden=64))), t.MAX_BYTES)

    def test_invalid_settings(self):
        for attr, bad in {
            "epochs": [0, -1, True, 1.5, 10001], "alpha": [0, -0.1, 1.1, False, float("inf")],
            "gamma": [-0.1, 1.1, True, float("nan")], "ridge": [0, -1, float("nan"), True],
            "demo": [1, "true"], "seed": [True, 0.5], "network": ["unknown"],
            "hidden": [False, 0, 65], "name": ["", " ", "a" * 61, "x\n", "\u2066hidden"],
        }.items():
            for v in bad:
                with self.subTest(field=attr, value=v), self.assertRaises(ValueError):
                    t.fit([row()], **{attr: v})

    def test_refuse_exploding_weights(self):
        rows = [row(reward=-1, episode="a"), row([0.001] + ZERO[1:], 1, episode="b")]
        with self.assertRaisesRegex(ValueError, "±16"):
            t.fit(rows, ridge=1e-10)


class TestValidation(unittest.TestCase):
    def test_invalid_values(self):
        for field, invalid in {
            "format": ["turncoach.policy"], "version": [True, 2], "regulation": ["M-C"],
            "step": [-1, 1, 0.1, False], "episode": ["", "   ", 0],
            "x": [ZERO[:15], ZERO + [0], [False] + ZERO[1:], [float("inf")] + ZERO[1:],
                  [1.0001] + ZERO[1:], [-0.001] + ZERO[1:], "0" * 16],
            "reward": [1.01, -1.1, True, "0", float("nan")],
            "done": ["true", 1, False], "next": [None, [ZERO], [ZERO] * 7], "extra": [0],
        }.items():
            for v in invalid:
                with self.subTest(field=field, value=v), self.assertRaises(ValueError):
                    t.validate_rows([{**row(), field: v}])
        for field in t.FIELDS:
            incomplete = row()
            del incomplete[field]
            with self.assertRaises(ValueError):
                t.validate_rows([incomplete])

    def test_episodes(self):
        start = row(nxt=[ZERO, FIRST])
        end = row(FIRST, step=1)
        t.validate_rows([start, end, row(episode="next")])
        for malformed in [
            [], [start], [row(), row()], [start, end, row(episode="new"), row()],
            [start, row(episode="new")], [start, row(step=2)],
            [start, row([0.2] + ZERO[1:], step=1)],
            [row(nxt=[ZERO] * 7), row(step=1)],
            [row(nxt=[FIRST, ZERO[:-1]]), end], [start, row(step=0)],
        ]:
            with self.assertRaises(ValueError):
                t.validate_rows(malformed)

    def test_file_encoding_and_keys(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "in.jsonl"
            for line in [b"\xff", b"\n", b"{}\n", b'{"x":0, "x":1}', b"null", b"{",
                         b"NaN", b"Infinity", b"-Infinity", b" "]:
                path.write_bytes(line)
                self.assertNotEqual(cli(path, "--check")[0], 0)
            with self.assertRaisesRegex(ValueError, "키"):
                t.strict_json(r'{"x": 1, "\u0078": 2}')

    def test_policy_boundaries(self):
        source = t.fit([row()], network="mlp-tanh", hidden=1)
        for group, field, bad in [
            ("", "features", list(reversed(t.FEATURES))), ("", "name", "x\u202ey"),
            ("", "unknown", 1), ("", "version", True), ("", "regulation", "M-C"),
            ("training", "samples", 0), ("training", "samples", 10**9 + 1),
            ("training", "demo", 1), ("training", "algorithm", " "),
            ("network", "type", "other"), ("network", "bias", 16.01),
            ("network", "hiddenWeights", [[-16.01] + ZERO[1:]]), ("network", "hiddenWeights", []),
            ("network", "hiddenBias", [False]), ("network", "weights", [1, 2]),
            ("network", "weights", [float("nan")]),
        ]:
            obj = deepcopy(source)
            (obj[group] if group else obj)[field] = bad
            with self.subTest(group=group, key=field), self.assertRaises(ValueError):
                t.encode_policy(obj)
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "large.json"
            raw = t.encode_policy(source).ljust(t.MAX_BYTES, b" ")
            p.write_bytes(raw)
            self.assertEqual(t.read_policy(p), source)
            p.write_bytes(raw + b" ")
            with self.assertRaisesRegex(ValueError, "256 KiB"):
                t.read_policy(p)

    def test_model_utf8_bom_and_integer_literals(self):
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "policy.json"
            model = t.fit([row()])
            raw = t.encode_policy(model).replace(b'"version": 1,', b'"version": 1.0,')
            raw = raw.replace(b'"samples": 1,', b'"samples": 1e0,')
            bom = b"\xef\xbb\xbf"
            p.write_bytes(bom + raw)
            self.assertEqual(t.read_policy(p), model)
            p.write_bytes(bom + bom + raw)
            with self.assertRaises(ValueError):
                t.read_policy(p)
            p.write_bytes(bom + raw.ljust(t.MAX_BYTES, b" "))
            with self.assertRaises(ValueError):
                t.read_policy(p)

    def test_schema_row_keys(self):
        schema = json.loads((ROOT / "transitions.schema.json").read_text(encoding="utf-8"))
        self.assertEqual(set(schema["required"]), t.FIELDS)
        self.assertEqual(schema["$defs"]["vector"]["minItems"], len(t.FEATURES))

    def test_cli_check_and_no_overwrite(self):
        with tempfile.TemporaryDirectory() as tmp:
            data = Path(tmp) / "input.jsonl"
            output = Path(tmp) / "model.json"
            data.write_text(json.dumps(row()) + "\n", encoding="utf-8")
            original = data.read_bytes()
            self.assertNotEqual(cli(data, data)[0], 0)
            self.assertEqual(data.read_bytes(), original)
            self.assertEqual(cli(data, "--check")[0], 0)
            code, msg = cli(data, output, "--name", "테스트")
            self.assertEqual(code, 0)
            self.assertIn("즉시 보상", msg)
            model = output.read_bytes()
            self.assertEqual(cli(output, "--check")[0], 0)
            self.assertEqual(cli(data, output, "--name", "테스트", "--check")[0], 0)
            self.assertNotEqual(cli(data, output, "--name", "다른 이름", "--check")[0], 0)
            self.assertNotEqual(cli(data, output, "--gamma", "nan")[0], 0)
            self.assertEqual(output.read_bytes(), model)


if __name__ == "__main__":
    unittest.main(verbosity=2)
