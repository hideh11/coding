'use strict';
// The forecast is independent of the user's policy file. Keep the preview and
// observed opponents with this battle, but carry the on/off choice across teams.
window.ForecastPanel = (() => {
  const dex = (n) => sp(n)?.num;
  const names = (raw) => {
    const unique = new Map();
    for (const n of Array.isArray(raw) ? raw : []) if (dex(n)) unique.set(dex(n), n);
    return [...unique.values()].slice(0, 6);
  };
  function observed(seen, foe) {
    const unique = new Map();
    for (const p of Object.values(seen || {})) {
      const n = dex(p?.species);
      // A still-healthy snapshot under a base/Mega alias must not replace
      // a knockout when reloading a battle or changing the active slot.
      if (n && n !== dex(foe?.species) && !BattleState.dead(unique.get(n))) unique.set(n, p);
    }
    return Object.fromEntries([...unique.values()].map((p) => [p.species, p]));
  }
  function context() {
    const { team, active, foe, field, model, seen, preview } = S;
    const result = { team, active, foe, field, model, seen, preview, lastFoe: S.tracker?.lastFoe };
    // Never persist an unconfirmed KO. Suppress just that reserve while
    // awaiting confirmation, keeping its place among the three participants.
    for (const p of TrackPanel.pendingBench()) {
      const paused = { ...p, hpPercent: null, currentHP: undefined, pendingFaint: true };
      const i = team.indexOf(p);
      if (i >= 0) {
        if (result.team === team) result.team = team.slice();
        result.team[i] = paused;
      } else result.seen = { ...result.seen, [p.species]: paused };
    }
    return result;
  }
  function apply(ranked, ctx) {
    if (!ranked.actions.length) return ranked;
    try {
      return TurnForecast.apply(ranked, ctx, S.forecastOn);
    } catch {
      // Keep the original action scores and personal logging available.
      return { ...ranked, forecast: null, forecastFailed: true };
    }
  }
  const percent = (v) =>
    v > 0 && v < 0.0005 ? '<0.1%' : v < 1 && v >= 0.9995 ? '>99.9%' : +(v * 100).toFixed(1) + '%';
  function compact(f) {
    return f ? h(`교체 예상 ${percent(f.p)}${f.enabled ? ' · 반영 중' : ''} · `) : '';
  }
  function distribution(f) {
    const parts = [
      ['swap', '직접 교체', f.p],
      ['pivot', '교체기', f.pivot],
      ['attack', '공격기', f.attack],
      ['status', '변화기', f.status],
    ];
    return `<div class="fc-band" aria-hidden="true">${parts
      .map(([key, , p]) => `<i class="fc-${key}" style="width:${(100 * p).toFixed(4)}%"></i>`)
      .join('')}</div>
      <div class="fc-shares">${parts
        .map(([key, name, p]) => `<span><i class="fc-${key}"></i>${name}<b>${percent(p)}</b></span>`)
        .join('')}</div>`;
  }
  function replaceExample(preview) {
    return S.source === '예시' && preview.length === 6 && !preview.some((n) => dex(n) === dex(S.foe.species));
  }
  function mismatch(preview, seen) {
    const known = names([replaceExample(preview) ? '' : S.foe.species, ...Object.keys(seen)]);
    if (known.length > 3) return '출전 기록이 세 마리를 넘습니다. 잘못 인식한 상대를 삭제하세요.';
    if (preview.length === 6 && known.some((n) => !preview.some((p) => dex(p) === dex(n))))
      return '상대 파티와 출전 기록이 다릅니다. 이름을 확인하세요.';
    return '';
  }
  function summary(f) {
    const status = f?.enabled ? '교체 예측 반영 중' : S.forecastOn ? '교체 예측 대기' : '교체 예측 보기 전용';
    let body = '';
    if (f) {
      body += distribution(f);
      if (!f.complete) {
        body += `<small>현재 대면과 출전 기록만으로 추정했습니다. 상대 6마리를 입력하거나 3마리가 모두 등장하면 교체 대상을 예측합니다.</small>`;
      } else if (f.targets.length && f.p > 0) {
        const top = f.targets[0];
        const more = f.targets
          .slice(1)
          .map((t) => `<span>${h(pn(t.species))} ${percent(t.prob)}</span>`)
          .join('');
        body += `<div class="fc-target"><span>직접 교체한다면</span><b>${h(pn(top.species))} ${percent(top.prob)}</b></div>
        ${more ? `<details><summary>나머지 교체 후보</summary><div class="fc-more">${more}</div></details>` : ''}`;
      } else if (!f.targets.length) body += f.reserve
        ? '<small>현재 상대는 직접 교체할 수 없습니다.</small>'
        : '<small>출전 기록상 교체 가능한 후속이 없습니다. 기절 확인이 필요한 후속도 잠시 제외합니다.</small>';
      if (f.enabled && f.changed)
        body += `<p class="fc-change">추천 변경 · ${h(f.before)} → ${h(result.actions[0].title)}</p>`;
    } else {
      const msg =
        mismatch(S.preview, S.seen) ||
        (result?.forecastFailed
          ? '예측을 계산하지 못했습니다. 기존 추천을 유지합니다.'
          : '양쪽 이름과 HP를 확인한 뒤 일반 턴에 예측합니다.');
      body = `<small>${h(msg)}</small>`;
    }
    return `<section class="card fc-card">
      <div class="row"><h2>상대 행동 예측</h2>${badge(status, f?.enabled ? 'green' : '')}</div>
      ${live && waiting && !held ? '' : RivalPanel.summary(result)}
      ${body}
      ${btn('fcOpen', icon('party', 16) + ' 상대 파티 · 선출 추천 <span>' + S.preview.length + '/6</span>' + icon('arrow', 14), 'fc-open')}
    </section>`;
  }

  let draft;
  function open() {
    draft = { preview: [...S.preview], bench: copy(Object.values(S.seen)), enabled: S.forecastOn };
    editor();
  }
  function past() {
    return Object.fromEntries(draft.bench.map((p) => [p.species, p]));
  }
  function editor() {
    const { preview, bench, enabled } = draft;
    const current = S.foe.species;
    const warn = mismatch(preview, past());
    const known = names([current, ...bench.map((p) => p.species)]);
    const canFill = preview.length < 6 && known.some((n) => !preview.some((s) => dex(n) === dex(s)));
    const namesGrid = Array.from({ length: 6 }, (_, i) => {
      const n = preview[i];
      return btn(
        'fcPick',
        n ? `<b>${i + 1}</b><span>${h(pn(n))}</span>${icon('edit', 14)}` : `${icon('plus', 15)} 추가`,
        n ? 'fc-slot has' : 'fc-slot',
        i,
      );
    }).join('');
    const rows = bench
      .map(
        (p, i) =>
          `<div class="fc-seen">
        ${btn('fcSeenPick', h(pn(p.species)) + icon('edit', 14), 'soft', i)}
        <label><input data-seen-hp="${i}" aria-label="${h(pn(p.species))} HP" type="number" min="0" max="100" inputmode="numeric" value="${Number.isFinite(p.hpPercent) ? p.hpPercent : ''}">%</label>
        ${btn('fcFaint', '기절', p.hpPercent === 0 ? 'sub' : 'plain', i)}
        ${btn('fcRemove', '삭제', 'plain', i)}
      </div>`,
      )
      .join('');
    sheet(
      'forecast',
      '상대 파티 · 설정',
      `<div class="fc-edit">
      <div class="fc-mode">
        ${toggle('fcEnabled', '상대 행동 예측을 추천에 반영', enabled)}
        <small>상대 6마리를 입력하거나 출전한 3마리가 모두 확인되면 반영합니다. 꺼도 확률은 볼 수 있습니다.</small>
      </div>
      <div class="row"><h3>선출 화면의 상대 · ${preview.length}/6</h3>${preview.length ? btn('fcClear', '비우기', 'plain') : ''}</div>
      <div class="fc-load">
        <div class="pair">${live ? '' : btn('fcImage', icon('photo', 15) + ' 상대 사진 1장', 'soft')}${btn('fcPaste', '이름 붙여넣기', 'soft')}</div>
        ${btn('fcIcons', icon('scan', 16) + (live ? ' 선출 인식' : ' 선출 아이콘 사진으로 추천'), 'wide pv-launch')}
        ${live ? '' : '<small>오른쪽 아이콘만 보이면 선출 사진을, 이름이 있는 능력·스테이터스 화면이면 상대 사진 1장을 선택하세요.</small>'}
        ${draft.info ? '<p class="fc-warn">' + h(draft.info) + '</p>' : ''}
      </div>
      <div class="pair fc-grid">${namesGrid}</div>
      <button class="wide trio-start" data-a="trioOpen" ${preview.length === 6 && S.team.length >= 3 ? '' : 'disabled'}>${icon('party', 17)} 선봉과 후속 2마리 추천</button>
      <small>${S.team.length < 3 ? '내 파티에 3마리 이상 등록하세요.' : preview.length < 6 ? '상대 6마리를 입력하면 새 대전 선출을 비교합니다.' : '추천을 확인한 뒤 새 대전을 시작할 수 있습니다. 기존 출전 기록은 추천에 쓰지 않습니다.'}</small>
      ${canFill ? btn('fcFill', '출전한 상대 채우기', 'plain') : ''}
      <div class="row"><h3>출전 기록</h3>${known.length < 3 ? btn('fcSeenPick', icon('plus', 15) + ' 이전 상대 추가', 'plain', bench.length) : ''}</div>
      ${current ? `<div class="row fc-current"><span>${h(pn(current))} · ${pct(S.foe.hpPercent)}</span>${badge(S.source === '예시' ? '예시' : '출전 중', 'violet')}</div>` : ''}
      ${rows}
      ${replaceExample(preview) ? '<small>저장하면 상대 파티에 없는 예시 포켓몬을 비웁니다.</small>' : ''}
      ${warn ? `<p class="fc-warn">${h(warn)}</p>` : ''}
      <small>현재 상대는 대전 분석에서 수정하세요. 이전 상대의 HP를 0으로 설정하면 교체 후보에서 빠집니다.</small>
      <details><summary>확률과 검증 조건</summary>
        <p>직접 교체는 기술 대신 교체를 고르는 경우입니다. 유턴처럼 기술로 교체하는 경우는 교체기로 구분하고, 기절 후 교체는 제외합니다. 교체 후보별 수치는 직접 교체할 때의 조건부 확률입니다.</p>
        <p>내장 예측 모델은 자가대전 모델 MC48을 강도 100%로 설정하고 기기 선호도를 끈 상태에서 검증했습니다. 가져온 모델이나 다른 설정에서는 결과가 달라질 수 있습니다.</p>
      </details>
      <div class="fc-actions pair">${btn('back', '취소', 'soft') + btn('fcSave', '저장', 'primary')}</div>
    </div>`,
    );
    el('veil').querySelector('.sheetBody').classList.add('fc-body');
    el('fcEnabled').onchange = (e) => (draft.enabled = e.target.checked);
    el('veil')
      .querySelectorAll('[data-seen-hp]')
      .forEach((input) => {
        input.oninput = () => {
          const p = bench[+input.dataset.seenHp];
          p.hpPercent = input.value === '' ? null : Number(input.value);
          input.closest('.fc-seen').querySelector('[data-a="fcFaint"]').className =
            p.hpPercent === 0 ? 'sub' : 'plain';
        };
      });
  }
  function selectSpecies(i, seen) {
    const namesTaken = seen ? draft.bench.map((p) => p.species) : draft.preview;
    const omit = new Set(namesTaken.filter((_, j) => j !== i).map(dex));
    if (seen) omit.add(dex(S.foe.species));
    const current = namesTaken[i];
    pick(
      'species',
      seen ? '이전에 출전한 상대' : current ? '상대 파티 · ' + (i + 1) + '번' : '상대 파티에 추가',
      d.species.filter((p) => !omit.has(p.num)).map((s) => s.name),
      current,
      (n) => {
        draft.info = '';
        if (seen) {
          if (n !== current) draft.bench[i] = blank(n, draft.bench[i]?.hpPercent ?? 100);
        } else if (!n) draft.preview.splice(i, 1);
        else draft.preview[Math.min(i, draft.preview.length)] = n;
        editor();
      },
      editor,
      !seen && current ? '이 자리 비우기' : '',
    );
  }
  const foePicker = document.getElementById('foeSheet');
  foePicker.onchange = async () => {
    const file = foePicker.files?.[0];
    foePicker.value = '';
    if (!file || modal !== 'forecast') return;
    const target = draft;
    sheet('fcReading', '상대 파티 읽기', '<p>사진에서 포켓몬 이름을 찾고 있습니다.</p>');
    try {
      const { image, kind } = await SheetLayout.load(file);
      if (modal !== 'fcReading' || draft !== target) return;
      const read = Array.from({ length: 6 }, (_, i) => SheetText.read(image, i, kind === 'stats'));
      const preview = names(read.map((x) => x.species));
      if (preview.length !== 6) throw Error('서로 다른 이름 6개를 읽지 못했습니다. 이름으로 입력해 주세요.');
      const unsure = read.flatMap((x, i) => (x.candidates.length > 1 || !x.ok ? [i + 1] : []));
      draft.preview = preview;
      draft.info =
        '사진에서 이름 6개를 읽었습니다. ' +
        (unsure.length ? unsure.join(', ') + '번 이름·폼을 확인하세요.' : '선출 전 이름과 폼을 확인하세요.');
    } catch (e) {
      if (modal !== 'fcReading' || draft !== target) return;
      draft.info = e.message;
    }
    editor();
  };
  function paste() {
    sheet(
      'fcText',
      '상대 6마리 한 번에 입력',
      `<div class="si">
    <p>이름 6개를 쉼표나 줄바꿈으로 구분하세요. 한글 이름은 공백으로도 구분할 수 있습니다.</p>
    <textarea id="pasteRoster" maxlength="400" placeholder="예시&#10;한카리아스, 누리레느, 마스카나,&#10;팬텀, 고릴타, 엘레이드"></textarea>
    <small id="fcTextError" role="alert"></small>
    <div class="pair">${btn('back', '취소', 'soft')}${btn('fcUseText', '이름 불러오기', 'primary')}</div>
    </div>`,
    );
  }
  function useText() {
    const raw = el('pasteRoster').value.trim();
    let input = raw
      .split(/[,，、\n;·/]+/)
      .map((n) => n.trim())
      .filter(Boolean);
    if (input.length === 1) input = raw.split(/\s+/);
    const clean = (n) => n.replace(/\s+/g, '').toLowerCase();
    const error = (s) => (el('fcTextError').textContent = s);
    if (input.length !== 6) return error('이름을 6개 입력하세요. 현재 ' + input.length + '개입니다.');
    const preview = [];
    for (const word of input) {
      let hits = d.species.filter((s) =>
        [s.ko, s.name, s.ko?.match(/\((.+)\)/)?.[1]].filter(Boolean).some((n) => clean(n) === clean(word)),
      );
      if (hits.length !== 1) return error(word + '의 이름이나 폼을 확인하세요. 개별 선택도 가능합니다.');
      preview.push(hits[0].name);
    }
    if (names(preview).length !== 6) return error('같은 도감 번호는 한 번만 입력하세요.');
    draft.preview = preview;
    draft.info = '';
    editor();
  }

  function commit() {
    const { preview, bench, enabled } = draft;
    if (bench.some((p) => !Number.isInteger(p.hpPercent) || p.hpPercent < 0 || p.hpPercent > 100))
      return tip('이전 상대의 HP를 0~100 사이의 정수로 입력하세요.');
    for (const p of bench) BattleState.hp(p, p.hpPercent, true);
    const seen = past();
    const issue = mismatch(preview, seen);
    if (issue) return tip(issue);
    const next = { ...S, preview, seen, forecastOn: enabled };
    if (replaceExample(preview)) Object.assign(next, { foe: blank(), source: '대기' });
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      return tip('설정을 저장하지 못했습니다. 이전 내용을 유지합니다.');
    }
    for (const prior of Object.values(S.seen)) {
      if (seen[prior.species]?.hpPercent !== prior.hpPercent) TrackPanel.edited('foe', prior.species);
    }
    S = next;
    if (bench.length || S.tracker?.book) save();
    draft = null;
    closeSheet();
    render();
    tip(
      enabled && !result?.forecast?.enabled
        ? '저장했습니다. 반영 조건이 충족되면 추천에 적용합니다.'
        : '상대 파티와 설정을 저장했습니다.',
    );
  }
  return {
    fromScan(list, enabled) {
      draft = {
        preview: names(list || []),
        bench: copy(Object.values(S.seen)),
        enabled: enabled ?? S.forecastOn,
      };
      editor();
    },
    back: () => {
      if (modal === 'fcReading' || modal === 'fcText') {
        editor();
        return true;
      }
      return false;
    },
    names,
    observed,
    context,
    apply,
    summary,
    compact,
    commands: {
      fcOpen: open,
      fcIcons: () => IconPanel.request({ back: editor, enabled: draft.enabled }),
      fcImage: () => foePicker.click(),
      fcPaste: paste,
      fcUseText: useText,
      trioOpen: () => TrioPanel.open(draft.preview, draft.enabled, editor),
      fcPick: (i) => selectSpecies(+i, false),
      fcSeenPick: (i) => selectSpecies(+i, true),
      fcFaint: (i) => {
        draft.bench[+i].hpPercent = 0;
        editor();
      },
      fcRemove: (i) => {
        draft.bench.splice(+i, 1);
        editor();
      },
      fcClear: () => {
        draft.preview = [];
        draft.info = '';
        editor();
      },
      fcFill: () => {
        draft.preview = names([...draft.preview, S.foe.species, ...draft.bench.map((p) => p.species)]);
        editor();
      },
      fcSave: commit,
    },
  };
})();
