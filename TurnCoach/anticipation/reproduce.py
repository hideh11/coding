"""Reproduce the forecast from public simulated data or run the entire experiment from scratch."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
MODEL = "TurnCoach-MD-Forecast-v1.json"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("directory", type=Path)
    parser.add_argument("--simulate", action="store_true", help="Generate matches instead of using the dataset")
    parser.add_argument("--workers", type=int, default=4, choices=range(1, 25))
    parser.add_argument("--verify", action="store_true", help="Verify original byte hashes for this experiment")
    args = parser.parse_args()
    dest = args.directory.resolve()
    dest.mkdir(parents=True, exist_ok=True)
    env = dict(os.environ, OPENBLAS_NUM_THREADS="1", OMP_NUM_THREADS="1")

    def call(*cmd):
        subprocess.run(cmd, check=True, cwd=ROOT, env=env)

    def simulate(stage, n, *model):
        call("node", HERE / "play.cjs", stage, dest, str(n), str(args.workers), *model)

    def verify(files):
        if not args.verify:
            return
        checks = {name: digest for digest, name in (line.split() for line in
                  (HERE / "results" / "dataset.sha256").read_text().splitlines())}
        for name in files:
            if hashlib.sha256((dest / name).read_bytes()).hexdigest() != checks[name]:
                raise ValueError(f"Different bytes in {name}")
            print("SHA-256 OK", name)

    if args.simulate:
        simulate("train", 28)
    verify(["train.jsonl", "train.csv"])
    call(sys.executable, "-B", HERE / "fit.py", dest)
    if args.simulate:
        simulate("search", 4, dest / "fitted.json")
    verify(["search.csv"])
    call(sys.executable, "-B", HERE / "select_model.py", dest)
    verify([MODEL])
    meta = json.loads((dest / MODEL).read_text())
    if args.simulate:
        simulate("test", 32, dest / MODEL)
    verify(["test.csv", "predictions.csv", "partial.csv"])
    call(sys.executable, "-B", HERE / "analyze.py", dest,
         "--prior", str(meta["prior"]), "--eligible-prior", str(meta["conditional_prior"]))
    print(dest / MODEL)


if __name__ == "__main__":
    main()
