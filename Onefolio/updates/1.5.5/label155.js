// Same-name accounts are numbered in display order within their environment.
function label155(group,account){
 const label=a=>String(a.name??"").trim()||(a.broker==="kis"?"한국투자증권":"토스증권");
 const name=label(account);
 const same=group.filter(a=>a.environment===account.environment&&label(a)===name);
 const index=same.findIndex(a=>a.id===account.id);
 return same.length>1&&index>=0?name+" "+(index+1):name;
}
