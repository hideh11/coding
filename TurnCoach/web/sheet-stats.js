/* Numeric reader for the Korean two-column stat sheet.
 * Input is the registered 1536 x 960 image. Only the two three-stat blocks
 * inside the requested slot are inspected. No screenshot data is retained.
 */
(function (g) {
  'use strict';
  const names = { hp: 'HP', atk: '공격', def: '방어', spa: '특수공격', spd: '특수방어', spe: '스피드' };
  const fields = Object.keys(names),
    clamp = (x) => Math.max(0, Math.min(1, x));
  const roster = new Map(g.CHAMPIONS_DATA.species.map((s) => [s.name, s]));

  // Stroke paths in a 9 x 14 design grid. Generate blurred masks locally,
  // so the reader is independent of installed fonts and canvas APIs.
  const paths = [
    [
      [
        4, 0, 2, 0.6, 0.7, 2.6, 0, 6.5, 0.7, 10.4, 2, 12.4, 4, 13, 6, 12.4, 7.3, 10.4, 8, 6.5, 7.3, 2.6, 6,
        0.6, 4, 0,
      ],
    ],
    [[1, 2.1, 4.4, 0, 4.4, 13]],
    [[0.5, 2, 2.2, 0.5, 4, 0, 6, 0.4, 7.4, 1.6, 7.7, 3.8, 7, 5.7, 5.5, 7.7, 0, 13, 8, 13]],
    [
      [
        0, 1.4, 2, 0.3, 4, 0, 6, 0.5, 7.2, 2, 7, 4.2, 5.5, 5.6, 3, 6.2, 5.5, 6.6, 7.4, 8, 7.8, 10, 7, 11.9, 5,
        12.8, 2, 13, 0, 12,
      ],
    ],
    [[6, 13, 6, 0, -0.5, 9, 8, 9]],
    [[7, 0, 1, 0, 0.5, 6, 3.5, 5.2, 6, 5.6, 7.4, 7, 7.8, 9.2, 7, 11.5, 5, 12.8, 2, 13, 0, 12]],
    [
      [
        7, 1, 5, 0, 3, 0.3, 1, 2.5, 0, 6, 0, 9, 1.2, 11.5, 3, 13, 5, 13, 7, 11.9, 7.8, 9.3, 7.3, 7.3, 6, 6, 4,
        5.6, 2, 6, 0, 8,
      ],
    ],
    [[0, 0, 8, 0, 4, 8, 2.6, 13]],
    [
      [
        4, 6.2, 1.4, 4.9, 0.7, 3.2, 1, 1.4, 3, 0, 5, 0, 7, 1.3, 7.3, 3.3, 6.5, 5, 4, 6.2, 1.4, 7.6, 0, 9.3,
        0.4, 11.3, 2.2, 12.7, 4, 13, 5.8, 12.7, 7.6, 11.3, 8, 9.3, 6.6, 7.6, 4, 6.2,
      ],
    ],
    [
      [
        1, 12, 3, 13, 5, 12.7, 7, 10.5, 8, 7, 8, 4, 6.8, 1.5, 5, 0, 3, 0, 1, 1.1, 0.2, 3.7, 0.7, 5.7, 2, 7, 4,
        7.4, 6, 7, 8, 5,
      ],
    ],
  ];
  function mask(strokes, dx, dy) {
    const dots = [];
    let norm = 0;
    for (let y = -9; y <= 9; y++)
      for (let x = -6; x <= 6; x++) {
        let dist = 100;
        for (const p of strokes)
          for (let j = 2; j < p.length; j += 2) {
            const ax = p[j - 2],
              ay = p[j - 1],
              vx = p[j] - ax,
              vy = p[j + 1] - ay;
            const tx = x + 4 - dx - ax,
              ty = y + 6.5 - dy - ay;
            const pos = clamp((tx * vx + ty * vy) / (vx * vx + vy * vy));
            dist = Math.min(dist, (tx - pos * vx) ** 2 + (ty - pos * vy) ** 2);
          }
        const value = Math.exp(-dist / 2.15);
        dots.push(value);
        norm += value * value;
      }
    return Float32Array.from(dots, (v) => v / Math.sqrt(norm));
  }
  const masks = paths.map((p) => [-1, 0, 1].flatMap((x) => [-1, 0, 1].map((y) => mask(p, x, y))));

  function digit(img, x, y) {
    const values = [];
    let energy = 0;
    for (let r = y - 9; r <= y + 9; r++)
      for (let c = x - 6; c <= x + 6; c++) {
        const k = 4 * (r * img.width + c);
        const v = clamp((0.5 * (img.data[k] + img.data[k + 1]) - 147) / 87);
        energy += v * v;
        values.push(v);
      }
    const scores = masks.map((variations) => {
      let best = 0;
      for (const ref of variations) {
        let dot = 0;
        for (let i = 0; i < ref.length; i++) dot += ref[i] * values[i];
        best = Math.max(best, dot);
      }
      return best / Math.sqrt(Math.max(1, energy));
    });
    return { ink: energy > 2.8, scores };
  }

  // Both the dark track and the orange fill contrast with the purple panel.
  // The track also locates the monospaced digits immediately to either side.
  function bar(img, x, y) {
    const q = [];
    let best = -1,
      bx = 0,
      by = 0;
    for (let j = -6; j <= 6; j++) {
      let sum = 0;
      const row = [0];
      for (let i = -5; i <= 43; i++) {
        const k = 4 * ((y + j) * img.width + x + i);
        const v = clamp((177 - img.data[k + 2]) / 48);
        sum += v;
        row.push(sum);
      }
      q.push(row);
    }
    for (let j = 2; j < 11; j++)
      for (let i = 1; i <= 9; i++) {
        let score = 0;
        for (let a = j - 2; a <= j + 2; a++) score += q[a][i + 39] - q[a][i];
        score -= 0.35 * ((i - 5) ** 2 + (j - 6) ** 2);
        if (score > best) {
          best = score;
          bx = i - 5;
          by = j - 6;
        }
      }
    let orange = 0;
    for (let i = 0; i < 39; i++)
      for (let j = -1; j <= 1; j++) {
        const k = 4 * ((y + by + j) * img.width + x + bx + i);
        orange += clamp((img.data[k] - img.data[k + 2] + 12) / 100);
      }
    return { x: x + bx, y: y + by, fill: (orange * 32) / 117, clear: best > 92 };
  }
  function arrow(img, x, y) {
    let up = 0,
      down = 0;
    for (let j = y - 9; j <= y + 9; j++)
      for (let i = x - 10; i <= x + 10; i++) {
        const k = 4 * (j * img.width + i),
          c = img.data[k] - img.data[k + 1];
        up += clamp((c - 30) / 36);
        down += clamp((-c - 9) / 38);
      }
    return up > 15 && up > down * 1.8 ? 1 : down > 9 && down > up * 1.8 ? -1 : 0;
  }
  function number(img, track, point) {
    const columns = (point ? [47, 60] : [-35, -22, -9]).map((dx) => digit(img, track.x + dx, track.y));
    if (!columns[point ? 1 : 0].ink) columns.splice(point ? 1 : 0, 1);
    const scores = columns.map((x) => x.scores);
    const top = scores.map((s) => s.indexOf(Math.max(...s))).join('');
    const match = (n) =>
      String(n).length === columns.length ? Array.from(String(n), (d, j) => scores[j][+d]) : [0];
    return {
      value: Number(top),
      valid: columns.every((c) => c.ink) && Number(top).toString() === top,
      match,
    };
  }
  function inspect(img, id, field) {
    const i = fields.indexOf(field),
      col = i >= 3;
    const x = (id % 2) * 641,
      y = Math.round(338 + Math.floor(id / 2) * 174.3 + (i % 3) * 36.3);
    const track = bar(img, x + (col ? 646 : 365), y);
    const sign = i === 0 ? 0 : arrow(img, x + (i === 5 ? 569 : col ? 589 : 269), track.y);
    return { sign, track, raw: number(img, track, false), points: number(img, track, true) };
  }
  const minimum = (s) => Math.min(...s);
  // Shared leading digits can be the weakest match for both candidates.
  // Let the other digits break ties, keeping the per-digit cutoffs below.
  const evidence = (s) => 0.75 * minimum(s) + 0.25 * s.reduce((sum, v) => sum + v, 0) / s.length;
  function read(img, id, species) {
    if (
      img?.width !== 1536 ||
      img?.height !== 960 ||
      img.data?.length !== 1536 * 960 * 4 ||
      !Number.isInteger(id) ||
      id < 0 ||
      id >= 6
    )
      throw Error('스테이터스 사진의 해상도와 파티 위치를 확인하세요.');
    const cells = Object.fromEntries(fields.map((f) => [f, inspect(img, id, f)]));
    const plus = fields.filter((f) => cells[f].sign > 0),
      minus = fields.filter((f) => cells[f].sign < 0);
    const effect =
      plus.length === 1 &&
      minus.length === 1 &&
      g.CHAMPIONS_DATA.natures.find((n) => n.plus === plus[0] && n.minus === minus[0]);
    const issues = [];
    if (!effect)
      issues.push(
        plus.length || minus.length
          ? '성격 화살표를 확인하세요.'
          : '성격 보정이 보이지 않아 무보정 성격인 성실로 표시했습니다.',
      );
    const entry = roster.get(species);
    if (!entry) issues.push('포켓몬 이름을 확인한 뒤 실제 능력치를 비교하세요.');
    const points = {},
      stats = {},
      uncertain = [];
    for (const f of fields) {
      const { raw, points: p, track } = cells[f];
      // Level 50 Champions raw values, before item, ability and field effects.
      const base = entry && entry.baseStats[f] + (f === 'hp' ? 75 : 20);
      const rate = effect?.plus === f ? 11 : effect?.minus === f ? 9 : 10;
      const actual = (n) => Math.floor(((base + n) * rate) / 10);
      // Rank legal points by the point and raw-stat glyphs plus bar length.
      // Any disagreement with either independent read still needs review.
      const candidates = [];
      for (let n = 0; n <= 32; n++) {
        const printed = p.match(n),
          rawMatch = entry ? raw.match(actual(n)) : raw.match(raw.value);
        const gap = Math.abs(track.fill - n);
        const score = evidence(printed) + 0.75 * evidence(rawMatch) - 0.04 * Math.min(gap, 5);
        candidates.push({ n, score, gap, printed: minimum(printed), rawMatch: minimum(rawMatch) });
      }
      candidates.sort((a, b) => b.score - a.score);
      const best = candidates[0];
      points[f] = best.n;
      stats[f] = raw.valid ? raw.value : null;
      if (
        !track.clear ||
        !p.valid ||
        !raw.valid ||
        best.gap > 2.8 ||
        best.printed < 0.7 ||
        best.rawMatch < 0.69 ||
        best.score - candidates[1].score < 0.04 ||
        best.n !== p.value ||
        (entry && actual(best.n) !== raw.value)
      )
        uncertain.push(names[f]);
    }
    if (uncertain.length) issues.push(uncertain.join('·') + ' 수치와 포인트를 확인하세요.');
    if (Object.values(points).reduce((s, v) => s + v, 0) > 66)
      issues.push('능력 포인트 합계가 66을 넘습니다.');
    return { points, stats, nature: effect?.name || 'Serious', ok: !issues.length, issues };
  }
  g.SheetStats = { read };
})(window);
