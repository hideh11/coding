"""Delete explicitly selected asset history for the active real-account group."""

HISTORY = r'''
// Compare entire ID lists, independently of account order or the chart's date filter.
function historyGroup141(accounts){
 const ids=accounts.map(a=>a.id).sort();
 return ids.length&&ids.every(x=>typeof x==="string"&&x)&&new Set(ids).size===ids.length?JSON.stringify(ids):null
}
function historyReal141(accounts){
 return historyGroup141(accounts.filter(a=>a.environment==="real"))
}
function historyCutoff141(date){
 if(!/^\d{4}-\d\d-\d\d$/.test(date)||date.startsWith("0000"))return NaN;
 const at=Date.parse(date+"T00:00:00Z");
 return Number.isFinite(at)&&new Date(at).toISOString().slice(0,10)===date?at-9*3600000:NaN
}
function historyBefore141(row,group,cutoff,all=false){
 if(!group||!Number.isFinite(cutoff)||row.source!=="live"||(!all&&historyGroup141(row.accounts)!==group))return false;
 // Only delete unambiguous timestamps, even if an older file contains malformed data.
 const stamp=row.timestamp;
 return /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)$/.test(stamp)
   &&Number.isFinite(historyCutoff141(stamp.slice(0,10)))&&Date.parse(stamp)<cutoff
}
function historyDelete141(state,group,date,all=false){
 const cutoff=historyCutoff141(date);
 if(!group||!Number.isFinite(cutoff)||historyReal141(state.accounts)!==group)return state;
 const snapshots=state.snapshots.filter(row=>!historyBefore141(row,group,cutoff,all));
 return snapshots.length===state.snapshots.length?state:{...state,snapshots}
}
function History141({state,update,unlocked,ready}){
 const [include,choose]=A.useState(false),[date,pick]=A.useState(""),[pending,review]=A.useState(false);
 const accounts=state.accounts.filter(a=>a.environment==="real"),group=historyGroup141(accounts);
 const cutoff=historyCutoff141(date),valid=Number.isFinite(cutoff);
 const enabled=ready&&!!group&&historyReal141(unlocked)===group;
 const other=A.useMemo(()=>state.snapshots.some(row=>row.source==="live"&&historyGroup141(row.accounts)!==group),[state.snapshots,group]);
 const all=other&&include;
 const eligible=A.useMemo(()=>valid&&state.snapshots.some(row=>historyBefore141(row,group,cutoff,all)),[state.snapshots,group,cutoff,all]);
 if(!group)return null;
 const run=()=>{
   if(!pending||!enabled||!eligible)return;
   review(false);choose(false);
   update(current=>historyDelete141(current,group,date,all))
 };
 return o.jsxs("details",{className:"history141",onToggle:event=>{if(!event.currentTarget.open){review(false);choose(false)}},children:[
   o.jsx("summary",{children:"이전 기록 삭제"}),
   o.jsxs("div",{className:"historyBody141",children:[
     o.jsx("strong",{children:accounts.map(a=>a.name).join(" · ")}),
     o.jsx("p",{children:all?"이 기기에 저장된 모든 실전 계좌 조합이 삭제 대상입니다.":"현재 연결된 실전 계좌 조합의 자산 기록만 삭제합니다. 차트에 표시되지 않은 기간도 포함합니다."}),
     other&&o.jsxs("label",{className:"scope141",children:[
       o.jsx("input",{type:"checkbox",disabled:!enabled,checked:all,onChange:event=>{choose(event.target.checked);review(false)}}),
       "이전 계좌 조합의 기록도 포함"]}),
     o.jsxs("label",{children:["기준일 (한국시간)",o.jsx("input",{type:"date",value:date,disabled:!enabled,
       "aria-label":"삭제 기준일",onChange:event=>{pick(event.target.value);review(false)}})]}),
     o.jsx("p",{role:"status",children:!enabled?"계좌 연결 후 이용할 수 있습니다.":!valid?"기준일 당일과 이후 기록은 유지됩니다.":
       !eligible?"기준일 이전 기록이 없습니다.":date+" 00:00 이전 기록을 삭제합니다."}),
     pending&&eligible&&enabled?o.jsxs("div",{className:"historyConfirm141",children:[
       o.jsx("p",{children:(all?"모든 실전 계좌 조합에 적용합니다. ":"")+(cutoff>Date.now()?"미래 날짜를 선택해 오늘까지의 기록이 모두 삭제됩니다. ":"")+"삭제한 기록은 복구할 수 없습니다. 삭제할까요?"}),
       o.jsxs("div",{children:[
         o.jsx("button",{type:"button",className:"button",onClick:()=>review(false),children:"취소"}),
         o.jsx("button",{type:"button",className:"button erase141",onClick:run,children:"삭제 확인"})
       ]})
     ]}):o.jsx("button",{type:"button",className:"button erase141",disabled:!enabled||!eligible,onClick:()=>review(true),children:"기준일 이전 기록 삭제"})
   ]})
 ]})
}
'''


def patch(s):
    marker = 'function ih(){'
    footer = 'onClick:Kv,children:'
    end = '})]})]})]}),gi]}),e==="orders"'
    if s.count(marker) != 1 or s.count(footer) != 1 or 'function History141(' in s:
        raise ValueError('Expected one unpatched asset screen')
    where = s.index(end, s.index(footer)) + len('})]})')
    widget = ',o.jsx(History141,{state:t,update:l,unlocked:c,ready:r&&Qs.current&&!wn},historyReal141(t.accounts)||"none")'
    s = s[:where] + widget + s[where:]
    return s.replace(marker, HISTORY + marker)
