"""Onefolio device-bound auto-connect patch. Input is the original JS bundle."""
from pathlib import Path

DEVICE = r"""
const onefolioDeviceTag="onefolio.device.v1";
function onefolioIsDevice(v){return v?.salt===onefolioDeviceTag}
async function onefolioKey(create=false,slot="accounts"){
  const db=await new Promise((resolve,reject)=>{
    const req=indexedDB.open("onefolio.device.keys",1);
    req.onupgradeneeded=()=>req.result.createObjectStore("keys");
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
  try {
    const candidate=create?await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]):null;
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction("keys",create?"readwrite":"readonly");
      const keys=tx.objectStore("keys"), req=keys.get(slot);
      let key;
      tx.onabort=()=>reject(tx.error||new Error("키 저장 실패"));
      tx.oncomplete=()=>{
        if(key?.type==="secret"&&key.extractable===false&&key.algorithm?.name==="AES-GCM"&&key.algorithm.length===256)resolve(key);
        else reject(new Error("기기 보관 키를 찾지 못했습니다."));
      };
      req.onsuccess=()=>{
        key=req.result;
        if(!key&&candidate){key=candidate;keys.add(key,slot)}
      };
    });
  }finally{db.close()}
}
async function onefolioRead(v){
  if(!onefolioIsDevice(v))throw new Error("이전 버전 계좌입니다.");
  const key=await onefolioKey(false);
  const raw=await crypto.subtle.decrypt({name:"AES-GCM",iv:Fp(v.iv),additionalData:new TextEncoder().encode(onefolioDeviceTag)},key,Fp(v.data));
  const accounts=JSON.parse(new TextDecoder().decode(raw));
  if(!Array.isArray(accounts)||!accounts.length||accounts.some(a=>!a?.id||!a.appKey||!a.appSecret))throw new Error("계좌 정보를 읽지 못했습니다.");
  return accounts;
}
async function onefolioSeal(accounts){
  try {
    const key=await onefolioKey(true);
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const data=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:new TextEncoder().encode(onefolioDeviceTag)},key,new TextEncoder().encode(JSON.stringify(accounts)));
    const vault={salt:onefolioDeviceTag,iv:zp(iv),data:zp(new Uint8Array(data))};
    await onefolioRead(vault);
    return vault;
  }catch{throw new Error("기기에 연결 정보를 암호화해 저장하지 못했습니다. 기존 연결을 유지합니다. Android System WebView와 저장 공간을 확인해 주세요.")}
}
"""
MIGRATION=r"""
Qh=async()=>{
  const epoch=ee.current;
  if(wn||!Qs.current||!t.vault||c.length)return;
  _n(true);Ue("");
  try {
    let accounts;
    if(onefolioIsDevice(t.vault)){
      try{accounts=await onefolioRead(t.vault)}
      catch{throw new Error("기기에서 자동 연결 키를 읽지 못했습니다. 앱 재실행 후에도 반복되면 연결 정보만 초기화하고 계좌를 다시 등록해 주세요.")}
    }else{
      accounts=await eL(t.vault,Ih);
      const migrated={...t,vault:await onefolioSeal(accounts)};
      if(ee.current!==epoch)return;
      await Qc(migrated);
      l(migrated);
    }
    if(ee.current!==epoch)return;
    i(accounts);p(accounts[0].id);Md("");Bl(false);be("이 기기에 저장한 계좌로 자동 연결합니다.");
  }catch(err){Ue(err.message)}finally{_n(false)}
},onefolioReset=async()=>{
  if(wn||!Qs.current||!t.vault||c.length||!window.confirm("이 기기에서 모든 계좌의 연결 정보와 저장된 API 키를 삭제할까요? 복구하려면 다시 등록해야 합니다. 관심종목과 자산 기록은 유지됩니다."))return;
  _n(true);
  try{
    const fresh={...t,accounts:[],vault:void 0};
    await Qc(fresh);
    l(fresh);Bu();ee.current++;Ea.current.clear();Tn.current.clear();
    if(typeof onefolioClearTokens==="function")try{await onefolioClearTokens()}catch{}
    ci();Ue("");be("계좌 연결 정보를 초기화했습니다.");
  }catch{Ue("연결 정보를 초기화하지 못했습니다.")}finally{_n(false)}
},"""
RESTORE=r"""
(0,A.useEffect)(()=>{
  if(!r||!Qs.current||!t.vault||c.length)return;
  if(!onefolioIsDevice(t.vault)){Ue("");Bl(true);return}
  let disposed=false;
  const epoch=ee.current;
  onefolioRead(t.vault).then(accounts=>{
    if(disposed||epoch!==ee.current)return;
    i(accounts);p(accounts[0].id);Md("");Bl(false);Ue("");
  }).catch(()=>{
    if(disposed||epoch!==ee.current)return;
    Ue("이 기기의 자동 연결 키를 읽지 못했습니다. 다시 시도해 주세요.");Bl(true);
  });
  return ()=>{disposed=true};
},[r,t.vault,c.length]);
"""
def esc(t):
    return ''.join(c if ord(c)<128 else '\\u%04X'%ord(c) for c in t)
def patch(s):
    def sub(a,b,times=1):
        nonlocal s
        a=esc(a)
        assert s.count(a)==times,(a,s.count(a))
        s=s.replace(a,b)
    def span(a,b,new):
        nonlocal s
        i=s.index(esc(a));j=s.index(esc(b),i+len(esc(a)))
        s=s[:i]+new+s[j:]
    sub('async function Hp(e,a){',DEVICE+'async function Hp(e,a){')
    sub('let At=async(d,x={},b=W)=>{',RESTORE+'let At=async(d,x={},b=W)=>{')
    span('Qh=async()=>{let d=ee.current;', 'Wh=()=>{Bu()',MIGRATION)
    span('if(!Z.name.trim()||!Z.appKey.trim()','catch(I){Ue(I.message);return}if(c.some',r"""
      if(t.vault&&!c.length){Ue("기존 연결 정보를 먼저 불러와 주세요.");return}
      let x;
      try{
        const original=c.find(row=>row.id===Z.id);
        let values=Z;
        if(original&&!Z.appKey.trim()&&!Z.appSecret.trim()&&original.broker===Z.broker&&original.environment===Z.environment)
          values={...Z,appKey:original.appKey,appSecret:original.appSecret};
        if(!values.name.trim()||!values.appKey.trim()||!values.appSecret.trim())throw new Error("계좌 이름과 두 API 인증 값을 입력해 주세요.");
        x=Ln(values);
      }""")
    sub('await Hp(de,eo)','await onefolioSeal(de)')
    sub('await Hp(x,eo)','await onefolioSeal(x)')
    span('if(eo.length<10){Ue("저장할','_n(!0);try{let x=c.filter','if(!Z.id||!window.confirm("이 기기에서 이 계좌의 연결 정보를 삭제할까요?"))return;')
    sub('xa(x),','xa({...x,appKey:"",appSecret:""}),Od(false),',3)
    sub('value:Z.appKey','value:Z.appKey')
    sub('Z.broker==="kis"?"발급받은 App Key"', 'Z.id?"변경할 때만 입력":Z.broker==="kis"?"발급받은 App Key"')
    sub('placeholder:"Secret 입력"', 'placeholder:Z.id?"변경할 때만 입력":"Secret 입력"')
    span('(0,o.jsxs)("div",{className:"vault-field"',',Zs&&(0,o.jsx)("p"', '''(0,o.jsx)("p",{className:"micro-note",children:Z.id?"두 인증 값을 모두 비워 두면 기존 키가 유지됩니다. 변경 시 두 값을 함께 입력하세요.":"API 키는 이 기기에 암호화해 저장합니다. 앱을 다시 열면 비밀번호 없이 자동으로 연결합니다."})''')
    span('(0,o.jsx)("strong",{children:"API 키 잠금"}','(0,o.jsxs)("div",{className:"setting-option"', '''(0,o.jsx)("strong",{children:"계좌 자동 연결"}),(0,o.jsx)("p",{children:"API 키는 이 기기에 암호화해 보관합니다. 앱을 열면 자동으로 연결되므로 기기 화면 잠금을 사용하세요."})]}),(0,o.jsx)(Sa,{children:c.length?"사용 중":t.vault?"복원 대기":"미등록"})]}),''')
    span('js?(0,o.jsxs)(o.Fragment,{children:[(0,o.jsx)("div",{className:"unlock-icon"','):(0,o.jsxs)(o.Fragment,{children:[(0,o.jsxs)("div",{className:"broker-selector"', '''js?(0,o.jsxs)(o.Fragment,{children:[
      (0,o.jsx)("p",{className:"secondary",children:onefolioIsDevice(t.vault)?"저장된 연결 정보를 불러오지 못했습니다.":"이전 버전에서 설정한 잠금 비밀번호를 한 번만 입력하세요. 이후에는 앱을 열면 이 기기에 저장한 계좌로 자동 연결됩니다."}),
      !onefolioIsDevice(t.vault)&&(0,o.jsxs)("label",{className:"field-label",children:["기존 잠금 비밀번호",(0,o.jsx)("input",{autoFocus:true,type:"password",autoComplete:"off",value:Ih,onChange:d=>Md(d.target.value),onKeyDown:d=>d.key==="Enter"&&!wn&&Qh()})]}),
      Zs&&(0,o.jsx)("p",{className:"inline-error",children:Zs}),
      (0,o.jsx)("button",{className:"button primary full",disabled:wn,onClick:Qh,children:wn?"불러오는 중…":onefolioIsDevice(t.vault)?"다시 시도":"자동 연결로 전환"}),
      (0,o.jsx)("button",{className:"delete-account",disabled:wn,onClick:onefolioReset,children:"연결 정보 초기화"})
    ]}''')
    sub('js?"API 키 잠금 해제"', 'js?"계좌 자동 연결"',2)
    for a,b in [
        ('계좌 삭제는 아래 “이 계좌 삭제”에서 잠금 비밀번호 입력 후 진행해 주세요.','삭제하려면 아래에서 “이 계좌 삭제”를 누르세요.'),
        ('API 키를 암호화해 저장했어요. 연결 확인을 진행해 주세요.','연결 정보를 암호화해 저장했습니다.'),
        ('API 키와 Secret은 잠금 비밀번호로 암호화합니다. 잠금을 해제하면 이 세션에서만 키를 사용합니다.','저장한 API 키로 앱을 열 때마다 계좌를 자동으로 연결합니다.'),
        ('잠금 비밀번호를 잊으면 API 키를 다시 등록해야 합니다.','앱 데이터 삭제 시 계좌를 다시 등록해야 합니다.'),
        ('잠금 해제됨','자동 연결'),('?"잠금 해제":"잠김"','?"자동 연결":"복원 대기"'),(':"잠김"',':"복원 대기"'),
        ('계좌를 연결하고 잠금을 해제해 주세요.','계좌를 연결해 주세요.'),
        ('설정에서 계좌를 추가하고 API 키 잠금을 해제해 주세요.','설정에서 계좌를 추가해 주세요.'),
        ('API 키 잠금을 해제하고 주문 계좌를 선택해 주세요.','주문 계좌를 선택해 주세요.'),
        ('계좌 잠금이 해제되어 있는지 확인해 주세요.','계좌 연결 상태를 확인해 주세요.'),
        ('API 키 잠금을 해제해 주세요.','계좌를 연결해 주세요.'),
        ('API 키를 잠갔어요.','연결을 종료했습니다.')]:
        sub(a,b)
    return s
if __name__=='__main__':
    Path('/tmp/vaulttest.js').write_text(patch(Path('/tmp/one.js').read_text()))
