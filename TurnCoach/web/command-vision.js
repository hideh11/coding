/* Offline HUD signals. A missing menu or unreadable timer is not a turn boundary. */
(function (env) {
  'use strict';
  function menuVisible({ data: d, width: w, height: h }, scale) {
    const radius = scale / 20;
    function color(x, y) {
      if (x < 0 || x >= w || y < 0 || y >= h) return 0;
      const i = 4 * (Math.floor(y) * w + Math.floor(x)),
        r = d[i],
        g = d[i + 1],
        b = d[i + 2];
      if (r > 170 && g > 165 && b > 202) return 1;
      if (b > 150 && b > r + 54 && b > g + 54 && Math.abs(r - g) < 90) return 2;
      if (r > 158 && g > 193 && b < 105) return 3;
      return 0;
    }
    // Check a near-continuous pale rim and a purple or selected yellow
    // interior. Ignore the bottom arc where the button label overlaps.
    function button(x, y) {
      let purple = 0,
        yellow = 0,
        rim = 0;
      for (let i = 0; i < 24; i++) {
        const angle = Math.PI * (0.75 + (i * 1.5) / 23),
          dx = Math.cos(angle) * radius,
          dy = Math.sin(angle) * radius;
        const inner = color(x + dx * 0.79, y + dy * 0.79);
        if (inner === 2) purple++;
        if (inner === 3) yellow++;
        if (i + 1 - Math.max(purple, yellow) > 5) return false;
        for (let k = 0; k <= 6; k++) {
          const t = 0.9 + 0.025 * k;
          if (color(x + dx * t, y + dy * t) === 1) {
            rim++;
            break;
          }
        }
        if (i + 1 - rim > 5) return false;
      }
      let symbol = 0,
        label = 0,
        outline = 0;
      for (let i = -6; i <= 6; i++)
        for (let j = -4; j <= 4; j++) {
          if (color(x + i * 0.078 * radius, y + j * 0.11 * radius) === (purple > yellow ? 1 : 2))
            symbol++;
          const t = color(x + i * 0.095 * radius, y + (0.84 + j * 0.031) * radius);
          if (t === 1) label++;
          if (!t) outline++;
        }
      return symbol >= 16 && symbol <= 95 && label >= 10 && outline >= 8;
    }
    // The switch button is one radius left and just over two radii below
    // Fight. Android capture surfaces may include an inset or crop a
    // narrow edge. Slide both controls together and bound the sample
    // coordinates so a cropped button cannot wrap to the next row.
    const center = h - 0.19 * scale - Math.max(0, h - (9 * scale) / 16) * 0.67;
    for (let dx = -6; dx <= 25; dx++)
      for (let dy = -10; dy <= 10; dy++) {
        const x = w - radius * (1.4 + 0.065 * dx),
          y = center + dy * 0.07 * radius;
        if (button(x, y) && button(x - 0.92 * radius, y + 2.24 * radius)) return true;
      }
    return false;
  }

  // Compare normalized glyphs against ordinary text rasterized locally by
  // the WebView. The cache contains only these generated font samples.
  let fonts;
  function feature(ink, x, y, w, h, word) {
    const cols = word ? 56 : 12,
      rows = word ? 9 : 16;
    const v = new Float32Array(cols * rows);
    let sum = 0,
      ss = 0;
    for (let j = 0, k = 0; j < rows; j++)
      for (let i = 0; i < cols; i++, k++) {
        let a = 0;
        for (let m = 0; m < 2; m++)
          for (let n = 0; n < 2; n++)
            a += ink(
              Math.floor(x + ((i + 0.25 + 0.5 * n) * w) / cols),
              Math.floor(y + ((j + 0.25 + 0.5 * m) * h) / rows),
            );
        v[k] = a;
        sum += a;
        ss += a * a;
      }
    const avg = sum / v.length,
      norm = Math.sqrt(Math.max(0.001, ss - avg * sum));
    for (let k = 0; k < v.length; k++) v[k] = (v[k] - avg) / norm;
    return v;
  }
  function fontSamples() {
    if (fonts) return fonts;
    const canvas = env.document?.createElement('canvas');
    if (!canvas) return null;
    canvas.width = 280;
    canvas.height = 60;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    if (!g) return null;
    function glyph(text, word = false) {
      g.clearRect(0, 0, 280, 60);
      g.font = (word ? '' : 'bold ') + '44px sans-serif';
      g.fillText(text, 5, 50);
      const d = g.getImageData(0, 0, 280, 60).data;
      const ink = (x, y) => d[4 * (280 * y + x) + 3] / 255;
      let l = 280,
        r = 0,
        t = 60,
        b = 0;
      for (let y = 0; y < 60; y++)
        for (let x = 0; x < 280; x++)
          if (ink(x, y) > 0.4) {
            l = Math.min(l, x);
            r = Math.max(r, x);
            t = Math.min(t, y);
            b = Math.max(b, y);
          }
      return feature(ink, l, t, r - l + 1, b - t + 1, word);
    }
    fonts = {
      word: glyph('COMMAND', true),
      digits: Array.from({ length: 10 }, (_, i) => glyph(String(i))),
    };
    return fonts;
  }
  function similarity(a, b) {
    let score = 0;
    for (let i = 0; i < a.length; i++) score += a[i] * b[i];
    return score;
  }
  function commandLabel(ink, cx, cy, scale, ref) {
    // Favor the central position. Ensure each quarter contains strokes,
    // so a partially covered label cannot match on the surviving letters.
    for (const width of [0.071, 0.068, 0.074])
      for (const i of [0, 1, -1, 2, -2, 3, -3])
        for (const j of [0, 1, -1]) {
          const v = feature(
            ink,
            cx + (-0.076 - width / 2 + i * 0.001) * scale,
            cy + (-0.0048 + j * 0.0008) * scale,
            width * scale,
            0.0096 * scale,
            true,
          );
          if (similarity(v, ref) < 0.47) continue;
          const zones = [0, 0, 0, 0];
          for (let k = 0; k < v.length; k++) if (v[k] > 0) zones[Math.floor((k % 56) / 14)] += v[k] ** 2;
          if (zones.every((z) => z > 0.04)) return true;
        }
    return false;
  }
  // White or amber digits can also appear in the move picker. Find pairs
  // independently of the circular buttons, then require the COMMAND label.
  function timer({ data: d, width: w }, scale) {
    if (scale < 640) return null;
    const x0 = Math.floor(w - 0.152 * scale),
      y0 = Math.floor(0.122 * scale),
      width = Math.ceil(0.139 * scale),
      height = Math.ceil(0.106 * scale);
    function ink(x, y, amber = false) {
      const k = 4 * (w * y + x),
        r = d[k],
        g = d[k + 1],
        b = d[k + 2];
      return Math.min(
        1,
        Math.max(
          0,
          amber ? Math.min(r - 145, g - 95, g - b - 18) / 80 : (Math.min(r + 6, g, b) - 108) / 98,
        ),
      );
    }
    const found = [];
    // A scaled-down numeral can be only 6 by 9 pixels. Keep diagonal
    // strokes connected without joining distinct components across rows.
    const steps = [-1, 1, -width, width];
    if (scale < 1024) steps.push(-width - 1, -width + 1, width - 1, width + 1);
    for (const amber of [false, true]) {
      const mask = new Uint8Array(width * height),
        boxes = [];
      for (let i = 0; i < mask.length; i++)
        mask[i] = ink(x0 + (i % width), y0 + Math.floor(i / width), amber) > 0.55;
      for (let i = 0; i < mask.length; i++) {
        if (!mask[i]) continue;
        const stack = [i];
        mask[i] = 0;
        let l = width,
          r = 0,
          t = height,
          b = 0;
        while (stack.length) {
          const k = stack.pop(),
            x = k % width,
            y = Math.floor(k / width);
          l = Math.min(l, x);
          r = Math.max(r, x);
          t = Math.min(t, y);
          b = Math.max(b, y);
          for (const step of steps) {
            const m = k + step;
            if (mask[m] && Math.abs((m % width) - x) <= 1) {
              mask[m] = 0;
              stack.push(m);
            }
          }
        }
        const dx = r - l + 1,
          dy = b - t + 1;
        if (dy > 0.01 * scale && dy < 0.016 * scale && dx > 0.28 * dy && dx < dy)
          boxes.push({ x: x0 + l, y: y0 + t, w: dx, h: dy });
      }
      if (boxes.length > 16) return null;
      for (const a of boxes)
        for (const b of boxes) {
          const cx = (a.x + b.x + b.w) / 2,
            cy = (a.y + b.y + (a.h + b.h) / 2) / 2;
          if (
            b.x <= a.x + a.w ||
            b.x - a.x - a.w > 0.006 * scale + 1.15 ||
            Math.abs(a.y - b.y) > 0.002 * scale ||
            Math.abs(a.h - b.h) > 0.002 * scale ||
            cx < w - 0.133 * scale || cx > w - 0.023 * scale
          )
            continue;
          const refs = fontSamples();
          if (!refs) return null;
          const digit = (box) => {
            const v = feature((x, y) => ink(x, y, amber), box.x, box.y, box.w, box.h, false);
            const ranks = refs.digits
              .map((ref, i) => [i, similarity(v, ref)])
              .sort((a, b) => b[1] - a[1]);
            if (ranks[0][1] < 0.52 || ranks[0][1] - ranks[1][1] < 0.07) return null;
            return ranks[0][0];
          };
          const first = digit(a),
            second = digit(b);
          if (first === null || second === null) continue;
          if (commandLabel(ink, cx, cy, scale, refs.word)) found.push(10 * first + second);
        }
    }
    return found.length === 1 ? found[0] : null;
  }
  function scan(img) {
    const scale = Math.min(img?.width, (img?.height * 16) / 9);
    if (
      !Number.isInteger(img?.width) ||
      !Number.isInteger(img?.height) ||
      scale < 400 ||
      img.width < img.height ||
      img.data?.length !== img.width * img.height * 4
    )
      return { menu: false, seconds: null };
    return { menu: menuVisible(img, scale), seconds: timer(img, scale) };
  }
  env.CommandVision = { scan };
})(window);
