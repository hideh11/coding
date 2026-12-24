"""Regression tests for audit.py. Run python3 rl/test_audit.py."""
import contextlib
from io import StringIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

if __package__:
    from . import audit
else:
    import audit

DATA = Path(__file__).with_name("synthetic.jsonl")
# Features emitted for Earthquake by features.cjs with context-example.json.
ATTACK = [1, 0, 0, 1, 1, 0, 0, 0.04224870850435408, 1, 1, 0.76, 1, 0, 0, 0, 0]
FORCED = [0, 1, 0, 0.5, 0, 0, 0, 0.2, 0.75, 0, 0.76, 1 / 3, 1, 0, 1, 0]
STATUS = [0, 0, 1, 0, 0, 0, 0, 0.4, 1, 1, 0.76, 1, 0, 0, 0, 0]


def transition(x, step=0, choices=()):
    return dict(format="turncoach.transition", version=1, regulation="M-D", episode="feedback-1",
                x=x, step=step, next=list(choices), done=not choices, reward=1)


class AuditTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.path = Path(folder.name) / "input.jsonl"

    def write(self, *rows):
        self.path.write_text("".join(json.dumps(r) + "\n" for r in rows), encoding="utf-8")
        return self.path

    def test_demo_counts_only_actions_taken(self):
        r = audit.audit(DATA)
        self.assertEqual((r["samples"], r["synthetic"], r["single"], r["multi"]), (17, 17, 2, 6))
        self.assertEqual(r["actions"], {"attack": 10, "switch": 5, "status": 2})
        self.assertEqual((r["negative"], r["zero"], r["positive"]), (6, 2, 9))
        self.assertAlmostEqual(r["mean"], -0.14 / 17)

    def test_app_feedback(self):
        out = StringIO()
        with contextlib.redirect_stdout(out):
            self.assertEqual(audit.cli([str(self.write(transition(ATTACK)))]), 0)
        self.assertIn("1단계 1개", out.getvalue())

    def test_forced_keeps_incoming_hp_and_can_keep_active_status(self):
        r = audit.audit(self.write(transition(FORCED)))
        self.assertEqual(r["actions"]["switch"], 1)

    def test_invalid_features(self):
        for original, column, bad in [
            (ATTACK, 0, 0), (ATTACK, 1, 1), (ATTACK, 3, 0.4), (ATTACK, 5, 0.1),
            (ATTACK, 6, 0.2), (ATTACK, 8, 0.4), (ATTACK, 10, 0),
            (ATTACK, 11, 0), (ATTACK, 11, 0.5), (ATTACK, 12, 1),
            (ATTACK, 13, 0.5), (ATTACK, 14, 0.1), (ATTACK, 15, 0.8),
            (FORCED, 4, 0.4), (FORCED, 5, 1), (FORCED, 6, 0.1),
            (FORCED, 8, 0), (FORCED, 9, 0.2), (FORCED, 12, 0),
            (STATUS, 3, 0.1), (STATUS, 4, 0.1), (STATUS, 5, 1), (STATUS, 6, 0.1),
        ]:
            v = original.copy()
            v[column] = bad
            with self.subTest(vector=v), self.assertRaisesRegex(ValueError, "1행 x"):
                audit.audit(self.write(transition(v)))

    def test_only_next_context_is_shared(self):
        switch = [0, 1, 0, 0.2, 0, 0, 0, 0.1, 0.47, 1, 0.76, 1, 0, 0, 0, 0]
        start = transition(STATUS, choices=[switch, ATTACK])
        end = transition(ATTACK, step=1)
        self.assertEqual(audit.audit(self.write(start, end))["multi"], 1)
        switch[10] = 0.8
        with self.assertRaisesRegex(ValueError, r"next\[1\].*foeHp"):
            audit.audit(self.write(start, end))
        switch[5] = 1
        with self.assertRaisesRegex(ValueError, r"next\[0\]"):
            audit.audit(self.write(start, end))

    def test_structural_failures_reach_cli(self):
        err = StringIO()
        with contextlib.redirect_stderr(err):
            self.assertEqual(audit.cli([str(self.write(transition(ATTACK, step=1)))]), 2)
        self.assertIn("step", err.getvalue())


if __name__ == "__main__":
    unittest.main(verbosity=2)
