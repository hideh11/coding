// Packaged calendar tests. Treasury responses below are synthetic fixtures.
// No API calls, credentials or market prices are used.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const source=readFileSync(process.argv[2],"utf8");
globalThis.window=globalThis;
globalThis.location=new URL("https://onefolio.local/");
globalThis.addEventListener=globalThis.removeEventListener=()=>{};
globalThis.fetch=()=>assert.fail("Unexpected network request");
assert.ok(source.includes("yv();var Sv="));
new Function(source.split("yv();var Sv=")[0]+
  "yv();globalThis.api={marketEvents145,parseTreasury145,kst138};})();")();
const {marketEvents145:events,parseTreasury145:parse,kst138:kst}=globalThis.api;
const all=events();
const auctions=list=>list.filter(row=>row[0]==="treasury");
const key=row=>[row[1],row[7].type,Number(row[7].term)].join("/");
const find=(list,date,type,term)=>{
 const id=[date,type,term].join("/");
 const hits=auctions(list).filter(row=>key(row)===id);
 assert.equal(hits.length,1,id+" must be present once");
 return hits[0];
};
assert.ok(all.some(row=>row[0]==="energy"));
assert.ok(all.filter(row=>!["treasury","energy"].includes(row[0])).length>=106);
const schedule=auctions(all).filter(row=>row[1]>="2026-12-24"&&row[1]<="2027-05-04");
assert.equal(schedule.length,156);
assert.equal(new Set(schedule.map(key)).size,156);
const counts={};
for(const row of schedule){
 const [,day,clock,title,url,begin,end,meta]=row;
 assert.match(day,/^\d{4}-\d\d-\d\d$/);
 const date=new Date(day+"T12:00:00Z");
 assert.equal(date.toISOString().slice(0,10),day);
 assert.ok(date.getUTCDay()>0&&date.getUTCDay()<6,"Weekend "+day);
 assert.ok(Number.isInteger(+meta.term)&&+meta.term>0);
 counts[meta.type]=(counts[meta.type]??0)+1;
 assert.ok(title.length>0);assert.equal(new URL(url).protocol,"https:");
 assert.ok(Number.isFinite(begin)&&Number.isFinite(end)&&begin<=end);
 if(clock)assert.match(clock,/^\d\d:\d\d$/);
}
assert.deepEqual(counts,{Bill:117,Note:23,Bond:8,TIPS:4,FRN:4});
assert.deepEqual(["2026-12","2027-01","2027-02","2027-03","2027-04","2027-05"].map(month=>
 schedule.filter(row=>row[1].startsWith(month)).length),[11,34,34,38,36,3]);
const bill=find(all,"2026-12-29","Bill",6),note=find(all,"2026-12-29","Note",7);
assert.equal(bill[2],"11:30");assert.equal(kst(bill[5]),"2026-12-30T01:30");
assert.match(note[3],/^미국 7년물 국채 경매/);
assert.equal(note[2],"13:00");assert.equal(kst(note[5]),"2026-12-30T03:00");
assert.ok(!find(all,"2027-01-12","Note",10)[2],"Do not assign invented times to a tentative auction");
find(all,"2027-05-04","Bill",6);
const fixture=(date,type,term,time,extra={})=>{
 const shift=days=>new Date(Date.parse(date+"T00:00:00Z")+days*86400000).toISOString().slice(0,19);
 return {securityType:type,securityTerm:term,originalSecurityTerm:term,securityDescription:term+" "+type,
   competitiveAuctionCloseDate:shift(0),competitiveAuctionCloseTime:time,
   noncompetitiveAuctionCloseTime:"10:00 AM",announcementDate:shift(-4),issueDate:shift(3),
   offeringAmount:"25000000000",cusip:"91282ZZZ1",reopening:"No",floatingRate:"No",inflationProtected:"No",
   treasuryOfferingAnnouncementPressReleaseFileName:"A_"+shift(-4).slice(0,10).replaceAll("-","")+"_1.pdf",
   treasuryAuctionResultsPressReleaseFileName:"",highRate:"",highYield:"",highDiscountMargin:"",bidToCoverRatio:"",
   ...extra};
};
const jan=fixture("2027-01-12","Note","9-Year 11-Month","01:00 PM",{originalSecurityTerm:"10-Year",reopening:"Yes"});
const before=fixture("2027-03-10","Note","9-Year 11-Month","01:00 PM",{originalSecurityTerm:"10-Year",cusip:"91282ZZZ2",reopening:"Yes"});
const after=fixture("2027-03-16","Bond","19-Year 11-Month","01:00 PM",{originalSecurityTerm:"20-Year",cusip:"91282ZZZ3",reopening:"Yes"});
const reopening=fixture("2027-01-11","Bill","13-Week","11:30 AM",{originalSecurityTerm:"26-Week",reopening:"Yes",cusip:"91279ZZZ4"});
const inputs=[jan,jan,before,after,reopening];
const live=events(parse(inputs,false),[]);
assert.equal(auctions(live).length,auctions(all).length);
assert.equal(kst(find(live,"2027-01-12","Note",10)[5]),"2027-01-13T03:00");
assert.equal(kst(find(live,"2027-03-10","Note",10)[5]),"2027-03-11T03:00");
assert.equal(kst(find(live,"2027-03-16","Bond",20)[5]),"2027-03-17T02:00");
assert.equal(kst(find(live,"2027-01-11","Bill",13)[5]),"2027-01-12T01:30");
assert.ok(!find(live,"2027-01-11","Bill",26)[2],"13-week reopening must not overwrite 26 weeks");
const tips=fixture("2027-03-18","Note","9-Year 8-Month","01:00 PM",{originalSecurityTerm:"10-Year",cusip:"91282ZZZ5",reopening:"Yes",inflationProtected:"Yes",securityDescription:"9-Year 8-Month TIPS"});
const frn=fixture("2027-01-27","Note","2-Year","11:30 AM",{cusip:"91282ZZZ6",floatingRate:"Yes",securityDescription:"2-Year FRN"});
const batch=[
 [jan,"Note",10,"highYield","4.123","2.14"],
 [after,"Bond",20,"highYield","4.876","2.31"],
 [reopening,"Bill",13,"highRate","3.735","2.81"],
 [tips,"TIPS",10,"highYield","1.275","2.61"],
 [frn,"FRN",2,"highDiscountMargin","0.045","2.33"]
];
const results=batch.map(([row,,,field,rate,cover])=>({...row,[field]:rate,bidToCoverRatio:cover,
  investmentRate:"6.123",interestRate:"3.250",treasuryAuctionResultsPressReleaseFileName:
  "R_"+row.competitiveAuctionCloseDate.slice(0,10).replaceAll("-","")+"_1.pdf"}));
const published=events(parse(inputs,false),parse([...results,results[0]],true));
assert.equal(auctions(published).length,auctions(all).length);
for(const [row,type,term,,rate,cover] of batch){
 const rec=find(published,row.competitiveAuctionCloseDate.slice(0,10),type,term);
 assert.equal(Number(rec[7].rate),Number(rate),type+" winning rate");
 assert.equal(Number(rec[7].cover),Number(cover),type+" bid-to-cover");
}
assert.ok(!find(events(),"2027-01-12","Note",10)[2],"Live merge must not mutate the bundled schedule");
console.log("PASS US Treasury schedule, type/term coverage, ET date and time, DST, bill reopenings, result priority and deduplication");
