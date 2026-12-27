"""Offline command menu and countdown tests with optional external inputs.

Use CHROME for the Chromium executable, QA_APK for a packaged build.
Pass --image PATH --seconds VALUE to verify a local menu screenshot.
Add --moves for a move selector, or set QA_Z_FRAME to the optional
28-second battle screenshot. Source images stay in memory.
"""
import argparse
import base64
import os
from pathlib import Path
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]

CHECK = r"""
async ({ uri, widths, z }) => {
  const c = document.createElement('canvas');
  const g = c.getContext('2d', { willReadFrequently: true });
  function scan() {
    return CommandVision.scan(g.getImageData(0, 0, c.width, c.height));
  }
  function expect(r, menu, seconds, label) {
    if (r.menu !== menu || r.seconds !== seconds) throw Error(label + ' ' + JSON.stringify(r));
  }
  function plain() {
    c.width = 1200;
    c.height = 675;
    g.fillStyle = '#19162b';
    g.fillRect(0, 0, c.width, c.height);
  }
  function timer(number, y = 203, label = 'COMMAND') {
    g.textAlign = 'center';
    g.font = '16px sans-serif';
    g.fillStyle = '#fff';
    g.fillText(label, 1042, y + 6);
    g.font = 'bold 22px sans-serif';
    g.fillStyle = number > 30 ? '#eeeef4' : '#ffcf3e';
    g.fillText(Math.floor(number / 10), 1124, y + 8);
    g.fillText(number % 10, 1140, y + 8);
  }
  // Plain circles and bars exercise the geometry without distributing game art.
  function circle(x, y, selected = false, details = true) {
    g.beginPath();
    g.arc(x, y, 59, 0, 2 * Math.PI);
    g.fillStyle = selected ? '#d3fe24' : '#6751e8';
    g.fill();
    g.strokeStyle = '#fff';
    g.lineWidth = 4;
    g.stroke();
    if (!details) return;
    g.fillStyle = selected ? '#3c1ec4' : '#e8ebff';
    g.fillRect(x - 27, y - 10, 54, 20);
    g.fillRect(x - 10, y - 27, 20, 54);
    g.fillStyle = '#16102c';
    g.fillRect(x - 32, y + 40, 64, 20);
    g.fillStyle = 'white';
    g.fillRect(x - 26, y + 45, 52, 10);
  }
  expect(CommandVision.scan(null), false, null, 'invalid');
  plain();
  expect(scan(), false, null, 'empty');
  circle(1114, 447);
  expect(scan(), false, null, 'one');
  circle(1059, 582, true);
  expect(scan(), true, null, 'pair');
  timer(45);
  expect(scan(), true, 45, 'pair and seconds');
  // All right-anchored controls can move together when a navigation
  // rail or camera cutout reserves a strip along the edge.
  plain();
  g.save();
  g.translate(-64, 0);
  circle(1114, 447);
  circle(1059, 582, true);
  timer(42);
  g.restore();
  expect(scan(), true, 42, 'right inset');
  plain();
  circle(1114, 447, false, false);
  circle(1059, 582, false, false);
  expect(scan(), false, null, 'no details');
  plain();
  timer(44, 236);
  expect(scan(), false, 44, 'move selector');
  plain();
  timer(24);
  expect(scan(), false, 24, 'amber');
  plain();
  timer(35, 203, 'WAIT');
  expect(scan(), false, null, 'other label');
  plain();
  timer(37);
  g.fillStyle = 'black';
  g.fillRect(1131, 180, 45, 38);
  expect(scan(), false, null, 'one digit');
  // Exercise the timer after tablet-style resampling. In particular, 2
  // and 3 frequently have diagonal strokes at small raster sizes.
  if (!uri || z) {
    const scaled = document.createElement('canvas');
    const ctx = scaled.getContext('2d', { willReadFrequently: true });
    for (const w of [1440, 1200, 960, 720, 640]) {
      scaled.width = w;
      scaled.height = Math.round(w * 0.625);
      for (let n = 0; n <= 45; n++) {
        plain();
        timer(n);
        ctx.drawImage(c, 0, 0, w, scaled.height);
        const r = CommandVision.scan(ctx.getImageData(0, 0, w, scaled.height));
        expect(r, false, n, w + 'px countdown ' + n);
      }
    }
  }
  if (!uri) return [];
  const image = new Image();
  image.src = uri;
  await image.decode();
  return [...new Set([image.width, ...widths])].map((width) => {
    c.width = width;
    c.height = Math.round((width * image.height) / image.width);
    const scale = Math.min(c.width, (c.height * 16) / 9);
    const draw = () => g.drawImage(image, 0, 0, c.width, c.height);
    draw();
    const result = scan();
    function cover(right, top, w, h) {
      draw();
      g.fillStyle = '#171522';
      g.fillRect(c.width - right * scale, top * scale, w * scale, h * scale);
      return scan();
    }
    const y = (c.height - 0.19 * scale - Math.max(0, c.height - (9 * scale) / 16) * 0.67) / scale;
    for (const r of [cover(0.14, y - 0.063, 0.14, 0.121), cover(0.19, y + 0.055, 0.14, 0.126)])
      expect(r, false, result.seconds, 'one button covered');
    for (const r of [cover(0.18, 0.13, 0.09, 0.1), cover(0.08, 0.13, 0.06, 0.1)])
      expect(r, result.menu, null, 'timer or label covered');
    if (z) {
      expect(result, true, 28, width + 'px live timer');
      if (width >= 1200) {
        for (const [dx, dy] of [[-60, 0], [25, 0], [0, -42], [0, 40]]) {
          g.fillStyle = '#121324';
          g.fillRect(0, 0, c.width, c.height);
          g.drawImage(image, dx * scale / 1440, dy * scale / 1440, c.width, c.height);
          expect(scan(), true, 28, width + 'px inset ' + dx + '/' + dy);
        }
      }
    }
    return { width, ...result };
  });
};
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--image', type=Path)
    parser.add_argument('--moves', action='store_true')
    parser.add_argument('--seconds', type=int)
    parser.add_argument('--widths', type=int, nargs='*', default=[1440, 1280, 960, 720, 640])
    args = parser.parse_args()
    if not args.image and (args.seconds is not None or args.moves):
        parser.error('--seconds and --moves require --image')
    z = not args.image and bool(os.getenv('QA_Z_FRAME'))
    if z:
        args.image = Path(os.environ['QA_Z_FRAME'])
        args.seconds = 28
    if os.getenv('QA_APK'):
        with ZipFile(os.environ['QA_APK']) as apk:
            script = apk.read('assets/command-vision.js').decode()
    else:
        script = (ROOT / 'web/command-vision.js').read_text(encoding='utf8')
    uri = 'data:image/*;base64,' + base64.b64encode(args.image.read_bytes()).decode() if args.image else ''
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'))
        page = browser.new_page()
        page.add_script_tag(content=script)
        results = page.evaluate(CHECK, {'uri': uri, 'widths': args.widths, 'z': z})
        for i, r in enumerate(results):
            print(r)
            assert r['menu'] == (not args.moves), r
            if args.seconds is not None and (i == 0 or r['seconds'] is not None):
                assert r['seconds'] == args.seconds, r
        browser.close()
    print('Command vision OK | buttons, right inset, selection, timer, obscured text, abstention')


if __name__ == '__main__':
    main()
