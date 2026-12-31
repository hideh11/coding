/* Single-battle message OCR. No frame or recognized text is persisted.
 * read(canvas[,manual]) resolves to {text,conf} or null. reset() invalidates
 * outstanding reads too, so a late result cannot cross a match boundary. */
(function (env) {
  'use strict';
  const INTERVAL = 315,
    TIMEOUT = 15000,
    BACKOFF = 30000;
  let worker = null,
    pending = null,
    queued = null,
    previous = null,
    next = 0,
    nextTerrain = 0,
    retry = 0;
  const names = [...new Set((env.CHAMPIONS_DATA?.species || []).map((p) => p.ko.split(' (')[0]))];
  const moveNames = (env.CHAMPIONS_DATA?.moves || []).map((m) => m.ko).filter(Boolean);
  const exactLabels = new Set(
    ['moves', 'abilities', 'items'].flatMap((key) =>
      (env.CHAMPIONS_DATA?.[key] || []).map((entry) => entry.ko),
    ),
  );
  // A hint to retry at a different scale. Only the event parser decides
  // whether a stat, actor and direction are explicit enough to apply.
  function rankNotice(text) {
    return /올라갔|올랐|내려갔|떨어졌|(?:상승|하락)(?:했|하였)|(?:올라가|오르|내려가|떨어지)지않는다|(?:올라갈|오를|내려갈|떨어질)수없다/.test(
      text.replace(/\s/g, ''),
    );
  }
  // The OCR can swallow an interior syllable (플라엣테 → 플라테).
  // Preserve both ends and at least three observed syllables.
  function missingMiddle(name, read) {
    if (read.length < 3 || name.length !== read.length + 1) return false;
    for (let i = 1; i < read.length; i++) {
      if (name.slice(0, i) + name.slice(i + 1) === read) return true;
    }
    return false;
  }

  // Suggest a spelling repair only when a single name in the entire dex
  // differs by one syllable and at most one jamo. Never use these results
  // for automatic updates, including when OCR assigns a high mean score.
  function closeName(a, b) {
    if (a.length !== b.length || a.length < 2) return false;
    let errors = 0;
    for (let i = 0; i < a.length; i++) {
      if (a[i] === b[i]) continue;
      if (++errors > 1) return false;
      const x = a[i].normalize('NFD'),
        y = b[i].normalize('NFD');
      let count = 0;
      for (let j = 0; j < Math.max(x.length, y.length); j++) if (x[j] !== y[j]) count++;
      if (count !== 1) return false;
    }
    return errors === 1;
  }
  function review(text, conf, history) {
    // The battle result is in the second line. Drop a trainer prefix before
    // passing it to the tracker or a request for manual confirmation.
    text = text.replace(
      /^[^\n!?。]{1,32}?[와과]\s*의\s*(?=승\s*부\s*에\s*서\s*(?:이겼다|졌다|비겼다))/gm,
      '',
    );
    if (/HP\s*\d{1,3}\s*%\s*→/i.test(text)) conf = Math.min(conf, 79);
    if (history) {
      // The scrollback can show a past turn. Its HP row has no side prefix.
      // Convert only a strictly positive percentage followed by exactly 0%.
      text = text
        .replace(
          /^([가-힣]{2,10})\s*\n[^\n\d%]{0,5}(100|[1-9]\d?)\s*%\s*(?:→|[-–—]>?)\s*0\s*%\s*$/gm,
          '$1 HP $2% → 0%',
        )
        .replace(/^(?:가몸|가붐)$/gm, '가뭄');
      conf = Math.min(conf, 79);
    }
    const match = text.match(/^((?:상대\s*)?)([가-힣]{2,8}?)(?=[의은는이가](?:\s|$)|\s+쓰러졌다)/);
    let corrected = text;
    if (match && !names.includes(match[2])) {
      const rank = text[match[0].length] === '의' && rankNotice(text) && !/[!?。.]\s*[^!?。.\s]/.test(text);
      const candidates = names.filter((name) => closeName(name, match[2]) || (rank && missingMiddle(name, match[2])));
      if (candidates.length === 1) corrected = match[1] + candidates[0] + text.slice(match[0].length);
    }
    corrected = corrected.replace(/(기합의(?:머리)?띠로\s*)버렸다/g, '$1버텼다');
    // Let the player confirm a single uniquely recoverable syllable. Do not
    // turn a recommendation, a tooltip, or an item restriction into a move.
    const call = corrected.match(/^((?:상대\s*)?[가-힣]{2,10}의\s+)([가-힣]{2,12})\s*[!！]$/);
    if (call && !exactLabels.has(call[2])) {
      const candidates = moveNames.filter((move) => closeName(move, call[2]));
      if (candidates.length === 1) corrected = call[1] + candidates[0] + '!';
    }
    return { text: corrected, conf: Math.max(0, Math.min(corrected === text ? 100 : 79, conf)) };
  }

  // Short labels are sensitive to resampling. Only retry a two-line move
  // announcement that is missing a known actor or move. Never infer an
  // attack from the recovery pass without asking for review.
  function completeCall(text) {
    const m = text.match(/^(?:상대\s*)?([가-힣]{2,10})의\s+([가-힣]{2,12})\s*[!！]$/);
    return !!m && names.includes(m[1]) && moveNames.includes(m[2]);
  }

  function retryCall(out) {
    if (out.conf >= 85 || completeCall(out.text)) return false;
    const call = out.text.match(
      /^(?:상대[ \t]*[가-힣]{1,10}|[가-힣]{2,10}의)\s*\n([가-힣]{1,12})[!！](?:\s*\d{1,2})?$/,
    );
    return !!call && (!exactLabels.has(call[1]) || moveNames.includes(call[1]));
  }

  function historyStrip(canvas, manual) {
    // The Korean turn log has a purple header and a continuous blue body.
    // Identify it before the dialogue crop, or an old message near the
    // bottom of the log could be mistaken for the latest battle action.
    const tmp = env.document.createElement('canvas');
    tmp.width = tmp.height = 100;
    const c = tmp.getContext('2d', { willReadFrequently: true });
    c.drawImage(canvas, 0, 0, 100, 100);
    const data = c.getImageData(0, 0, 100, 100).data;
    function blue(x, y, w, h) {
      let count = 0;
      for (let j = y; j < y + h; j++)
        for (let i = x; i < x + w; i++) {
          const k = (j * 100 + i) * 4;
          if (data[k + 2] > data[k] + 25 && data[k + 2] > data[k + 1] + 22) count++;
        }
      return count / (w * h);
    }
    if (
      data[(6 * 100 + 25) * 4 + 2] < 130 ||
      blue(12, 5, 76, 4) < 0.8 ||
      blue(70, 13, 15, 73) < 0.84 ||
      blue(37, 13, 28, 73) < 0.84
    )
      return undefined;
    if (!manual) return null;
    const w = canvas.width,
      h = canvas.height;
    const width = 800,
      height = Math.min(1400, Math.round((width * h * 0.763) / (w * 0.471)));
    tmp.width = width;
    tmp.height = height;
    c.drawImage(canvas, 0.355 * w, 0.116 * h, 0.471 * w, 0.763 * h, 0, 0, width, height);
    const rgb = c.getImageData(0, 0, width, height).data;
    const pixels = new Uint8Array(width * height);
    let ink = 0;
    for (let i = 0, k = 0; i < pixels.length; i++, k += 4) {
      pixels[i] = Math.min(255, Math.max(0, (165 - Math.min(rgb[k], rgb[k + 1], rgb[k + 2])) * 2.5));
      if (pixels[i] < 128) ink++;
    }
    if (ink < 160 || ink > pixels.length * 0.25) return null;
    return { width, height, pixels, history: true };
  }

  function strip(canvas, manual, scale = 1000) {
    const w = canvas?.width,
      h = canvas?.height;
    if (!(w >= 240 && h >= 28)) return null;
    // The battle notice is above the lower-left HP panel. A manually
    // pre-cropped horizontal strip can also be checked in isolation.
    const cropped = manual && w / h >= 3.5;
    if (!cropped) {
      const history = historyStrip(canvas, manual);
      if (history !== undefined) return history;
    }
    const gameHeight = Math.min(h, (w * 9) / 16);
    const x = cropped ? 0 : w * 0.142;
    const y = cropped ? 0 : (h - gameHeight) / 2 + gameHeight * 0.715;
    const sw = cropped ? w : w * 0.716,
      sh = cropped ? h : gameHeight * 0.132;
    const width = cropped ? Math.min(1580, w) : Math.min(1580, Math.round((sw * scale) / gameHeight));
    const height = Math.round((width * sh) / sw);
    if (height < 25 || height > 500) return null;
    const tmp = env.document.createElement('canvas');
    tmp.width = width;
    tmp.height = height;
    const c = tmp.getContext('2d', { willReadFrequently: true });
    c.drawImage(canvas, x, y, sw, sh, 0, 0, width, height);
    const rgb = c.getImageData(0, 0, width, height).data;
    const pixels = new Uint8Array(width * height);
    const darkText = cropped && rgb[0] + rgb[1] + rgb[2] > 460;
    const columns = new Uint16Array(width),
      rows = new Uint16Array(height);
    let ink = 0;
    for (let i = 0, k = 0; i < pixels.length; i++, k += 4) {
      // White and yellow letters on a translucent dark panel. Keep edge
      // gradients for antialiasing and suppress colorful scenery behind it.
      const light = Math.min(rgb[k], rgb[k + 1], rgb[k + 2] + 80);
      const gray = darkText ? light : Math.max(0, Math.min(255, (238 - light) * 1.95));
      pixels[i] = gray;
      if (gray < 128) {
        columns[i % width]++;
        rows[Math.floor(i / width)]++;
        ink++;
      }
    }
    if (ink < 180 || ink > pixels.length * 0.32) return null;
    const first = columns.findIndex((v) => v >= 3);
    if (first < 0 || (!manual && first > width * 0.29)) return null;
    let last = first;
    for (let i = first + 1; i < width; i++) {
      if (columns[i] >= 2) last = i;
      if (i - last > width * 0.08) break;
    }
    if (last - first < 48) return null;
    let lines = 0;
    for (let row = 0; row < height; row++) if (rows[row] > 6) lines++;
    if (lines < 12 || (!manual && lines > height * 0.84)) return null;
    // Trim the unused right half and isolate the message from any HUD.
    const right = Math.min(last + 17, width);
    const image = new Uint8Array(right * height);
    for (let row = 0; row < height; row++)
      image.set(pixels.subarray(row * width, row * width + right), row * right);
    return { width: right, height, pixels: image };
  }

  function same(a, b) {
    if (!b || b.width !== a.width || b.height !== a.height) return false;
    let ink = 0,
      diff = 0;
    for (let i = 0; i < a.pixels.length; i++) {
      const x = a.pixels[i] < 128,
        y = b.pixels[i] < 128;
      if (x || y) ink++;
      if (x !== y) diff++;
    }
    return diff <= ink * 0.045;
  }
  function resolve(value) {
    if (!pending) return;
    const task = pending;
    pending = null;
    env.clearTimeout(task.timeout);
    task.finish(value);
    // A short success notice can appear while the move announcement
    // or HUD is still being decoded. Keep only the last distinct strip.
    const job = queued;
    queued = null;
    if (!job) return;
    if (!worker || Date.now() - job.at > 1800) return job.finish(null);
    submit(job.sample, job.finish);
  }
  function reset() {
    if (queued) queued.finish(null);
    queued = null;
    if (worker) worker.terminate();
    worker = null;
    previous = null;
    next = nextTerrain = retry = 0;
    resolve(null);
  }
  function failed() {
    reset();
    retry = Date.now() + BACKOFF;
  }
  function createWorker() {
    const instance = new env.Worker('message-worker.js');
    instance.onerror = instance.onmessageerror = (e) => {
      e.preventDefault?.();
      if (worker === instance) failed();
    };
    instance.onmessage = ({ data }) => {
      if (worker !== instance || !pending) return;
      if (typeof data?.text !== 'string' || !Number.isFinite(data.conf)) {
        failed();
        return;
      }
      const text = data.text.trim();
      const out = text ? review(text, data.conf, pending.history) : null;
      if (pending.rankPass) {
        // Compare the same short rank sentence on two pixel grids. A
        // change in actor, sign, degree or stat always needs review.
        const stripSpace = (s) => s.normalize('NFKC').replace(/\s/g, '');
        const first = pending.rankPass;
        // Compare the raw readings. A guessed spelling that happens to
        // match a later pass must not turn into automatic confirmation.
        if (out && stripSpace(pending.rankInput) === stripSpace(text))
          resolve(out.conf > first.conf ? out : first);
        else resolve({ ...first, conf: Math.min(79, first.conf) });
        return;
      }
      if (out && !pending.first && pending.alternate && out.conf < 85 && rankNotice(out.text)) {
        try {
          const next = pending.alternate();
          if (next && !next.history) {
            pending.rankPass = out;
            pending.rankInput = text;
            pending.alternate = null;
            instance.postMessage(next);
            return;
          }
        } catch {
          pending.rankPass = null;
        }
      }
      if (pending.first) {
        const second =
          out &&
          completeCall(out.text) &&
          out.text.startsWith('상대') === pending.first.text.startsWith('상대');
        // Short two-line names may have merged syllables at both the
        // normal and reduced scales. Try one nearby sampling grid only
        // if both passes still look like incomplete calls on the same side.
        if (!second && pending.finalPass && out && retryCall(out) &&
            out.text.startsWith('상대') === pending.first.text.startsWith('상대')) {
          try {
            const last = pending.finalPass();
            pending.finalPass = null;
            if (last && !last.history) {
              instance.postMessage(last);
              return;
            }
          } catch {
            /* Fall back to the original unconfirmed observation. */
          }
        }
        resolve(second ? { ...out, conf: Math.min(79, out.conf) } : pending.first);
        return;
      }
      if (out && pending.alternate && retryCall(out)) {
        try {
          const sample = pending.alternate();
          if (sample && !sample.history) {
            pending.first = out;
            pending.alternate = null;
            instance.postMessage(sample);
            return;
          }
        } catch {
          /* Return the original text if the second pass is not available. */
        }
      }
      resolve(out);
    };
    return instance;
  }
  function submit(sample, finish, alternate = null, finalPass = null) {
    previous = sample;
    pending = { finish, history: sample.history, alternate, finalPass,
      timeout: env.setTimeout(failed, TIMEOUT) };
    try {
      worker.postMessage(sample);
    } catch {
      failed();
    }
  }
  async function read(canvas, manual = false, live = false) {
    const now = Date.now();
    if (!env.HAS_MESSAGE_OCR || !env.Worker || (pending && (!live || manual)) ||
        (!manual && (now < next || now < retry))) return null;
    next = now + INTERVAL;
    try {
      const sample = strip(canvas, manual);
      if (!sample) {
        previous = null;
        return null;
      }
      if (!manual && (same(sample, previous) || same(sample, queued?.sample))) return null;
      if (pending) {
        // Keep no frame or pixels outside this short, in-memory handoff.
        if (queued) queued.finish(null);
        return new Promise((finish) => { queued = { finish, sample, at: now }; });
      }
      if (!worker) worker = createWorker();
      return new Promise((finish) => {
        const alternate =
          sample.history || canvas.width / canvas.height >= 3.5 ? null : () => strip(canvas, manual, 675);
        submit(sample, finish, alternate, alternate ? () => strip(canvas, manual, 956) : null);
      });
    } catch {
      failed();
      return null;
    }
  }
  // The upper-left terrain label is separate from the battle log. Use
  // the same on-device worker, and only accept the complete label + counter.
  async function terrain(canvas, foeName, manual = false) {
    const now = Date.now();
    if (
      !env.HAS_MESSAGE_OCR ||
      !env.Worker ||
      !foeName ||
      pending ||
      now < retry ||
      (!manual && now < nextTerrain)
    )
      return null;
    const scale = Math.min(canvas.width, (canvas.height * 16) / 9);
    const top = Math.round(foeName.y * canvas.height - 0.009 * scale);
    if (scale < 640 || top < 0 || top > canvas.height / 5) return null;
    nextTerrain = now + 1050;
    try {
      const c = env.document.createElement('canvas');
      c.width = 1275;
      c.height = 144;
      const t = c.getContext('2d');
      t.drawImage(
        canvas,
        Math.round((220 * scale) / 1440),
        top,
        Math.round((425 * scale) / 1440),
        Math.round((48 * scale) / 1440),
        0,
        0,
        c.width,
        c.height,
      );
      const data = t.getImageData(0, 0, c.width, c.height).data;
      const pixels = new Uint8Array(c.width * c.height);
      let left = 0,
        right = 0;
      for (let i = 0; i < pixels.length; i++) {
        const k = 4 * i;
        pixels[i] = 255 - Math.min(data[k], data[k + 1], data[k + 2]);
        if (pixels[i] < 95) {
          if (i % c.width < 0.7 * c.width) left++;
          else right++;
        }
      }
      if (left < 700 || right < 200 || left + right > pixels.length * 0.28) return null;
      if (!worker) worker = createWorker();
      const out = await new Promise((finish) => {
        pending = { finish, history: false, timeout: env.setTimeout(failed, TIMEOUT) };
        try {
          worker.postMessage({ width: c.width, height: c.height, pixels });
        } catch {
          failed();
        }
      });
      if (!out || out.conf < 86) return null;
      const label = out.text.replace(/\s/g, '');
      const side = label.match(/^(우리편|우리팀|아군|상대방?|상대편)?(?:의)?(오로라베일|리플렉터|빛의장막|순풍)(?:상태)?([1-8])\/([458])$/);
      if (side && +side[3] <= +side[4] && (side[2] === '순풍') === (side[4] === '4')) {
        const keys = { 오로라베일: 'isAuroraVeil', 리플렉터: 'isReflect', 빛의장막: 'isLightScreen', 순풍: 'isTailwind' };
        return { screen: keys[side[2]], side: !side[1] ? '' : side[1].startsWith('상대') ? 'foe' : 'own',
          counter: side[3] + '/' + side[4] };
      }
      const match = label.match(/^(그래스|일렉트릭|사이코|미스트)필드상태([1-8])\/([58])$/);
      if (!match || +match[2] > +match[3]) return null;
      const types = { 그래스: 'Grassy', 일렉트릭: 'Electric', 사이코: 'Psychic', 미스트: 'Misty' };
      return { value: types[match[1]], counter: match[2] + '/' + match[3] };
    } catch {
      return null;
    }
  }
  env.MessageReader = { read, reset, terrain, get busy() { return !!pending; } };
})(window);
