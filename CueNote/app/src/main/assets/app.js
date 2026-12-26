'use strict';
const $ = id=>document.getElementById(id);
const icon = name=>'<svg aria-hidden="true"><use href="#'+name+'"/></svg>';
const act = (op,label,cls='primary')=>'<button class="'+cls+'" data-do="'+op+'">'+label+'</button>';
const choice=(op,symbol,name,note='')=>act(op,'<span class="badge">'+icon(symbol)+'</span><span><b>'+name+'</b>'+(note?'<small>'+note+'</small>':'')+'</span>'+icon('next'),'choice');
let port,serial=1,config={key:false,persist:false,speech:false},pending=new Map();
let video=null,frame=null,ready=false,playing=false,at=0,duration=0,lastSaved=0,pendingSeek=null;
let following=true,selected=-1,focused=null,ignoreUntil=0,query='',manage=false,job=null,mic=false;
let approvedDuration=0;
let micEnding=false;
let menu='',timer,launch=0,historyRun=0,baseRows=[],currentError=false;
let font=Math.max(13,Math.min(34,+localStorage.getItem('font')||18));
let wordSeek=localStorage.getItem('wordSeek')==='1';
let model=localStorage.getItem('model')||Gemini.DEFAULT_MODEL;
let language=localStorage.getItem('language')||'ko-KR';
function tell(type,data={}){if(port)port.postMessage(JSON.stringify({id:0,type,data}));}
function rpc(type,data={},signal){
  return new Promise((resolve,reject)=>{
    if(!port){reject(new Error('앱 연결을 준비하고 있습니다. 잠시 후 다시 시도하세요.'));return;}
    const id=serial++;
    pending.set(id,{resolve,reject});
    if(signal)signal.addEventListener('abort',()=>{if(pending.has(id))tell('cancel',{id});},{once:true});
    port.postMessage(JSON.stringify({id,type,data}));
  });
}
function toast(msg){
  clearTimeout(timer);
  $('toast').textContent=msg;$('toast').hidden=false;
  timer=setTimeout(()=>$('toast').hidden=true,3200);
}
function notice(msg=''){$('notice').textContent=msg;$('notice').hidden=!msg;}
function fail(err){toast(err.message||'작업을 완료하지 못했습니다.');}
function receive(e){
  const m=JSON.parse(e.data);
  if(m.event){
    switch(m.event){
      case 'share':{
        const link=Timeline.parseLink(m.data);
        if(!link){toast('올바른 YouTube 동영상 링크를 공유해 주세요.');break;}
        if(job||mic){confirmLeave(()=>openVideo(link));break;}
        openVideo(link);break;
      }
      case 'back':back();break;
      case 'pause':window.cuePause();break;
      case 'line':
        if(video && mic){
          const r=m.data;
          const existing=video.rows.filter(x=>x.end<=r.start||x.start>=r.end);
          video.rows=Timeline.normalize(existing.concat(r));
          video.source=baseRows.length?'받아쓰기 포함':'기기 받아쓰기';
          render();save();
        }break;
      case 'micStatus':
        if(!mic)break;
        if(m.data.stopped){mic=false;progress('');notice(m.data.message);render();}
        else progress(m.data.message);
        break;
      case 'micPaused':if(mic){mic=false;progress('');notice('화면을 벗어나 받아쓰기를 중지했습니다.');render();}break;
    }return;
  }
  const call=pending.get(m.id);if(!call)return;
  pending.delete(m.id);
  if(m.error)call.reject(new Error(m.error));else call.resolve(m.value);
}
window.addEventListener('message',e=>{
  if(e.data==='cuenote'&&!port&&e.ports.length===1&&(!e.source||e.source===window)){
    port=e.ports[0];port.onmessage=receive;
    rpc('config').then(x=>{config=x;if(video&&!video.rows.length)render();}).catch(fail);
  }else if(frame && e.source===frame.contentWindow && e.origin==='https://io.hideh11.cuenote' && e.data&&video&&e.data.id===video.id){
    onPlayer(e.data);
  }
});
const db=new Promise((resolve,reject)=>{
  const open=indexedDB.open('cuenote',1);
  open.onupgradeneeded=()=>open.result.createObjectStore('scripts',{keyPath:'id'});
  open.onsuccess=()=>resolve(open.result);
  open.onerror=()=>reject(open.error);
});
const memory=new Map();
async function store(op,id,value){
  if(op==='put'){memory.set(id,value);if(memory.size>10)memory.delete(memory.keys().next().value);}
  if(op==='delete')memory.delete(id);
  try{
    const storage=await db;
    return await new Promise((resolve,reject)=>{
      const tx=storage.transaction('scripts',['put','delete'].includes(op)?'readwrite':'readonly');
      const table=tx.objectStore('scripts');
      const call=op==='getAll'?table.getAll():op==='put'?table.put(value):table[op](id);
      tx.oncomplete=()=>resolve(call.result);
      tx.onabort=tx.onerror=()=>reject(tx.error);
    });
  }catch(_){
    if(op==='put')toast('기기에 저장할 수 없습니다. 대사를 파일로 내보내세요.');
    return op==='getAll'?Array.from(memory.values()):memory.get(id);
  }
}
function save(){
  if(!video)return;
  video.at=at;video.updated=Date.now();lastSaved=video.updated;
  store('put',video.id,{...video});
}
async function historyList(){
  const ticket=++historyRun;
  const list=(await store('getAll')).sort((a,b)=>b.updated-a.updated);
  if(ticket!==historyRun)return;
  $('historyBox').hidden=!list.length;
  if(!list.length)manage=false;
  $('manage').textContent=manage?'완료':'편집';
  $('history').replaceChildren();
  for(const item of list){
    const div=document.createElement('div');div.className='recent';
    div.innerHTML=choice('resume','play','영상','재생')+(manage?act('delete',icon('trash'),'icon danger'):'');
    div.querySelector('b').textContent=item.title;
    div.querySelector('b').className='ellipsis';
    div.querySelector('small').textContent=Timeline.stamp(item.at)+' · '+(item.rows.length?item.rows.length+'개 대사 · '+item.source:'스크립트 없음');
    div.querySelector('button').onclick=()=>openVideo({id:item.id,start:item.at});
    if(manage){
      const del=div.querySelector('.danger');
      del.setAttribute('aria-label','영상 기록 삭제');
      del.onclick=()=>confirmAction('이 기록을 삭제할까요?','이 기기에 저장한 해당 영상의 대사와 재생 위치가 삭제됩니다.','삭제',async()=>{
        await store('delete',item.id);historyList();
      });
    }
    $('history').append(div);
  }
}
function playerMessage(type,data={}){
  if(frame&&video)frame.contentWindow.postMessage({type,id:video.id,...data},'https://io.hideh11.cuenote');
}
window.cuePause=()=>{
  pendingSeek=null;
  if(video){playerMessage('pause');playing=false;save();}
};
function reload(){
  ready=false;currentError=false;playing=false;
  $('videoError').hidden=true;
  frame=document.createElement('iframe');
  frame.title='YouTube 영상';
  frame.allow='autoplay; encrypted-media; fullscreen; picture-in-picture';
  frame.allowFullscreen=true;
  frame.referrerPolicy='strict-origin-when-cross-origin';
  frame.src='https://io.hideh11.cuenote/player.html#id='+video.id+'&start='+at;
  $('movie').replaceChildren(frame);
}
function badVideo(message){
  $('videoError').firstElementChild.textContent=message;
  $('videoError').hidden=false;
}
function onPlayer(data){
  switch(data.type){
    case 'ready':
      ready=true;currentError=false;$('videoError').hidden=true;
      if(pendingSeek!==null){const t=pendingSeek;pendingSeek=null;jump(t);}
      break;
    case 'tick':{
      if(currentError)return;
      if(!Number.isFinite(data.time)||data.time<0)return;
      playing=data.state===1;
      if(data.duration>0&&Number.isFinite(data.duration))duration=data.duration;
      if((data.state===1||data.state===2||data.state===0)&& (performance.now()>ignoreUntil||Math.abs(data.time-at)<1)){
        at=data.time;ignoreUntil=0;sync();
        if(playing&&Date.now()-lastSaved>8000)save();
      }
      if(mic)tell('clock',{time:at,playing});
      if(data.state===0 && mic&&!micEnding){micEnding=true;progress('재생이 끝났습니다. 마지막 대사를 기다립니다.');const v=video;setTimeout(()=>{micEnding=false;if(mic&&video===v&&!playing)stopWork();},3800);}
      break;
    }
    case 'title':
      if(typeof data.title==='string'&&data.title.trim()){
        video.title=data.title.trim().slice(0,220);$('title').textContent=video.title;save();
      }break;
    case 'error':
      currentError=true;playing=false;
      if(mic)stopWork();
      badVideo([101,150].includes(data.code)?'이 영상은 앱 안에서 재생할 수 없습니다.':data.code===100?'영상이 비공개이거나 삭제되었습니다.':'재생할 수 없습니다. 오류 '+data.code);
      break;
    case 'slow':if(!ready&&!currentError)badVideo('연결이 지연됩니다. 인터넷을 확인해 주세요.');break;
    case 'blocked':toast('영상에서 재생 버튼을 한 번 눌러 주세요.');break;
  }
}
function jump(seconds){
  if(!video)return;
  if(duration && seconds>=duration){toast('자막 시각이 영상 길이를 벗어났습니다.');return;}
  at=seconds;ignoreUntil=performance.now()+1700;
  following=true;
  if(!ready||currentError){
    pendingSeek=at;
    if(currentError)badVideo('이 위치에서 외부 재생을 선택할 수 있습니다.');
    else toast('플레이어 준비 후 해당 위치에서 재생합니다.');
  }else playerMessage('go',{time:at});
  sync(true);save();
}
function openLink(){
  const link=Timeline.parseLink($('url').value);
  $('urlError').hidden=!!link;
  if(link){$('url').blur();openVideo(link);}
  else $('urlError').textContent='YouTube 동영상 주소를 확인해 주세요.';
}
async function openVideo(link){
  const ticket=++launch;
  leave();closeSheet();
  const saved=await store('get',link.id);
  if(ticket!==launch)return;
  video=saved||{id:link.id,title:'YouTube · '+link.id,rows:[],source:''};
  at=link.start||0;duration=0;selected=-1;focused=null;pendingSeek=null;following=true;ignoreUntil=0;query='';
  $('home').hidden=true;$('viewer').hidden=false;$('viewer').scrollTop=0;
  $('title').textContent=video.title;
  $('searchBox').hidden=true;$('search').value='';$('viewer').classList.remove('searching');
  $('url').value='';$('urlError').hidden=true;
  notice();progress('');reload();render();save();
}
function leave(){
  if(!video)return;
  if(job||mic)stopWork();
  window.cuePause();video=null;frame=null;ready=false;
  $('movie').replaceChildren();$('cues').replaceChildren();
}
function home(){
  launch++;leave();closeSheet();
  $('home').hidden=false;$('viewer').hidden=true;manage=false;baseRows=[];clearTimeout(timer);$('toast').hidden=true;historyList();
}
function back(){
  if(menu){closeSheet();return;}
  if(video&&!$('searchBox').hidden){search(false);return;}
  if(video){if(job||mic)confirmLeave(home);else home();}
  else if(manage){manage=false;historyList();}
  else tell('exit');
}
function sources(){
  return choice('ai','wave','링크로 자동 전사',config.key?'Gemini · 공개 영상만 지원':'공개 영상 · Gemini API 키 필요')+
    choice('mic','mic','기기에서 받아쓰기',config.speech?'스피커 소리를 마이크로 인식':'Android 12 이상 · 기기 내 인식 지원 필요')+
    choice('import','file','자막 파일 열기','SRT, VTT, TXT · UTF-8')+
    choice('pasteText','copy','대사 붙여넣기','시간 표시가 있는 텍스트');
}
function render(){
  if(!video)return;
  const rows=video.rows,container=$('cues'),old=container.scrollTop;
  $('amount').textContent=rows.length?rows.length+'개':'';
  $('saveButton').disabled=!rows.length;
  $('findButton').disabled=!rows.length;
  selected=-1;focused=null;
  container.replaceChildren();
  if(!rows.length){
    container.innerHTML='<div class="empty">'+((job||mic)?'<p>인식한 대사가 여기에 표시됩니다.</p>':'<p>대사를 가져올 방법을 선택하세요.</p>'+sources())+'</div>';
    $('follow').hidden=true;return;
  }
  const frag=document.createDocumentFragment();
  let matches=0;
  rows.forEach((r,i)=>{
    const occurrence=query?r.text.toLocaleLowerCase().indexOf(query):0;
    if(occurrence<0)return;
    const line=document.createElement('button');line.className='cue';line.dataset.index=i;
    const t=document.createElement('time');t.textContent=Timeline.stamp(r.start);
    const words=document.createElement('span');words.className='words';
    if(query){
      const mark=document.createElement('mark');mark.textContent=r.text.slice(occurrence,occurrence+query.length);
      words.append(r.text.slice(0,occurrence),mark,r.text.slice(occurrence+query.length));
    }else words.textContent=r.text;
    line.append(t,words);
    line.addEventListener('click',e=>{
      let dest=r.start;
      if(wordSeek&&e.detail>0&&words.contains(e.target)&&document.caretRangeFromPoint){
        const range=document.caretRangeFromPoint(e.clientX,e.clientY);
        if(range && words.contains(range.startContainer)){
          const prefix=document.createRange();
          prefix.selectNodeContents(words);prefix.setEnd(range.startContainer,range.startOffset);
          dest=Timeline.wordTime(r,prefix.toString().length);
        }
      }
      jump(dest);
    });
    frag.append(line);matches++;
  });
  container.append(frag);
  if(!matches)container.innerHTML='<div class="empty"><p>일치하는 대사가 없습니다.</p></div>';
  $('matches').textContent=matches+'개';
  if(!following&&!query)container.scrollTop=old;
  sync(true);
}
function sync(force=false){
  if(!video||!video.rows.length)return;
  const i=Timeline.find(video.rows,at);
  if(i!==selected||force){
    if(focused)focused.classList.remove('current');
    selected=i;
    const list=$('cues');
    focused=i<0?null:query?list.querySelector('[data-index="'+i+'"]'):list.children[i];
    if(focused){
      focused.classList.add('current');
      if(following && !query){
        const y=focused.getBoundingClientRect().top-list.getBoundingClientRect().top;
        if(force||y<0||y+focused.offsetHeight>list.clientHeight*.88){
          list.scrollTo({top:list.scrollTop+y-Math.min(64,list.clientHeight*.22),behavior:force?'auto':'smooth'});
        }
      }
    }
  }
  $('follow').hidden=following||!!query;
}
function search(show){
  $('searchBox').hidden=!show;
  $('viewer').classList.toggle('searching',show);
  if(show)$('search').focus();
  else{$('search').blur();$('search').value='';query='';following=true;render();}
}
function setFont(n){
  font=Math.min(34,Math.max(13,Number(n)));
  document.documentElement.style.setProperty('--font',font+'px');
  localStorage.setItem('font',String(font));
  if($('fontRange')){$('fontRange').value=font;$('fontNum').textContent=font+' px';}
  sync(true);
}
function progress(message){
  $('progress').hidden=!message;
  $('status').textContent=message;
}
function showSheet(name,title,html){
  menu=name;clearTimeout(timer);$('toast').hidden=true;
  $('sheetTitle').textContent=title;
  $('sheetContent').innerHTML=html;
  $('shade').hidden=false;$('sheet').scrollTop=0;
}
function closeSheet(){
  $('shade').hidden=true;menu='';$('sheetContent').replaceChildren();
}
function confirmAction(title,body,label,action){
  showSheet('confirm',title,'<p>'+body+'</p><div class="row">'+act('close','취소','secondary')+'<button class="primary" id="accept"></button></div>');
  $('accept').textContent=label;
  $('accept').onclick=async()=>{closeSheet();try{await action();}catch(e){fail(e);}};
}
function confirmLeave(fn){confirmAction('진행 중인 작업을 중지할까요?','지금까지 완성된 대사는 기기에 남습니다. 이미 보낸 API 요청은 요금이 발생할 수 있습니다.','중지하고 이동',()=>{stopWork();fn();});}
function showFont(){
  showSheet('font','글자 크기','<div id="sample">원하는 대사를 누르면 그 장면부터 재생됩니다.</div>'+
    '<label for="fontRange">스크립트 글자 크기</label><div class="scale">'+act('smaller','−','')+
    '<input id="fontRange" aria-label="글자 크기" type="range" min="13" max="34" step="1">'+act('larger','+','')+'<b id="fontNum"></b></div>'+
    '<label class="together"><input type="checkbox" id="wordSeek">누른 단어부터 재생</label>'+
    '<p class="hint">WebVTT의 단어별 시각을 사용합니다. 시각이 없으면 단어 위치로 추정합니다. 왼쪽 시각을 누르면 항상 대사 처음으로 이동합니다.</p>'+
    act('close','완료'));
  $('fontRange').oninput=e=>setFont(e.target.value);
  $('wordSeek').checked=wordSeek;
  $('wordSeek').onchange=e=>{wordSeek=e.target.checked;localStorage.setItem('wordSeek',wordSeek?'1':'0');};
  setFont(font);
}
function settings(){
  showSheet('settings','설정',
    choice('font','pen','글자 크기 및 재생 위치',font+' px · '+(wordSeek?'누른 단어 기준':'대사 시작 기준'))+
    choice('key','wave',config.key?'Gemini API 키 변경':'Gemini API 키 등록',config.key?(config.persist?'기기 암호화 저장 중':'앱 종료 시 삭제'):'링크 자동 전사에만 사용')+
    '<label for="model">Gemini 모델</label><input id="model" autocomplete="off" spellcheck="false" maxlength="77"><p class="hint">기본 모델은 '+Gemini.DEFAULT_MODEL+'입니다. YouTube 입력을 지원하는 모델만 사용할 수 있습니다.</p>'+
    act('apply','설정 저장')+act('studio','Google AI Studio에서 키 발급','plain')+
    (config.key?act('erase','API 키 삭제','plain danger'):'')+
    '<p class="hint">CueNote 1.0.0 · 영상 재생은 YouTube에서 제공합니다. 대사와 재생 기록은 이 기기에 저장됩니다.</p>');
  $('model').value=model;
}
function aiDialog(){
  approvedDuration=duration;
  const count=Math.ceil(approvedDuration/300)||1;
  showSheet('ai','링크로 자동 전사',
    '<p>공개 YouTube 영상의 음성을 원래 언어로 받아씁니다. 대사와 시간은 실제 내용과 다를 수 있습니다.</p>'+
    '<p class="note">Google Gemini에 영상 주소를 보냅니다. 개인 API 키의 요금제와 사용 한도가 적용됩니다. 전사 권한이 있는 영상에 사용하세요.</p>'+
    '<p class="hint">'+(duration?'영상 '+Timeline.stamp(duration)+' · 기본 '+count+'회 요청 · 응답이 잘리면 최대 4회 추가':'영상 길이 확인 전에는 전체 영상을 한 번에 요청합니다. 긴 영상은 잠시 재생한 뒤 시작하세요.')+'</p>'+
    (video.rows.length?'<p class="hint">새 대사가 생성되면 기존 스크립트를 교체합니다.</p>':'')+
    (config.key?act('confirmAi','자동 전사 시작'):act('key','API 키 등록')+act('studio','Google AI Studio에서 키 발급','plain')));
}
function micDialog(){
  if(!config.speech){showSheet('mic','기기 내 음성 인식','<p>이 기기에서는 온디바이스 음성 인식을 사용할 수 없습니다. Android 12 이상과 기기 내 인식 서비스가 필요합니다.</p>'+act('source','다른 방식 선택'));return;}
  showSheet('mic','기기에서 받아쓰기',
    '<p>영상의 스피커 소리를 기기 마이크로 받아씁니다. 이어폰을 빼고 조용한 곳에서 재생하세요.</p>'+
    '<p class="note">주변 대화와 광고도 인식될 수 있습니다. 음성은 기기 내에서 처리하며 앱은 음성 파일을 저장하지 않습니다. 대사와 시간은 정확하지 않을 수 있습니다.</p>'+
    '<label for="language">영상에서 사용하는 언어</label><select id="language"><option value="ko-KR">한국어</option><option value="en-US">영어</option><option value="ja-JP">일본어</option><option value="zh-CN">중국어</option><option value="de-DE">독일어</option><option value="fr-FR">프랑스어</option><option value="es-ES">스페인어</option></select>'+
    '<p class="hint">기기에 해당 언어팩이 필요합니다. 재생 중에만 마이크가 작동합니다. 기존 대사와 겹친 구간은 교체됩니다.</p>'+act('confirmMic','마이크 사용에 동의하고 시작'));
  $('language').value=language;
}
async function startMic(){
  if(currentError){closeSheet();toast('플레이어 연결을 먼저 확인해 주세요.');return;}
  const v=video;language=$('language').value;localStorage.setItem('language',language);
  closeSheet();notice();mic=true;baseRows=video.rows;
  try{
    const ok=await rpc('mic',{language});
    if(!ok||video!==v||!mic){if(ok)tell('stopMic');return;}
    tell('clock',{time:at,playing});render();
    if(ready&&!playing)jump(at);
  }catch(e){mic=false;progress('');notice(e.message);render();}
}
async function startAi(){
  if(!approvedDuration&&duration>300){aiDialog();toast('영상 길이를 확인했습니다. 예상 요청 횟수를 확인해 주세요.');return;}
  closeSheet();notice();search(false);
  const v=video, controller=new AbortController();
  job=controller;progress('전사를 준비하고 있습니다.');render();
  const report=(message,rows)=>{
    if(video!==v||job!==controller)return;
    progress(message);
    if(rows.length&&rows.length!==seen){
      seen=rows.length;
      video.rows=rows;video.source='Gemini · 일부';render();save();
    }
  };
  let seen=0;
  try{
    const lines=await Gemini.transcribe({id:v.id,duration:approvedDuration,model,signal:controller.signal,
      send:(model,body,signal)=>rpc('generate',{model,body},signal),onProgress:report});
    if(video!==v||job!==controller)return;
    video.rows=lines;video.source='Gemini';save();toast('대사 '+lines.length+'개를 저장했습니다.');
  }catch(e){
    if(video===v&&job===controller)notice((seen?'완료된 구간만 저장했습니다. ':'')+e.message);
  }finally{
    if(job===controller){job=null;progress('');render();}
  }
}
function stopWork(){
  if(mic){mic=false;tell('stopMic');}
  if(job){job.abort();job=null;}
  progress('');notice('작업을 중지했습니다. 생성된 대사는 기기에 남습니다.');render();
}
function newText(raw){
  if(!raw){toast('자막이 비어 있습니다.');return;}
  if(raw.length>2000000){toast('자막을 2 MB 이하로 나눠 주세요.');return;}
  const rows=Timeline.parseText(raw);
  if(!rows.length){toast('대사 앞에 0:12 같은 시간 표시가 필요합니다.');return;}
  if(rows.length>20000){toast('자막을 20,000개 이하로 나눠 주세요.');return;}
  const replace=()=>{
    closeSheet();notice();video.rows=rows;video.source='가져온 자막';search(false);save();
    toast('대사 '+rows.length+'개를 가져왔습니다.');
  };
  if(video.rows.length)confirmAction('기존 대사를 교체할까요?','현재 영상에 저장된 대사를 새로 가져온 대사로 교체합니다.','교체',replace);
  else replace();
}
async function action(op){
  switch(op){
  case 'pasteUrl': {const raw=await rpc('paste');const link=Timeline.parseLink(raw);$('url').value=link&&raw.includes('\n')?'https://youtu.be/'+link.id+(link.start?'?t='+link.start+'s':''):raw;$('urlError').hidden=true;break;}
  case 'back':back();break;
  case 'close':closeSheet();break;
  case 'manage':manage=!manage;historyList();break;
  case 'settings':settings();break;
  case 'howAi':showSheet('howAi','링크로 자동 전사','<p>링크로 영상을 열고 ‘링크로 자동 전사’를 선택하세요. 공개 영상의 음성을 Gemini가 원래 언어로 받아씁니다.</p><p class="note">개인 API 키가 필요합니다. 사용량에 따라 과금될 수 있으며, 실제 전사 시작을 누르기 전에는 영상을 Gemini에 보내지 않습니다.</p>'+act('settings','API 키 설정'));break;
  case 'howMic':showSheet('howMic','기기에서 받아쓰기','<p>영상을 열고 ‘기기에서 받아쓰기’를 선택하세요. 언어를 고르고 마이크 사용을 허용하면 스피커 소리를 재생 시간에 맞춰 기록합니다.</p><p class="note">Android 12 이상이며 기기 내 음성 인식과 해당 언어팩이 필요합니다. 이어폰을 빼고 조용한 곳에서 사용하세요. 주변 대화가 포함될 수 있습니다.</p>'+act('close','확인'));break;
  case 'howImport':showSheet('howImport','자막 가져오기','<p>영상 링크를 먼저 여세요. ‘자막 파일 열기’에서 UTF-8 SRT, VTT, TXT 파일을 선택하거나 ‘대사 붙여넣기’에 시간과 대사를 넣으세요.</p><p class="note">0:00 오늘은 타원형 방정식을 살펴봅니다.<br>0:05 먼저 경계 조건부터 확인하겠습니다.</p>'+act('close','확인'));break;
  case 'more':showSheet('more','영상 메뉴',choice('source','wave','스크립트 만들기',video.source||'전사 또는 자막 가져오기')+choice('external','play','YouTube에서 열기','현재 위치 '+Timeline.stamp(at))+choice('settings','settings','설정','API 키, 글자 크기, 재생 위치'));break;
  case 'retry':if(mic)stopWork();reload();break;
  case 'external':closeSheet();await rpc('openVideo',{video:video.id,time:Math.floor(at)});break;
  case 'source':
    if(job||mic){closeSheet();toast('진행 중인 작업을 먼저 중지해 주세요.');return;}
    showSheet('source','스크립트 만들기',sources());break;
  case 'mic':micDialog();break;
  case 'confirmMic':await startMic();break;
  case 'stop':stopWork();break;
  case 'ai':aiDialog();break;
  case 'confirmAi':await startAi();break;
  case 'key':{
    const previous=menu;
    const result=await rpc('key');
    if(result){config=result;if(previous==='ai'&&video)aiDialog();else settings();toast('API 키를 등록했습니다.');}
    break;
  }
  case 'erase':config=await rpc('erase');settings();toast('키를 삭제했습니다.');break;
  case 'studio':await rpc('studio');break;
  case 'apply':{
    const name=$('model').value.trim()||Gemini.DEFAULT_MODEL;
    if(!/^gemini-[a-z0-9.\-]{1,70}$/.test(name)){toast('Gemini 모델 이름을 확인해 주세요.');break;}
    model=name;localStorage.setItem('model',model);closeSheet();toast('설정을 저장했습니다.');break;
  }
  case 'import':{
    const v=video;
    const text=await rpc('import');
    if(v===video && text!==false)newText(text);break;
  }
  case 'pasteText':showSheet('text','대사 붙여넣기','<p class="hint">각 대사 앞에 시작 시간이 있어야 합니다.</p><textarea rows="7" id="raw" aria-label="시간과 대사" placeholder="0:00 오늘의 강의를 시작합니다.&#10;0:04 첫 번째 주제입니다."></textarea><div class="row">'+act('pasteRaw','붙여넣기','secondary')+act('parse','적용')+'</div>');break;
  case 'pasteRaw':$('raw').value=await rpc('paste');break;
  case 'parse':if(!$('raw').value.trim())toast('시간과 대사를 먼저 입력해 주세요.');else newText($('raw').value);break;
  case 'font':showFont();break;
  case 'larger':setFont(font+1);break;
  case 'smaller':setFont(font-1);break;
  case 'search':search($('searchBox').hidden);break;
  case 'closeSearch':search(false);break;
  case 'follow':
    following=true;
    if(selected<0&&video.rows.length){
      const idx=video.rows.findIndex(r=>r.start>=at);
      const next=$('cues').children[idx===-1?video.rows.length-1:idx];if(next)next.scrollIntoView({block:'center'});
    }
    sync(true);break;
  case 'export':
    showSheet('export','스크립트 내보내기',choice('txt','file','텍스트 파일','TXT · 시간과 대사')+choice('srt','save','자막 파일','SRT · 시작 시간과 종료 시간')+choice('copy','copy','전체 복사','시간과 대사를 클립보드에 복사'));break;
  case 'txt':case 'srt':{
    const text=op==='srt'?Timeline.toSrt(video.rows):Timeline.toText(video.rows);
    if(await rpc('export',{name:'CueNote_'+video.id+'.'+op,text})){closeSheet();toast('파일을 저장했습니다.');}
    break;
  }
  case 'copy':await rpc('copy',{text:Timeline.toText(video.rows)});closeSheet();toast('대사를 복사했습니다.');break;
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-do]');
  if(b&&!b.disabled)action(b.dataset.do).catch(fail);
  else if(e.target===$('shade'))closeSheet();
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')back();});
$('urlForm').onsubmit=e=>{e.preventDefault();openLink();};
$('url').oninput=()=>$('urlError').hidden=true;
$('search').oninput=e=>{query=e.target.value.toLocaleLowerCase().trim();render();};
for(const event of ['touchmove','wheel'])$('cues').addEventListener(event,()=>{
  if(!video||!video.rows.length||query)return;
  following=false;$('follow').hidden=false;
},{passive:true});
window.addEventListener('resize',()=>{if(video&&following)sync(true);});
window.addEventListener('pagehide',()=>{if(video)save();});
const samples=[4,8,13,9,5,10,23,27,19,13,20,33,39,23,12,8,9,18,23,35,52,39,45,27,17,22,29,15,9,7,16,22,9,7,16,22,36,27,14,10,23,32,45,52,34,37,20,12,22,16,9,12,26,32,26,17,13,21,29,22,16,10,7,13,18,15,8,5];
for(let i=0;i<samples.length;i++){
  const bar=document.createElement('i');bar.style.height=samples[i]+'px';if(i/samples.length<.43)bar.className='past';$('waveform').append(bar);
}
$('waveform').append(document.createElement('span'));
setFont(font);historyList();
