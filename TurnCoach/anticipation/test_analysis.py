"""Unit tests. Run python3 -B anticipation/test_analysis.py from the project root."""
from __future__ import annotations

import contextlib
import csv
import io
import json
import math
from pathlib import Path
import tempfile
import unittest

if __package__:
    from . import analyze as a
else:
    import analyze as a


def fixture():
    games, rows = [], []
    for opp in ("H01", "H02"):
        for seed, style in [(51, "rush"), (53, "base")]:
            for side in (1, 2):
                for policy in ("off", "on"):
                    if opp == "H01":
                        outcome = "W" if policy == "on" else "D"
                    else:
                        outcome = "L" if side == 1 else "W"
                    key = dict(team="C01", opp=opp, seed=seed, other=style, side=side, policy=policy)
                    games.append(dict(key, stage="test", pick="123", opick="654", outcome=outcome, turns=3,
                                      cap=0, fallback=int(opp == "H01" and policy == "off")))
                    rows.append(dict(key, turn=1, y=0, p=.1, hit="", uniform="", prob="", changed=0))
                    rows.append(dict(key, turn=2, y=1, p=.7, hit=1, uniform=1, prob=1, changed=0))
                    rows.append(dict(key, turn=3, y=1, p=.1, hit=int(side == 1),
                                     uniform=.2, prob=.6 if side == 1 else .05, changed=1))
    return games, rows


class SwitchReport(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        self.games, self.rows = fixture()

    def save(self):
        for name, values, fields in [("test", self.games, a.paired.FIELDS),
                                     ("predictions", self.rows, a.PREDICTION_FIELDS)]:
            with (self.folder / (name + ".csv")).open("w", encoding="utf8", newline="") as f:
                if name == "predictions" and "candidates" in values[0]:
                    fields = fields + ["candidates"]
                if name == "predictions" and "kind" in values[0]:
                    fields = fields + ["kind", "pivot", "status"]
                writer = csv.DictWriter(f, fieldnames=fields)
                writer.writeheader()
                writer.writerows(values)

    def report(self):
        self.save()
        return a.evaluate(self.folder, .25, replicates=100)

    def test_pairs_draws_subgroups_and_exceptions(self):
        r = self.report()
        overall = r["overall"]
        self.assertEqual(overall["n"], 8)
        self.assertEqual(overall["off"]["wdl"], (2, 4, 2))
        self.assertEqual(overall["on"]["wdl"], (6, 0, 2))
        self.assertEqual((overall["gain"], overall["loss"], overall["diff"]), (4, 0, .5))
        self.assertEqual(overall["ci95"]["diff"], (0, 1))
        self.assertEqual(r["teams"]["C01"], overall)
        self.assertEqual(r["styles"]["rush"]["n"], 4)
        self.assertEqual(r["styles"]["base"]["diff"], .5)
        self.assertEqual(r["clean"]["n"], 4)
        self.assertEqual(r["clean"]["diff"], 0)
        self.assertEqual(r["clean"]["ci95"]["on"], (.5, .5))

    def test_score_definitions_and_destination_denominator(self):
        r = self.report()["predictions"]["off"]
        self.assertEqual((r["n"], r["switches"], r["changed"], r["changed_switches"]), (24, 16, 8, 8))
        self.assertEqual(r["auc"], .75)
        self.assertAlmostEqual(r["brier"], (.1**2 + .3**2 + .9**2) / 3)
        self.assertAlmostEqual(r["prior_brier"], (.25**2 + 2 * .75**2) / 3)
        self.assertAlmostEqual(r["logloss"], -math.log(.9 * .7 * .1) / 3)
        self.assertEqual(r["targets"]["accuracy"], .75)
        self.assertAlmostEqual(r["targets"]["uniform"], .6)
        multiple = r["multiple_targets"]
        self.assertEqual((multiple["n"], multiple["hits"], multiple["accuracy"]), (8, 4, .5))
        self.assertAlmostEqual(multiple["logloss"], -math.log(.6 * .05) / 2)
        self.assertAlmostEqual(multiple["uniform"], .2)
        # Resampling independent turns would produce a non-degenerate interval.
        for x in r["ci95"]["multiple_target_diff"]:
            self.assertAlmostEqual(x, .3)
        for x in r["ci95"]["brier_diff"]:
            self.assertAlmostEqual(x, r["brier"] - r["prior_brier"])

    def test_empty_target_and_single_class_auc(self):
        for row in self.rows:
            row.update(y=0, hit="", prob="", uniform="", p=0)
        r = self.report()
        s = r["predictions"]["on"]
        self.assertIsNone(s["auc"])
        self.assertEqual((s["logloss"], s["brier"]), (0, 0))
        self.assertIsNone(s["targets"]["accuracy"])
        self.assertIsNone(s["ci95"]["multiple_target_diff"])
        self.assertIn("산출 보류", a.paired.interval(None))
        self.assertNotIn("NaN", a.render(r))
        json.dumps(r, allow_nan=False)

    def test_public_candidates_conditional_benchmark(self):
        for r in self.rows:
            r["candidates"] = {1: 0, 2: 1, 3: 5}[r["turn"]]
            if not r["candidates"]:
                r["p"] = 0
        training = self.folder / "train.jsonl"
        synthetic = [dict(y=y, x=[0] * 14 + [fainted, 2]) for y, fainted in [(0, 2), (1, 1), (2, 1), (3, 0)]]
        training.write_text("".join(json.dumps(r) + "\n" for r in synthetic), encoding="utf8")
        report = self.report()
        self.assertEqual(report["eligible_prior"], 1/3)
        self.assertEqual(report["eligible_predictions"]["off"]["n"], 16)
        self.assertAlmostEqual(report["eligible_predictions"]["off"]["prior_brier"], 4/9)
        self.assertEqual([t["n"] for t in report["candidate_counts"]["on"]], [8, 8, 8])
        self.assertIn("공개된 교체 후보", a.render(report))
        training.unlink()
        self.assertEqual(a.evaluate(self.folder, .25, replicates=100, eligible_prior=1/3), report)
        self.rows[0]["p"] = .2
        with self.assertRaisesRegex(ValueError, "후보가 없는"):
            self.report()
        self.rows[0]["p"] = 0
        self.rows[1]["candidates"] = 2
        with self.assertRaisesRegex(ValueError, "균등 확률"):
            self.report()

    def test_four_way_metrics_and_validation(self):
        for r in self.rows:
            if r["turn"] == 1:
                r.update(kind=2, pivot=.7, status=.1)
            else:
                r.update(kind=1, pivot=.1, status=.1)
        report = self.report()
        self.assertIn("4분류 적중률", a.render(report))
        score = report["actions"]["off"]
        self.assertEqual(score["accuracy"], 2/3)
        self.assertEqual(score["classes"][1]["precision"], 1)
        self.assertEqual(score["classes"][1]["recall"], .5)
        self.assertIsNone(score["classes"][3]["precision"])
        self.assertEqual(score["confusion"][1][0], 8)
        self.assertAlmostEqual(score["logloss"], -math.log(.7 * .7 * .1) / 3)
        self.assertAlmostEqual(score["brier"], (.12 + .12 + .9**2 + .7**2 + 2*.1**2)/3)
        self.rows[0].update(kind=1)
        with self.assertRaisesRegex(ValueError, "범주 불일치"):
            self.report()
        self.rows[0].update(kind=2, pivot=1)
        with self.assertRaisesRegex(ValueError, "확률 합계"):
            self.report()

    def test_compare_missing_preview_on_identical_turns(self):
        for r in self.rows:
            r["candidates"] = {1: 4, 2: 1, 3: 5}[r["turn"]]
        partial = self.folder / "partial.csv"
        fields = "team opp seed side turn y p".split()
        lines = [",".join(fields)]
        for r in self.rows:
            if r["policy"] == "off" and r["turn"] != 2:
                lines.append(",".join(str(r[k]) if k != "p" else "0.25" for k in fields))
        self.save()

        def compare(text):
            partial.write_text("\n".join(text) + "\n", encoding="utf8")
            return a.evaluate(self.folder, .25, replicates=50, eligible_prior=.5)

        report = compare(lines)
        result = report["partial"]
        self.assertIn("6종을 입력", a.render(report))
        self.assertEqual((result["n"], result["switches"]), (16, 8))
        self.assertEqual(result["with_preview"]["auc"], .5)
        self.assertAlmostEqual(result["without_preview"]["brier"], .3125)
        self.assertAlmostEqual(result["brier_diff"], .0975)
        for bound in result["ci95"]["brier_diff"]:
            self.assertAlmostEqual(bound, .0975)
        with self.assertRaisesRegex(ValueError, "정답 불일치"):
            compare([lines[0], lines[1].replace(",0,0.25", ",1,0.25"), *lines[2:]])
        with self.assertRaisesRegex(ValueError, "누락"):
            compare(lines[:-1])
        with self.assertRaisesRegex(ValueError, "중복"):
            compare(lines + [lines[1]])

    def test_input_order_invariance(self):
        first = self.report()
        self.games.reverse()
        self.rows.reverse()
        self.assertEqual(self.report(), first)

    def test_invalid_forecasts(self):
        for idx, fields in [(0, dict(p="nan")), (0, dict(p=1.01)), (0, dict(hit=1)), (0, dict(changed=2)),
                            (0, dict(turn=0)), (0, dict(turn=4)), (1, dict(prob=.2)),
                            (1, dict(uniform=.4)), (2, dict(hit=0)), (2, dict(other="unknown"))]:
            with self.subTest(fields=fields):
                self.games, self.rows = fixture()
                self.rows[idx].update(fields)
                with self.assertRaises(ValueError):
                    self.report()

    def test_duplicates_and_missing_observations(self):
        self.rows.append(self.rows[0])
        with self.assertRaisesRegex(ValueError, "중복"):
            self.report()
        self.rows = self.rows[3:-1]
        with self.assertRaisesRegex(ValueError, "예측이 없는"):
            self.report()
        self.games[0]["opick"] = "465"
        with self.assertRaisesRegex(ValueError, "선출"):
            self.report()
        self.games.pop(0)
        with self.assertRaisesRegex(ValueError, "비교 쌍"):
            self.report()

    def test_reversed_side_keeps_both_lineups(self):
        self.games[0]["pick"] = self.games[1]["pick"] = "213"
        with self.assertRaisesRegex(ValueError, "진영 교환"):
            self.report()

    def test_cli_and_invalid_prior(self):
        self.save()
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(a.cli([str(self.folder), "--prior", ".25"]), 0)
        output = self.folder / "report.json"
        saved = output.read_bytes()
        self.assertEqual(json.loads(saved)["overall"]["n"], 8)
        self.assertIn("+50.00%p", (self.folder / "report.md").read_text(encoding="utf8"))
        with contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(a.cli([str(self.folder), "--prior", "-1"]), 2)
        self.assertEqual(output.read_bytes(), saved)


if __name__ == "__main__":
    unittest.main(verbosity=2)
