import {DAY,MIN,parseHistory,readSofr,oandaQuote,derivQuote,xyzQuote,validPrice} from './model.mjs';

export function connect(onUpdate){
  const records={};
  for(const k of ['deriv','xyz','oanda','manual']){
    records[k]={state:'waiting',q:null,history:[],ticks:[],note:''};
  }
  function status(k,state,note=''){
    Object.assign(records[k],{state,note});
    onUpdate();
  }
  function quote(k,q,state='live',note=''){
    const f=records[k];
    if(!q||!validPrice(q.s)||q.t>Date.now()+5000||q.t<=0||q.t<(f.q?.t||0))return;
    f.q=q;
    const tp=f.ticks;
    if(tp.length&&Math.floor(tp.at(-1).t/1000)===Math.floor(q.t/1000))tp[tp.length-1]=q;
    else tp.push(q);
    if(tp.length>4000){
      const old=tp.splice(0,1800);
      const m=new Map(f.history.map(x=>[Math.floor(x.t/MIN),x]));
      for(let a of old)m.set(Math.floor(a.t/MIN),a);
      f.history=[...m.values()].sort((a,b)=>a.t-b.t).slice(-1500);
    }
    status(k,q.closed?'closed':state,note);
  }
  function history(k,list){
    let f=records[k], bars=parseHistory(k,list,Date.now());
    if(!bars.length)return;
    if(k==='xyz'&&f.ticks.length){
      for(const e of f.history)if(!e.proxy)bars.push(e);
      bars.sort((a,b)=>a.t-b.t);
    }
    f.history=bars;
    if(!f.q&&k!=='xyz')f.q={...bars.at(-1),historical:true};
    onUpdate();
  }
  const workers={};
  function socket(k,url,init,receive,ping){
    let ws,timer,retry,alive,disabled=false,attempt=0;
    function halt(){
      clearTimeout(retry);clearInterval(timer);
      if(ws){const old=ws;ws=null;old.close()}
    }
    function start(){
      halt();if(disabled)return;
      status(k,'waiting','시세 서버에 연결하고 있습니다.');
      let client;
      function send(x){if(client.readyState===1)client.send(JSON.stringify(x))}
      function lost(){
        if(client!==ws||disabled)return;
        halt();
        const wait=Math.min(45,2**Math.min(6,++attempt));
        status(k,'error','연결이 끊겼습니다. 자동으로 다시 연결합니다.');
        retry=setTimeout(start,wait*1000);
      }
      try{client=new WebSocket(url);ws=client}catch{client=null;lost();return}
      alive=Date.now();
      client.onopen=()=>{if(ws===client)init(send)};
      client.onmessage=e=>{
        if(client!==ws)return;
        alive=Date.now();
        let data;
        try{data=JSON.parse(e.data)}catch{return}
        if(receive(data,send)===true)attempt=0;
      };
      client.onclose=client.onerror=lost;
      timer=setInterval(()=>{
        if(Date.now()-alive>(client.readyState===1?42000:12000)){lost();return}
        if(client.readyState===1)ping(send,start);
      },10000);
    }
    workers[k]={start(){disabled=false;start()},stop(){disabled=true;halt()}};
  }
  let nextOpen=0,checked=0;
  function derivStart(send){
    nextOpen=0;checked=Date.now();
    send({ticks:'OTC_SPC',subscribe:1,req_id:1});
    send({ticks_history:'OTC_SPC',style:'candles',granularity:60,end:'latest',count:1500,adjust_start_time:1,req_id:2});
    send({ticks_history:'OTC_SPC',style:'ticks',end:'latest',count:1,adjust_start_time:1,req_id:3});
  }
  socket('deriv','wss://api.derivws.com/trading/v1/options/ws/public',derivStart,d=>{
    if(d.error&&d.req_id===1){
      const closed=d.error.code==='MarketIsClosed';
      const stamp=d.error.message?.match(/\d{4}-\d\d-\d\d \d\d:\d\d:\d\d/)?.[0];
      nextOpen=stamp?Date.parse(stamp.replace(' ','T')+'Z'):0;
      records.deriv.openAt=nextOpen;
      status('deriv',closed?'closed':'error',closed?'Deriv US 500 휴장 중':'US 500 구독을 다시 시도합니다.');
      return closed;
    }
    if(d.candles&&d.req_id===2)history('deriv',d.candles);
    if(d.history&&d.req_id===3){
      const p=derivQuote({quote:d.history.prices?.at(-1),epoch:d.history.times?.at(-1)});
      if(p&&records.deriv.state!=='live'&&(!records.deriv.q||p.t>=records.deriv.q.t)){
        records.deriv.q={...p,historical:true};onUpdate();
      }
    }
    if(d.tick){let p=derivQuote(d.tick);if(p){quote('deriv',p);return true}}
  },(send,start)=>{
    const f=records.deriv,now=Date.now();
    if(f.state==='closed'?(nextOpen?now>=nextOpen:now-checked>120000):now-Math.max(checked,f.q?.t||0)>45000)start();
    else send({ping:1});
  });
  let anchor=0,xyzTimer=0;
  async function loadXYZ(){
    const now=Date.now();
    try{
      const r=await fetch('https://api.hyperliquid.xyz/info',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'omit',redirect:'error',signal:AbortSignal.timeout(11000),body:JSON.stringify({type:'candleSnapshot',req:{coin:'xyz:SP500',interval:'1m',startTime:now-DAY,endTime:now}})});
      if(r.ok)history('xyz',await r.json());
    }catch{/* The oracle stream works independently of the optional historical chart. */}
  }
  socket('xyz','wss://api.hyperliquid.xyz/ws',send=>{
    anchor=Date.now();
    send({method:'subscribe',subscription:{type:'activeAssetCtx',coin:'xyz:SP500'}});
    if(Date.now()-xyzTimer>60000){xyzTimer=Date.now();loadXYZ()}
  },d=>{
    if(d.channel!=='activeAssetCtx')return;
    let p=xyzQuote(d.data,Date.now());
    if(p){
      const mid=Number(d.data.ctx.midPx);
      if(records.xyz.adjustment===undefined&&validPrice(mid)&&Math.abs(mid-p.s)<p.s*.02){
        records.xyz.adjustment=p.s-mid;
      }
      anchor=p.t;quote('xyz',p);return true
    }
  },(send,start)=>{if(Date.now()-anchor>33000)start();else send({method:'ping'})});
  let privateStop=null;
  function disconnect(){
    if(privateStop)privateStop();
    privateStop=null;
    records.oanda={state:'waiting',q:null,history:[],ticks:[],note:''};
  }
  function oanda(env,id,token){
    disconnect();
    const host=env==='live'?'fxtrade':'fxpractice';
    let controller,retry,watchdog,stopped=false,failures=0;
    const auth={Authorization:'Bearer '+token};
    const stop=()=>{stopped=true;clearTimeout(retry);clearTimeout(watchdog);controller?.abort();delete auth.Authorization};
    privateStop=stop;
    const base='https://api-'+host+'.oanda.com/v3/';
    const stream='https://stream-'+host+'.oanda.com/v3/accounts/'+encodeURIComponent(id)+'/pricing/stream?instruments=SPX500_USD';
    const options=signal=>({signal,headers:auth,credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer'});
    async function run(){
      if(stopped)return;
      status('oanda','waiting','OANDA에 연결하고 있습니다.');
      controller=new AbortController();
      const reset=()=>{clearTimeout(watchdog);watchdog=setTimeout(()=>controller.abort(),17000)};
      reset();
      try{
        const r=await fetch(stream,options(controller.signal));
        if(stopped)return;
        if([400,401,403,404].includes(r.status)){
          stop();privateStop=null;
          status('oanda','denied','OANDA 계정, 토큰, SPX500_USD 이용 권한을 확인하세요.');return;
        }
        if(!r.ok||!r.body)throw new Error();
        fetch(base+'instruments/SPX500_USD/candles?granularity=M1&price=M&count=1500',options(controller.signal))
          .then(r=>r.ok?r.json():null).then(d=>{if(!stopped&&d?.candles)history('oanda',d.candles)}).catch(()=>{});
        const reader=r.body.getReader(),decoder=new TextDecoder();
        let pending='';
        while(!stopped){
          const {done,value}=await reader.read();
          if(done||stopped)break;
          reset();pending+=decoder.decode(value,{stream:true});
          if(pending.length>1000000)throw new Error();
          const rows=pending.split('\n');pending=rows.pop();
          for(const row of rows){
            if(!row.trim())continue;
            const msg=JSON.parse(row);
            if(msg.type==='HEARTBEAT')continue;
            const p=oandaQuote(msg);
            if(p){failures=0;quote('oanda',p)}
            else if(msg.instrument==='SPX500_USD'&&(msg.tradeable===false||msg.status==='non-tradeable'))status('oanda','closed','거래 가능 호가가 없습니다.');
          }
        }
      }catch{/* No provider errors or credentials are logged. */}
      clearTimeout(watchdog);controller.abort();
      if(stopped)return;
      status('oanda','error','OANDA 연결 실패 · 자동 재시도 중입니다. 브라우저의 네트워크 설정을 확인하세요.');
      retry=setTimeout(run,Math.min(45,2**(++failures))*1000);
    }
    run();
  }
  function start(mode,creds){
    for(const k of ['xyz','deriv']){
      if(mode==='auto'||k===mode)workers[k].start();
      else {workers[k].stop();records[k].state='waiting'}
    }
    if(mode!=='oanda')disconnect();
    else if(creds)oanda(creds.env,creds.id,creds.token);
    if(mode==='manual'){
      records.manual={state:'manual',q:null,history:[],ticks:[],note:''};
      quote('manual',{s:creds.s,t:Date.now()},'manual');
    }
    onUpdate();
  }
  function close(){Object.values(workers).forEach(w=>w.stop());disconnect()}
  function clearPublicCache(){
    for(const k of ['deriv','xyz']){
      workers[k].stop();
      records[k]={state:'waiting',q:null,history:[],ticks:[],note:''};
    }
    xyzTimer=0;
  }
  return {records,start,close,clearPublicCache};
}
export async function sofr(){
  try{
    const r=await fetch('https://markets.newyorkfed.org/api/rates/secured/sofr/last/1.json',{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(10000)});
    if(r.ok)return readSofr(await r.json(),Date.now());
  }catch{}
  return null;
}

