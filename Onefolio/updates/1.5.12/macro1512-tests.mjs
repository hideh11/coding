// Node 24, run with the APK's assets/www/app.js. No credentials or live data.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const source=readFileSync(process.argv[2],"utf8");
const marker=source.indexOf("yv();var Sv=");
assert.ok(marker>0);
const jobs=new Function(source.slice(0,marker)+"globalThis.getMacroJobs=macroJobs1512;})();return globalThis.getMacroJobs")();
const stamp=Date.parse("2026-12-30T15:30:00Z");
Date.now=()=>stamp;
const [market,forex]=jobs("2026-12-30");
assert.equal(market.url,"https://marketlight.ai/api/public/economic-calendar");
assert.equal(forex.url,"https://nfs.faireconomy.media/ff_calendar_thisweek.json");
const past={country:"US",etDate:"2026-12-23",etTime:"08:30",t:Date.parse("2026-12-23T13:30Z"),period:"2026-11"};
const upcoming={country:"US",etDate:"2027-01-08",etTime:"08:30",t:Date.parse("2027-01-08T13:30Z"),period:"2026-12"};
const feed=(recent,ahead=[])=>JSON.stringify({source:"Marketlight",license:"CC BY 4.0",recent,upcoming:ahead});
const rate={...past,type:"cpi",sourceUrl:"javascript:alert(1)",values:[
 {key:"headline_mom",unit:"%",actual:0,previous:-0.2},
 {key:"headline_yoy",unit:"%",actual:2.5,previous:null},
 {key:"core_mom",unit:"%",actual:null,previous:0},
 {key:"core_yoy",unit:"wrong",actual:42,previous:21}
]};
const result=market.parse(feed([rate,
 {...rate,country:"AU"},{...rate,etDate:"2026-12-32"},{...rate,t:1},{...rate,etTime:"16:05"},
 {...past,type:"gdp",period:"2026-Q3",stage:"third",values:[{key:"real_qoq_saar",unit:"%",actual:1.7,previous:1.4}]},
 {...past,type:"fomc",period:null,values:[{key:"target_range",unit:"range",actual:3.75,previous:4}]}
],[
 {...upcoming,type:"nfp",values:[{key:"payrolls_change",unit:"k",actual:600,previous:-90},{key:"unemployment",unit:"%",actual:null,previous:0}]}
]));
assert.deepEqual(result.map(r=>[r[7].code,r[7].actual,r[7].previous]),[
 ["CPI","0%","-0.2%"],["CPI_YOY","2.5%",null],["CORE_CPI",null,"0%"],["GDP","1.7%","1.4%"],
 ["FOMC","3.75%","4%"],["NFP",null,"-90,000명"],["UNEMPLOYMENT",null,"0%"]
]);
assert.ok(result.every(r=>r[7].forecast===null&&r[4]==="https://marketlight.ai/economic-calendar"));
assert.equal(result[3][7].stage,"확정치");
assert.equal(result[4][0],"fed");
assert.equal(result[5][5],upcoming.t);
const entry=(title,forecast,previous,extra={})=>({title,country:"USD",date:"2026-12-23T08:30:00-05:00",forecast,previous,...extra});
const predicted=forex.parse(JSON.stringify([
 entry("CPI m/m","0.1%","0.0%"),entry("CPI y/y","2.5%","2.6%"),entry("Core CPI m/m","","-0.1%"),
 entry("Non-Farm Employment Change","190K","-1.2K"),entry("JOLTS Job Openings","7.3M",""),
 entry("Federal Funds Rate","4.25%","4.50%"),entry("Crude Oil Inventories","-0.5M","0.0M"),
 entry("Natural Gas Storage","-72B","0B"),entry("FOMC Meeting Minutes","",""),
 entry("CPI m/m","1.1%","2.5%",{country:"CAD"}),entry("CPI m/m","1.1%","2.5%",{date:"2026-12-23T08:30:00-04:00"}),
 entry("CPI m/m","<b>5%</b>","xyz"),entry("Unknown","1.1%","2.5%")
]));
assert.deepEqual(predicted.map(r=>[r[7].code,r[7].forecast,r[7].previous]),[
 ["CPI","0.1%","0%"],["CPI_YOY","2.5%","2.6%"],["CORE_CPI",null,"-0.1%"],
 ["NFP","190,000명","-1,200명"],["JOLTS","7,300,000건",null],["FOMC","4.25%","4.5%"],
 ["OIL","-50만 배럴","0만 배럴"],["GAS","-72 Bcf","0 Bcf"],["MINUTES",null,null]
]);
assert.ok(predicted.every(r=>r[7].actual===null&&r[4]==="https://www.forexfactory.com/calendar"));
assert.equal(predicted[0][5],result[0][5]);
const june=jobs("2026-06-15")[1].parse(JSON.stringify([entry("CPI m/m","0.2%","0.3%",{date:"2026-06-15T08:30:00-04:00"})]));
assert.equal(june[0][5],Date.parse("2026-06-15T12:30Z"));
for(const text of ["<html></html>","{}", "null","[]",feed([])]){
 assert.throws(()=>market.parse(text));
 assert.throws(()=>forex.parse(text));
}
assert.throws(()=>jobs("2027-12-14")[0].parse(feed([rate])));
assert.throws(()=>jobs("2027-12-14")[1].parse(JSON.stringify([entry("CPI m/m","1.1%","2.5%")])));
console.log("PASS macro sources, matching time and date, summer time, units, previous zero, future releases, provider errors");
