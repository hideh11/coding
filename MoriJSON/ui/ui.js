'use strict';
const $ = (id) => document.getElementById(id);
const token = location.hash.slice(1) || sessionStorage.getItem('mori');
if (token) sessionStorage.setItem('mori', token);
history.replaceState(null, '', '/');
const num = (v) => Number(v || 0).toLocaleString('ko-KR');
const show = (id, visible) => {
  $(id).hidden = !visible;
};
const set = (id, text) => {
  $(id).textContent = text;
};
let state = { Phase: 'idle' },
  busy = false,
  closed = false,
  timer,
  version = 0;
const active = (s) => ['translate', 'scan'].includes(s.Phase);
const phases = {
  idle: '검사 전',
  scan: '검사 중',
  ready: '검사 완료',
  translate: '번역 중',
  partial: '일부 원문 유지',
  done: '저장 완료',
  cancelled: '작업 중지',
  error: '작업 오류',
};
async function api(Action, extra = {}) {
  if (!token) throw new Error('유효한 실행 주소가 아닙니다. MoriJSON을 다시 실행하세요.');
  let res;
  try {
    res = await fetch('/api', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ Action, ...extra }),
    });
  } catch {
    throw new Error('프로그램과 연결이 끊겼습니다. 실행 파일을 다시 열어 주세요.');
  }
  if (!res.ok) throw new Error((await res.text()).trim());
  return res.json();
}
function notes() {
  const cloud = $('engine').value === 'cloud',
    local = $('engine').value === 'local';
  set(
    'privacy',
    local
      ? '문구는 이 PC에서 번역합니다. 언어 팩을 처음 내려받을 때는 인터넷 연결이 필요합니다.'
      : '번역을 시작하면 대상 문구 전체가 Google로 전송됩니다. 민감한 정보가 있는 키는 미리 제외하세요.',
  );
  show('keyField', cloud);
  set(
    'engineHint',
    local
      ? 'API 키가 필요 없습니다. 작업을 마칠 때까지 이 탭을 열어 두세요.'
      : cloud
        ? '공식 API입니다. Google Cloud 사용량에 따라 요금이 발생할 수 있습니다.'
        : '비공식 연결로, 요청이 많으면 일시적으로 제한될 수 있습니다.',
  );
  set(
    'kanjiHint',
    $('kanji').checked
      ? '‘設定’ 같은 단어와 중국어 문구도 선택될 수 있습니다.'
      : '히라가나 또는 가타카나가 있는 문구만 번역합니다.',
  );
  if (!cloud) $('key').value = '';
}
function populate(s) {
  if (!s.Root && !s.Options?.Engine) return;
  $('path').value = s.Root;
  $('recursive').checked = s.Options.Recursive;
  $('kanji').checked = s.Options.Kanji;
  $('skip').value = (s.Options.SkipKeys || []).join(', ');
  $('engine').value = s.Options.Engine;
  notes();
}
function message(m) {
  show('message', !!m);
  set('message', m || '');
}
function renderFailures(s) {
  const partial = s.Phase === 'partial';
  show('failure', partial);
  if (!partial) {
    $('failureDetails').open = false;
    $('failureList').replaceChildren();
    return;
  }
  set(
    'failureSummary',
    '번역 실패 ' + num(s.Untranslated) + '개 · 파일 ' + num(s.PartialFiles) + '개에 원문 유지',
  );
  const rows = s.FailureSample || [];
  show('failureDetails', rows.length > 0);
  set(
    'failureTitle',
    '실패한 문구와 파일 경로 보기' +
      (s.Untranslated > rows.length ? ' · 첫 ' + num(rows.length) + '개' : ''),
  );
  $('failureList').replaceChildren(
    ...rows.map(({ Path, Source }) => {
      const li = document.createElement('li'),
        file = document.createElement('small'),
        text = document.createElement('span');
      file.textContent = Path;
      text.lang = 'ja';
      text.textContent = Source;
      li.append(file, text);
      return li;
    }),
  );
  const engine = s.Options.Engine;
  set(
    'retryHint',
    (engine === 'local' ? '실패한 문구만 이 PC에서 다시 번역합니다. ' : '실패한 문구만 Google에 다시 보냅니다. ') +
      (engine === 'cloud' ? 'Cloud API 키를 다시 입력하세요. ' : '') +
      '이전 번역과 합쳐 새 폴더에 저장합니다. 다시 검사하거나 종료하면 재시도 기록이 사라집니다.',
  );
}
let prevRows = '';
function render(s) {
  state = s;
  const working = active(s),
    done = s.Phase === 'done',
    partial = s.Phase === 'partial',
    retrying = s.Phase === 'translate' && s.Retrying,
    ready = s.Phase === 'ready',
    idle = s.Phase === 'idle',
    err = s.Phase === 'error',
    retry = ['error', 'cancelled'].includes(s.Phase) && !!s.ID;
  let status = retrying ? '재시도 중' : phases[s.Phase];
  if ((done || partial) && (s.Failed || s.Blocked)) status = s.Done ? '일부 저장' : '저장 실패';
  set('phase', status);
  $('phase').dataset.type =
    partial || s.Failed || s.Blocked || err || s.Phase === 'cancelled' ? 'warn' : idle ? '' : 'good';
  document.title = working ? status + ' · MoriJSON' : 'MoriJSON · 일본어 JSON 번역기';
  $('inputs').disabled = working || busy;
  $('quit').disabled = working || busy;
  $('stop').disabled = busy;
  show('stop', working);
  show('start', !working && !done);
  $('start').disabled = busy || !s.ID;
  set('startText', partial ? '실패한 문구만 재시도' : retry ? '이전 번역을 재사용해 재시도' : '한국어로 번역');
  show('open', !!s.Output && !working);
  $('open').classList.toggle('primary', !partial);
  show('notice', !done && !partial && !working);
  set('files', idle ? '–' : num(s.Files));
  show('scope', !!s.Report);
  if (s.Report) {
    set('scopePath', s.Root);
    set(
      'scopeDetail',
      s.Single
        ? '파일 한 개만 검사'
        : '폴더 ' +
            num(s.Folders) +
            '개 · ' +
            (s.Options.Recursive ? '하위 폴더 포함' : '현재 폴더만') +
            ' · 다른 형식 ' +
            num(s.Other) +
            '개',
    );
    const hints = [];
    if (s.Blocked) hints.push('접근할 수 없는 경로 ' + num(s.Blocked) + '개');
    if (s.Omitted) hints.push('선택하지 않은 하위 폴더 ' + num(s.Omitted) + '개');
    if (s.Similar) hints.push('확장자가 다른 유사 파일 ' + num(s.Similar) + '개');
    if (s.Skipped > s.Blocked) hints.push('링크·특수 항목 ' + num(s.Skipped - s.Blocked) + '개');
    show('skipHint', hints.length > 0);
    set('skipHint', hints.join(' · '));
    show('include', s.Omitted > 0 && !working);
    $('include').disabled = busy;
  }
  set('values', idle ? '–' : num(s.Values));
  set('unique', idle ? '–' : num(s.Unique));
  show('empty', !s.Samples?.length && !working);
  if (!s.Samples?.length) {
    let title = '폴더나 JSON 파일을 선택하세요',
      desc = '번역할 문구와 예상 전송 글자 수를 확인할 수 있습니다.';
    if (ready) {
      if (!s.Files) {
        title = '검사 범위에서 JSON 파일을 찾지 못했습니다';
        desc = s.Omitted
          ? '하위 폴더를 포함해 다시 검사해 보세요.'
          : s.Blocked
            ? '파일 목록에서 접근 권한과 동기화 상태를 확인하세요.'
            : s.Similar
              ? '파일 목록에서 .json.txt 등 이중 확장자를 확인하세요.'
              : s.Skipped
                ? '링크나 정션 대신 원본 폴더를 선택하세요.'
                : '원본 경로와 실제 파일 확장자(.json)를 확인하세요.';
      } else if (s.Failed === s.Files) {
        title = 'JSON ' + num(s.Files) + '개를 찾았지만 읽거나 해석하지 못했습니다';
        desc = '파일 목록에서 인코딩이나 문법 오류를 확인하세요.';
      } else {
        title = 'JSON ' + num(s.Files) + '개에서 번역할 문구를 찾지 못했습니다';
        desc = '한자 포함 설정과 제외할 키를 확인하세요.';
      }
    } else if (err || s.Phase === 'cancelled') {
      title = '폴더 검사를 마치지 못했습니다';
      desc = '설정을 확인하고 다시 검사하세요.';
    }
    set('emptyTitle', title);
    set('emptyText', desc);
  }
  show('activity', working || !!s.Output);
  if (working || s.Output) {
    const scanning = s.Phase === 'scan';
    const total = retrying ? s.RetryTotal : s.Unique;
    const processed = retrying ? s.RetryDone : (s.Translated || 0) + (s.Untranslated || 0);
    const pc = total ? Math.min(100, Math.floor((100 * processed) / total)) : 0;
    set(
      'status',
      scanning
        ? s.Listing
          ? '폴더에서 JSON을 찾고 있습니다'
          : 'JSON 내용 검사 ' + num(s.Checked) + ' / ' + num(s.Files)
        : (retrying ? '실패 문구 재시도 ' : '문구 처리 ') +
            num(processed) + ' / ' + num(total) + ' · 파일 ' + num(s.Done) + '개 저장',
    );
    set('percent', scanning ? '' : pc + '%');
    if (scanning && (!s.Files || s.Listing)) $('bar').removeAttribute('value');
    else if (scanning) $('bar').value = (100 * s.Checked) / s.Files;
    else $('bar').value = pc;
    set('current', s.Current || '');
    show('tally', !scanning && !!(s.Untranslated || retrying || s.RetryTotal));
    set(
      'tally',
      '누적 번역 성공 ' + num(s.Translated) + '개 · 이번 실패 ' + num(s.Untranslated) + '개',
    );
  }
  show('samples', !!s.Samples?.length);
  set('sampleTitle', s.Unique > 10 ? '문구 미리보기 · 첫 10개' : '문구 미리보기');
  set('chars', '중복 제외 ' + num(s.Chars) + '자');
  const next = JSON.stringify(s.Samples);
  if (next !== prevRows) {
    prevRows = next;
    $('rows').replaceChildren();
    for (const sample of s.Samples || []) {
      const tr = document.createElement('tr');
      const from = document.createElement('td'),
        to = document.createElement('td'),
        file = document.createElement('small');
      file.textContent = sample.Path;
      file.title = sample.Path;
      from.append(file, document.createTextNode(sample.Source));
      if (sample.Failed) {
        to.dataset.warn = '';
        to.textContent = '원문 유지';
      } else to.textContent = sample.Target || '–';
      tr.append(from, to);
      $('rows').append(tr);
    }
  }
  renderFailures(s);
  show('issues', !!(s.Failed || s.Skipped));
  if (s.Failed || s.Skipped) {
    set('issueTitle', '파일 오류 ' + num(s.Failed) + '개 · 건너뛴 경로 ' + num(s.Skipped) + '개');
    const list = (s.Issues || []).slice();
    if (s.Failed + s.Skipped > 100)
      list.push('이 영역에는 처음 100건만 표시합니다. 검사 내역은 파일 목록에서 확인하세요.');

    $('issueList').replaceChildren(
      ...list.map((text) => {
        const li = document.createElement('li');
        li.textContent = text;
        return li;
      }),
    );
  }
  show('output', !!s.Output && !working);
  set('outPath', s.Output || '');
  message(
    (s.Message || '') +
      (retry && s.Translated ? ' 재시도하면 이미 받은 번역을 재사용해 새 폴더에 저장합니다.' : ''),
  );
}
function invalidate() {
  if (active(state) || closed) return;
  version++;
  notes();
  sessionStorage.setItem('moriDraft', JSON.stringify(scanParameters()));
  render({ Phase: 'idle' });
  schedule();
}
function schedule() {
  clearTimeout(timer);
  if (!closed) timer = setTimeout(refresh, active(state) ? 400 : 25000);
}
async function refresh(initial = false) {
  const v = version;
  try {
    const s = await api('status');
    if (v !== version || closed || busy) return;
    if (initial && !active(s) && sessionStorage.getItem('moriDraft')) {
      const draft = JSON.parse(sessionStorage.getItem('moriDraft'));
      populate(draft);
      version++;
      render({ Phase: 'idle' });
      return;
    }
    if (initial || active(state) || active(s)) {
      populate(s);
      render(s);
    }
    if (initial && s.Phase === 'translate' && s.Options.Engine === 'local' && !translator) {
      await action('cancel');
    }
  } catch (e) {
    if (v === version && !closed) message(e.message);
  } finally {
    schedule();
  }
}
async function action(name, params = {}) {
  if (busy || closed) return;
  version++;
  busy = true;
  clearTimeout(timer);
  render(state);
  message('');
  const picking = name === 'pick' || name === 'pickFile';
  let picked = false;
  show('pickHelp', picking);
  let error;
  try {
    const s = await api(name, params);
    if (picking) {
      if (s.Path) {
        $('path').value = s.Path;
        picked = true;
        state = { Phase: 'idle' };
      }
    } else if (name === 'quit') {
      closed = true;
      sessionStorage.removeItem('moriDraft');
      sessionStorage.removeItem('mori');
      $('main').className = 'wrap closed';
      const title = document.createElement('h1'),
        desc = document.createElement('p');
      title.textContent = 'MoriJSON을 종료했습니다';
      desc.textContent = '이 탭을 닫아도 됩니다.';
      $('main').replaceChildren(title, desc);
      set('online', '실행 종료');
      show('quit', false);
    } else {
      state = s;
      if (name === 'scan') sessionStorage.removeItem('moriDraft');
      if (name === 'start') $('key').value = '';
    }
  } catch (e) {
    error = e.message;
  } finally {
    busy = false;
    if (!closed) {
      show('pickHelp', false);
      render(state);
      if (error) message(error);
      if (!error && ['scan', 'start'].includes(name) && matchMedia('(max-width:760px)').matches)
        document.querySelector('.results').scrollIntoView({ behavior: 'smooth' });
      schedule();
    }
  }
  if (picked && !closed) $('scan').click();
}
for (const id of ['path', 'skip', 'engine', 'recursive', 'kanji'])
  $(id).addEventListener('input', invalidate);
$('pick').onclick = () => action('pick');
$('pickFile').onclick = () => action('pickFile');
$('include').onclick = () => {
  $('recursive').checked = true;
  invalidate();
  $('scan').click();
};
$('scan').onclick = () => {
  if (!$('path').value.trim()) {
    $('path').focus();
    message('원본 폴더나 JSON 파일을 선택하거나 전체 경로를 입력하세요.');
    return;
  }
  action('scan', scanParameters());
};
function scanParameters() {
  return {
    Root: $('path').value,
    Options: {
      Recursive: $('recursive').checked,
      Kanji: $('kanji').checked,
      SkipKeys: $('skip')
        .value.split(',')
        .map((x) => x.trim())
        .filter(Boolean),
      Engine: $('engine').value,
    },
  };
}
$('path').onkeydown = (e) => {
  if (e.key === 'Enter') $('scan').click();
};
$('start').onclick = async () => {
  const cloud = $('engine').value === 'cloud';
  if (cloud && !$('key').value.trim()) {
    $('key').focus();
    message('공식 서비스를 사용하려면 Google Cloud API 키를 입력하세요.');
    return;
  }
  const local = $('engine').value === 'local';
  if (local && !(await prepareLocal())) return;
  const id = state.ID;
  await action('start', { ID: id, Key: cloud ? $('key').value.trim() : '' });
  if (local && state.Phase === 'translate') void runLocal(id);
};
$('stop').onclick = () => {
  if (preparing) preparing.abort();
  else action('cancel');
};
$('open').onclick = () => action('open');
$('quit').onclick = () => action('quit');
window.addEventListener('beforeunload', (e) => {
  if (active(state)) {
    e.preventDefault();
    e.returnValue = '';
  }
});

// The browser model is optional. Never redirect its inputs to a web service.
const pair = { sourceLanguage: 'ja', targetLanguage: 'ko' };
let translator = null,
  preparing = null,
  sequence = 0;
async function detectLocal() {
  const option = $('engine').querySelector('[value=local]');
  let supported = false;
  try {
    supported =
      'Translator' in self &&
      (await Promise.race([
        Translator.availability(pair),
        new Promise((resolve) => setTimeout(() => resolve('unavailable'), 8000)),
      ])) !== 'unavailable';
  } catch {}
  option.disabled = !supported;
  option.textContent = supported ? '브라우저 내장 번역 · PC에서 처리' : '브라우저 내장 번역 · 사용 불가';
  if (!closed && supported && version === 0 && state.Phase === 'idle') $('engine').value = 'local';
  if (!closed) notes();
}
async function prepareLocal() {
  if (translator) return true;
  if (preparing || busy) return false;
  preparing = new AbortController();
  busy = true;
  const previous = state;
  render({ ...state, Phase: 'translate' });
  $('stop').disabled = false;
  set('phase', '언어 팩 준비 중');
  set('status', '브라우저 번역기를 준비하고 있습니다');
  set('percent', '');
  $('bar').removeAttribute('value');
  let err;
  try {
    const device = await Translator.create({
      ...pair,
      signal: preparing.signal,
      monitor: (m) => {
        m.addEventListener('downloadprogress', (e) => {
          if (!preparing) return;
          set('status', '언어 팩 다운로드');
          const value = Math.round(e.loaded * 100);
          set('percent', value + '%');
          $('bar').value = value;
        });
      },
    });
    if (preparing.signal.aborted) device.destroy();
    else translator = device;
  } catch {
    if (!preparing.signal.aborted)
      err =
        '언어 팩을 준비하지 못했습니다. 브라우저와 인터넷 연결을 확인하거나 다른 서비스를 선택해 다시 검사하세요.';
  } finally {
    busy = false;
    preparing = null;
    render(previous);
    if (err) message(err);
  }
  return !!translator;
}
const utf8 = new TextEncoder();
// Preserve the position of a failed phrase. The server validates every slot again.
function localResult(value) {
  if (typeof value !== 'string' || value.length > 8192 || !value.trim()) return '';
  for (const ch of value) {
    const r = ch.codePointAt(0);
    if (
      r < 32 || (r >= 127 && r <= 159) || (r >= 0xd800 && r <= 0xdfff) ||
      r === 0x2028 || r === 0x2029 || r === 0xfffd
    ) return '';
  }
  return utf8.encode(value).length <= 8192 ? value : '';
}
async function runLocal(ID) {
  const mine = ++sequence;
  const current = () => !closed && sequence === mine && state.Phase === 'translate' && state.ID === ID;
  while (current()) {
    try {
      const { Ticket, Texts, Closed } = await api('next', { ID });
      if (Closed || !current()) return;
      if (!Ticket) {
        await new Promise((done) => setTimeout(done, 45));
        continue;
      }
      let Failed = false;
      const Results = [];
      for (const text of Texts) {
        if (!current()) return;
        try {
          Results.push(localResult(await translator.translate(text)));
        } catch (error) {
          if (!current()) return;
          // A destroyed or revoked translator must be recreated by a user action.
          if (!translator || ['InvalidStateError', 'NotAllowedError', 'SecurityError'].includes(error?.name)) {
            Failed = true;
            try {
              translator?.destroy();
            } catch {}
            translator = null;
            break;
          }
          Results.push('');
        }
      }
      if (!current()) return;
      const reply = await api('reply', { ID, Ticket, Results, Failed });
      if (reply.Closed || Failed) return;
    } catch {
      if (!current()) return;
      await new Promise((done) => setTimeout(done, 500));
    }
  }
}
let records = [],
  page = 0;
const pageSize = 50;
function showPage() {
  const term = $('search').value.trim().toLowerCase(),
    kind = $('kind').value;
  const list = records.filter((row) => {
    const json = ['empty', 'match', 'error'].includes(row.Kind);
    const ok =
      kind === 'all' || (kind === 'json' && json) || (kind === 'skipped' && !json) || kind === row.Kind;
    return ok && row.Path.toLowerCase().includes(term);
  });
  const count = list.length,
    start = page * pageSize,
    end = Math.min(start + pageSize, count);
  $('fileRows').replaceChildren(
    ...list.slice(start, end).map((row) => {
      const tr = document.createElement('tr'),
        path = document.createElement('td'),
        status = document.createElement('td');
      path.textContent = row.Path;
      status.textContent = row.Kind === 'match' ? '번역 대상 ' + num(row.Values) + '개' : row.Detail;
      if (!['match', 'empty'].includes(row.Kind)) status.dataset.warn = '';
      tr.append(path, status);
      return tr;
    }),
  );
  $('previous').disabled = page === 0;
  $('nextPage').disabled = end >= count;
  set(
    'fileTotal',
    count ? num(start + 1) + '~' + num(end) + ' / ' + num(count) + '개' : '일치하는 항목이 없습니다.',
  );
  document.querySelector('.records').scrollTop = 0;
}
$('showFiles').onclick = async () => {
  const id = state.Report;
  try {
    const rows = await api('files', { ID: id });
    if (closed || state.Report !== id) return;
    records = rows || [];
    page = 0;
    $('search').value = '';
    $('kind').value = 'all';
    set('listPath', state.Root);
    showPage();
    $('fileDialog').showModal();
  } catch (e) {
    if (!closed) message(e.message);
  }
};
$('closeFiles').onclick = () => $('fileDialog').close();
$('fileDialog').onclose = () => {
  records = [];
  $('fileRows').replaceChildren();
};
$('previous').onclick = () => {
  page--;
  showPage();
};
$('nextPage').onclick = () => {
  page++;
  showPage();
};
$('search').oninput = $('kind').onchange = () => {
  page = 0;
  showPage();
};
notes();
refresh(true);
detectLocal();
