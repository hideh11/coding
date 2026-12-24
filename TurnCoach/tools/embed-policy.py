"""Embed the reviewed demonstration policy. Never concatenate an untrusted JSON source as JS."""
import json
import sys
from pathlib import Path
root = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'rl'))
from train import read_policy
model = read_policy(root/'rl/TurnCoach-demo-v1.json')
if not model['training']['demo']:
    raise ValueError('The bundled model must be a demo')
script = 'window.DEMO_POLICY = ' + json.dumps(model, ensure_ascii=True, allow_nan=False) + ';\n'
(root/'web/demo-policy.js').write_text(script, encoding='utf-8')
