"""Package the checked, frozen M-D policy and team records into offline app assets."""
from pathlib import Path
from collections import Counter
import sys
import json

import analyze
from diagnostics import check_leads

HERE = Path(__file__).resolve().parent
sys.path.insert(0,str(HERE.parent/'rl'))
import train


def build(work):
    data = analyze.read_pairs(work/'test.csv')['test']
    assert len(data) == 7680
    selection = json.loads((work/'selection.json').read_text(encoding='utf-8'))
    policy = train.read_policy(work/'TurnCoach-MD-SelfPlay-v1.json')
    assert policy == train.read_policy(work/(selection['selected']+'.json'))
    assert policy['training']['samples']==58359 and not policy['training']['demo']
    teams = json.loads((HERE/'teams.json').read_text(encoding='utf-8'))
    results = []
    for team in teams:
        if team['id'].startswith('H'):
            continue
        games = [pair.on for pair in data if pair.on.team==team['id']]
        assert len(games)==640
        count = Counter(g.outcome for g in games)
        wins = Counter(g.pick for g in games if g.outcome=='W')
        uses = Counter(g.pick for g in games)
        pick = min(uses, key=lambda p:(-wins[p],-uses[p],p))
        results.append({**team,'w':count['W'],'d':count['D'],'l':count['L'],'pick':pick,
                        'pickWins':wins[pick],'pickGames':uses[pick]})
    results.sort(key=lambda t:(-t['w'],t['id']))
    assert len(results)==12
    # For the winning rain roster we also ran a controlled lead comparison.
    leads = check_leads(work/'repeat.csv')
    assert results[0]['id']=='C06'
    board = {p:sum(c[p]['outcome']=='W' for c in leads.values()) for p in ('123','213','312')}
    best=max(board,key=board.get)
    results[0].update(pick=best,pickGames=len(leads),pickWins=board[best],fixed=True)
    blob = {'teams':results,'model':policy,'strength':selection['strength']}
    (HERE.parent/'web/selfplay-data.js').write_text(
        'window.SP_DATA = '+json.dumps(blob,ensure_ascii=True,allow_nan=False,separators=(',',':'))+';\n',
        encoding='utf-8')
    for t in results:
        print(t['id'],t['title'],t['w'],t['d'],t['l'],t['pick'],t['pickWins'],t['pickGames'])


if __name__=='__main__':
    build(Path(sys.argv[1]))
