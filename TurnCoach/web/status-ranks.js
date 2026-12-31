// Read the seven rows on the singles status page. The screen is an
// absolute observation: no missing triangle may be interpreted as zero.
window.StatusRanks = (() => {
  'use strict';
  const keys = ['atk', 'def', 'spa', 'spd', 'spe', 'accuracy', 'evasion'];
  const rows = [536, 574.5, 613, 651.5, 690, 748, 786.5];
  function layout(image, sx, sy) {
    const { data, width, height } = image;
    const x0 = width / 2 - 768 * sx, y0 = height / 2 - 480 * sy;
    if (y0 + 113 * sy < 0 || y0 + 804 * sy >= height || x0 + 288 * sx < 0) return null;
    function color(x, y, step = 1.6) {
      let r = 0, g = 0, b = 0;
      for (let j = -1; j <= 1; j++) {
        const line = width * Math.floor(y0 + (y + j * step) * sy);
        for (let i = -1; i <= 1; i++) {
          const k = (line + Math.floor(x0 + (x + i * step) * sx)) * 4;
          r += data[k]; g += data[k + 1]; b += data[k + 2];
        }
      }
      return [r / 9, g / 9, b / 9];
    }
    const violet = ([r,g,b]) => b > 110 && b > g + 50 && b > r + 36;
    // Check the spaces between markers first; this is also a cheap exit
    // for command, history, and party screens.
    if (!violet(color(419, 536)) || !violet(color(462, 690)) || !violet(color(506, 786))) return null;
    // A solid purple history page can pass the grid colour check.
    // Require the split blue/red header before treating a damaged grid
    // as a status page at all.
    let tabs = 0;
    for (const y of [131, 161, 197]) {
      const [r,g,b] = color(720, y), [R,G,B] = color(816, y);
      if (b-r > 34 && b-g > 40 && R-G > 40 && R-B > 23) tabs++;
    }
    if (tabs < 2) return null;
    let grid = 0;
    for (const y of rows) for (let i=0; i<5; i++)
      if (violet(color(332 + 43.2*i, y))) grid++;
    if (grid < 31) return null;
    // The active tile has a lime interior just inside the white rim.
    // Verify the other tile too, to avoid guessing through an overlay.
    function tile(x) {
      let bright = 0, lime = 0;
      for (const y of [141, 190]) for (let i = -20; i <= 20; i += 4) {
        const [r,g,b] = color(x+i, y);
        if (g > 172 && r > 95 && g > b + 68 && r > b + 36) lime++;
        if (g > 170 && r > 172 && b > 174 && Math.max(r,g,b)-Math.min(r,g,b) < 59) bright++;
      }
      return lime >= 8 && bright <= 4 ? 1 : bright >= 8 && lime <= 2 ? 0 : -1;
    }
    const own = tile(620), foe = tile(916);
    const invalid = { incomplete: true };
    if (own + foe !== 1) return invalid;
    const marker = ([r,g,b]) => {
      if (g > 170 && g-r > 70 && b > 115 && b-r > 33 && g > b+12) return 1;
      if (r > 184 && g > 94 && r-g > 27 && g-b > 62) return -1;
      if (r > 142 && g > 137 && b > 185 && b-g > 18 && b-r > 13 && Math.abs(r-g) < 36) return 0;
      return null;
    };
    const boosts = {};
    for (let j = 0; j < rows.length; j++) {
      let rank = 0, ended = false;
      for (let i = 0; i < 6; i++) {
        const x = 310.5 + i * 43.2, y = rows[j];
        const sign = marker(color(x, y));
        if (sign === null) return invalid;
        if (!sign) {
          // A neutral dot has a purple surround, unlike a covered tile.
          if (!violet(color(x-10, y)) || !violet(color(x+10, y))) return invalid;
          ended = true;
        } else {
          if (ended || rank * sign < 0) return invalid;
          // Both lower (green) or upper (orange) corners must be filled.
          for (const offset of [-6, 6])
            if (marker(color(x+offset, y+sign*7)) !== sign ||
                marker(color(x+offset*1.5, y-sign*8)) === sign) return invalid;
          rank += sign;
        }
      }
      boosts[keys[j]] = rank;
    }
    return { side: own ? 'own' : 'foe', boosts };
  }
  function scan(image) {
    if (!image?.data || image.width < 720 || image.height < 430 || image.width < image.height) return null;
    const sx = image.width/1536, sy = image.height/960;
    // Stretched stream, letterbox, centre crop, or scaled tablet viewport.
    const trials = [[sx, sy], [sx, sx], [sy, sy], [sy*10/9, sy*10/9], [sx*.9, sx*.9]];
    let partial = null;
    for (const [x,y] of trials) {
      const out = layout(image, x, y);
      if (out?.boosts) return out;
      if (out) partial = out;
    }
    return partial;
  }
  return Object.freeze({ scan });
})();
