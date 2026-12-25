'use strict';
// Keep a single ephemeral preview. Captured pixels never enter localStorage.
window.IconPanel = (() => {
  const fileInput = document.getElementById('iconFile');
  let serial = 0,
    current = null,
    pending = null;
  function reset() {
    clearTimeout(current?.timeout);
    current = null;
  }
  function leave() {
    const back = current?.options?.back;
    reset();
    if (back) back();
    else closeSheet();
  }
  function launch(label) {
    return btn(
      'iconScan',
      icon('scan', 17) + ' ' + (label || (live ? '선출 화면 인식' : '선출 화면 불러오기')),
      'wide pv-launch',
    );
  }
  function fail(message) {
    if (!current) return;
    clearTimeout(current.timeout);
    current.processing = true;
    sheet(
      'iconError',
      '선출 화면을 확인하세요',
      `<div class="si">
    <p role="alert">${h(message)}</p>
    <small>게임을 가로로 열고 오른쪽 상대 아이콘과 타입 표시 여섯 칸을 모두 보이게 해 주세요. 공유가 중단됐거나 화면이 검게 보이면 앱에서 공유를 다시 시작하세요.</small>
    ${btn('iconAgain', live ? '화면 다시 인식' : '다른 캡처 선택', 'wide primary')}
    ${btn('iconManual', '상대 이름 직접 입력', 'wide soft')}</div>`,
    );
  }
  function waiting(msg) {
    sheet(
      'iconWait',
      '선출 화면 인식',
      `<div class="pv-working" role="status">${icon('scan', 31)}<p>${h(msg)}</p></div>${btn('back', '취소', 'wide soft')}`,
    );
  }
  function start(options = {}) {
    reset();
    const id = ++serial;
    current = { id, options, processing: false };
    el('toast').classList.remove('up');
    waiting(live ? '플로팅 창을 잠시 숨기고 화면을 읽습니다.' : '선출 화면을 불러오고 있습니다.');
    return id;
  }
  function request(options = {}) {
    if (!live) {
      pending = options;
      fileInput.click();
      return;
    }
    const id = start(options);
    if (!native?.requestPreview) return fail('화면 공유가 연결되지 않았습니다.');
    current.timeout = setTimeout(() => window.previewFailure(id), 4800);
    try {
      native.requestPreview(id);
    } catch {
      window.previewFailure(id);
    }
  }
  function valid(id) {
    return current?.id === id && modal === 'iconWait';
  }
  window.previewFailure = (id) => {
    if (valid(id) && !current.processing)
      fail('새 화면을 받지 못했습니다. 선출 화면을 연 뒤 다시 시도하세요.');
  };
  window.previewFrame = (id, encoded) => {
    if (!valid(id) || current.processing) return;
    if (!encoded || typeof encoded !== 'string') return window.previewFailure(id);
    read(id, 'data:image/jpeg;base64,' + encoded);
  };
  const tick = () => new Promise((resolve) => setTimeout(resolve, 16));
  async function read(id, url) {
    clearTimeout(current.timeout);
    current.processing = true;
    try {
      waiting('상대 아이콘 여섯 개를 비교하고 있습니다.');
      const image = new Image();
      image.src = url;
      await image.decode();
      await tick();
      if (!valid(id)) return;
      const k = Math.min(1, 1440 / Math.max(image.naturalWidth, image.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(image.naturalWidth * k);
      c.height = Math.round(image.naturalHeight * k);
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(image, 0, 0, c.width, c.height);
      const data = PreviewVision.scan(ctx.getImageData(0, 0, c.width, c.height));
      if (!data) return fail('오른쪽에서 상대 여섯 칸을 찾지 못했습니다. 선출 중인 화면인지 확인하세요.');
      current.rows = data.rows;
      const mini = document.createElement('canvas');
      mini.width = mini.height = 72;
      for (let row of current.rows) {
        const { x, y, side } = row.rect;
        mini.getContext('2d').drawImage(c, x - side / 2, y - side / 2, side, side, 0, 0, 72, 72);
        row.thumb = mini.toDataURL('image/jpeg', 0.9);
      }
      c.width = c.height = 1;
      if (!valid(id)) return;
      if (data.ok && S.team.length >= 3) rankPreview();
      else review();
    } catch (e) {
      if (valid(id)) fail('이미지를 분석할 수 없습니다. 가로 화면 캡처로 다시 시도하세요.');
    }
  }
  fileInput.onchange = async () => {
    const f = fileInput.files?.[0];
    fileInput.value = '';
    const options = pending || {};
    pending = null;
    if (!f || live) return;
    if (f.size > 30000000) return tip('30MB 이하의 캡처를 선택하세요.');
    const id = start(options),
      url = URL.createObjectURL(f);
    try {
      await read(id, url);
    } finally {
      URL.revokeObjectURL(url);
    }
  };
  function review() {
    if (!current?.rows) return;
    const rows = current.rows;
    const uncertain = rows.filter((r) => !r.ok).length;
    const shortage = S.team.length < 3;
    sheet(
      'iconReview',
      '상대 6마리 확인',
      `<div class="pv-review">
  <p>${uncertain ? '표시된 ' + uncertain + '칸을 확인하세요. 이름을 눌러 수정할 수 있습니다.' : '아이콘과 이름이 다르면 해당 칸을 누르세요.'}</p>
  <div class="pv-slots">${rows
    .map((r, i) =>
      btn(
        'iconEdit',
        `<img src="${r.thumb}" width="42" height="42" alt=""><span><small>${i + 1}번 · ${r.ok ? (r.edited ? '수정됨' : '인식됨') : '확인 필요'}</small><strong>${h(pn(r.name) || '이름 선택')}</strong></span>${icon('edit', 13)}`,
        'pv-slot' + (r.ok ? '' : ' pv-warn'),
        i,
      ),
    )
    .join('')}</div>
  ${shortage ? '<p>내 파티에 세 마리 이상 등록해 주세요.</p>' : btn('iconRank', '이 명단으로 선출 추천', 'wide primary')}
  <div class="pair">${btn('iconAgain', live ? '다시 인식' : '다른 캡처', 'soft')}${btn('iconManual', '직접 입력', 'soft')}</div>
  <small>색이 다른 모습과 폼은 다시 확인해 주세요. 개굴닌자의 유대변화 여부는 아이콘으로 구별되지 않습니다.</small></div>`,
    );
  }
  function edit(i) {
    if (!current?.rows?.[i]) return;
    const row = current.rows[i],
      used = new Set(current.rows.filter((_, j) => j !== i).map((r) => sp(r.name)?.num));
    const list = d.species.filter((p) => !p.mega && !used.has(p.num)).map((p) => p.name);
    const change = (n) => {
      row.name = n;
      row.ok = row.edited = true;
      review();
    };
    pick('species', '상대 ' + (i + 1) + '번 수정', list, row.name, change, review);
    const initial = row.choices
      .map((c) => list.indexOf(c.name))
      .filter((k) => k >= 0 && list[k] !== row.name)
      .slice(0, 3);
    if (initial.length)
      el('search').insertAdjacentHTML(
        'afterend',
        `<div class="pv-alts">${initial.map((k) => btn('pick', h(pn(list[k])), 'sub', k)).join('')}</div>`,
      );
  }
  function rankPreview() {
    if (!current?.rows) return;
    const names = current.rows.map((r) => r.name);
    if (names.some((n) => !sp(n)) || new Set(names.map((n) => sp(n).num)).size !== 6)
      return tip('서로 다른 포켓몬 여섯 마리를 확인하세요.');
    if (busy) {
      const target = current;
      return setTimeout(() => {
        if (current === target) rankPreview();
      }, 40);
    }
    TrioPanel.open(names, current.options.enabled ?? S.forecastOn, review, true);
  }
  function summary(preview) {
    return `<button class="pv-opponents" data-a="iconReview"><span><b>상대 6마리</b> · 수정</span> ${preview.map((n) => h(pn(n))).join(' · ')}</button>${preview.includes('Greninja') ? '<small>개굴닌자는 일반 형태로 계산했습니다. 유대변화는 상대 수정에서 선택하세요.</small>' : ''}`;
  }
  return {
    launch,
    request,
    summary,
    reset,
    leave,
    back() {
      if (!['iconError', 'iconWait', 'iconReview'].includes(modal)) return false;
      leave();
      return true;
    },
    commands: {
      iconScan: () => request(),
      iconAgain: () => request(current?.options),
      iconManual: () => {
        const names = current?.rows?.map((r) => r.name).filter(Boolean);
        const options = current?.options;
        reset();
        ForecastPanel.fromScan(names, options?.enabled);
      },
      iconEdit: (i) => edit(+i),
      iconRank: rankPreview,
    },
  };
})();
