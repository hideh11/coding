// Synthetic EIA-shaped tables only. No external requests or broker credentials.
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const app=readFileSync(process.argv[2],"utf8");
const start=app.indexOf("function inventory145(");
const stop=app.indexOf("// inventory145 end",start);
assert.ok(start>=0&&stop>start);
const read=Function(app.slice(start,stop)+";return inventory145")();
const td=(style,value)=>"<td class='"+style+"'>"+value+"</td>";
const release=date=>td("F2","Release Date: "+date)+td("F2","Next Release Date: 1/16/2031");
const series=(code,level)=>"<tr class='DataRow'><td><table><tr>"+
 td("DataStub1","Commercial Crude Oil (Excl. Lease Stock)")+"</tr></table></td>"+
 ["450,000","460,000","470,000","480,000","490,000"].map(x=>td("DataB",x)).join("")+
 td("Current2",level)+td("DataHist","<a href='?n=PET&amp;s="+code+"&amp;f=W'>History</a>")+"</tr>";
const dates=["11/29/30","12/06/30","12/13/30","12/20/30","12/27/30","01/03/31"];
const oil=td("TitleUnit","(Thousand Barrels)")+
 dates.map(x=>"<th class='Series5'>"+x+"</th>").join("")+
 series("WCRSTUS1","991,540")+series("WCESTUS1","491,540")+release("01/08/2031");
const gasRow=(month,weeks)=>"<tr>"+td("B6","&nbsp;"+month)+Array.from({length:5},(_,i)=>
 td("B5",(weeks[i]?.[0]??"")+"&nbsp;")+td("B3",(weeks[i]?.[1]??"")+"&#160;")).join("")+"</tr>";
const gas="<title>Lower 48 States Natural Gas Working Underground Storage (Billion Cubic Feet)</title>"+
 "<a href='../hist_xls/NW2_EPG0_SWO_R48_BCFw.xls'>XLS</a>"+
 gasRow("2030-Dec",[["12/06","4,500"],["12/13","4,400"],["12/20","4,300"],["12/27","4,200"]])+
 gasRow("2031-Jan",[["01/03","4,000"]])+release("01/09/2031");
const wantOil={date:"2031-01-03",level:491540,change:1540};
const wantGas={date:"2031-01-03",level:4000,change:-200};
assert.deepEqual(read("oil",oil),wantOil);
assert.deepEqual(read("gas",gas),wantGas);
assert.deepEqual(read("gas",gas.replace("4,000","4200")),{...wantGas,level:4200,change:0});
assert.deepEqual(read("oil",oil.replace("491,540","489500")),{...wantOil,level:489500,change:-500});
assert.deepEqual(read("oil",oil+"<script>"+oil+"</script><!--"+oil+"-->"),wantOil);
assert.deepEqual(read("gas",gas.replace("01/09/2031","01/08/2031")),wantGas);
for(const [before,after] of [
 ["WCESTUS1","WCRSTUS1"],["Thousand Barrels","Million Barrels"],["491,540","-"],
 ["491,540","49,1540"],["491,540",""],["491,540","1e3"],["12/27/30","12/20/30"],
 ["01/03/31","01/02/31"],["01/08/2031","01/01/2031"],["01/08/2031","01/16/2031"],
 ["01/08/2031","02/31/2031"],["Current2'>491,540","DataB'>491,540"]
])assert.equal(read("oil",oil.replace(before,after)),null,before+" → "+after);
for(const [before,after] of [
 ["R48_BCFw","R99_BCFw"],["Billion Cubic Feet","Million Cubic Feet"],
 ["2031-Jan","2031-Feb"],["2031-Jan","2030-Jan"],["4,000","W"],["4,000",""],
 ["4,200","NA"],["4,000","4.000"],["01/03","01/04"],["12/27","12/20"],
 ["01/09/2031","01/01/2031"],["01/09/2031","01/23/2031"]
])assert.equal(read("gas",gas.replace(before,after)),null,before+" → "+after);
for(const bad of [null,{},"",42,"502 Bad Gateway","<img src='https://invalid.example/data'>","x".repeat(524289)]){
  assert.equal(read("oil",bad),null);assert.equal(read("gas",bad),null)
}
assert.equal(read("oil",gas),null);assert.equal(read("gas",oil),null);
assert.equal(read("oil",oil+oil),null);assert.equal(read("gas",gas+gas),null);
assert.equal(read("other",gas),null);
console.log("PASS EIA weekly inventory levels, signed changes, year boundary, units, series, suppressed, malformed and missing data");
