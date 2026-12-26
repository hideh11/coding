/* Battle journal. One transaction appends a step and advances its directory row.
 * Keep it separate from the small settings and RL feedback storage. Never store
 * images, OCR input, trainer names, model weights or the rest of the app state. */
'use strict';
window.MatchBook = (() => {
  const B = BattleState,
    dbName = 'turncoach.replay.1';
  const labels = { win: '승리', loss: '패배', draw: '무승부', unknown: '결과 미정' };
  let connection = null,
    chain = Promise.resolve(),
    lastWritten = '',
    fault = false;
  function database() {
    if (!connection)
      connection = new Promise((ok, fail) => {
        const q = indexedDB.open(dbName, 1);
        q.onupgradeneeded = () => {
          const db = q.result;
          db.createObjectStore('matches', { keyPath: 'id' });
          db.createObjectStore('steps', { keyPath: ['id', 'i'] });
        };
        q.onsuccess = () => {
          const db = q.result;
          db.onversionchange = () => {
            db.close();
            connection = null;
          };
          ok(db);
        };
        q.onerror = () => {
          connection = null;
          fail(q.error);
        };
      });
    return connection;
  }
  async function tx(write, fn) {
    const db = await database();
    return new Promise((ok, fail) => {
      const t = db.transaction(['matches', 'steps'], write ? 'readwrite' : 'readonly');
      let result;
      t.oncomplete = () => ok(result);
      t.onabort = () => fail(t.error || new Error('기록 저장 실패'));
      try {
        fn(t.objectStore('matches'), t.objectStore('steps'), (value) => {
          result = value;
        });
      } catch (err) {
        t.abort();
        fail(err);
      }
    });
  }
  function enqueue(job) {
    const q = chain.then(job);
    chain = q.catch(() => {
      lastWritten = '';
      fault = true;
      tip('복기 기록을 저장하지 못했습니다. 기기 저장 공간을 확인하세요.');
    });
    return q;
  }
  const unique = () =>
    Array.from(crypto.getRandomValues(new Uint32Array(4)), (x) => x.toString(16).padStart(8, '0')).join('');
  const own = () => S.team.filter((p) => p.selected);
  function opp() {
    const known = new Map();
    for (const p of [...Object.values(S.seen), TrackPanel.activeFoe()]) {
      const n = sp(p?.species)?.num;
      if (n) known.set(n, p);
    }
    return [...known.values()];
  }
  function outcome() {
    const a = own(),
      b = opp();
    const lost = a.length === 3 && a.every(B.dead),
      won = b.length === 3 && b.every(B.dead);
    return lost && won ? 'unknown' : lost ? 'loss' : won ? 'win' : '';
  }
  function advice() {
    const r = rank(),
      f = r.forecast;
    return {
      actions: r.actions
        .slice(0, 3)
        .map((x) => ({ kind: x.kind, name: x.name, title: x.title, reason: x.reason, detail: x.detail })),
      threat: r.threat || '',
      forced: !!r.forcedReplacement,
      model: PolicyPanel.marker() || '기본',
      forecast: Number.isFinite(f?.p)
        ? { p: f.p, enabled: f.enabled, target: f.targets?.[0]?.species || '' }
        : null,
    };
  }
  function member(p) {
    return {
      n: p.species,
      hp: B.dead(p) ? 0 : (p.hpPercent ?? null),
      state: TrackPanel.details(p),
      out: B.dead(p),
    };
  }
  function point() {
    const t = S.tracker,
      foe = TrackPanel.activeFoe();
    const left = own().map(member),
      right = opp().map(member);
    const field = B.paths
      .filter((k) => B.get(S.field, k))
      .map((k) => {
        const d = t.timers[k];
        return B.fieldName(k, B.get(S.field, k)) + (d ? ' ' + (d.estimate ? '약 ' : '') + d.left + '턴' : '');
      });
    return {
      turn: t.turn,
      active: mine()?.species || '',
      foe: foe?.species || '',
      recent: !!foe?.species && !S.foe.species,
      left,
      right,
      field,
      preview: [...S.preview],
      advice: advice(),
      learning: ReplayFit.capture(rank()),
    };
  }
  function prepare(options = {}) {
    const t = B.info(S),
      end = options.finish;
    if (
      !t.book &&
      !end &&
      !options.before &&
      !t.log.length &&
      !(S.foe.species && S.source !== '예시' && S.source !== '대기') &&
      t.turn === 1 &&
      !outcome()
    )
      return null;
    if (!t.book && !end && own().length !== 3) return null;
    if (t.book?.fixed && !end && !options.reopen) return null;
    const now = Date.now();
    const meta = (t.book ??= { id: unique(), started: now });
    const auto = outcome();
    if (end) {
      meta.result = end.result;
      meta.via = end.via;
      meta.ended = now;
      meta.fixed = true;
    } else if (options.reopen) {
      delete meta.fixed;
      delete meta.ended;
      delete meta.result;
      delete meta.via;
    } else if (auto) {
      if (!meta.ended || meta.result !== auto) meta.ended = now;
      meta.result = auto;
      meta.via = '기절 기록';
    } else if (meta.ended) {
      delete meta.result;
      delete meta.ended;
      delete meta.via;
    }
    const after = point();
    const tag = JSON.stringify([meta.id, after, t.log[0]?.seq, t.log[0]?.text, meta.result, meta.fixed]);
    if (tag === lastWritten && !end && !options.undo && !options.before) return null;
    return copy({
      meta,
      after,
      at: now,
      tag,
      log: t.log,
      undo: !!options.undo,
      before: options.before || null,
      note: end?.note,
      finish: !!end,
      reopen: !!options.reopen,
      roster: own().map((p) => ({
        n: p.species,
        moves: p.moves,
        item: p.baseItem ?? p.item,
        ability: p.baseAbility ?? p.ability,
      })),
    });
  }
  const range = (id) => IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER]);
  function submit(entry) {
    if (!entry) return Promise.resolve(false);
    const { meta, at, after, tag, log, before, undo, note, roster, finish, reopen } = entry;
    lastWritten = tag;
    return enqueue(() =>
      tx(true, (heads, steps, done) => {
        const q = heads.get(meta.id);
        q.onsuccess = () => {
          const row = q.result || { id: meta.id, started: meta.started, count: 0, roster, note: '', seq: 0 };
          if (row.fixed && !reopen && !finish) {
            done(false);
            return;
          }
          if (row.updated > at) {
            done(false);
            return;
          }
          if (!row.count) row.journalVersion = 2;
          if (after.learning?.example || before?.learning?.example) row.example = true;
          const events = log.filter((e) => (e.seq ? e.seq > row.seq : !row.count)).reverse();
          if (undo) events.push({ text: '직전 변경 취소', via: '직접', turn: after.turn });
          if (reopen) events.push({ text: '대전 기록 재개', via: '직접', turn: after.turn });
          if (finish)
            events.push({ text: '대전 종료 · ' + labels[meta.result], via: meta.via, turn: after.turn });
          const fingerprint = JSON.stringify(after);
          if (!events.length && row.fingerprint === fingerprint && !finish) {
            done(false);
            return;
          }
          const final = meta.ended || null;
          if (row.count === 0 && before && JSON.stringify(before) !== fingerprint)
            steps.put({ id: row.id, i: row.count++, at, events: [], ...before });
          const selected = events.some((e) => e.action);
          const step = { id: row.id, i: row.count++, at, events, ...after };
          if (selected && before) {
            step.prior = before.advice;
            step.learningPrior = before.learning;
          }
          steps.put(step);
          Object.assign(row, {
            updated: at,
            ended: final,
            fixed: !!meta.fixed,
            result: meta.result || '',
            via: meta.via || '',
            turns: after.turn,
            seq: log[0]?.seq || 0,
            foes: after.right.map((p) => p.n),
            fingerprint,
          });
          if (note !== undefined) row.note = note;
          heads.put(row);
          done(true);
        };
      }).then((value) => {
        fault = false;
        return value;
      }),
    );
  }
  function retire(id) {
    if (!id) return;
    lastWritten = '';
    return enqueue(() =>
      tx(true, (heads, steps, done) => {
        const q = heads.get(id);
        q.onsuccess = () => {
          const row = q.result;
          if (!row || row.fixed) return;
          row.ended ||= row.updated;
          row.result ||= 'unknown';
          row.via ||= '새 대전';
          row.fixed = true;
          heads.put(row);
          done(true);
        };
      }),
    );
  }
  function list() {
    return chain.then(() =>
      tx(false, (heads, steps, done) => {
        const q = heads.getAll();
        q.onsuccess = () => done(q.result.sort((a, b) => b.updated - a.updated));
      }),
    );
  }
  function get(id) {
    return chain.then(() =>
      tx(false, (heads, steps, done) => {
        const q = heads.get(id),
          items = steps.getAll(range(id));
        items.onsuccess = () => done(q.result ? { ...q.result, steps: items.result } : null);
      }),
    );
  }
  function remove(id) {
    return enqueue(() =>
      tx(true, (heads, steps, done) => {
        heads.delete(id);
        steps.delete(range(id));
        done(true);
      }),
    );
  }
  function edit(id, result, note) {
    return enqueue(() =>
      tx(true, (heads, steps, done) => {
        const q = heads.get(id);
        q.onsuccess = () => {
          const row = q.result;
          if (!row) {
            done(false);
            return;
          }
          Object.assign(row, {
            note,
            result,
            via: '직접 수정',
            ended: row.ended || row.updated,
            fixed: true,
          });
          heads.put(row);
          done(true);
        };
      }),
    );
  }
  return {
    prepare,
    submit,
    advice,
    point,
    retire,
    list,
    get,
    edit,
    remove,
    outcome,
    labels,
    get fault() {
      return fault;
    },
  };
})();
