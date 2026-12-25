/* Locate two columns of three violet cards. Use their bounds to correct for
 * letterboxing, different display sizes and cropped margins before reading text. */
'use strict';
window.SheetLayout = (() => {
  const bad = '한국어 파티 화면에서 보라색 카드 6개와 선택한 탭이 모두 보이도록 캡처해 주세요.';
  const violet = (a, i) =>
    a[i] > 55 && a[i] < 196 && a[i + 2] > 125 && a[i + 2] - a[i] > 30 && a[i + 2] - a[i + 1] > 33;
  function bands(signal, min, minLen, gap) {
    let list = [],
      start = -100,
      last = -100;
    for (let i = 0; i < signal.length; i++)
      if (signal[i] >= min) {
        if (i - last > gap + 1) {
          if (last - start + 1 >= minLen) list.push([start, last]);
          start = i;
        }
        last = i;
      }
    if (last - start + 1 >= minLen) list.push([start, last]);
    return list;
  }
  const center = ([l, r]) => (l + r + 1) / 2;
  function bounds({ data: a, width: w, height: h }) {
    const ys = new Int32Array(h);
    for (let i = 0; i < w * h; i++) if (violet(a, i * 4)) ys[Math.floor(i / w)]++;
    const rows = bands(ys, w * 0.355, h * 0.064, Math.max(2, Math.round(h * 0.003)));
    let best;
    for (let i = 0; i + 2 < rows.length; i++) {
      const trio = rows.slice(i, i + 3),
        centers = trio.map(center);
      const pitch = (centers[2] - centers[0]) / 2;
      if (
        pitch < 50 ||
        Math.abs(centers[1] - centers[0] - pitch) > 0.055 * pitch ||
        trio.some(([t, b]) => b - t < 0.74 * pitch || b - t > 0.975 * pitch)
      )
        continue;
      const xs = new Int32Array(w);
      for (const [t, b] of trio)
        for (let y = t; y <= b; y++) for (let x = 0; x < w; x++) if (violet(a, 4 * (y * w + x))) xs[x]++;
      const cols = bands(xs, pitch * 1.42, pitch * 0.95, Math.round(0.174 * pitch));
      if (cols.length !== 2) continue;
      const [left, right] = cols;
      const span = center(right) - center(left);
      if (
        span / pitch < 2.7 ||
        span / pitch > 4.8 ||
        cols.some(([l, r]) => Math.abs((r - l + 1) / span - 0.93) > 0.09)
      )
        continue;
      if (!best || best.pitch < pitch) best = { pitch, centers, cols };
    }
    if (!best) throw Error(bad);
    const { pitch, centers, cols } = best;
    const sx = (center(cols[1]) - center(cols[0])) / 640.5,
      sy = pitch / 174;
    let tx = (center(cols[0]) + center(cols[1])) / 2 - 768 * sx;
    let ty = centers[1] - 532.5 * sy;
    // Do not blur text with a subpixel shift when an edge is off by a pixel.
    if (Math.abs(sx - w / 1536) < 0.003 && Math.abs(tx) < 2) tx = 0;
    if (Math.abs(sy - h / 960) < 0.004 && Math.abs(ty) < 2.6) ty = 0;
    const scaleX = tx === 0 ? w / 1536 : sx,
      scaleY = ty === 0 ? h / 960 : sy;
    function selected(cx) {
      let count = 0,
        area = 0;
      for (let y = Math.max(0, Math.round(ty + 229 * scaleY)); y < Math.min(h, ty + 257 * scaleY); y++)
        for (let x = Math.round(tx + (cx - 105) * scaleX); x < tx + (cx + 105) * scaleX; x++) {
          const i = (y * w + x) * 4;
          area++;
          if (a[i + 1] > 183 && a[i + 1] - a[i + 2] > 78 && a[i] - a[i + 2] > 45) count++;
        }
      return count / Math.max(1, area);
    }
    const left = selected(625),
      right = selected(910);
    if (Math.max(left, right) < 0.34 || Math.abs(left - right) < 0.24) throw Error(bad);
    return { tx, ty, sx: scaleX, sy: scaleY, kind: left > right ? 'ability' : 'stats' };
  }
  async function load(file) {
    if (!file || file.size <= 0 || file.size > 30000000)
      throw Error('한 장에 30MB 이하인 화면 캡처를 사용해 주세요.');
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      try {
        await img.decode();
      } catch {
        throw Error('사진을 열 수 없습니다. JPG, PNG, WebP 파일을 확인하세요.');
      }
      const width = img.naturalWidth,
        height = img.naturalHeight;
      if (
        width < 720 ||
        height < 360 ||
        width / height < 1.14 ||
        width / height > 3.4 ||
        width * height > 45000000
      )
        throw Error('가로 720픽셀 이상의 가로 화면 캡처를 사용하세요.');
      const c = document.createElement('canvas');
      const scale = Math.min(1, 2048 / width);
      c.width = Math.round(width * scale);
      c.height = Math.round(height * scale);
      const k = c.getContext('2d', { willReadFrequently: true });
      k.drawImage(img, 0, 0, c.width, c.height);
      const box = bounds(k.getImageData(0, 0, c.width, c.height));
      const sx = c.width / width,
        sy = c.height / height;
      c.width = 1536;
      c.height = 960;
      k.imageSmoothingQuality = 'high';
      k.drawImage(img, box.tx / sx, box.ty / sy, (1536 * box.sx) / sx, (960 * box.sy) / sy, 0, 0, 1536, 960);
      return { kind: box.kind, image: k.getImageData(0, 0, 1536, 960) };
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  return { load, bounds };
})();
