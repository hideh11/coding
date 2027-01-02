'use strict';
const $ = (id) => document.getElementById(id);
let secret = location.hash.slice(1);
if (secret) history.replaceState(null, '', '/');
try {
  if (secret) sessionStorage.setItem('panel', secret);
  else secret = sessionStorage.getItem('panel') || '';
} catch {}
let quality = 'balanced',
  tab = 'pair',
  devices = [],
  pick = '',
  closed = false,
  busy = false;
let last = null,
  polling = false,
  pendingList = 0,
  seq = 0,
  failures = 0,
  userChanged = false;
let qrShown = false;
let pollTimer;
const manualIP = $('address');
const qualityText = {
  light: '긴 변 최대 1,024px · 30fps · 3Mbps',
  balanced: '긴 변 최대 1,600px · 60fps · 6Mbps',
  sharp: '긴 변 최대 2,400px · 60fps · 12Mbps',
};
function message(text = '', type = '') {
  $('message').textContent = text;
  $('message').className = type;
  $('message').hidden = !text;
}
function closeUI(exit) {
  closed = true;
  secret = '';
  $('code').value = '';
  drawQR(null);
  try {
    sessionStorage.removeItem('panel');
  } catch {}
  if ($('guide').open) $('guide').close();
  for (const id of ['panel', 'tips', 'quit', 'guideBtn']) $(id).hidden = true;
  document.body.classList.remove('online');
  $('heading').textContent = exit ? 'WiView를 종료했습니다' : '설정 창이 만료되었습니다';
  $('status').textContent = '세션 종료';
  $('subtitle').textContent = exit
    ? '브라우저 탭을 닫고 휴대폰의 무선 디버깅을 꺼 주세요.'
    : 'WiView 실행 파일을 다시 열어 주세요.';
}
async function api(action, fields = {}) {
  const res = await fetch('/api', {
    method: 'POST',
    credentials: 'omit',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', 'X-WiView': secret },
    body: JSON.stringify({ action, ...fields }),
  });
  if (res.status === 403) {
    closeUI(false);
    throw Error('설정 창이 만료되었습니다.');
  }
  if (!res.ok) throw Error('요청을 처리할 수 없습니다. 입력을 확인하세요.');
  const data = await res.json();
  if (data.error) throw Error(data.error);
  return data;
}
function setBusy(on) {
  busy = on;
  $('connection').disabled = on;
  for (const id of ['stop', 'disconnectLive', 'retry', 'quit']) $(id).disabled = on;
  $('settings').disabled = on || !!last?.playing;
}
function choose(next) {
  tab = next;
  for (const b of document.querySelectorAll('[data-tab]')) {
    const current = b.dataset.tab === tab;
    b.setAttribute('aria-pressed', String(current));
    $(b.dataset.tab).hidden = !current;
  }
  if (tab !== 'pair') $('code').value = '';
}
function drawQR(rows) {
  const canvas = $('qrCode');
  if (!rows) {
    canvas.width = 0;
    canvas.height = 0;
    canvas.hidden = true;
    qrShown = false;
    return;
  }
  if (qrShown) return;
  const scale = Math.max(1, Math.floor(230 / rows.length));
  canvas.width = canvas.height = scale * rows.length;
  const g = canvas.getContext('2d');
  g.fillStyle = 'white';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = 'black';
  rows.forEach((row, y) =>
    [...row].forEach((v, x) => {
      if (v === '1') g.fillRect(scale * x, scale * y, scale, scale);
    }),
  );
  canvas.hidden = false;
  qrShown = true;
}
function renderDevices() {
  const list = $('devices');
  list.replaceChildren();
  if (!devices.some((d) => d.serial === pick)) pick = '';
  if (!devices.length) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = '자동으로 연결된 휴대폰이 없습니다.';
    list.append(empty);
  } else {
    for (const d of [...devices, { serial: '', model: 'IP 주소로 직접 연결' }]) {
      const row = document.createElement('div'),
        label = document.createElement('label');
      const name = document.createElement('span'),
        radio = document.createElement('input');
      row.className = 'device';
      radio.type = 'radio';
      radio.name = 'target';
      radio.value = d.serial;
      radio.checked = pick === d.serial;
      radio.onchange = () => {
        pick = d.serial;
        userChanged = true;
        toggleManual();
      };
      name.textContent = d.model;
      label.append(radio, name);
      row.append(label);
      if (d.serial) {
        const small = document.createElement('small');
        small.textContent = d.serial;
        name.append(small);
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'link';
        remove.textContent = '연결 끊기';
        remove.onclick = () => disconnect(d.serial, false);
        row.append(remove);
      }
      list.append(row);
    }
  }
  toggleManual();
}
function toggleManual() {
  $('manual').hidden = !!pick;
  manualIP.disabled = !!pick;
  manualIP.required = !pick;
}
async function refresh(auto = false) {
  const list = await api('list');
  devices = list.devices || [];
  if (auto && !userChanged && devices.length) {
    choose('again');
    if (devices.length === 1) pick = devices[0].serial;
  }
  renderDevices();
}
function update(s) {
  const old = last;
  last = s;
  $('loading').hidden = s.ready;
  $('ready').hidden = !s.ready;
  $('phase').textContent = s.problem || s.phase;
  $('retry').hidden = !s.problem;
  $('progress').hidden = !!s.problem;
  if (s.progress > 0) $('progress').value = s.progress;
  else $('progress').removeAttribute('value');
  $('downloadTip').textContent = s.problem
    ? '오프라인 설치용 파일 이름은 scrcpy-win64-v5.2.zip입니다.'
    : '처음 실행할 때 GitHub에서 공식 scrcpy 5.2를 받습니다. 약 11.6 MB이며 다음부터는 저장된 파일을 사용합니다.';
  $('connection').hidden = !!s.playing;
  $('live').hidden = !s.playing;
  $('settings').disabled = busy || !!s.playing;
  $('activePhone').textContent = devices.find((d) => d.serial === s.playing)?.model || s.playing;
  $('status').textContent = s.playing
    ? '미러링 실행 중'
    : s.scanning
      ? '스캔 대기 중'
      : s.ready
        ? '연결 대기 중'
        : s.problem
          ? '도구 확인 필요'
          : '도구 준비 중';
  $('heading').textContent = s.playing ? '휴대폰 화면 미러링' : '휴대폰 화면을 PC에서';
  $('subtitle').textContent = s.playing
    ? '별도 창을 선택한 후 F11을 누르면 전체 화면으로 전환됩니다.'
    : '같은 Wi-Fi에 연결하고 휴대폰에서 무선 디버깅을 켜세요.';
  document.body.classList.toggle('online', !!s.playing);
  $('generate').textContent = s.scanning ? '스캔 취소' : 'QR 코드 만들기';
  $('qrHint').textContent = s.scanning
    ? s.qr
      ? '최대 90초 동안 유효합니다. 다른 사람에게 보여주지 마세요.'
      : '일회성 QR 코드를 준비하고 있습니다.'
    : '같은 Wi-Fi에서 기기 검색이 가능해야 합니다. 코드를 다른 사람에게 보여주지 마세요.';
  drawQR(s.qr);
  if (!old && s.scanning) choose('scan');
  if (s.qrError && s.qrError !== old?.qrError) message(s.qrError, 'error');
  if (s.ready && !old?.ready) {
    pendingList = 3;
  }
  if (!s.playing && (old?.playing || (s.notice && s.notice !== old?.notice))) {
    choose('again');
    pendingList = 1;
    message(
      s.notice || '미러링을 중지했습니다. 기기 연결은 별도로 끊을 수 있습니다.',
      s.notice ? 'error' : '',
    );
  }
  if (old && s.paired > old.paired) {
    userChanged = false;
    pick = '';
    pendingList = 3;
    choose('again');
    message('페어링을 마쳤습니다. 기기를 선택하거나 무선 디버깅 기본 화면의 연결 주소를 입력하세요.');
  }
  if (s.playing) message();
}
async function run(fn, waiting = '') {
  if (busy || closed) return;
  seq++;
  setBusy(true);
  message(waiting, 'waiting');
  try {
    await fn();
    if ($('message').className === 'waiting') message();
  } catch (e) {
    if (!closed)
      message(
        e instanceof TypeError ? 'WiView와 통신할 수 없습니다. 실행 상태를 확인하세요.' : e.message,
        'error',
      );
  } finally {
    setBusy(false);
    if (!polling && !closed) {
      clearTimeout(pollTimer);
      pollTimer = setTimeout(poll, 300);
    }
  }
}
async function poll() {
  if (closed) return;
  if (!busy && !polling) {
    polling = true;
    const stamp = seq;
    try {
      const s = await api('status');
      if (stamp === seq && !closed) {
        failures = 0;
        update(s);
        if (pendingList > 0 && !s.playing && !s.scanning) {
          pendingList--;
          const v = await api('list');
          if (stamp === seq && !closed) {
            devices = v.devices || [];
            if (!userChanged && devices.length) {
              choose('again');
              if (devices.length === 1) pick = devices[0].serial;
              pendingList = 0;
            }
            renderDevices();
          }
        }
      }
    } catch (e) {
      if (stamp === seq && !closed) {
        if (e instanceof TypeError) {
          if (++failures >= 3) closeUI(false);
        } else message(e.message, 'error');
      }
    } finally {
      polling = false;
    }
  }
  if (!closed)
    pollTimer = setTimeout(
      poll,
      !last?.ready || last?.scanning ? 550 : pendingList ? 1400 : last?.playing ? 1800 : 3500,
    );
}
function options() {
  return { quality, input: $('input').value, audio: $('audio').checked, top: $('topmost').checked };
}
function addressEl(el) {
  const value = el.value.trim();
  if (!/^\d{1,3}(?:\.\d{1,3}){3}:\d{1,5}$/.test(value)) {
    el.focus();
    throw Error('IP 주소 뒤에 콜론과 포트를 붙여 입력하세요. 예시 192.168.0.12:39531');
  }
  return value;
}
$('pair').onsubmit = (e) => {
  e.preventDefault();
  userChanged = true;
  run(async () => {
    const address = addressEl($('pairAddress'));
    const code = $('code').value;
    $('code').value = '';
    const s = await api('pair', { address, code });
    manualIP.value = address.split(':')[0] + ':';
    $('pairAddress').value = '';
    update(s);
    pendingList = 2;
    await refresh(true);
  }, '휴대폰에서 페어링을 확인하고 있습니다…');
};
$('again').onsubmit = (e) => {
  e.preventDefault();
  userChanged = true;
  pendingList = 0;
  run(async () => {
    const target = pick ? { serial: pick } : { address: addressEl(manualIP) };
    const s = await api('start', { ...target, options: options() });
    pick = s.playing;
    update(s);
  }, '기기 연결을 확인하고 미러링 창을 여는 중입니다…');
};
function disconnect(serial, stop) {
  run(async () => {
    if (stop) update(await api('stop'));
    await api('disconnect', { serial });
    pendingList = 0;
    userChanged = true;
    await refresh();
    message('연결을 끊었습니다. 자동 재연결을 막으려면 휴대폰에서 무선 디버깅을 끄세요.');
  }, '기기 연결을 끊고 있습니다…');
}
$('disconnectLive').onclick = () => disconnect(last.playing, true);
$('stop').onclick = () =>
  run(async () => {
    update(await api('stop'));
    await refresh();
  }, '미러링을 중지하고 있습니다…');
$('generate').onclick = () =>
  run(async () => {
    update(await api(last?.scanning ? 'cancelQR' : 'qr'));
  });
$('refresh').onclick = () =>
  run(async () => {
    await refresh(true);
    if (!devices.length) message('목록에 기기가 없으면 무선 디버깅의 연결 주소를 직접 입력하세요.');
  }, '연결된 기기를 확인하고 있습니다…');
$('retry').onclick = () => run(async () => update(await api('retry')));
$('quit').onclick = () =>
  run(async () => {
    await api('quit');
    closeUI(true);
  });
for (const el of [$('pairAddress'), $('code'), manualIP])
  el.oninput = () => {
    userChanged = true;
    pendingList = 0;
  };
for (const b of document.querySelectorAll('[data-tab]'))
  b.onclick = () =>
    run(async () => {
      userChanged = true;
      pendingList = 0;
      if (b.dataset.tab !== 'scan' && last?.scanning) update(await api('cancelQR'));
      choose(b.dataset.tab);
      if (tab === 'again') await refresh();
    });
for (const b of document.querySelectorAll('[data-q]'))
  b.onclick = () => {
    quality = b.dataset.q;
    for (const v of document.querySelectorAll('[data-q]')) v.setAttribute('aria-pressed', String(v === b));
    $('qualityInfo').textContent = qualityText[quality];
  };
$('input').onchange = () => {
  $('keyboardHint').hidden = $('input').value !== 'uhid';
};
$('guideBtn').onclick = () => {
  $('guide').showModal();
  document.querySelector('.scroll').scrollTop = 0;
};
$('closeGuide').onclick = () => $('guide').close();
$('shortcuts').onclick = () => {
  $('guide').showModal();
  $('keys').scrollIntoView({ block: 'start' });
};
$('guide').onclick = (e) => {
  if (e.target === $('guide')) $('guide').close();
};
if (secret) poll();
else closeUI(false);
