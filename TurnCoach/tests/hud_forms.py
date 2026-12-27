"""Local HUD form regression. CHROME and QA_APK select Chromium and optional APK assets.

QA_Z_FRAME optionally supplies a local Mega Garchomp Z command frame.
The synthetic plates reuse the shipped feature grids to test classification and
abstention. They are not an independent accuracy benchmark. A private screenshot
may be checked in memory with --image PATH --expect FOE FOE_HP OWN OWN_HP.
"""

import argparse
import base64
import os
from pathlib import Path
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]

SYNTHETIC = r"""
() => {
  function frame(ko, name, foe = true, color = 0, highlightedHP = null) {
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    const x = foe ? 1050 : 110,
      y = foe ? 67 : 646,
      n = 166;
    g.fillStyle = foe ? '#d93470' : '#7061e6';
    g.fillRect(x - 90, y - 37, 260, 37);
    g.fillRect(x - 90, y, 82, 37);
    g.fillStyle = '#eff4ff';
    g.fillRect(x, y, n, 2);
    g.fillStyle = '#393647';
    g.fillRect(x + 7, y + 7, 151, 11);
    g.fillStyle = '#52e737';
    g.fillRect(x + 7, y + 7, 111, 11);
    if (highlightedHP !== null) {
      g.fillStyle = '#9fe833';
      g.fillRect(x, y + 3, n, 3);
      g.fillStyle = '#393647';
      g.fillRect(x + 7, y + 7, 151, 11);
      g.fillStyle = highlightedHP <= 20 ? '#ed3546' : '#fbb529';
      g.fillRect(x + 12, y + 7, Math.round(highlightedHP * 1.46), 11);
    }
    const [ratio, bits] = HUD_GLYPHS[ko],
      raw = atob(bits);
    const w = Math.round(17 * ratio);
    for (let j = 0; j < 17; j++)
      for (let i = 0; i < w; i++) {
        const k = Math.floor((j * 12) / 17) * 44 + Math.floor((i * 44) / w);
        const a = ((raw.charCodeAt(k >> 1) >> (k & 1 ? 0 : 4)) & 15) / 15;
        g.fillStyle = 'rgba(255,255,255,' + a + ')';
        g.fillRect(x + 1 + i, y - (foe ? 30 : 27) + j, 1, 1);
      }
    if (name) {
      const icon = atob((name.includes('-Mega') ? MEGA_FEATURES : PREVIEW_FEATURES).samples.filter(([n]) => n === name)[color][1]);
      const px = x - (foe ? 45 : 40) - 33,
        py = y - (foe ? 3 : 0) - 33;
      const buf = g.getImageData(px, py, 66, 66);
      for (let j = 0; j < 66; j++)
        for (let i = 0; i < 66; i++) {
          const k = 2 * (Math.floor((j * 16) / 66) * 16 + Math.floor((i * 16) / 66));
          const hi = icon.charCodeAt(k),
            lo = icon.charCodeAt(k + 1),
            alpha = (lo & 15) / 15;
          const values = [hi >> 4, hi & 15, lo >> 4];
          for (let c = 0; c < 3; c++) {
            const t = 4 * (j * 66 + i) + c;
            buf.data[t] = values[c] * 17 + buf.data[t] * (1 - alpha);
          }
        }
      g.putImageData(buf, px, py);
    }
    return g.getImageData(0, 0, canvas.width, canvas.height);
  }
  function check(status, label, reading) {
    if (!status) throw Error(label + ' ' + JSON.stringify(reading));
  }
  const rotoms = ['Rotom', 'Rotom-Heat', 'Rotom-Wash', 'Rotom-Mow', 'Rotom-Fan', 'Rotom-Frost'];
  let total = 0;
  for (const name of rotoms.concat([
    'Raichu-Alola',
    'Ninetales-Alola',
    'Arcanine-Hisui',
    'Lycanroc-Dusk',
  ])) {
    const ko = CHAMPIONS_DATA.species.find((p) => p.name === name).ko.split(' (')[0];
    for (const side of ['own', 'foe'])
      for (const color of [0, 1]) {
        const r = Vision.scan(frame(ko, name, side === 'foe', color))[side];
        check(
          r.name === name && r.formSource === 'icon' && r.candidates[0] === name && r.confidence >= 0.72,
          [name, side, color],
          r,
        );
        total++;
      }
  }
  // The name on the plate often stays at the pre-evolution species.
  // The roster stores the registered form. The badge supplies the change.
  const mappings = CHAMPIONS_DATA.items.flatMap((i) => Object.entries(i.megaStone || {}));
  const labels = [...new Set(MEGA_FEATURES.samples.map(([n]) => n))];
  check(labels.length === 88, 'Mega catalog', labels.length);
  let evolved = 0;
  for (const name of labels) {
    const [base] = mappings.find(([, form]) => form === name);
    const ko = CHAMPIONS_DATA.species.find((p) => p.name === base).ko.split(' (')[0];
    for (const side of ['own', 'foe']) {
      for (const color of [0, 1]) {
        const plate = frame(ko, name, side === 'foe', color);
        const r = Vision.scan(plate, { team: [base], preview: [base] })[side];
        check(r.name === name && r.formSource === 'icon' && r.candidates[0] === name &&
          r.confidence >= 0.72, [name, side, color], r);
        evolved++;
      }
    }
  }
  const z = frame('한카리아스', 'Garchomp-Mega-Z');
  const normal = frame('한카리아스', 'Garchomp');
  for (const r of [
    Vision.scan(z).foe,
    Vision.scan(z, Vision.scan(z).regions).foe,
    Vision.scan(z, { preview: ['Garchomp'] }).foe,
    Vision.scan(frame('한카리아스', 'Garchomp-Mega-Z', false), { team: ['Garchomp-Mega-Z'] }).own,
  ]) check(r.name === 'Garchomp-Mega-Z' && r.formSource === 'icon', 'Mega Z', r);
  check(Vision.learn(z, {}, 'foe', 'Garchomp-Mega-Z'), 'learned common spelling');
  for (const [plate, name] of [
    [normal, 'Garchomp'], [frame('한카리아스', 'Garchomp-Mega'), 'Garchomp-Mega'],
    [frame('한카리아스'), 'Garchomp'], [z, 'Garchomp-Mega-Z'],
  ]) {
    const r = Vision.scan(plate).foe;
    check(r.name === name, 'common spelling must not pin evolution', r);
  }
  Vision.clear();
  for (const [ko, name] of [['냐오닉스', 'Meowstic-F-Mega'], ['싸리용', 'Tatsugiri-Curly-Mega']]) {
    const r = Vision.scan(frame(ko, name)).foe;
    check(r.formAmbiguous && !r.name, 'identical badges need registration', r);
  }
  const hidden = frame('로토무'),
    heat = frame('로토무', 'Rotom-Heat');
  const checkForms = (r) =>
    check(
      r.name === null &&
        r.formAmbiguous &&
        r.candidates.length === 6 &&
        rotoms.every((n) => r.candidates.includes(n)),
      'unresolved forms',
      r,
    );
  checkForms(Vision.scan(hidden).foe);
  checkForms(Vision.scan(hidden, { preview: ['Rotom-Frost', 'Rotom-Heat'] }).foe);
  checkForms(Vision.scan(heat, { preview: ['Rotom-Wash'] }).foe);
  const manual = Vision.scan(heat).regions;
  manual.foeName.w *= 0.6;
  manual.foeBar.y += 1 / heat.height;
  const direct = Vision.scan(heat, manual).foe;
  check(direct.name === 'Rotom-Heat' && direct.formSource === 'icon', 'manual regions', direct);
  checkForms(Vision.scan(heat, { ...manual, preview: ['Rotom-Wash'] }).foe);
  // Place an identical label elsewhere. Never borrow the other plate's
  // badge if either manually selected crop is from a different position.
  const moved = (r) => ({ ...r, x: r.x - 560 / heat.width, y: r.y + 300 / heat.height });
  for (let y = 30; y < 95; y++) {
    const src = 4 * (y * heat.width + 1030);
    heat.data.copyWithin(src + 4 * (300 * heat.width - 560), src, src + 200 * 4);
  }
  checkForms(Vision.scan(heat, { ...manual, foeName: moved(manual.foeName) }).foe);
  checkForms(Vision.scan(heat, { ...manual, foeBar: moved(manual.foeBar) }).foe);
  checkForms(Vision.scan(heat, { foeName: moved(manual.foeName), foeBar: moved(manual.foeBar) }).foe);
  checkForms(Vision.scan(frame('로토무', 'Pikachu'), { preview: ['Rotom-Wash'] }).foe);
  const preview = Vision.scan(hidden, { preview: ['Rillaboom', 'Rotom-Frost'] }).foe;
  check(preview.name === 'Rotom-Frost' && preview.formSource === 'preview', 'preview', preview);
  const own = Vision.scan(frame('로토무', null, false), { team: ['Rotom-Fan'] }).own;
  check(own.name === 'Rotom-Fan' && own.formSource === 'team', 'team', own);
  for (const hp of [1, 31]) {
    const r = Vision.scan(frame('피카츄', null, false, 0, hp)).own;
    check(r.hp === hp && r.hpConfidence >= 0.65, 'highlighted HP track', r);
  }
  for (const [ko, name] of [
    ['따라큐', 'Mimikyu'],
    ['킬가르도', 'Aegislash-Shield'],
    ['개굴닌자', 'Greninja'],
  ]) {
    const r = Vision.scan(frame(ko, name), { preview: ko === '개굴닌자' ? [] : [name] }).foe;
    check(!r.name && r.formAmbiguous, 'battle state or identical icon', r);
  }
  check(Vision.learn(hidden, {}, 'foe', 'Rotom-Wash'), 'learning');
  checkForms(Vision.scan(hidden).foe);
  const learned = Vision.scan(heat).foe;
  check(learned.name === 'Rotom-Heat' && learned.learned, 'spelling must not force form', learned);
  check(Vision.scan(heat, manual).foe.name === 'Rotom-Heat', 'manual with learned spelling');
  Vision.clear();
  return [total, evolved];
};
"""

CAPTURE = """
async ({uri, widths}) => {
  const image = new Image();
  image.src = uri;
  await image.decode();
  return [...new Set([image.naturalWidth, ...widths])].map(width => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = Math.round(width * image.naturalHeight / image.naturalWidth);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0, width, canvas.height);
    const img = ctx.getImageData(0, 0, width, canvas.height);
    const {foe, own, regions} = Vision.scan(img);
    const manual = Vision.scan(img, regions);
    if (manual.foe.name !== foe.name || manual.own.name !== own.name)
      throw Error('Manual vs automatic name mismatch at ' + width);
    return {width, foe, own};
  });
}
"""


Z_CAPTURE = r"""
async uri => {
  const image = new Image();
  image.src = uri;
  await image.decode();
  const rows = [];
  for (const width of new Set([image.naturalWidth, 1440, 1280, 1024, 960, 840, 720, 640])) {
    for (const margin of [0, 0.02, 0.05]) {
      const c = document.createElement('canvas');
      c.width = width;
      c.height = Math.round(width * image.naturalHeight / image.naturalWidth);
      const ctx = c.getContext('2d', {willReadFrequently: true});
      const pixels = Math.round(width * (1 - margin));
      ctx.fillStyle = '#111';
      ctx.fillRect(0, 0, width, c.height);
      ctx.drawImage(image, 0, 0, pixels, Math.round(c.height * (1 - margin)));
      if (margin) {
        const compressed = new Image();
        compressed.src = c.toDataURL('image/jpeg', 0.95);
        await compressed.decode();
        ctx.drawImage(compressed, 0, 0);
      }
      const img = ctx.getImageData(0, 0, width, c.height);
      const read = Vision.scan(img, {preview: ['Garchomp'], team: ['Rillaboom']});
      const manual = Vision.scan(img, read.regions);
      const checked = [read.foe, manual.foe].every((f) =>
        f.name === 'Garchomp-Mega-Z' && f.formSource === 'icon' && f.confidence >= 0.72);
      if (!checked || read.own.name !== 'Rillaboom' || read.multiple)
        throw Error('Unexpected form ' + JSON.stringify([width, margin, read, manual]));
      if (width === 1440 && !margin && (Math.abs(read.foe.hp - 67) > 1 ||
          Math.abs(read.own.hp - 20) > 1 || read.foe.hpConfidence < 0.65 || read.own.hpConfidence < 0.65))
        throw Error('Unexpected HP ' + JSON.stringify(read));
      rows.push([width, margin, read.foe.confidence]);
    }
  }
  return rows;
}
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--image', type=Path)
    parser.add_argument('--expect', nargs=4, metavar=('FOE', 'FOE_HP', 'OWN', 'OWN_HP'))
    parser.add_argument('--widths', type=int, nargs='*', default=[1440, 1280, 1024, 960, 720])
    args = parser.parse_args()
    if args.expect and not args.image:
        parser.error('--expect needs --image')
    filenames = ['data.js', 'glyphs.js', 'vision.js', 'preview-features.js', 'mega-features.js']
    if os.getenv('QA_APK'):
        with ZipFile(os.environ['QA_APK']) as apk:
            scripts = [apk.read('assets/' + name).decode() for name in filenames]
    else:
        scripts = [(ROOT / 'web' / name).read_text(encoding='utf8') for name in filenames]

    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
        page = browser.new_page()
        page.route('**/*', lambda route: route.fulfill(content_type='text/html', body='<!doctype html>'))
        page.goto('https://turncoach.invalid/')
        for script in scripts:
            page.add_script_tag(content=script)
        count, mega = page.evaluate(SYNTHETIC)
        print(f'HUD forms OK | {count} ordinary and {mega} Mega synthetic badges, team, preview, conflicts, ambiguity, learning')
        if os.getenv('QA_Z_FRAME'):
            data = Path(os.environ['QA_Z_FRAME']).read_bytes()
            rows = page.evaluate(Z_CAPTURE, 'data:image/*;base64,' + base64.b64encode(data).decode())
            print(f'Mega Garchomp Z OK | {len(rows)} local frame layouts, automatic and manual regions')
        if args.image:
            uri = 'data:image/*;base64,' + base64.b64encode(args.image.read_bytes()).decode()
            for result in page.evaluate(CAPTURE, {'uri': uri, 'widths': args.widths}):
                foe, own = result['foe'], result['own']
                print(result['width'], foe['name'], foe['hp'], own['name'], own['hp'])
                if args.expect:
                    for r, name, hp in ((foe, *args.expect[:2]), (own, *args.expect[2:])):
                        assert r['name'] == name and r['confidence'] >= 0.72, r
                        assert r['hpConfidence'] >= 0.65 and abs(r['hp'] - int(hp)) <= 1, r
        browser.close()


if __name__ == '__main__':
    main()
