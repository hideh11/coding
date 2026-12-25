/* Korean team sheet reader. OCR is restricted to local catalog labels.
 * Coordinates are in the calibrated two-column 1536 x 960 image. */
(function (g) {
  'use strict';
  const WIDTH = 60,
    HEIGHT = 14;
  const data = g.CHAMPIONS_DATA;
  const names = new Map(),
    banks = {};
  const catalog = Object.fromEntries(
    ['species', 'moves', 'abilities', 'items'].map((k) => [k, new Map(data[k].map((p) => [p.name, p]))]),
  );
  const title = (p) => p.ko.split(' (')[0];
  const clip = (x) => Math.max(0, Math.min(1, x));
  function unit(v) {
    let sum = 0,
      energy = 0;
    for (let i = 0; i < v.length; i++) sum += v[i];
    const mean = sum / v.length;
    for (let i = 0; i < v.length; i++) {
      v[i] -= mean;
      energy += v[i] * v[i];
    }
    const scale = 1 / Math.sqrt(energy || 1);
    for (let i = 0; i < v.length; i++) v[i] *= scale;
    return v;
  }
  function template(label) {
    if (names.has(label)) return names.get(label);
    const [length, packed] = g.SHEET_GLYPHS[label];
    const s = atob(packed),
      vec = new Float32Array(WIDTH * HEIGHT);
    if (s.length * 2 !== vec.length) throw Error('글자 특징 파일이 손상되었습니다.');
    for (let j = 0; j < s.length; j++) {
      const c = s.charCodeAt(j);
      vec[j * 2] = c >>> 4;
      vec[j * 2 + 1] = c & 15;
    }
    const row = { label, length, vec: unit(vec) };
    names.set(label, row);
    return row;
  }
  function bank(key) {
    if (!banks[key]) {
      const rows = new Map();
      for (const p of data[key]) {
        if (!p.ko || (key === 'species' && p.mega)) continue;
        const label = title(p);
        if (!rows.has(label)) rows.set(label, { ...template(label), options: [] });
        rows.get(label).options.push(p.name);
      }
      banks[key] = [...rows.values()];
    }
    return banks[key];
  }
  function dot(a, b) {
    let x = 0;
    for (let i = 0; i < a.length; i++) x += a[i] * b[i];
    return x;
  }
  // White lettering on a blue/purple card. Estimate the background locally
  // rather than imposing a single threshold on all six cards.
  function extract(img, x, y, w, h) {
    const buf = new Float32Array(w * h),
      bins = new Uint32Array(256);
    for (let r = 0; r < h; r++)
      for (let c = 0; c < w; c++) {
        const p = 4 * ((r + y) * img.width + x + c);
        const val = (img.data[p] + img.data[p + 1]) >> 1;
        buf[r * w + c] = val;
        bins[val]++;
      }
    function percentile(q) {
      let t = q * w * h;
      for (let i = 0; i < 256; i++) {
        t -= bins[i];
        if (t <= 0) return i;
      }
      return 255;
    }
    const bg = percentile(0.45),
      contrast = percentile(0.996) - bg;
    if (contrast < 28) return null;
    let l = w,
      t = h,
      r = -1,
      b = -1,
      n = 0;
    for (let j = 0; j < h; j++) {
      // Card headers include a specular edge and horizontal banding.
      // Ignore uniform light rows when the page was resampled.
      const sample = buf.slice(j * w, (j + 1) * w).sort();
      const baseline = Math.max(bg - contrast * 0.13, sample[Math.floor(w * 0.17)]);
      for (let i = 0; i < w; i++) {
        const k = j * w + i;
        const a = (buf[k] = clip((buf[k] - baseline - contrast * 0.14) / (contrast * 0.9)));
        if (a < 0.37) continue;
        l = Math.min(l, i);
        t = Math.min(t, j);
        r = Math.max(r, i);
        b = Math.max(b, j);
        n++;
      }
    }
    if (r - l < 9 || b - t < h * 0.36 || l > 14 || n < 45 || n / (w * h) > 0.55) return null;
    const width = r - l + 1,
      height = b - t + 1;
    const vec = new Float32Array(WIDTH * HEIGHT);
    // Area sampling smooths subpixel differences after JPEG scaling.
    for (let j = 0; j < height; j++) {
      const y0 = (j * HEIGHT) / height,
        y1 = ((j + 1) * HEIGHT) / height;
      for (let i = 0; i < width; i++) {
        const v = buf[(t + j) * w + l + i];
        if (!v) continue;
        const x0 = (i * WIDTH) / width,
          x1 = ((i + 1) * WIDTH) / width;
        for (let a = Math.floor(y0); a < y1; a++)
          for (let c = Math.floor(x0); c < x1; c++)
            vec[a * WIDTH + c] +=
              v * (Math.min(a + 1, y1) - Math.max(a, y0)) * (Math.min(c + 1, x1) - Math.max(c, x0));
      }
    }
    return { width, height, vec: unit(vec) };
  }
  function translate(v, dx, dy) {
    const out = new Float32Array(v.length);
    for (let y = 0; y < HEIGHT; y++)
      for (let x = 0; x < WIDTH; x++) {
        const u = Math.min(WIDTH - 1, Math.max(0, x + dx)),
          w = Math.min(HEIGHT - 1, Math.max(0, y + dy));
        const i = Math.floor(u),
          j = Math.floor(w),
          tx = u - i,
          ty = w - j;
        const a = j * WIDTH + i,
          b = j * WIDTH + Math.min(i + 1, WIDTH - 1),
          c = Math.min(j + 1, HEIGHT - 1) * WIDTH + i,
          d = c + b - a;
        out[y * WIDTH + x] = (v[a] * (1 - tx) + v[b] * tx) * (1 - ty) + (v[c] * (1 - tx) + v[d] * tx) * ty;
      }
    return unit(out);
  }
  function rank(img, slot, kind, index) {
    const ox = 640 * (slot % 2),
      oy = 174 * Math.floor(slot / 2);
    const rect = {
      species: [213, 286, 180, 32],
      abilities: [218, 326, 211, 28],
      items: [218, 364, 211, 28],
      moves: [547, 291 + index * 36, 166, 27],
    }[kind];
    const patch = extract(img, ox + rect[0], oy + rect[1], rect[2], rect[3]);
    if (!patch) return [];
    const chars = patch.width / (kind === 'species' ? 25.6 : 19);
    const result = [];
    const variations = [patch.vec];
    if (kind === 'species' || kind === 'items' || chars < 2.6) {
      for (const dx of [-1, 0, 1])
        for (const dy of [-0.55, 0, 0.55]) if (dx || dy) variations.push(translate(patch.vec, dx, dy));
    }
    for (const row of bank(kind)) {
      const diff = Math.abs(chars - row.length);
      if (diff > 0.85) continue;
      const score = Math.max(...variations.map((v) => dot(row.vec, v))) - Math.max(0, diff - 0.08) * 0.34;
      for (const name of row.options) result.push({ name, score, label: row.label });
    }
    result.sort((a, b) => b.score - a.score);
    return result;
  }
  // Score margins only screen uncertain text. They are not probabilities.
  function reliable(rows, min = 0.57, margin = 0.06) {
    if (!rows.length || rows[0].score < min) return false;
    const next = rows.find((r) => r.label !== rows[0].label);
    return !next || next.score + margin <= rows[0].score;
  }
  function read(img, slot, namesOnly = false) {
    if (
      !img ||
      img.width !== 1536 ||
      img.height !== 960 ||
      img.data?.length !== 1536 * 960 * 4 ||
      !Number.isInteger(slot) ||
      slot < 0 ||
      slot >= 6
    )
      throw Error('보정된 6마리 화면이 필요합니다.');
    const issues = [];
    const rows = rank(img, slot, 'species', 0);
    if (!reliable(rows)) issues.push('포켓몬 이름 확인');
    const candidates =
      rows[0]?.score >= 0.36 ? rows.filter((r) => r.label === rows[0].label).map((r) => r.name) : [];
    const result = { species: candidates[0] || '', candidates, issues, ok: !issues.length };
    if (namesOnly) return result;
    const abilities = rank(img, slot, 'abilities', 0);
    const items = rank(img, slot, 'items', 0);
    const moves = [0, 1, 2, 3].map((i) => rank(img, slot, 'moves', i));
    // Distinguish regional forms only with independent confident evidence.
    // Several forms have identical Korean names and matching movesets.
    const stone = catalog.items.get(items[0]?.name)?.megaStone;
    if (candidates.length > 1) {
      const compatible = candidates.filter((name) => {
        const s = catalog.species.get(name);
        return (
          !(reliable(items) && stone && !stone[name]) &&
          !(reliable(abilities) && !s.abilities.includes(abilities[0].name)) &&
          moves.every((a) => !reliable(a) || s.moves.includes(a[0].name))
        );
      });
      if (compatible.length) result.species = compatible[0];
      if (compatible.length !== 1) issues.push('같은 이름의 폼 확인');
    }
    const s = catalog.species.get(result.species);
    function readLabel(rows, legal, label) {
      const pool = legal ? rows.filter((r) => legal.includes(r.name)) : rows;
      const top = pool[0];
      const conflict = top && rows[0].score > top.score + 0.055;
      if (!reliable(pool, 0.56, 0.05) || conflict) issues.push(label + ' 확인');
      if (!top || top.score < 0.38 || rows[0].score > top.score + 0.16) return '';
      return top.name;
    }
    result.ability = readLabel(abilities, s?.abilities, '특성');
    // Mega stone labels often differ only before a shared suffix. A stone
    // corresponding to this form is preferred only for an uncertain read.
    const applicable = items.filter((r) => {
      const mapping = catalog.items.get(r.name)?.megaStone;
      return !s || !mapping || mapping[s.name];
    });
    if (stone && s && !stone[s.name] && items[0].score > (applicable[0]?.score ?? 0) + 0.03) {
      result.item = readLabel(items, null, '도구');
      issues.push('메가스톤과 종의 조합 확인');
    } else {
      result.item = readLabel(applicable, null, '도구');
    }
    result.moves = moves.map((rows, i) => readLabel(rows, s?.moves, '기술 ' + (i + 1)));
    const present = result.moves.filter(Boolean);
    if (new Set(present).size < present.length) issues.push('중복된 기술 확인');
    result.ok = !issues.length;
    return result;
  }
  g.SheetText = Object.freeze({ read });
})(window);
