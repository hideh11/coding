"""Offline regression with the same artwork used by make_preview_features.py.

Run with a pinned source ZIP, unpacked repository, or sprites directory.
CHROME selects Chromium and QA_APK optionally selects packaged app assets.
Generated canvases and input icons stay in memory. These are implementation
checks for class coverage and refusal to guess, not real-screen accuracy.
"""
import argparse
import base64
from collections import Counter
from contextlib import nullcontext
import json
import os
from pathlib import Path
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def source_reader(source):
    if isinstance(source, ZipFile):
        folders = [n[:-len('venusaur.png')] for n in source.namelist()
                   if n.endswith('/sprites/venusaur.png') or n == 'sprites/venusaur.png']
        if len(folders) != 1:
            raise ValueError('Expected one sprites directory in the source ZIP')
        return lambda filename: source.read(folders[0] + filename)
    folder = source / 'sprites' if (source / 'sprites').is_dir() else source
    return lambda filename: (folder / filename).read_bytes()


# For each pass, interleave the ordered catalog so that the six slots have
# distinct species numbers. Fill a partial last row from the base labels.
def screens(labels, numbers):
    count = (len(labels) + 5) // 6
    rows = [[] for _ in range(count)]
    seen = [set() for _ in rows]
    for i, (name, stem) in enumerate(labels):
        num = numbers[name]
        k = next((j for j in sorted(range(count), key=lambda j: (len(rows[j]), j))
                  if len(rows[j]) < 6 and num not in seen[j]), None)
        if k is None:
            raise ValueError('Could not assign a distinct-species row to ' + name)
        rows[k].append(i)
        seen[k].add(num)
    for row, nums in zip(rows, seen):
        for i, (name, _) in enumerate(labels):
            if len(row) == 6:
                break
            if numbers[name] not in nums:
                row.append(~i)  # padding is drawn but excluded from metrics
                nums.add(numbers[name])
        assert len(row) == len(nums) == 6
    return rows


SETUP = r"""() => {
  window.art = [];
  const canvas = document.createElement('canvas');
  canvas.width = 1066;
  canvas.height = 600;
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  ctx.imageSmoothingQuality = 'high';
  const box = (x,y,w,h,color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x,y,w,h);
  };
  const badge = (x,y) => {
    box(x-13,y-13,26,26,'#5a83b2');
    box(x-9,y-4,18,8,'white');
    box(x-4,y-9,8,18,'white');
  };
  window.fixture = (slots, dual, hidden = []) => {
    box(0,0,canvas.width,canvas.height,'#181937');
    for (let i=0; i<6; i++) {
      const y = 118 + i*70;
      box(865,y-31,165,62,'#890932');
      badge(1010,y-12);
      if (dual) badge(982,y-12);
      if (!hidden.includes(i)) ctx.drawImage(art[slots[i]],898,y-30,60,60);
    }
    const frame=ctx.getImageData(0,0,canvas.width,canvas.height);
    return PreviewVision.scan(frame);
  };
  return Object.fromEntries(CHAMPIONS_DATA.species.map(s=>[s.name,s.num]));
}"""

LOAD = r"""async batch => {
  const decoded = await Promise.all(batch.map(async b64 => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + b64;
    await img.decode();
    return img;
  }));
  art.push(...decoded);
}"""

SCAN = r"""({screens,offset}) => screens.map((row,i) => {
  const report = fixture(row.map(j=>offset+(j<0?~j:j)), i%2===0);
  if (!report) return null;
  if (report.rows.length !== 6 || report.ok !== report.rows.every(r=>r.ok))
    throw Error('Inconsistent full team status');
  return report.rows.map(r=>[r.name,r.ok,+(r.score||0).toFixed(3),+(r.gap||0).toFixed(3)]);
})"""

NEGATIVES = r"""row => {
  const check = (value,message) => {if (!value) throw Error(message);};
  check(!fixture(row,true,[0,1,2,3,4,5]),'empty icons accepted');
  const hidden=fixture(row,false,[1]);
  check(hidden && !hidden.ok && !hidden.rows[1].ok,'blank slot accepted');
  const repeated=fixture([row[0],row[0],...row.slice(2)],true);
  check(repeated && !repeated.ok && !repeated.rows[0].ok && !repeated.rows[1].ok,
        'repeated icon accepted');
}"""


def run(browser, read):
    labels = json.loads((ROOT/'tools/preview-labels.json').read_text(encoding='utf8'))
    assert len(set(k for k, _ in labels)) == 288
    page = browser.new_page()
    for file in ['data.js', 'preview-features.js', 'preview-vision.js']:
        if os.getenv('QA_APK'):
            with ZipFile(os.environ['QA_APK']) as z:
                body = z.read('assets/' + file).decode('utf8')
        else:
            body = (ROOT/'web'/file).read_text(encoding='utf8')
        page.add_script_tag(content=body)
    numbers = page.evaluate(SETUP)
    rows = screens(labels, numbers)
    metrics = Counter()
    warnings = []
    mistakes = []
    for offset, color in enumerate(['', 'shiny/']):
        for start in range(0, len(labels), 24):
            page.evaluate(LOAD, [
                base64.b64encode(read(color + stem + '.png')).decode('ascii')
                for _, stem in labels[start:start+24]
            ])
        results = page.evaluate(SCAN, {'screens': rows, 'offset': offset*len(labels)})
        for i, (row, result) in enumerate(zip(rows, results, strict=True)):
            assert result, f'No layout for {color or "normal"} row {i}'
            metrics['teams'] += 1
            metrics['complete'] += int(all(r[1] for r in result))
            for j, (found, ok, score, gap) in zip(row, result, strict=True):
                if j < 0:
                    continue
                name, stem = labels[j]
                # Two ability variants use an identical icon.
                expected = 'Greninja' if name == 'Greninja-Bond' else name
                metrics['tested'] += 1
                metrics['first'] += int(found == expected)
                metrics['auto'] += int(ok)
                if not ok:
                    warnings.append((color+stem, found, score, gap))
                elif found != expected:
                    mistakes.append((color+stem, found, score, gap))
    print('Two color sets, shared source, synthetic input only', dict(metrics))
    print('Review required', len(warnings), warnings[:25])
    assert not mistakes, mistakes
    assert metrics['tested'] == 2*len(labels)
    assert metrics['first'] >= .97*metrics['tested']
    assert metrics['auto'] >= .85*metrics['tested']
    page.evaluate(NEGATIVES, rows[0])
    print('Blank icons, obscured slot and duplicate rejection passed')
    page.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    args = parser.parse_args()
    archive = nullcontext(args.source) if args.source.is_dir() else ZipFile(args.source)
    with archive as data, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=['--disable-gpu'])
        try:
            run(browser, source_reader(data))
        finally:
            browser.close()
