/* Offline, Korean single-battle nameplate and HP reader. See docs/vision.md. */
(function (env) {
  'use strict';
  const W = 44,
    H = 12,
    KEY = 'turncoach.name-features.v1';
  const clip = (n, l = 0, h = 1) => Math.max(l, Math.min(n, h));
  const pct = (x) => Math.round(x * 100) / 100;
  const keyName = (p) => p.ko.split(' (')[0];
  const species = env.CHAMPIONS_DATA.species.filter((p) => p.ko);
  const labels = new Map();
  for (const p of species) {
    const k = keyName(p);
    if (!labels.has(k)) labels.set(k, []);
    labels.get(k).push(p.name);
  }
  const families = new Map(species.map((p) => [p.name, labels.get(keyName(p))]));
  // In-battle states (e.g. Busted Mimikyu) share one team registration.
  // A team preview can only disambiguate independently registered forms.
  const ids = new Map(species.map((p) => [p.name, p.officialId]));
  const registeredForms = (names) => new Set(names.map((name) => ids.get(name))).size === names.length;
  // The HUD can still spell the original name after a Mega Evolution.
  // Follow the catalog's stone mappings, preserving distinct registrations
  // such as Raichu and Raichu-Alola. Do not infer evolution from a name.
  const megaOf = new Map(), formsOf = new Map();
  for (const item of env.CHAMPIONS_DATA.items || []) {
    for (const [base, form] of Object.entries(item.megaStone || {})) {
      if (!ids.has(base) || !ids.has(form)) continue;
      if (!formsOf.has(base)) formsOf.set(base, new Set());
      if (!megaOf.has(form)) megaOf.set(form, new Set());
      formsOf.get(base).add(form);
      megaOf.get(form).add(base);
    }
  }
  const covers = (base, name) => base === name || !!formsOf.get(base)?.has(name);
  const listedFor = (names, roster) => names.filter((n) => roster?.some((r) =>
    covers(n, r) || covers(r, n)));
  const formsFor = (names) => [...new Set(names.flatMap((n) => [n, ...(formsOf.get(n) || [])]))];
  function unit(a) {
    let sum = 0,
      sum2 = 0;
    for (let i = 0; i < a.length; i++) sum += a[i];
    const mu = sum / a.length;
    for (let i = 0; i < a.length; i++) {
      a[i] -= mu;
      sum2 += a[i] * a[i];
    }
    const scale = 1 / Math.sqrt(sum2 || 1);
    for (let i = 0; i < a.length; i++) a[i] *= scale;
    return a;
  }
  function decode(s) {
    const raw = atob(s);
    if (raw.length !== (W * H) / 2) throw Error('Bad feature size');
    const out = new Float32Array(W * H);
    for (let i = 0; i < raw.length; i++) {
      const v = raw.charCodeAt(i);
      out[i * 2] = v >> 4;
      out[i * 2 + 1] = v & 15;
    }
    return unit(out);
  }
  const templates = Object.entries(env.HUD_GLYPHS || {}).map(([label, [ratio, bits]]) => ({
    label,
    names: labels.get(label) || [],
    ratio,
    vector: decode(bits),
  }));
  let samples = [];
  function restore() {
    try {
      samples = JSON.parse(env.localStorage.getItem(KEY) || '[]')
        .slice(-100)
        .filter(
          (v) =>
            v &&
            ['own', 'foe'].includes(v.side) &&
            Number.isFinite(v.ratio) &&
            species.some((p) => p.name === v.name),
        )
        .map((v) => ({ ...v, vector: decode(v.bits) }));
    } catch (e) {
      samples = [];
    }
  }
  restore();
  function rect(img, x, y, w, h) {
    return { x: x / img.width, y: y / img.height, w: w / img.width, h: h / img.height };
  }
  function crop(img, r) {
    if (!r || ![r.x, r.y, r.w, r.h].every(Number.isFinite) || r.w <= 0 || r.h <= 0) return null;
    const x = Math.round(clip(r.x) * img.width),
      y = Math.round(clip(r.y) * img.height);
    const w = Math.round(clip(r.x + r.w) * img.width) - x,
      h = Math.round(clip(r.y + r.h) * img.height) - y;
    return w >= 8 && h >= 1 ? { x, y, w, h } : null;
  }
  // A long pale line separates the colored name field from the HP track.
  // Find it in either corner. Its length sets the scale on phones and tablets.
  function locate(img, foe) {
    const { data: d, width: w, height: h } = img;
    const scale = Math.min(w, h * 1.78),
      min = Math.max(34, Math.floor(scale * 0.099)),
      max = Math.ceil(scale * 0.162);
    const xa = foe ? Math.floor(w * 0.54) : 0,
      xb = foe ? w : Math.ceil(w * 0.46);
    const ya = foe ? Math.floor(min * 0.22) : Math.floor(h * 0.66),
      yb = foe ? Math.floor(h * 0.34) : h - Math.ceil(min * 0.18);
    let best = null;
    const hits = [];
    function candidate(x, y, n) {
      if (n < min || n > max || x < 0.07 * n || x + n > w || y < 0.21 * n || y + 0.18 * n >= h) return;
      let chroma = 0,
        gray = 0,
        track = 0,
        border = 0;
      for (let i = 0; i < 20; i++) {
        const xx = x + Math.round((i + 0.5) * n * 0.04);
        let k = 4 * (Math.round(y - n * (foe ? 0.13 : 0.11)) * w + xx);
        let r = d[k],
          g = d[k + 1],
          b = d[k + 2];
        if (foe ? r > g + 58 && r > b + 14 : b > r + 45 && b > g + 52) chroma++;
        if (Math.max(r, g, b) - Math.min(r, g, b) < 42 && g < 150) gray++;
        k = 4 * (Math.round(y + n * (foe ? 0.059 : 0.073)) * w + xx + Math.round(0.07 * n));
        if (tone(d, k)) track++;
        k = 4 * (Math.round(y - n * 0.036) * w + xx);
        if (d[k + 1] < 160) border++;
      }
      if (track < 12 || border < 12 || Math.max(chroma, gray) < 8) return;
      const score =
        track * 0.9 +
        border * 0.6 +
        Math.max(chroma, gray) * 0.6 -
        Math.abs(n / scale - 0.131) * 110 -
        (1.8 * (foe ? w - x - n : x)) / scale;
      hits.push({ x, y, n });
      if (best && best.score >= score) return;
      const faint = gray > chroma;
      const idx = 4 * (Math.round(y + n * 0.023) * w + x + Math.round(n * 0.39));
      const active = !foe && !faint && d[idx + 1] > 151 && d[idx + 1] > d[idx + 2] + 55;
      best = {
        score,
        faint,
        active,
        x,
        y,
        n,
        name: rect(
          img,
          x - 0.026 * n,
          y - (foe ? 0.193 : 0.177) * n,
          0.857 * n,
          foe ? 0.127 * n : 0.137 * n,
        ),
        bar: rect(
          img,
          x + (active ? 0.06 : 0.04) * n,
          y + (active ? 0.059 : 0.045) * n,
          n * (active ? 0.89 : 0.908),
          n * 0.035,
        ),
      };
    }
    for (let y = ya; y < yb; y++) {
      let start = xa;
      for (let x = xa, k = (y * w + xa) * 4; x < xb; x++, k += 4) {
        if (
          d[k] >= 115 &&
          d[k + 1] >= 114 &&
          d[k + 2] >= 115 &&
          d[k] + d[k + 1] + d[k + 2] >= 436 &&
          Math.max(d[k], d[k + 1], d[k + 2]) - Math.min(d[k], d[k + 1], d[k + 2]) < 98
        )
          continue;
        if (x - start >= min) candidate(start, y, x - start);
        start = x + 1;
      }
      if (xb - start >= min) candidate(start, y, xb - start);
    }
    // A second, aligned nameplate means this is not an unambiguous
    // single battle. Never merge two opponents into a single observation.
    if (
      best &&
      hits.some(
        (other) =>
          Math.abs(other.y - best.y) < best.n * 0.05 &&
          Math.abs(other.n - best.n) < 0.11 * best.n &&
          Math.abs(other.x - best.x) > 1.25 * best.n &&
          Math.abs(other.x - best.x) < 1.95 * best.n,
      )
    )
      return { multiple: true };
    return best;
  }
  // 1 = green, 2 = yellow, 3 = red, 4 = the unfilled dark-gray track.
  function tone(d, k) {
    const r = d[k],
      g = d[k + 1],
      b = d[k + 2];
    if (g > 140 && g > r + 18 && g > b + 57) return 1;
    if (r > 170 && g >= 123 && b < 110 && r > b + 72) return 2;
    if (r > 148 && g < 123 && b < 150 && r > g + 67) return 3;
    if (
      r > 28 &&
      r < 99 &&
      g > 26 &&
      g < 101 &&
      b > 32 &&
      b < 116 &&
      Math.abs(r - g) < 24 &&
      Math.abs(b - g) < 32
    )
      return 4;
    return 0;
  }
  function health(img, r, anchor) {
    const c = crop(img, r);
    if (!c) return { hp: null, hpConfidence: 0 };
    const { data: d, width: w } = img,
      values = [];
    for (let y = c.y; y < c.y + c.h; y++) {
      let gap = 0,
        first = 0,
        end = 0,
        count = 0,
        dark = 0;
      const counts = [0, 0, 0, 0, 0];
      for (let i = 0; i < c.w; i++) {
        const t = tone(d, 4 * (y * w + c.x + i));
        if (t === 4) dark++;
        if (t > 0 && t < 4 && gap <= Math.max(2, c.w * 0.035)) {
          if (!count) first = i;
          end = i + 1;
          gap = 0;
          count++;
          counts[t]++;
        } else gap++;
      }
      // The active player's highlighted, slanted frame can leave a few
      // dark pixels before the fill. They are outside the actual track.
      const inset = anchor?.active ? first : 0;
      const q = (end - inset) / (c.w - inset);
      if (count + dark < c.w * 0.72 || count < (end - inset) * 0.82) continue;
      if (!count) {
        if (anchor?.faint && dark > c.w * 0.8) values.push(0);
        continue;
      }
      const main = Math.max(counts[1], counts[2], counts[3]);
      if (main < count * 0.72) continue;
      if (
        anchor &&
        ((main === counts[1] && q < 0.445) ||
          (main === counts[2] && (q < 0.155 || q > 0.56)) ||
          (main === counts[3] && q > 0.261))
      )
        continue;
      values.push(q > 0.98 ? 100 : Math.max(1, Math.round(q * 100)));
    }
    if (!values.length) return { hp: null, hpConfidence: 0 };
    values.sort((a, b) => a - b);
    const hp = values[Math.floor(values.length / 2)];
    const consensus = values.filter((x) => Math.abs(x - hp) <= 3).length;
    if (consensus < Math.ceil(values.length * 0.65)) return { hp: null, hpConfidence: 0 };
    return { hp, hpConfidence: pct(0.65 + (0.29 * consensus) / c.h) };
  }
  // Normalize the bright strokes inside the known nameplate. Only the
  // low-resolution, quantized vector, never pixels from the frame, is saved.
  function feature(img, r, foe) {
    const c = crop(img, r);
    if (!c || c.h < 5) return null;
    const { x, y, w, h } = c,
      data = img.data;
    const a = new Float32Array(w * h),
      xs = new Float32Array(w),
      ys = new Float32Array(h);
    let total = 0;
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const k = 4 * ((y + j) * img.width + x + i);
        const light = Math.min(data[k + 1], data[k] + 29, data[k + 2] + 29);
        const value =
          foe && i < w * 0.027 && j < 0.38 * h
            ? 0
            : clip((light - (foe ? 125 : 162)) / (foe ? 110 : 83));
        a[j * w + i] = value;
        xs[i] += value;
        ys[j] += value;
        total += value;
      }
    if (total < 6 || total > w * h * 0.59) return null;
    function bounds(s, t) {
      let f = 0,
        l = s.length - 1;
      while (f < l && s[f] < t) f++;
      while (l > f && s[l] < t) l--;
      return [f, l + 1];
    }
    const [x1, x2] = bounds(xs, Math.max(0.46, h * 0.032)),
      [y1, y2] = bounds(ys, Math.max(0.72, total * 0.006));
    const dx = x2 - x1,
      dy = y2 - y1,
      ratio = dx / dy;
    if (dx < 8 || dy < 5 || ratio < 1.25 || ratio > 10.5 || total / (dx * dy) > 0.7) return null;
    const v = new Float32Array(W * H);
    let bits = '';
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        let q = 0;
        for (let yy = 0; yy < 3; yy++)
          for (let xx = 0; xx < 3; xx++) {
            const sx = x1 + Math.floor(((i + (xx + 0.5) / 3) * dx) / W),
              sy = y1 + Math.floor(((j + (yy + 0.5) / 3) * dy) / H);
            q += a[sy * w + sx];
          }
        const k = j * W + i;
        v[k] = Math.round((q * 15) / 9);
        if (k & 1) bits += String.fromCharCode(v[k - 1] * 16 + v[k]);
      }
    return { ratio, bits: btoa(bits), vector: unit(v) };
  }
  // PREVIEW_FEATURES loads after this script. The same premultiplied RGBA
  // profiles work in battle if we exclude the diagonal border of the badge.
  let profiles;
  function iconProfiles() {
    if (!profiles && env.PREVIEW_FEATURES?.size === 16) {
      profiles = new Map();
      // Keep these profiles out of the six-member pre-battle recognizer.
      const mega = env.MEGA_FEATURES?.size === 16 ? env.MEGA_FEATURES.samples : [];
      for (const [name, bits] of env.PREVIEW_FEATURES.samples.concat(mega)) {
        if (!profiles.has(name)) profiles.set(name, []);
        const raw = atob(bits),
          rgba = new Uint8Array(16 * 16 * 4);
        for (let i = 0; i < raw.length; i++) {
          rgba[i * 2] = (raw.charCodeAt(i) >> 4) * 17;
          rgba[i * 2 + 1] = (raw.charCodeAt(i) & 15) * 17;
        }
        profiles.get(name).push(rgba);
      }
    }
    return profiles;
  }
  function iconMatch(img, anchor, foe, allowedMegas) {
    if (!anchor?.n || anchor.faint || !iconProfiles()) return null;
    const { data, width, height } = img,
      { n } = anchor;
    const x = anchor.x - n * (foe ? 0.27 : 0.24),
      y = anchor.y - n * (foe ? 0.015 : 0);
    const pad = 0.22 * n;
    if (x < pad || y < pad || x + pad >= width || y + pad >= height) return null;
    // Estimate this frame's pink/purple background. No colour samples from
    // the screenshot, icon crops or scores are persisted.
    const bg = [[], [], []];
    for (let j = -5; j <= 5; j++)
      for (let i = -4; i <= 4; i++) {
        const k = 4 * (Math.floor(y + j * n * 0.03) * width + Math.floor(x + i * n * 0.036));
        const r = data[k],
          g = data[k + 1],
          b = data[k + 2];
        if (foe ? r > g + 60 && r > b + 20 && b > g + 30 : b > r + 50 && b > g + 50)
          for (let c = 0; c < 3; c++) bg[c].push(data[k + c]);
      }
    if (bg[0].length < 6) return null;
    // A large purple icon can fill most of a purple plate. Prefer the
    // brighter cluster of the plate's dominant colour in this case.
    const primary = bg[foe ? 0 : 2];
    const floor = primary.slice().sort((l, r) => l - r)[Math.floor(primary.length * 0.75)] - 14;
    const base = bg.map((a) => {
      const cluster = a.filter((_, i) => primary[i] >= floor).sort((l, r) => l - r);
      return cluster[cluster.length >> 1];
    });
    const scores = new Map(),
      obs = new Float32Array(16 * 16 * 4);
    const indices = [];
    for (let j = 0; j < 16; j++)
      for (let i = 0; i < 16; i++)
        if (Math.abs(i - 7.5 + (j - 7.5) * 0.35) < 6 && Math.abs(j - 7.5) < 7)
          indices.push(4 * (j * 16 + i));
    function trial(dx, dy, names) {
      const step = (0.395 * n) / 16;
      let energy = 0;
      for (const i of indices) {
        const u = x + dx * n + (((i / 4) % 16) - 8) * step,
          v = y + dy * n + ((i >> 6) - 8) * step;
        obs[i] = obs[i + 1] = obs[i + 2] = 0;
        for (let j = 0; j < 3; j++)
          for (let l = 0; l < 3; l++) {
            const k =
              4 *
              (Math.floor(v + ((j + 0.5) * step) / 3) * width + Math.floor(u + ((l + 0.5) * step) / 3));
            for (let c = 0; c < 3; c++) obs[i + c] += data[k + c];
          }
        for (let c = 0; c < 3; c++) {
          const diff = (obs[i + c] = obs[i + c] / 9 - base[c]);
          energy += diff * diff;
        }
      }
      if (energy < indices.length * 450) return;
      for (const name of names) {
        let score = scores.get(name) || 0;
        for (const ref of profiles.get(name)) {
          let dot = 0,
            norm = 0;
          for (const i of indices) {
            const alpha = ref[i + 3] / 255;
            for (let c = 0; c < 3; c++) {
              const delta = ref[i + c] - base[c] * alpha;
              dot += obs[i + c] * delta;
              norm += delta * delta;
            }
          }
          score = Math.max(score, (2 * dot) / (energy + norm + indices.length * 90));
        }
        scores.set(name, score);
      }
    }
    const ranked = () => [...scores].sort((a, b) => b[1] - a[1]);
    trial(0, 0, profiles.keys());
    if (scores.size < 2) return null;
    const nearby = ranked()
      .slice(0, 20)
      .map(([name]) => name);
    for (const dx of [-0.015, 0, 0.015])
      for (const dy of [-0.015, 0, 0.015]) if (dx || dy) trial(dx, dy, nearby);
    const order = ranked();
    const [[name, score], [, next]] = order;
    if (score >= 0.79 && score - next >= 0.055) return { name, score, gap: score - next };
    // Some Mega silhouettes are shared by two species or registrations.
    // A high-quality spelling and (when needed) one registered form must
    // single out exactly one of the tied entries. Never use the closest
    // Mega merely because a weak badge happened to match the team.
    if (score >= 0.84 && allowedMegas.size) {
      const tied = order.filter(([, q]) => score - q < 0.055);
      const supported = tied.filter(([n]) => allowedMegas.has(n));
      if (supported.length === 1 && tied.every(([n, q]) => megaOf.has(n) && score - q <= 0.02)) {
        const [n, q] = supported[0];
        return { name: n, score: q, gap: 0 };
      }
    }
    return null;
  }
  // Keep manual crops authoritative. A corner detector can lend its icon
  // position only if both the name and the track refer to that same plate.
  function iconAnchor(img, opts, side, anchor) {
    const name = opts[side + 'Name'],
      bar = opts[side + 'Bar'];
    if (!name && !bar) return anchor;
    const a = name && bar ? locate(img, side === 'foe') : anchor;
    if (!a?.n) return null;
    for (const [manual, auto] of [
      [name, a.name],
      [bar, a.bar],
    ]) {
      if (!manual) continue;
      const c = crop(img, manual),
        ref = crop(img, auto);
      if (
        !c ||
        !ref ||
        Math.abs(c.x - ref.x) > a.n * 0.09 ||
        Math.abs(c.y + c.h / 2 - ref.y - ref.h / 2) > a.n * 0.05 ||
        c.h > ref.h + a.n * 0.09 ||
        c.w > ref.w + a.n * 0.1 ||
        (manual === bar && Math.abs(c.x + c.w - ref.x - ref.w) > a.n * 0.09)
      )
        return null;
    }
    return a;
  }
  function predict(f, opts, side, img, anchor) {
    const none = { name: null, confidence: 0, candidates: [], learned: false };
    if (!f) return none;
    const foe = side === 'foe',
      team = foe ? null : opts.team;
    const ranking = [];
    let highest = 0;
    function score(t, names, learned) {
      if (!names.length) return;
      const distance = Math.abs(Math.log(f.ratio / (t.ratio * (learned ? 1 : 1.02))));
      if (distance > 0.52) return;
      let corr = 0;
      for (let shift = -1; shift <= 1; shift++) {
        let sim = 0;
        for (let row = 0; row < H; row++)
          for (
            let i = row * W + Math.max(0, -shift), end = row * W + W - Math.max(0, shift);
            i < end;
            i++
          )
            sim += t.vector[i] * f.vector[i + shift];
        corr = Math.max(corr, sim);
      }
      const score = corr - 0.4 * distance + (learned && corr > 0.65 ? 0.06 : 0);
      highest = Math.max(highest, score);
      if (!team?.length || listedFor(names, team).length) ranking.push({ names, score, learned });
    }
    for (const t of templates) score(t, t.names, false);
    for (const t of samples)
      if (t.side === side) {
        // A correction teaches the spelling, not the form of a future opponent.
        const base = megaOf.get(t.name)?.values().next().value;
        const names = families.get(base || t.name);
        score(t, registeredForms(names) ? names : [t.name], true);
      }
    ranking.sort((a, b) => b.score - a.score);
    if (!ranking.length) return none;
    const top = ranking[0],
      next = ranking.find((r) => !r.names.some((n) => top.names.includes(n)));
    const margin = top.score - (next?.score || 0);
    const candidates = [...new Set(ranking.flatMap((r) => r.names))].slice(0, 6);
    const confidence = pct(clip(0.18 + 0.93 * top.score + Math.min(0.145, margin)));
    const reliable =
      top.score >= highest - 0.065 && top.score > 0.35 && margin > 0.035 && confidence >= 0.65;
    const canEvolve = top.names.some((n) => formsOf.has(n));
    if (!reliable || canEvolve || top.names.length > 1 || confidence < 0.72) {
      const roster = foe ? opts.preview : team;
      const registered = listedFor(top.names, roster);
      const constrained = reliable && confidence >= 0.72 ? (registered.length ? registered : top.names) : [];
      const allowed = new Set(constrained.flatMap((n) => [...(formsOf.get(n) || [])]));
      const icon = iconMatch(img, iconAnchor(img, opts, side, anchor), foe, allowed);
      const matches = (row) => row.names.some((n) => covers(n, icon.name));
      const match = icon && ranking.find(matches);
      // Small lettering can shift the first few text scores. Only a strong,
      // separated icon with supporting glyph evidence can resolve a tie.
      const corroborated =
        match &&
        (!reliable || confidence < 0.72 || matches(top)) &&
        ((match.score > 0.35 && match.score >= highest - 0.1) ||
          (highest < 0.5 && match.score > 0.18 && icon.score >= 0.84 && icon.gap >= 0.12));
      const group = corroborated ? match.names : top.names;
      const listed = listedFor(group, roster);
      const conflict = icon && listed.length && !listed.some((n) => covers(n, icon.name) || covers(icon.name, n));
      if (corroborated && !conflict && group.every((n) => profiles.has(n))) {
        return {
          name: icon.name,
          confidence: pct(icon.score),
          learned: match.learned,
          formSource: 'icon',
          candidates: [
            icon.name,
            ...(group.length > 1 || canEvolve ? formsFor(group) : candidates).filter((n) => n !== icon.name),
          ].slice(0, 6),
        };
      }
      if (group.length > 1) {
        if (reliable && listed.length === 1 && !conflict && (registeredForms(group) || !foe))
          return {
            name: listed[0],
            confidence,
            learned: top.learned,
            formSource: foe ? 'preview' : 'team',
            candidates: [...listed, ...group.filter((n) => n !== listed[0])],
          };
        return {
          ...none,
          formAmbiguous: reliable || !!corroborated,
          // Keep a supported icon as a tentative option if the preview disagrees.
          ...(foe && conflict && corroborated && group.includes(icon.name) ? { conflictIcon: icon.name } : {}),
          candidates: group,
          confidence: Math.min(0.6, confidence),
        };
      }
    }
    const name = reliable ? top.names[0] : null;
    return {
      name,
      confidence: name ? confidence : Math.min(0.6, confidence),
      candidates: canEvolve ? [...new Set([...formsFor(top.names), ...candidates])].slice(0, 6) : candidates,
      learned: !!name && top.learned,
    };
  }
  function read(img, opts, side) {
    const foe = side === 'foe',
      name = opts[side + 'Name'],
      bar = opts[side + 'Bar'];
    const anchor = name && bar ? null : locate(img, foe);
    const nameRect = name || anchor?.name,
      barRect = bar || anchor?.bar;
    return { nameRect, barRect, anchor, feature: feature(img, nameRect, foe) };
  }
  function scan(img, options = {}) {
    const result = { regions: {} };
    for (const side of ['foe', 'own']) {
      const { nameRect, barRect, feature, anchor } = read(img, options, side);
      if (anchor?.multiple) result.multiple = true;
      result.regions[side + 'Name'] = nameRect || null;
      result.regions[side + 'Bar'] = barRect || null;
      result[side] = {
        ...predict(feature, options, side, img, anchor),
        ...health(img, barRect, options[side + 'Bar'] ? null : anchor),
      };
    }
    if (result.multiple) {
      result.foe = {
        name: null,
        confidence: 0,
        candidates: [],
        learned: false,
        hp: null,
        hpConfidence: 0,
      };
      result.own = { ...result.foe };
    }
    return result;
  }
  function learn(img, opts, side, name) {
    if (!['own', 'foe'].includes(side) || !species.some((p) => p.name === name)) return false;
    const f = read(img, opts || {}, side).feature;
    if (!f) return false;
    try {
      const next = samples
        .filter((t) => t.side !== side || t.bits !== f.bits)
        .concat({ ...f, name, side })
        .slice(-100);
      env.localStorage.setItem(
        KEY,
        JSON.stringify(next.map(({ name, bits, ratio, side }) => ({ name, bits, ratio, side }))),
      );
      samples = next;
      return true;
    } catch (e) {
      return false;
    }
  }
  function clear() {
    samples = [];
    try {
      env.localStorage.removeItem(KEY);
    } catch (e) {}
  }
  env.Vision = { scan, learn, clear, count: () => samples.length };
})(window);
