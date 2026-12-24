"""Generate trajectory data in Node, train in Python and compare in-app estimates."""
from pathlib import Path
import subprocess
import tempfile
import unittest
import json
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'rl'))
import train
import audit


def run(source, *args):
    return subprocess.check_output(['node', '-e', source, *args], cwd=ROOT, encoding='utf8')


class TestTransfer(unittest.TestCase):
    def test_pipeline(self):
        raw = run("""
            const {episodeRows} = require('./rl/episode.cjs');
            const assert = require('node:assert/strict');
            const first = require('./rl/context-example.json');
            const second = JSON.parse(JSON.stringify(first));
            second.active = 1;
            second.team[1].hpPercent = 74;
            const turns = [
                {ctx:first,kind:'switch',index:1,reward:0,done:false},
                {ctx:second,kind:'move',index:1,reward:1,done:true},
            ];
            const rows = episodeRows('synthetic:case', turns);
            for (const row of rows) console.log(JSON.stringify(row));
            assert.throws(()=>episodeRows('x',turns.slice(0,1)));
            assert.throws(()=>episodeRows('x',[{...turns[1],index:42}]));
            assert.throws(()=>episodeRows('x',[{...turns[1],reward:-5}]));
            assert.throws(()=>episodeRows('x',[]));
        """)
        with tempfile.TemporaryDirectory() as work:
            path = Path(work)/'episode.jsonl'
            path.write_text(raw, encoding='utf8')
            self.assertEqual(audit.audit(path)['multi'], 1)
            rows = train.read_rows(path)
            self.assertEqual(rows[0]['x'][1], 1)
            self.assertEqual(rows[1]['x'][0], 1)
            self.assertNotIn('Garchomp', raw)
            rows += train.read_rows(ROOT/'rl/synthetic.jsonl')
            path.write_text(''.join(json.dumps(r)+'\n' for r in rows), encoding='utf8')
            for kind in ['linear', 'mlp-tanh']:
                model = train.fit(rows, demo=True, network=kind, hidden=64)
                output = Path(work)/'model.json'
                output.write_bytes(train.encode_policy(model))
                result = run("""
                    const fs = require('fs');
                    global.window = global;
                    require('./web/rl.js');
                    const model = TurnRL.parse(fs.readFileSync(process.argv[1],'utf8'));
                    const rows = fs.readFileSync(process.argv[2],'utf8').trim().split(/\\r?\\n/);
                    console.log(JSON.stringify(rows.map(row=>TurnRL.score(model, JSON.parse(row).x))));
                """, output, path)
                scores = json.loads(result)
                delta = max(abs(q-train.q_value(model, row['x'])) for q,row in zip(scores,rows,strict=True))
                print(kind, len(rows), "samples, max absolute Q difference",delta)
                self.assertLess(delta, 1e-10)


if __name__ == '__main__':
    unittest.main()
