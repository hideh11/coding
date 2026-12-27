"""Read generated stat cells with ordinary browser fonts and no screenshot fixtures.

Use CHROME for a specific Chromium executable or QA_APK to test packaged assets.
The independent calculation uses BattleEngine.effectiveStats().raw, before
the in-battle modifiers apply.
"""
import os
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

from device_ui import ROOT


SYNTHETIC = r"""font => {
  const canvas = document.createElement('canvas');
  canvas.width = 1536;
  canvas.height = 960;
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  const fields = ['hp','atk','def','spa','spd','spe'];
  const roster = CHAMPIONS_DATA.species.filter(s=>!s.mega && s.regulationEligible);
  const natures = CHAMPIONS_DATA.natures.filter(n=>n.plus);
  const blank = () => {
    ctx.fillStyle='#8774ba';
    ctx.fillRect(0,0,canvas.width,canvas.height);
  };
  const pixels = () => ctx.getImageData(0,0,canvas.width,canvas.height);
  const check = (condition,msg) => {if (!condition) throw Error(msg);};

  function label(value,x,y,right) {
    ctx.fillStyle='#fff';
    ctx.font=font;
    ctx.textAlign='center';
    [...String(value)].forEach((digit,k,a)=>{
      const col = right ? k+1-a.length : k;
      ctx.fillText(digit,x+13*col,y+8);
    });
  }
  function draw(slot,mon,nature,points) {
    const raw=BattleEngine.effectiveStats({
      species:mon.name,nature:nature.name,points,ability:mon.abilities[0],
    }).raw;
    const left=641*(slot%2),top=174*Math.floor(slot/2);
    fields.forEach((f,i)=>{
      const x=left+(i>=3?646:365),y=top+338+(i%3)*36;
      ctx.fillStyle='#4a497a';
      ctx.fillRect(x,y-2,39,5);
      ctx.fillStyle='#e68218';
      ctx.fillRect(x,y-2,Math.round(points[f]*39/32),5);
      label(points[f],x+47,y,false);
      label(raw[f],x-9,y,true);
      if(f===nature.plus || f===nature.minus) {
        ctx.fillStyle=f===nature.plus?'#e38ba3':'#6ebbed';
        ctx.fillRect(left+(i===5?569:i>2?589:269)-5,y-5,11,11);
      }
    });
    return {species:mon.name,nature:nature.name,points,raw};
  }

  BattleEngine.setData(CHAMPIONS_DATA);
  const tests = Math.ceil(roster.length/6)*6;
  const allocations = new Set();
  for(let start=0; start<tests; start+=6) {
    blank();
    const batch=[];
    for(let slot=0;slot<6;slot++) {
      const row = start+slot;
      let spare=66;
      const points={};
      for(let k=0;k<6;k++) {
        const field=fields[(row+k)%6];
        points[field]=Math.min(spare,(row+k*15)%33);
        allocations.add(points[field]);
        spare-=points[field];
      }
      batch.push(draw(slot,roster[row%roster.length],natures[row%natures.length],points));
    }
    const image=pixels();
    batch.forEach((ref,slot)=>{
      const s=SheetStats.read(image,slot,ref.species);
      check(s.ok,ref.species+' '+s.issues.join(' '));
      check(s.nature===ref.nature,ref.species+' nature');
      for(const f of fields) {
        check(ref.raw[f]===s.stats[f],ref.species+' stat '+f);
        check(ref.points[f]===s.points[f],ref.species+' points '+f);
      }
    });
  }
  check(allocations.size===33,'uncovered point value');

  blank();
  const mon=roster[0], points={hp:10,atk:9,def:15,spa:22,spd:10,spe:0};
  check(!SheetStats.read(pixels(),0,mon.name).ok,'blank card accepted');
  draw(0,mon,{name:'Serious'},points);
  const neutral=SheetStats.read(pixels(),0,mon.name);
  check(!neutral.ok && neutral.nature==='Serious','neutral placeholder must be flagged');
  blank();
  draw(0,mon,natures[0],points);
  check(!SheetStats.read(pixels(),0,'').ok,'missing species accepted');
  check(!SheetStats.read(pixels(),0,roster.find(m=>m.baseStats.hp!==mon.baseStats.hp).name).ok,
    'wrong base HP accepted');
  ctx.fillStyle='#8774ba';
  ctx.fillRect(404,326,30,24);
  check(!SheetStats.read(pixels(),0,mon.name).ok,'occluded point digits accepted');
  label(11,412,338,false);
  check(!SheetStats.read(pixels(),0,mon.name).ok,'mismatched HP points accepted');
  return {species:roster.length,natures:natures.length,tests};
}"""


def run(browser):
    page = browser.new_page()
    for filename in ('data.js', 'engine.bundle.js', 'sheet-stats.js'):
        if os.getenv('QA_APK'):
            with ZipFile(os.environ['QA_APK']) as z:
                source = z.read('assets/' + filename).decode('utf-8')
        else:
            source = (ROOT / 'web' / filename).read_text(encoding='utf-8')
        page.add_script_tag(content=source)
    for font in ('21px "Noto Sans CJK KR"', '21px sans-serif'):
        report = page.evaluate(SYNTHETIC, font)
        assert report['natures'] == 20 and report['species'] >= 290
        print('Synthetic stat cells, cross-checks and abstentions OK', font, report)
    page.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROME'), args=['--disable-gpu'])
        try:
            run(browser)
        finally:
            browser.close()
