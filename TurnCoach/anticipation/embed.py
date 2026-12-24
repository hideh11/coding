"""Validate and embed a selected forecast. Always keep the original policy separate."""
import json
from pathlib import Path
import subprocess
import sys

project = Path(__file__).resolve().parents[1]
file = Path(sys.argv[1]).resolve()
text = file.read_text(encoding="utf-8")
script = """
global.window=global;
require('./web/rl.js');
require('./web/forecast-file.js');
const f = require('fs').readFileSync(0, 'utf8');
ForecastFile.parse(f);
"""
subprocess.run(["node", "-e", script], cwd=project, input=text, text=True, check=True)
# Re-serialize parsed data to avoid interpolating user input as JavaScript source.
payload = json.dumps(json.loads(text), allow_nan=False, separators=(",", ":"))
(project / "web" / "forecast-data.js").write_text("window.TURN_FORECAST=" + payload + ";\n", encoding="utf-8")
