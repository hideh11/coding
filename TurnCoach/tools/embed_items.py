"""Build the policy and switch-forecast bundle from the local retraining report."""
import json
from pathlib import Path
root = Path(__file__).resolve().parents[1]
path = root / 'renew/results'

def data(name):
    return json.loads((path / (name+'.json')).read_text())

out = dict(policy=data('TurnCoach-MD-Items-MC48'), forecast=data('TurnCoach-MD-Items-Forecast'),
           report=data('training'))
if (path/'comparison.json').exists():
    out['comparison']=data('comparison')
assert out['forecast']['width'] == 70
assert out['policy']['training']['samples'] == out['report']['trainRows']
assert out['forecast']['samples'] == out['report']['observations']
target = root / 'web/state-models.js'
target.write_text('window.STATE_MODELS='+json.dumps(out, ensure_ascii=False, separators=(',', ':'))+';\n')


# Use just the old comparison policy, not its historical recommendations.
legacy = (root/'web/selfplay-data.js').read_text().split('=',1)[1].strip().rstrip(';')
base=json.loads(legacy)
base['teams']=[]
(root/'web/base-policy.js').write_text('window.SP_DATA='+json.dumps(base,ensure_ascii=False,separators=(',',':'))+';\n')
