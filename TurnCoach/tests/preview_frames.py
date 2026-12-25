"""Optional regression on private real screenshots using packaged assets.

Provide a directory containing info.json mapping filenames to {"team":[six
English catalog names],"layout":"active"} and negatives.json (a list of
non-preview filenames, or a dictionary keyed by name). No frames or player
details are included or logged. Label unsupported early captures as "beta".
"""
import argparse
import base64
from collections import Counter
import json
import os
from pathlib import Path
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

from device_ui import ROOT


SCAN = """async ([url, size]) => {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  const ratio = size ? Math.min(size[0]/image.width,size[1]/image.height)
                     : Math.min(1,1440/Math.max(image.width,image.height));
  const w = Math.round(image.width*ratio), h = Math.round(image.height*ratio);
  canvas.width = size ? size[0] : w;
  canvas.height = size ? size[1] : h;
  ctx.fillStyle = 'black';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(image,Math.floor((canvas.width-w)/2),Math.floor((canvas.height-h)/2),w,h);
  if (size) {
    const img = new Image();
    img.src = canvas.toDataURL('image/jpeg',.98);
    await img.decode();
    ctx.drawImage(img,0,0);
  }
  const result = PreviewVision.scan(ctx.getImageData(0,0,canvas.width,canvas.height));
  return {auto:!!result?.ok, names:result?.rows.map(r=>r.name)||[]};
}"""


def exercise(browser, directory, variants):
    page = browser.new_page()
    names = ['data.js', 'preview-features.js', 'preview-vision.js']
    if 'QA_APK' in os.environ:
        with ZipFile(os.environ['QA_APK']) as package:
            scripts = [package.read('assets/'+name).decode() for name in names]
    else:
        scripts = [(ROOT/'web'/name).read_text(encoding='utf8') for name in names]
    for script in scripts:
        page.add_script_tag(content=script)
    info = json.loads((directory/'info.json').read_text(encoding='utf8'))
    negative = json.loads((directory/'negatives.json').read_text(encoding='utf8'))
    for entry in negative:
        info[entry] = {'layout': 'negative'}
    sizes = [None]
    if variants:
        sizes.extend([[1440, 810], [1440, 900], [1440, 648]])
    failures = []
    for size in sizes:
        stats = Counter()
        for name, sample in info.items():
            raw = (directory/name).read_bytes()
            url = 'data:image/jpeg;base64,'+base64.b64encode(raw).decode()
            out = page.evaluate(SCAN, [url, size])
            if sample['layout'] in ('negative', 'beta'):
                stats['controls'] += 1
                if out['auto']:
                    failures.append('auto-accepted non-preview')
                continue
            expected = sample['team']
            assert len(expected) == 6
            stats['screens'] += 1
            stats['automatic'] += int(out['auto'])
            stats['top_matches'] += sum(a == b for a, b in zip(expected, out['names']))
            stats['slots'] += len(expected)
            if out['auto'] and out['names'] != expected:
                failures.append('auto-accepted incorrect team')
            if not size and out['names'] != expected:
                failures.append('unaltered screenshot mismatch')
        print(size or 'native', dict(stats), flush=True)
    assert not failures, Counter(failures)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('directory', type=Path)
    parser.add_argument('--variants', action='store_true')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=['--disable-gpu'])
        try:
            exercise(browser, args.directory, args.variants)
        finally:
            browser.close()
