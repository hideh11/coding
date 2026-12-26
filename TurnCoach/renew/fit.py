"""Refit the opponent switch, target, pivot and status models using train episodes only."""
import os,sys,json
from pathlib import Path
import numpy as np

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from anticipation.fit import classifier,target_model

OUT=ROOT/'renew'/'results'
work=Path(os.environ['RUN_DIR'])
rows=[json.loads(s) for s in (work/'observations.jsonl').read_text().splitlines()]
x=np.array([r[0] for r in rows])
y=np.array([r[1] for r in rows])
assert x.shape[1]==70 and np.isfinite(x).all()
assert len(x)==json.loads((OUT/'training.json').read_text())['observations']
can=x[:,14]<2
assert not np.any((y==1)&~can)
old=json.loads((ROOT/'retrain/results/TurnCoach-MD-State-Forecast.json').read_text())
params=dict(format='turncoach.forecast',version=1,regulation='M-D',width=70,samples=len(x),
            counts=np.bincount(y,minlength=4).tolist(),prior=float((y==1).mean()),
            conditional_prior=float((y[can]==1).mean()),partial={},theta=old['theta'],profile='item_replacement')
reduced=x.copy()
reduced[:,1:5]=0
parity={'x':x[::149].tolist()}
for name,c,subset,n in [('switch',1,can,92),('pivot',2,y!=1,46),('status',3,(y!=1)&(y!=2),42)]:
    params[name],model=classifier(x[subset],(y[subset]==c).astype(int),n)
    parity[name]=model.predict_proba(x[::149])[:,1].tolist()
    subset=subset&(x[:,15]<2)
    params['partial'][name],small=classifier(reduced[subset],(y[subset]==c).astype(int),max(n//2,30))
    parity['partial_'+name]=small.predict_proba(reduced[::149])[:,1].tolist()
params['target']=target_model([dict(z=r[2],idx=r[3]) for r in rows if r[1]==1 and len(r[2])>1])
assert max(map(abs,params['target']))<=16
file=OUT/'TurnCoach-MD-Items-Forecast.json'
file.write_text(json.dumps(params,separators=(',',':'),allow_nan=False)+'\n')
assert file.stat().st_size<=262144
(work/'parity.json').write_text(json.dumps(parity))
summary=dict(ownFainted=x[:,49]<3,enemyFainted=x[:,14]>0,boosted=np.any(x[:,[22,23,24,27,28,29,45,46,47,48]]!=0,axis=1),
             status=(x[:,25]+x[:,30])>0,ownItemSpent=x[:,51]>0,foeItemSpent=x[:,52]>0,
             sun=x[:,42],rain=x[:,41],snow=x[:,57],sand=x[:,58],grassy=x[:,59],electric=x[:,60],psychic=x[:,61],
             misty=x[:,62],trickRoom=x[:,19],tailwind=x[:,43]+x[:,67],screen=x[:,63:67].sum(axis=1),
             rocks=x[:,20]+x[:,68],spikes=x[:,21]+x[:,69])
conditions={k:int(np.count_nonzero(v)) for k,v in summary.items()}
(OUT/'conditions.json').write_text(json.dumps(conditions,indent=2)+'\n')
print(params['samples'],params['counts'],conditions)

