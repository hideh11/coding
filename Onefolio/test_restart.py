"""Offline Chromium integration test. No live broker requests or real credentials."""
import os,tempfile,zipfile,sys
from playwright.sync_api import sync_playwright
def js(path):
    return zipfile.ZipFile(path).read("assets/www/app.js").decode()
original=js(sys.argv[1]).replace('yv();var Sv=', 'window.makeVault=Hp;yv();var Sv=')
updated=js(sys.argv[2])
mock="""window.OnefolioAndroid={request(id,payload){
const x=JSON.parse(payload);let data={};
if(x.action==='storageSet')localStorage.setItem('native',x.value);
if(x.action==='storageGet')data.value=localStorage.getItem('native');
if(x.action==='http'){
 const path=new URL(x.url).pathname;window.requests.push(path);
 const body=path.includes('tokenP')?{access_token:"mock-bearer-"+window.requests.length,expires_in:86400}:{rt_cd:"0",output1:[],output2:[{tot_evlu_amt:'10000'}],output:{tot_evlu_amt:'10000'}};
 data={status:200,headers:{},bodyBase64:btoa(JSON.stringify(body))};
}
setTimeout(()=>window.__onefolioNativeResult(id,{ok:true,data}),5);
}};window.requests=[];"""
seed="""async()=>{
const accts=["01","08"].map((productCode,i)=>({id:crypto.randomUUID(),name:"Test "+i,environment:"real",broker:"kis",accountNumber:"0000000"+i,productCode,appKey:"example-key-"+i,appSecret:"example-secret-"+i}));
const vault=await window.makeVault(accts,"sample-password");
localStorage.setItem("native",JSON.stringify({vault,accounts:accts.map(({id,name,environment,broker})=>({id,name,environment,broker,maskedAccount:"000***00"})),alerts:[],snapshots:[],watchlist:[]}));
}"""
with tempfile.TemporaryDirectory() as d,sync_playwright() as pw:
    for step,code in enumerate([original,updated,updated]):
        ctx=pw.chromium.launch_persistent_context(d,executable_path=os.environ.get("CHROMIUM_PATH") or None,args=['--no-sandbox'])
        page=ctx.pages[0]
        errors=[]
        page.on("pageerror",lambda e: errors.append(str(e)))
        page.route('**/*',lambda r:r.fulfill(content_type="text/html",body='<div id="root"></div>'))
        page.goto("https://onefolio.local/")
        page.evaluate(mock)
        page.add_script_tag(content=code)
        page.wait_for_timeout(1000)
        if step==0:page.evaluate(seed)
        else:
            if step==1:
                field=page.locator('input[type=password]')
                field.fill("wrong-password",timeout=2500)
                field.press("Enter")
                page.wait_for_timeout(750)
                assert not page.evaluate("requests.some(p=>p.includes('/trading/'))")
                field.fill("sample-password")
                field.press("Enter")
            page.wait_for_timeout(3500)
            requests=page.evaluate("requests")
            print(step,requests,errors)
            assert page.locator('input[type=password]').count()==0
            assert any(p.endswith('/inquire-balance') for p in requests) and any(p.endswith('/inquire-deposit') for p in requests)
            assert sum('tokenP' in p for p in requests)==(2 if step==1 else 0)
            assert not any('order' in p for p in requests)
            assert not any(x in page.evaluate('JSON.stringify(localStorage)') for x in ['sample-password','example-secret','example-key','mock-bearer'])
        assert not errors,errors
        ctx.close()
print('PASS')
