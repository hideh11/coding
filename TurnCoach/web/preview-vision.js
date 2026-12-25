/* Local team-preview recognition. Layout comes from the six type badges,
 * independently of the trainer names, language, and the left-hand team. */
'use strict';
window.PreviewVision = (() => {
  const N = PREVIEW_FEATURES.size,
    size = N * N,
    dotLen = size * 3;
  const mons = new Map(CHAMPIONS_DATA.species.map((s) => [s.name, s]));
  let profiles;
  function init() {
    if (profiles) return profiles;
    profiles = PREVIEW_FEATURES.samples.map(([name, text]) => {
      const b = atob(text),
        v = new Float32Array(dotLen),
        a = new Float32Array(size);
      let rr = 0,
        gg = 0,
        bb = 0,
        aa = 0,
        ss = 0;
      for (let i = 0, j = 0; i < size; i++, j += 3) {
        let hi = b.charCodeAt(2 * i),
          lo = b.charCodeAt(2 * i + 1);
        const r = (v[j] = (hi >> 4) * 17),
          g = (v[j + 1] = (hi & 15) * 17),
          blue = (v[j + 2] = (lo >> 4) * 17),
          alpha = (a[i] = (lo & 15) / 15);
        ss += r * r + g * g + blue * blue;
        aa += alpha * alpha;
        rr += r * alpha;
        gg += g * alpha;
        bb += blue * alpha;
      }
      return { name, v, a, rr, gg, bb, aa, ss };
    });
    return profiles;
  }
  function locate(frame) {
    const { data, width, height } = frame;
    if (width < 390 || height < 200 || width < height * 1.05 || width > height * 4) return [];
    // Integral whiteness image, independent of capture resolution.
    const h = Math.min(300, height),
      scale = height / h,
      w = Math.floor(width / scale),
      stride = w + 1;
    const sum = new Float32Array(stride * (h + 1));
    for (let y = 0; y < h; y++) {
      let acc = 0;
      const row = Math.floor((y + 0.5) * scale) * width;
      for (let x = w >> 1; x < w; x++) {
        let i = (row + Math.floor((x + 0.5) * scale)) * 4;
        acc += Math.min(1, Math.max(0, (Math.min(data[i], data[i + 1], data[i + 2]) - 155) / 80));
        sum[(y + 1) * stride + x + 1] = sum[y * stride + x + 1] + acc;
      }
    }
    function box(x, y, r) {
      const b = (y + r) * stride,
        t = (y - r) * stride;
      return sum[b + x + r] - sum[b + x - r] - sum[t + x + r] + sum[t + x - r];
    }
    const line = new Float32Array(h),
      found = [];
    for (let p = Math.max(14, Math.round(h * 0.055)); p < h * 0.191; p += 0.5) {
      let inner = Math.round(0.143 * p),
        outer = Math.round(0.235 * p);
      const span = outer * outer - inner * inner;
      let dx = Math.max(1, Math.round(p / 22)),
        maxY = Math.floor(h - 5 * p - outer);
      for (let x = Math.max(Math.round(w * 0.565), Math.round(1.8 * p) + 1); x < w - outer; x += dx) {
        let hits = 0;
        for (let y = outer; y < h - outer; y++) {
          let center = box(x, y, inner);
          const val =
            Math.min(0.65, center / (4 * inner * inner)) - (0.86 * (box(x, y, outer) - center)) / (4 * span);
          line[y] = Math.max(0, val);
          if (val > 0.15) hits++;
        }
        if (hits < 6) continue;
        let top = 0,
          first = 0;
        for (let y = outer; y < maxY; y++) {
          if (line[y] < 0.09) continue;
          let val = line[y],
            count = 0;
          for (let k = 1; k <= 5; k++) {
            let q = line[Math.round(y + p * k)];
            if (q > 0.13) count++;
            val += q;
          }
          if (count >= 4 && val > top) {
            top = val;
            first = y;
          }
        }
        if (top > 1.42) found.push({ x, y: first, p, score: top });
      }
    }
    found.sort((a, b) => b.score - a.score);
    const modes = [];
    for (let f of found) {
      if (f.score < found[0].score * 0.68) break;
      if (
        modes.some(
          (g) =>
            Math.abs(g.x - f.x) < 0.24 * g.p &&
            Math.abs(g.y - f.y) < 0.22 * g.p &&
            Math.abs(g.p - f.p) < 0.08 * g.p,
        )
      )
        continue;
      modes.push(f);
      if (modes.length >= 6) break;
    }
    return modes.map((m) => ({ x: m.x * scale, y: m.y * scale, p: m.p * scale, strength: m.score }));
  }
  function crops(img, x, y, side) {
    const { width: w, height: h, data: d } = img;
    const c = new Float32Array(dotLen),
      g = new Float32Array(size);
    if (x - side * 0.52 < 0 || y - side * 0.46 < 0 || y + side * 0.46 >= h || x + side * 0.52 >= w)
      return null;
    // Estimate background from both sides. Robust to one bright streak or gender badge.
    const R = [],
      G = [],
      B = [];
    for (let i = 0; i < 14; i++)
      for (let k of [-0.56, 0.56]) {
        let a = (Math.floor(y + (side * (i - 6.5)) / 16) * w + Math.floor(x + side * k)) * 4;
        R.push(d[a]);
        G.push(d[a + 1]);
        B.push(d[a + 2]);
      }
    const asc = (a, b) => a - b;
    const r = R.sort(asc)[14],
      green = G.sort(asc)[14],
      b = B.sort(asc)[14];
    let ss = 0;
    for (let iy = 0, j = 0, t = 0; iy < N; iy++) {
      let y0 = y + side * (iy / N - 0.5);
      for (let ix = 0; ix < N; ix++, t++, j += 3) {
        let x0 = x + side * (ix / N - 0.5),
          fr = 0,
          fg = 0,
          fb = 0;
        for (let dy = 0; dy < 3; dy++) {
          let row = Math.max(0, Math.min(h - 1, Math.floor(y0 + ((side / N) * (dy + 0.5)) / 3))) * w;
          for (let dx = 0; dx < 3; dx++) {
            let index = (row + Math.floor(x0 + ((side / N) * (dx + 0.5)) / 3)) * 4;
            fr += d[index];
            fg += d[index + 1];
            fb += d[index + 2];
          }
        }
        fr = c[j] = fr / 9 - r;
        fg = c[j + 1] = fg / 9 - green;
        fb = c[j + 2] = fb / 9 - b;
        g[t] = fr * r + fg * green + fb * b;
        ss += fr * fr + fg * fg + fb * fb;
      }
    }
    return { c, g, ss, r, green, b, sq: r * r + green * green + b * b };
  }
  function compare(obs, ref) {
    const a = ref.a,
      v = ref.v,
      c = obs.c,
      g = obs.g;
    let dot = 0;
    for (let i = 0, j = 0; i < size; i++, j += 3) {
      dot += v[j] * c[j] + v[j + 1] * c[j + 1] + v[j + 2] * c[j + 2] - a[i] * g[i];
    }
    const ss = ref.ss + ref.aa * obs.sq - 2 * (ref.rr * obs.r + ref.gg * obs.green + ref.bb * obs.b);
    // Contrast-normalized correlation with an energy penalty for nearly flat regions.
    return dot / (0.72 * Math.sqrt(ss * obs.ss) + 0.14 * (ss + obs.ss) + size * 100);
  }
  function identify(img, rect, probe = false) {
    const { x, y, side } = rect,
      scores = new Map();
    function trial(dx, dy, s, list) {
      const obs = crops(img, x + side * dx, y + side * dy, side * s);
      if (!obs || obs.ss < size * 450) return;
      for (let ref of list) {
        let v = compare(obs, ref);
        const old = scores.get(ref);
        if (!old || old < v) scores.set(ref, v);
      }
    }
    let all = init();
    trial(0, 0, 1, all);
    if (!scores.size) return { score: 0, choices: [], rect };
    const best = () => Array.from(scores).sort((a, b) => b[1] - a[1]);
    let shortlist = best()
      .slice(0, probe ? 8 : 30)
      .map((a) => a[0]);
    for (let dx of [-0.044, 0, 0.044])
      for (let dy of [-0.044, 0, 0.044]) {
        if (dx !== 0 || dy !== 0) trial(dx, dy, 1, shortlist);
      }
    let choices = [],
      seen = new Set();
    for (const [ref, score] of best()) {
      // Both ability variants share a preview icon. Use the ordinary form.
      if (ref.name === 'Greninja-Bond' || seen.has(ref.name)) continue;
      seen.add(ref.name);
      choices.push({ name: ref.name, score });
      if (choices.length === 5) break;
    }
    const score = choices[0].score,
      gap = score - (choices[1]?.score || 0);
    return { score, gap, choices, rect };
  }
  function scan(img) {
    if (
      !img ||
      !Number.isInteger(img.width) ||
      !Number.isInteger(img.height) ||
      img.data?.length !== img.width * img.height * 4
    )
      throw Error('이미지를 읽을 수 없습니다.');
    const modes = locate(img);
    if (!modes.length) return null;
    let layout = null;
    const guess = (m, ox, oy, side) => {
      const rects = Array.from({ length: 6 }, (_, i) => ({
        x: m.x + m.p * ox,
        y: m.y + m.p * (i + oy),
        side: m.p * side,
      }));
      const samples = [0, 2, 4].map((i) => identify(img, rects[i], true));
      const fit = samples.reduce((v, r) => v + Math.max(0, r.score), 0) / 3;
      if (!layout || layout.fit < fit) layout = { rects, fit };
    };
    for (let m of modes) {
      guess(m, -1.18, 0.169, 0.856);
      if (layout.fit > 0.79) break;
      guess(m, -0.772, 0.169, 0.856);
      if (layout.fit > 0.79) break;
    }
    if (!layout || layout.fit < 0.45) return null;
    const rows = layout.rects.map((rect) => identify(img, rect));
    let valid = 0;
    const duplicates = new Map();
    for (const r of rows) {
      r.name = r.choices[0]?.name || '';
      const mon = mons.get(r.name);
      if (r.score > 0.52) valid++;
      r.ok = !!mon && r.score > 0.64 && r.gap > 0.036;
      if (mon) {
        if (duplicates.has(mon.num)) r.ok = duplicates.get(mon.num).ok = false;
        duplicates.set(mon.num, r);
      }
    }
    if (valid < 3 || rows.filter((r) => r.score > 0.72 && r.gap > 0.04).length < 2) return null;
    return { rows, ok: rows.every((r) => r.ok) };
  }
  return { scan, locate };
})();
