"""Tests for the paired simulation report. Run python3 selfplay/test_analysis.py."""
import contextlib
import csv
import io
from pathlib import Path
import tempfile
import unittest

if __package__:
    from . import analyze as a
else:
    import analyze as a


def fixture(teams=("C01",), opponents=("H01",), seeds=(10, 11)):
    rows = []
    for team in teams:
        for opponent in opponents:
            for seed in seeds:
                for side in (1, 2):
                    for policy in ("off", "on"):
                        off, on = {
                            (10, 1): ("L", "W"),
                            (10, 2): ("W", "D"),
                            (11, 1): ("D", "W"),
                            (11, 2): ("W", "W"),
                        }[seed, side]
                        rows.append({
                            "stage": "test", "team": team, "opp": opponent, "policy": policy,
                            "other": "A" if seed == 10 else "B", "seed": seed, "side": side,
                            "pick": "123" if side == 1 else "132", "opick": "456",
                            "outcome": off if policy == "off" else on,
                            "turns": 10 if side == 1 else 8, "cap": int(side == 1),
                            "fallback": 3 if side == 2 else 0,
                        })
    return rows


class Analysis(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.source = Path(directory.name) / "results.csv"
        self.output = self.source.with_name("report.md")

    def write(self, rows, fields=a.FIELDS):
        with self.source.open("w", encoding="utf-8-sig", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=fields)
            writer.writeheader()
            writer.writerows(rows)
        return self.source

    def pairs(self, rows):
        return a.read_pairs(self.write(rows))["test"]

    def test_pair_counts_wdl_draws_and_picks(self):
        pairs = self.pairs(fixture())
        s = a.summarize(pairs)
        self.assertEqual(s["off"]["wdl"], (2, 1, 1))
        self.assertEqual(s["on"]["wdl"], (3, 1, 0))
        self.assertEqual((s["gain"], s["loss"], s["diff"]), (2, 1, 0.25))
        self.assertEqual((s["on"]["rate"], s["on"]["turns"]), (0.75, 9))
        self.assertEqual((s["on"]["cap"], s["on"]["fallback"]), (2, 6))
        self.assertEqual(a.top_picks(pairs), [("123", 3, 4)])
        self.assertEqual(a.pick_id("132"), "123")
        self.assertNotEqual(a.pick_id("312"), "123")

    def test_permuting_rows_does_not_change_results(self):
        rows = fixture(teams=("C01", "C02"), opponents=("H01", "H02"))
        rows[0]["pick"] = "321"
        rows[0]["opick"] = "564"
        pairs = self.pairs(rows)
        self.assertEqual(pairs, self.pairs(reversed(rows)))
        self.assertEqual(a.summarize(pairs)["pick_change"], 1)
        self.assertEqual(a.summarize(pairs)["opick_change"], 1)
        self.assertEqual(a.bootstrap(pairs), a.bootstrap(list(reversed(pairs))))

    def test_multiple_strategies_remain_paired(self):
        rows = fixture()
        rows += [dict(row, other="extra") for row in rows if row["seed"] == 10]
        self.assertEqual(a.summarize(self.pairs(rows))["n"], 6)

    def test_bootstrap_keeps_both_sides_and_policy_pairs(self):
        rows = fixture(opponents=("H01", "H02"))
        for row in rows:
            row["outcome"] = "W" if (row["side"] == 1) == (row["policy"] == "off") else "L"
        result = a.bootstrap(self.pairs(rows))
        self.assertEqual(result, {"off": (.5, .5), "on": (.5, .5), "diff": (0, 0)})
        for row in rows:
            row["outcome"] = "W" if row["opp"] == "H02" else "L"
        result = a.bootstrap(self.pairs(rows))
        self.assertEqual(result["diff"], (0, 0))
        self.assertEqual(result["on"], (0, 1))

    def test_one_seed_one_opponent_insufficient(self):
        pairs = self.pairs(fixture(seeds=(10,)))
        self.assertIsNone(a.bootstrap(pairs)["diff"])
        self.assertEqual(a.bootstrap(self.pairs(fixture()))["diff"], (0, 0.5))

    def test_duplicate_fails_even_for_disagreeing_outcome(self):
        rows = fixture()
        for extra in (rows[0], dict(rows[0], outcome="D")):
            with self.assertRaisesRegex(ValueError, "중복"):
                self.pairs(rows + [extra])

    def test_missing_policy_and_reversed_side(self):
        for dropped in (0, 1):
            rows = fixture()
            del rows[dropped]
            with self.assertRaisesRegex(ValueError, "비교 쌍 누락"):
                self.pairs(rows)
        with self.assertRaisesRegex(ValueError, "반대 진영 누락"):
            self.pairs(fixture()[2:])

    def test_missing_complete_cluster(self):
        with self.assertRaisesRegex(ValueError, "후보 파티별"):
            self.pairs(fixture(teams=("C01", "C02"))[4:])
        with self.assertRaisesRegex(ValueError, "상대별 시드"):
            self.pairs(fixture(opponents=("H01", "H02"))[4:])

    def test_malformed_file_and_fields(self):
        with self.assertRaisesRegex(ValueError, "헤더"):
            a.read_pairs(self.write([], a.FIELDS + ["team"]))
        with self.assertRaisesRegex(ValueError, "경기"):
            self.pairs([])
        for field, value in [("pick", "177"), ("opick", "221"), ("policy", "yes"),
                             ("side", "3"), ("stage", ""), ("turns", "-1"),
                             ("seed", "1.1"), ("outcome", "X"), ("other", "bad\nname")]:
            rows = fixture()
            rows[0][field] = value
            with self.subTest(key=field, value=value), self.assertRaisesRegex(ValueError, "3행" if field == "other" else "2행"):
                self.pairs(rows)

    def test_cli_report_and_failure_preserves_previous_file(self):
        rows = fixture()
        args = [str(self.write(rows)), str(self.output)]
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(a.cli(args), 0)
        completed = self.output.read_text(encoding="utf-8")
        for token in ("75.00%", "+25.00%p", "1 + 2·3", "3/4", "시드", "승률"):
            self.assertIn(token, completed)
        self.write(rows[1:])
        with contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(a.cli(args), 2)
        self.assertEqual(self.output.read_text(encoding="utf-8"), completed)


if __name__ == "__main__":
    unittest.main(verbosity=2)
