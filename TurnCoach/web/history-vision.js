/* The battle log is browsable. The turn at the centre is usable only if
 * the next-page arrow is present and disabled. Never read events from a log
 * page as if they were fresh battle messages. */
(function (env) {
  'use strict';
  const unknown = () => ({ turn: null, latest: false });

  function vector(ink, left, top, width, height) {
    const v = new Float32Array(14 * 20);
    let sum = 0, ss = 0;
    for (let i = 0; i < v.length; ++i) {
      let a = 0;
      for (const dx of [0.25, 0.75])
        for (const dy of [0.25, 0.75])
          a += ink(Math.floor(left + (i % 14 + dx) * width / 14),
                   Math.floor(top + (Math.floor(i / 14) + dy) * height / 20));
      v[i] = a;
      sum += a;
      ss += a * a;
    }
    const mean = sum / v.length, norm = Math.sqrt(Math.max(0.001, ss - sum * mean));
    for (let i = 0; i < v.length; i++) v[i] = (v[i] - mean) / norm;
    return v;
  }
  // Use fonts installed on the device. Only the generated digit vectors
  // are cached. No capture or game font is stored.
  let refs;
  function templates() {
    if (refs) return refs;
    const c = env.document?.createElement('canvas');
    if (!c) return null;
    c.width = c.height = 64;
    const g = c.getContext('2d', { willReadFrequently: true });
    if (!g) return null;
    refs = Array.from({length:10}, (_, digit) => {
      return ['400 44px sans-serif','bold 44px sans-serif','400 28px sans-serif'].map(font => {
        g.clearRect(0, 0, 64, 64);
        g.font = font;
        g.fillText(String(digit), 6, 52);
        const p = g.getImageData(0, 0, 64, 64).data;
        const ink = (x,y) => p[(y*64+x)*4+3] / 255;
        let l = 64, r = 0, t = 64, b = 0;
        for (let y=0;y<64;y++) for (let x=0;x<64;x++) if (ink(x,y)>0.4) {
          l = Math.min(x,l); r = Math.max(x,r);
          t = Math.min(y,t); b = Math.max(y,b);
        }
        return vector(ink,l,t,r-l+1,b-t+1);
      });
    });
    return refs;
  }
  function digit(v) {
    const set = templates();
    if (!set) return null;
    const best = set.map((samples, n) => {
      const score = Math.max(...samples.map(s => s.reduce((sum,x,i) => sum + x*v[i],0)));
      return {n,score};
    }).sort((a,b) => b.score - a.score);
    return best[0].score >= 0.58 && best[0].score - best[1].score >= 0.07 ? best[0].n : null;
  }
  function scan(image) {
    if (!image) return null;
    const {width:w, height:h, data:p} = image;
    const scale = Math.min(w,h*16/9);
    if (!Number.isInteger(w) || !Number.isInteger(h) || scale < 540 || w < h ||
        p?.length !== 4*w*h) return null;
    const cx = Math.round(w/2);
    // Find the violet header / dark blue body edge. Its Y position changes
    // with aspect ratio, safe areas and letterboxing. Stay clear of the overlay.
    function line(y, header) {
      let count = 0;
      for (let j=-10; j<=10; j++) {
        const k = 4*(y*w+cx+Math.round(j*scale*0.019));
        const r=p[k], g=p[k+1], b=p[k+2];
        if (b>r+32 && b>g+32 && (header ? b>=136 && g>=48 : b<140 && g<64)) count++;
      }
      return count>=17;
    }
    const off = Math.round(scale*0.015);
    let cy;
    for (let y=Math.round(scale*0.038); y<h*0.22; y+=Math.max(1,Math.floor(scale*0.002))) {
      if (!line(y,true) || !line(y-off,true) || !line(y+off,false)) continue;
      let edge=y;
      while (edge<=y+off && !line(edge,false)) edge++;
      cy = edge - Math.round(scale*0.02);
      break;
    }
    if (!cy || cy<off || cy+off>=h) return null;
    let blue=0;
    for (let j=0;j<12;j++) for (let i=-3;i<=3;i++) {
      const k=4*(Math.floor(h*(0.23+0.05*j))*w+cx+Math.round(i*scale*0.08));
      if (p[k+2]>p[k]+23 && p[k+2]>p[k+1]+22) blue++;
    }
    if (blue<69) return null;
    // An uneven safe area can shift the title and both arrows together.
    // Scan from the centre outwards. The arrow narrows towards the tip,
    // unlike a grey rectangle obscuring an active next-page button.
    function arrows(side) {
      const found=[], span=Math.round(scale*0.013), unit=scale*scale*0.0001;
      let bright=0, muted=0;
      const heights=[];
      for (let i=Math.round(scale*0.044); i<=scale*0.14; i++) {
        const x=cx+side*i;
        let on=0, off=0;
        for (let y=cy-span; y<=cy+span; y++) {
          const k=4*(y*w+x);
          if (Math.min(p[k],p[k+1],p[k+2])>153) on++;
          else if (p[k]>94 && p[k+1]>90 && p[k+2]>120 && p[k+2]-p[k]<64 && p[k+2]-p[k]>5)
            off++;
        }
        if (on+off>=scale*0.003) {
          heights.push(on+off);
          bright+=on; muted+=off;
          continue;
        }
        const n=heights.length;
        if (!n) continue;
        if (n>=scale*0.006 && n<=scale*0.018) {
          const third=Math.round(n/3);
          const base=Math.max(...heights.slice(0,third));
          const tip=heights.slice(-third).reduce((a,b)=>a+b,0)/third;
          const active=bright>unit*0.68;
          const inactive=bright<unit*0.12 && muted>unit*0.62 && muted<unit*3.1;
          if (base>scale*0.014 && tip<base*0.72 && (active || inactive))
            found.push({x:x-side*(n+1)/2, active});
        }
        bright=muted=heights.length=0;
      }
      return found;
    }
    const left=arrows(-1), right=arrows(1);
    const pairs=left.flatMap(l=>right.filter(r=>Math.abs(r.x-l.x-scale*0.18)<scale*0.009)
      .map(r=>[l,r]));
    if (pairs.length!==1) return unknown();
    const [prev,next]=pairs[0];
    const titleX=Math.round((prev.x+next.x)/2);
    const ink=(x,y)=>{
      const k=4*(y*w+x);
      return Math.max(0,Math.min(1,(Math.min(p[k],p[k+1],p[k+2])-94)/128));
    };
    const boxes=[];
    const span=Math.round(scale*0.055);
    for (let x=titleX-span;x<=titleX+span;x++)
      for (let y=cy-off;y<=cy+off;y++) {
        if (ink(x,y)<0.41) continue;
        let a=boxes[boxes.length-1];
        if (!a || x>a.r+1) boxes.push(a={l:x,r:x,t:y,b:y});
        a.r=x; a.t=Math.min(y,a.t); a.b=Math.max(y,a.b);
      }
    // Korean heading '턴', a space, then up to three separate decimal digits.
    const [label, ...numbers] = boxes.filter(a=>a.b-a.t+1>0.007*scale);
    if (!label || !numbers.length || numbers.length>3 ||
        label.r-label.l+1 < scale*0.011 || label.r-label.l+1 > scale*0.023 ||
        label.b-label.t+1 < scale*0.014 || label.b-label.t+1 > scale*0.026 ||
        numbers[0].l-label.r < scale*0.005 || numbers[0].l-label.r>scale*0.018 ||
        Math.abs((label.l+numbers[numbers.length-1].r)/2-titleX) > scale*0.006) return unknown();
    let value=0;
    for (const a of numbers) {
      const width=a.r-a.l+1, height=a.b-a.t+1;
      if (height<scale*0.012 || height>scale*0.023 || width>height*0.94 ||
          width<height*0.2 || Math.abs((a.t+a.b)/2-cy)>scale*0.004) return unknown();
      const d=digit(vector(ink,a.l,a.t,width,height));
      if (d===null || (!value && !d)) return unknown();
      value=value*10+d;
    }
    if (prev.active!==(value>1)) return unknown();
    return {turn:value,latest:!next.active};
  }
  env.HistoryVision=Object.freeze({scan});
})(window);
