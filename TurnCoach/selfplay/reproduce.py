"""Run the M-D experiment. Set PS_ROOT to the built simulator checkout."""
from pathlib import Path
import argparse
import json
import os
import subprocess
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
os.environ['OPENBLAS_NUM_THREADS'] = '1'
os.environ['MKL_NUM_THREADS'] = '1'
os.environ['OMP_NUM_THREADS'] = '1'


def run(*args):
    print('>', *args, flush=True)
    subprocess.run([str(a) for a in args], cwd=ROOT, check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path)
    parser.add_argument('--workers',type=int,default=4)
    parser.add_argument('--retrain',action='store_true',help='Use extracted training JSONL and validation CSV without running battles.')
    args=parser.parse_args()
    out=args.out.resolve()
    py=sys.executable
    if not args.retrain:
        if not os.environ.get('PS_ROOT'):
            parser.error('Set PS_ROOT to the built Showdown folder')
        os.environ['PS_ROOT']=str(Path(os.environ['PS_ROOT']).resolve())
        if out.exists() and any(out.iterdir()):
            parser.error('Choose a new output folder')
        run('node','selfplay/validate-teams.cjs')
        run('node','selfplay/run.cjs','train1',out,8,args.workers)
    run(py,'rl/audit.py',out/'train1.jsonl')
    run(py,'rl/train.py',out/'train1.jsonl',out/'first.json','--name','M-D 자가대전 1차',
        '--gamma',0.95,'--epochs',20,'--ridge',0.006,'--alpha',0.7)
    if not args.retrain:
        run('node','selfplay/run.cjs','train2',out,12,args.workers,out/'first.json',75)
    run(py,'rl/audit.py',out/'train2.jsonl')
    run(py,'selfplay/fit.py',out)
    if not args.retrain:
        run('node','selfplay/run.cjs','valid',out,4,args.workers)
    run(py,'selfplay/select_model.py',out)
    selection=json.loads((out/'selection.json').read_text(encoding='utf8'))
    print('Selected',selection['selected'],selection['strength'],flush=True)
    if args.retrain:
        return
    model=out/'TurnCoach-MD-SelfPlay-v1.json'
    run('node','selfplay/run.cjs','test',out,32,args.workers,model,selection['strength'])
    run(py,'selfplay/analyze.py',out/'test.csv',out/'statistics.md')
    run('node','selfplay/leads.cjs',out)
    run('node','selfplay/leads.cjs',out,'repeat')
    run('node','selfplay/parties.cjs',out/'test.csv',out/'parties.md',out/'top3.txt')
    run(py,'selfplay/diagnostics.py',out)
    run('node','selfplay/check-sim.cjs',model)


if __name__=='__main__':
    main()
