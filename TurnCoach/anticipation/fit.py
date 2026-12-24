"""Supervised opponent model, followed by a separate episodic policy search."""
import json
import sys
from pathlib import Path
import numpy as np
from scipy.optimize import minimize
from scipy.special import softmax
from sklearn.ensemble import HistGradientBoostingClassifier


def classifier(x, y, count):
    # All splits and leaves are exported directly for small, deterministic WebView inference.
    m = HistGradientBoostingClassifier(max_iter=count, max_leaf_nodes=11, learning_rate=.094,
            min_samples_leaf=70, l2_regularization=2, random_state=41, early_stopping=False)
    m.fit(x, y)
    def pack(tree, k=0):
        n=tree.nodes[k]
        if n["is_leaf"]:
            return round(float(n["value"]),9)
        return [int(n['feature_idx']),float(n['num_threshold']),pack(tree,n['left']),pack(tree,n['right'])]
    return dict(bias=float(m._baseline_prediction[0,0]),trees=[pack(t[0]) for t in m._predictors]), m


def target_model(rows):
    # Conditional logit within a single switch event, masking padding exactly.
    dim=len(rows[0]['z'][0])
    x=np.zeros((len(rows),5,dim))
    mask=np.zeros(x.shape[:2],bool)
    for i,row in enumerate(rows):
        k=len(row['z'])
        x[i,:k]=row['z']
        mask[i,:k]=True
    y=np.array([row['idx'] for row in rows])
    ii=np.arange(len(y))
    assert mask[ii,y].all()
    scale=np.maximum(x[mask].std(axis=0),.1)
    x/=scale
    def loss(w):
        pred=softmax(np.where(mask,x@w,-np.inf),axis=1)
        nll=-np.log(pred[ii,y]).sum()+3*np.dot(w,w)
        pred[ii,y]-=1
        grad=np.einsum("ij,ijk->k",pred,x)+6*w
        return nll,grad
    result=minimize(loss,np.zeros(dim),method='L-BFGS-B',jac=True,options={'maxiter':500,'ftol':1e-12})
    assert result.success,result.message
    return (result.x/scale).tolist()


# Coordinates: immediate attack/KO, switching out, setup, Sucker Punch, pivot, double switch.
# Search uses fixed opponent scripts, independent battle seeds and terminal rewards.
CASES = {
  'off': None,
  'read': [1,1,1,1,0,0],
  'soft': [.55,.55,.55,.55,0,0],
  'press': [1.35,1.3,1.3,1,15,0],
  'tempo': [1.0,1.45,1,1,22,17],
  'cover': [.8,1.3,1,1,8,0],
  'attack': [1.0,0,0,1,0,0],
  'hold': [.45,1.45,1,1,10,0],
}


def main(root):
    rows=[json.loads(s) for s in (root/'train.jsonl').read_text().splitlines()]
    assert len(set(tuple(r['id']) for r in rows))==len(rows)
    assert all(r['id'][0][0]==r['id'][1][0]=='C' and 120000<=r['id'][2]<121000 for r in rows)
    x=np.array([r['x'] for r in rows])
    y=np.array([r['y'] for r in rows])
    assert x.shape[1]==45 and np.isfinite(x).all()
    can=x[:,14]<2
    assert not np.any((y==1)&~can)
    params=dict(format='turncoach.forecast',version=1,regulation='M-D',width=x.shape[1],
           samples=len(x),counts=np.bincount(y,minlength=4).tolist(),prior=float((y==1).mean()),
           conditional_prior=float((y[can]==1).mean()),cases=CASES)
    print({k:v for k,v in params.items() if k!='cases'},flush=True)
    parity={'x':x[::293].tolist()}
    # Suppress all four columns derived from the rival bench in the no-preview model.
    reduced=x.copy()
    reduced[:,1:5]=0
    params['partial']={}
    for name,c,subset,n in [('switch',1,can,92),('pivot',2,y!=1,46),('status',3,(y!=1)&(y!=2),42)]:
        params[name],model=classifier(x[subset],(y[subset]==c).astype(int),n)
        parity[name]=model.predict_proba(x[::293])[:,1].tolist()
        subset=subset&(x[:,15]<2)
        params['partial'][name],small=classifier(reduced[subset],(y[subset]==c).astype(int),max(n//2,30))
        parity['partial_'+name]=small.predict_proba(reduced[::293])[:,1].tolist()
    params['target']=target_model([r for r in rows if r['y']==1 and len(r['z'])>1])
    (root/'fitted.json').write_text(json.dumps(params,ensure_ascii=False,separators=(',',':'))+'\n')
    (root/'parity.json').write_text(json.dumps(parity))


if __name__=='__main__':
    main(Path(sys.argv[1]))
