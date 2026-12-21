"""Onefolio 1.1.5 WebView navigation and native root-exit behavior."""
from hashlib import sha1,sha256
from struct import pack_into
from zlib import adler32

# The native handler already delegates to WebView.goBack when it has history.
# Use just one synthetic entry shared by all child views. Store no account data.
ROUTING = '''
const subview115=Boolean(e!=="dashboard"||Fs||kr||kv||js||Cv||bv||idx114||pe);
const historyReturn115=A.useRef(false);
(A.useLayoutEffect||A.useEffect)(()=>{
  const history=window.history;
  if(!history?.pushState)return;
  if("scrollRestoration" in history)history.scrollRestoration="manual";
  function dashboard115(){
    historyReturn115.current=false;
    jump114.current=false;
    Tt("dashboard");
    Gs(false);Xs(false);ci();Od(false);Rl("");El("");
    document.activeElement?.blur?.();
  }
  window.addEventListener("popstate",dashboard115);
  return ()=>window.removeEventListener("popstate",dashboard115)
},[]);
(A.useLayoutEffect||A.useEffect)(()=>{
  const history=window.history;
  if(!history?.pushState)return;
  if(subview115){
    if(!history.state?.onefolioChild115)history.pushState({onefolioChild115:true},"");
  }else if(history.state?.onefolioChild115&&!historyReturn115.current){
    historyReturn115.current=true;
    history.back();
  }
},[subview115]);
'''

def patch(s):
    marker='let Vv=async()=>'
    if s.count(marker)!=1 or 'no.current++,ja(null),jt([]),Ul(""),a(d),wr(!1),Ma(!1)' not in s:
        raise ValueError('Dashboard navigation changed since 1.1.4')
    return s.replace(marker,ROUTING+marker)

def patch_dex(data):
    # Match this exact release only. All offsets and method IDs were verified
    # against classes.dex with Android SDK dexdump. Both native back APIs use
    # MainActivity.handleBack. Preserve its first branch and all lifecycle code.
    if sha256(data).hexdigest()!='a328c3a0dcdfafea8720082ff1acd8c76427dc24164a5f8b6cacefb3f138e064':
        raise ValueError('Unsupported Android application build')
    out=bytearray(data)
    start=0x3e10
    end=0x3e5e
    # v3 is this. Call the same MainActivity.finish() as the old confirmation
    # button, including endSession(). Keep the code item size and debug offsets.
    out[start:end]=bytes.fromhex('6e10 ff00 0300')+bytes(end-start-8)+bytes.fromhex('0e00')
    out[12:32]=sha1(out[32:]).digest()
    pack_into('<I',out,8,adler32(out[12:])&0xffffffff)
    return bytes(out)
