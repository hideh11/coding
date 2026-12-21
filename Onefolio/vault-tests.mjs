import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const source=readFileSync(process.argv[2]||'/tmp/final.js','utf8');
const between=(a,b)=>{const x=source.indexOf(a),y=source.indexOf(b,x);assert(x>=0&&y>x,a);return source.slice(x,y)};
const cryptoHelpers=between('function zp(e)','async function Vp(e)');
const restore=between('(0,A.useEffect)(()=>{\n  if(!r||!Qs.current||!t.vault||c.length)','let At=async(d,x={},b=W)=>');
const migration=between('Qh=async()=>{\n  const epoch','Wh=()=>{Bu()');
const save=between('zv=async()=>{let d=ee.current;',',\nQh=async()=>{');
const remove=between('Hv=async()=>{let d=ee.current;', ';(0,A.useEffect)(()=>{li.current++');
const store=new Map();
let online=true,failWrite=false,accepted=true;
const indexedDB={open(){if(!online)throw Error('offline');const request={result:{close(){},transaction(){
 const tx={objectStore:()=>({get(slot){const op={result:structuredClone(store.get(slot))};setTimeout(()=>{op.onsuccess();tx.oncomplete()},0);return op},add(key,slot){assert(!store.has(slot));store.set(slot,structuredClone(key))}})};return tx
}}};queueMicrotask(()=>request.onsuccess());return request}};
let disk={accounts:[]};
const put=async x=>{if(failWrite)throw Error('disk');disk=structuredClone(x)};
const boot=(pass='',entry={})=>new Function('indexedDB','t','Qc','Ih','Z','window',cryptoHelpers+
  `let c=[],title='',shown=false,error='';
  const i=x=>c=x,p=x=>title=x,Bl=x=>shown=x,Ue=x=>error=x,Qs={current:true},ee={current:0},Pl={current:0},wn=false,r=true,A={useEffect:fn=>fn()},l=x=>t=x;
  const noop=()=>{},_n=noop,be=noop,Md=noop,Bu=noop,ci=noop,Ea={current:new Map()},Tn={current:new Map()},Ln=x=>x,sh=()=>'',Tr=noop,Td=noop,L=noop,S=noop,y=noop,St=noop,k=noop,M=noop,ja=noop,In=noop,Ar=noop,xa=noop,Od=noop,onefolioClearTokens=noop,onefolioForgetAccount=noop;
  let `+migration+save+','+remove+`;
  `+restore+`
  return {Hp,eL,onefolioRead,onefolioKey,onefolioSeal,Qh,zv,Hv,onefolioReset,inspect:()=>({c,title,shown,error})}
  `)(indexedDB,structuredClone(disk),put,pass,entry,{confirm:()=>accepted});
const wait=()=>new Promise(resolve=>setTimeout(resolve,35));
const entry={id:'',name:'sample',broker:'kis',environment:'real',appKey:'fakekey1',appSecret:'fakesecret1',productCode:'01',accountNumber:'12345678'};
let app=boot('',entry);await app.zv();assert.equal(app.inspect().error,'');assert.equal(disk.accounts.length,1);assert(!JSON.stringify(disk).includes('fakesecret1'));assert(!(await app.onefolioKey()).extractable);await assert.rejects(crypto.subtle.exportKey('raw',await app.onefolioKey()));
const id=disk.accounts[0].id;const row={...entry,id};app=boot('',{...row,appKey:'',appSecret:'',name:'edited'});await wait();assert.deepEqual(app.inspect().c,[row]);assert.equal(app.inspect().shown,false);await app.zv();assert.equal(app.inspect().error,'');app=boot();await wait();assert.equal(app.inspect().c[0].name,'edited');assert.equal(app.inspect().c[0].appSecret,'fakesecret1');console.log('PASS encrypted save, unextractable key, automatic restore, masked edit');
const old=await app.Hp([row],'legacy-password');disk.vault=old;app=boot('wrong');assert(app.inspect().shown);await app.Qh();assert(app.inspect().error);assert.deepEqual(disk.vault,old);
failWrite=true;app=boot('legacy-password');await app.Qh();assert.deepEqual(disk.vault,old);assert.deepEqual(app.inspect().c,[]);
failWrite=false;app=boot('legacy-password');await app.Qh();assert.equal(app.inspect().error,'');assert.deepEqual(app.inspect().c,[row]);app=boot();await wait();assert.deepEqual(app.inspect().c,[row]);assert(!app.inspect().shown);assert(!JSON.stringify(disk).includes('legacy-password'));console.log('PASS incorrect password, failed migration rollback, correct migration and restart');
const before=structuredClone(disk);online=false;app=boot();await wait();assert(app.inspect().shown);assert.equal(app.inspect().c.length,0);assert.deepEqual(before,disk);online=true;await app.Qh();assert.deepEqual(app.inspect().c,[row]);disk.vault.data='AAAA'+disk.vault.data.slice(4);app=boot();await wait();assert(app.inspect().shown);assert.equal(app.inspect().c.length,0);disk=before;console.log('PASS unavailable storage retry and corrupt ciphertext rejection');
const row2={...entry,accountNumber:'98765432',productCode:'08',appKey:'fakekey2',appSecret:'fakesecret2'};app=boot('',row2);await wait();await app.zv();assert.equal(app.inspect().error,'');assert.equal(disk.accounts.length,2);const id2=disk.accounts[1].id;app=boot('',row);await wait();accepted=false;await app.Hv();assert.equal(disk.accounts.length,2);accepted=true;await app.Hv();assert.equal(disk.accounts.length,1);app=boot('',{...row2,id:id2});await wait();assert.deepEqual(app.inspect().c,[{...row2,id:id2}]);await app.Hv();assert(!disk.vault);assert.equal(disk.accounts.length,0);console.log('PASS two-account restore, delete cancellation, single account and final deletion');
