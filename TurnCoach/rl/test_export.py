"""External numeric weights and folded input normalization."""
from pathlib import Path
import tempfile
import math
import unittest
if __package__:
    from . import train
    from .export_policy import export_policy
else:
    import train
    from export_policy import export_policy


class TestExport(unittest.TestCase):
    def test_parity(self):
        demo = Path(__file__).resolve().parent
        rows = train.read_rows(demo / "synthetic.jsonl")
        mean, scale = [0.25] * 16, [0.5] * 16
        layer = [i / 32 for i in range(16)]
        options = dict(name="연습", algorithm="export test", samples=17, demo=True)
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "external.json"
            for hidden in (False, True):
                args = dict(weights=layer, bias=-0.2)
                if hidden:
                    args.update(hidden_weights=[layer, layer[::-1]], hidden_bias=[0.1, 0.2], weights=[0.7, 0.5])
                p = export_policy(path, **args, **options, mean=mean, scale=scale)
                self.assertEqual(train.read_policy(path), p)
                for row in rows:
                    z = [(x - 0.25) / 0.5 for x in row["x"]]
                    a, b = train.dot(layer, z), train.dot(layer[::-1], z)
                    expected = 0.7 * math.tanh(a + 0.1) + 0.5 * math.tanh(b + 0.2) if hidden else a
                    self.assertAlmostEqual(train.q_value(p, row["x"]), expected - 0.2, places=12)
            old = path.read_bytes()
            for args in [dict(mean=mean), dict(scale=[0]*16, mean=mean), dict(hidden_weights=[layer]),
                         dict(mean=mean, scale=[0.001]*16), dict(hidden_weights=[layer], hidden_bias=[0])]:
                with self.assertRaises(ValueError):
                    export_policy(path, **options, weights=layer, bias=0, **args)
                self.assertEqual(path.read_bytes(), old)
            self.assertEqual(export_policy(path, **options, weights=layer, bias=0)["network"]["weights"], layer)


if __name__ == "__main__":
    unittest.main()
