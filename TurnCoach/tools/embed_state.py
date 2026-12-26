"""Build the policy and switch-forecast bundle from the local retraining report."""
import json
from pathlib import Path
root = Path(__file__).resolve().parents[1]
path = root / 'retrain/results'

def data(name):
    return json.loads((path / (name+'.json')).read_text())

out = dict(policy=data('TurnCoach-MD-State-MC48'), forecast=data('TurnCoach-MD-State-Forecast'),
           report=data('training'))
assert out['forecast']['width'] == 70
assert out['policy']['training']['samples'] == out['report']['trainRows']
assert out['forecast']['samples'] == out['report']['observations']
target = root / 'web/state-models.js'
target.write_text('window.STATE_MODELS='+json.dumps(out, ensure_ascii=False, separators=(',', ':'))+';\n')

