"""Train a deterministic collection of candidate value functions on self-play only."""
import sys
import json
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "rl"))
import train
from export_policy import export_policy


def main(work):
    # No access to held-out results, nor team labels as a model input.
    rows = train.read_rows(work/"train1.jsonl") + train.read_rows(work/"train2.jsonl")
    train.validate_rows(rows)
    assert all(r["episode"].split(".")[1][0]=="C" and r["episode"].split(".")[2][0]=="C" for r in rows)
    assert all(r["done"] or r["reward"]==0 for r in rows)
    gamma = 0.95
    reward = np.array([r["reward"] for r in rows], dtype=np.float64)
    n = len(rows)
    returns = np.empty(n)
    for j in reversed(range(n)):
        returns[j] = reward[j] if rows[j]["done"] else gamma*returns[j+1]
    x = np.array([r["x"] for r in rows])
    after = np.array([v for r in rows for v in r["next"]])
    lengths = np.array([len(r["next"]) for r in rows])
    nonterminal = lengths>0
    starts = np.cumsum(lengths)-lengths
    print("Episodes",sum(~nonterminal),"decisions",n,"candidate vectors",len(after))
    for width, reg in [(0,0.003),(48,0.00055)]:
        args = {}
        if width:
            # Use the same reproducible hidden weights as the public PC learner.
            spec = train.fit(rows[:next(i+1 for i,r in enumerate(rows) if r["done"])],network='mlp-tanh',hidden=width,seed=20261224,epochs=1)["network"]
            w = np.asarray(spec["hiddenWeights"])
            h = np.asarray(spec["hiddenBias"])
            args = dict(hidden_weights=w.tolist(),hidden_bias=h.tolist())
            def phi(z):
                return np.column_stack([np.tanh(z @ w.T + h), np.ones(len(z))])
        else:
            def phi(z):
                return np.column_stack([z,np.ones(len(z))])
        design, future = phi(x), phi(after)
        mat = design.T@design/n + reg*np.eye(design.shape[1])
        projector = np.linalg.solve(mat,design.T/n)
        theta = np.zeros(mat.shape[0])
        for _ in range(24):
            y = reward.copy()
            y[nonterminal] += gamma*np.maximum.reduceat(future@theta,starts[nonterminal])
            theta = 0.3*theta + 0.7*(projector@y)
        for alg,params in [('FQI',theta),('MC',projector@returns)]:
            suffix=alg+str(width or 'L')
            name="턴코치 M-D 자가대전 · "+suffix
            algorithm = "Self-play "+("Ridge FQI" if alg=='FQI' else "Monte Carlo returns")
            if width:
                algorithm+=" · fixed tanh"
            p = export_policy(work/(suffix+'.json'),name=name,algorithm=algorithm,
                         samples=n,weights=params[:-1].round(12).tolist(),
                         bias=round(float(params[-1]),12),**args)
            check = np.asarray([train.q_value(p,r["x"]) for r in rows[::137]])
            assert np.max(np.abs(check-design[::137]@params)) < 1e-9
            print(suffix,"absolute max coefficient",round(float(max(abs(params))),5))


if __name__ == '__main__':
    main(Path(sys.argv[1]))
