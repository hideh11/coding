/* Optional DOM interaction tests: npm install --no-save jsdom@26.1.0
 * These do not replace Android device or visual browser testing. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {JSDOM}=require('jsdom');
(async()=>{
 const root=path.resolve(__dirname,'../web');
 const dom=new JSDOM(fs.readFileSync(path.join(root,'index.html'),'utf8'),{url:'https://appassets.androidplatform.net/',runScripts:'outside-only'});
 const w=dom.window,d=w.document; const errors=[];w.addEventListener('error',e=>errors.push(e.message));
 for(const f of ['engine.js','data.js','app.js','rates.js'])w.eval(fs.readFileSync(path.join(root,f),'utf8'));
 const $=id=>d.getElementById(id),set=(id,val,event='input')=>{$(id).value=val;$(id).dispatchEvent(new w.Event(event,{bubbles:true}));};
 const calc=()=>w.OptionUI.calculate();
 const tick=()=>new Promise(r=>setTimeout(r,0));
 assert.equal($('spot').value,'');assert.equal($('volatility').value,'');
 $('example').click();
 assert.equal($('result-content').hidden,false);assert.ok(Math.abs(Number($('price').textContent)-1.1342)<.00005);
 assert.equal($('expiry-spot').textContent,'106.701');assert.equal($('path-table').children.length,13);
 $('show-greeks').checked=true;$('show-greeks').dispatchEvent(new w.Event('change'));assert.equal($('path-chart').querySelectorAll('path').length,2);
 set('target-return','-101');assert.equal($('path-content').hidden,true);
 set('target-return','-100');assert.equal($('expiry-spot').textContent,'0~105');
 d.querySelector('input[value="put"]').checked=true;d.querySelector('input[value="put"]').dispatchEvent(new w.Event('change'));calc();assert.equal($('expiry-spot').textContent,'105 이상');
 set('spot','');assert.equal($('result-content').hidden,true);assert.equal($('path-content').hidden,true);
 $('clear-session').click();set('symbol','AAPL');set('strike','100');
 const sample={symbol:'AAPL',spot:100,spotAsOf:'2026-12-18T21:00:00Z',volatility:.25,ivAsOf:'2026-12-18',ivSource:'synthetic test',source:'synthetic test',messages:[]};
 w.OptionData.load=async()=>sample;await w.OptionUI.loadData();
 assert.equal($('spot').value,'100');assert.equal($('volatility').value,'25');assert.ok($('iv-source').textContent.includes('2026-12-18 · EOD'));
 set('spot','123');await w.OptionUI.loadData();assert.equal($('spot').value,'123');assert.equal($('volatility').value,'25');
 $('apply-spot').click();assert.equal($('spot').value,'100');
 set('volatility','42');await w.OptionUI.loadData();assert.equal($('volatility').value,'42');$('apply-iv').click();assert.equal($('volatility').value,'25');
 set('strike','101');assert.equal($('volatility').value,'');assert.equal($('result-content').hidden,true);
 let resolve;w.OptionData.load=()=>new Promise(r=>{resolve=r;});const p=w.OptionUI.loadData();set('symbol','MSFT');resolve(sample);await p;assert.equal($('observed-spot').textContent,'—');assert.equal($('volatility').value,'');
 assert.equal(w.OptionUI.utcFromLocal('2026-07-01T16:00','America/New_York'),Date.parse('2026-07-01T20:00:00Z'));
 assert.equal(w.OptionUI.utcFromLocal('2026-12-01T16:00','America/New_York'),Date.parse('2026-12-01T21:00:00Z'));
 assert.throws(()=>w.OptionUI.utcFromLocal('2026-03-08T02:30','America/New_York'));
 $('example').click();let saved;w.OptionNative={saveText:(name,text)=>{saved={name,text};}};$('export-csv').click();assert.equal(saved.name,'OptionPath-scenario.csv');assert.ok(saved.text.includes('required_spot'));
 await tick();assert.deepEqual(errors,[]);dom.window.close();
 console.log('OptionPath DOM: 30 state, data provenance, async race, expiry, timezone and CSV assertions passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
