// CME Gold Option (OG) monthly calendar, contract months Jan through Dec 2027.
// https://www.cmegroup.com/markets/metals/precious/gold/calendar/options
const goldLast117=["2026-12-28","2027-01-26","2027-02-23","2027-03-24","2027-04-27","2027-05-25","2027-06-24","2027-07-27","2027-08-26","2027-09-27","2027-10-26","2027-11-23"];
function goldMonth117(i){
 if(i.kind!=="option-us"||i.optionUnderlyingType==="stock"||i.underlying!=="GC")return "";
 const r=/^OGC([FGHJKMNQUVXZ])(\d{2})[CP]\d+(?:\.\d+)?$/.exec(String(i.symbol).replace(/\s/g,"").toUpperCase());
 return r?"20"+r[2]+"-"+String("FGHJKMNQUVXZ".indexOf(r[1])+1).padStart(2,"0"):""
}
function iso117(value){
 const x=short116(value);
 return /^\d\d-\d\d-\d\d$/.test(x)?"20"+x:""
}
function optionDates117(i,quote){
 const codeMonth=goldMonth117(i);
 const match=String(i.expiry??"").match(/^(20\d\d)-?(0[1-9]|1[0-2])(?:-?\d\d)?$/);
 const month=codeMonth||(match?match[1]+"-"+match[2]:"");
 const validQuote=!quote?.symbol||quote.symbol===i.symbol?quote:null;
 const calendar=codeMonth.startsWith("2027-")?goldLast117[Number(codeMonth.slice(-2))-1]:null;
 if(calendar)return {month,last:calendar,expiry:""};
 const previous=month?new Date(Date.UTC(+month.slice(0,4),+month.slice(-2)-2,1)).toISOString().slice(0,7):"";
 const valid=date=>date&&(codeMonth?date.slice(0,7)===previous:!month||date.slice(0,7)===month);
 const expiry=[validQuote?.expiry,i.expiry].map(iso117).find(valid)||"";
 const last=iso117(validQuote?.lastTrade);
 return {month,expiry,last:valid(last)?last:""}
}
function label117(i,quote){
 const {month,expiry,last}=optionDates117(i,quote);
 if(goldMonth117(i))return month.slice(2)+"월물"+(last?" · 최종거래 "+last.slice(2):expiry?" · 만기 "+expiry.slice(2):"");
 return expiry?expiry.slice(2):month?month.slice(2)+" (월)":"—"
}
