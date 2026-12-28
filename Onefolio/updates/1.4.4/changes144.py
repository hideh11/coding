"""Onefolio 1.4.4. Reconcile only independently sourced cash, per account."""
CASH = r'''
// Inspect the original KRW cash and total, never manufacture a balancing
// deposit. 1/200 is inclusive. Keep the existing one-won rounding allowance.
function cashMatches144(total,components){
 return Number.isFinite(total)&&Number.isFinite(components)&&
   Math.abs(components-total)<=Math.max(1,Math.abs(total)/200)
}
'''

def patch(s):
    def once(old,new):
        nonlocal s
        if s.count(old)!=1:raise ValueError((old[:100],s.count(old)))
        s=s.replace(old,new,1)

    once('function verifiedCash140(row){',CASH+'function verifiedCash140(row){')
    once('Math.abs(row.totalKRW-(stocks+derivatives+cash))<=1',
         'cashMatches144(row.totalKRW,stocks+derivatives+cash)')
    once('Math.abs(total-amount-cash)<=1','cashMatches144(total,amount+cash)')
    once('Math.abs(total-cash-stockValue)<=1','cashMatches144(total,stockValue+cash)')
    # Reject missing cash and validate each account before reducing. A
    # portfolio-level check cannot catch opposite discrepancies, and a fixed
    # one-won recheck would suppress valid cash across multiple accounts.
    once('Math.abs(a.totalKRW-(p.derivatives+p.stocks+p.cash))>1',
         '!cashMatches144(a.totalKRW,p.derivatives+p.stocks+p.cash)')
    once('  if(sums.every(Number.isFinite)&&Math.abs(sums[0]+sums[1]+sums[2]-record.totalKRW)>1)sums[2]=null;',
         '  // Each account passed the cash check. Keep its actual deposit unchanged.')
    # Keep the aggregate account totals check, currency, freshness and the
    # same-symbol/quantity guard on replacing a quote strictly unchanged.
    once('Math.abs(n+stocks-total)<=1','cashMatches144(total,n+stocks)')
    once('const useNet=net!==null&&agrees(net);',
         '''const useNet=net!==null&&agrees(net)&&(!agrees(today)||
       Math.abs(net+stocks-total)<Math.abs(today+stocks-total));''')
    # Stock candidates may all pass the wider limit. The nearest independent
    # amount wins, with existing precedence on ties. Use ledgerValue140 only
    # under its original independent matching and price checks.
    once(''' const ok=cash=>Number.isSafeInteger(cash)&&
    Math.abs(ledgerValue140(won,usd,domestic,stocks,total,cash)+cash-total)<=1;
 if(ok(raw.cashKRW))return raw;''',
         ''' const gap=cash=>{
   if(!Number.isSafeInteger(cash))return Infinity;
   const parts=ledgerValue140(won,usd,domestic,stocks,total,cash)+cash;
   return cashMatches144(total,parts)?Math.abs(parts-total):Infinity;
 };
 let best=gap(raw.cashKRW);
 if(best===0)return raw;''')
    once(' const hit=choices.find(x=>ok(x.value));',
         ''' let hit=null;
 for(const x of choices){
   const delta=gap(x.value);
   // A consolidated FX valuation may include assets other than cash.
   // Without a matching currency deposit, keep the original one-won check
   // for that fallback. It cannot override an unrelated USD figure.
   if(x.source==="foreignKRW"&&delta>1&&!cashMatches144(converted,foreignValue))continue;
   if(delta<best){best=delta;hit=x}
   if(best===0)break;
 }''')
    # Preserve a direct D+1 balance including an explicit zero. Only when
    # unavailable compare verified cash-flow and current-deposit alternatives.
    once('''    if(due>0&&Math.abs(gross-due-reported)<=1&&Math.abs(gross-due-reported)<Math.abs(gross-reported))return -due;
    return Math.abs(gross-reported)<=1?0:null;
  }
  const source=next!==null?"next":reconcile143(flows)!==null?"flows":reconcile143(today)!==null?"today":"unknown";
  const candidate=source==="next"?next:source==="flows"?flows:source==="today"?today:null;
  const adjustment=reconcile143(candidate);''',
         '''    const adjustment=due>0&&Math.abs(gross-due-reported)<Math.abs(gross-reported)?-due:0;
    const adjusted=gross+adjustment;
    return cashMatches144(reported,adjusted)?{adjustment,gap:Math.abs(adjusted-reported)}:null;
  }
  const flowsCheck=reconcile143(flows),todayCheck=reconcile143(today);
  const source=next!==null?"next":flowsCheck&&(!todayCheck||flowsCheck.gap<=todayCheck.gap)?"flows":todayCheck?"today":"unknown";
  const candidate=source==="next"?next:source==="flows"?flows:source==="today"?today:null;
  const adjustment=reconcile143(candidate)?.adjustment??null;''')
    return s
