// Compare a finite set of legal builds against observations from one form.
// Candidate counts are NOT player frequencies. The caller owns the observations
// and must never write a fitted set into a confirmed party or a future sample.
(function (g) {
  'use strict';
  const B = g.BattleEngine, C = g.Coach;
  const index = rows => new Map(rows.map(r => [r.name, r]));
  const dex = index(g.CHAMPIONS_DATA.species), moves = index(g.CHAMPIONS_DATA.moves),
    items = index(g.CHAMPIONS_DATA.items), natures = index(g.CHAMPIONS_DATA.natures);
  const keys = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  const points = v => Object.fromEntries(keys.map(k => [k, v?.[k] ?? 0]));
  const sum = v => keys.reduce((t, k) => t + v[k], 0);
  const legal = p => keys.every(k => Number.isInteger(p[k]) && p[k] >= 0 && p[k] <= 32) && sum(p) <= 66;
  const activeItem = (p, field) => C.itemActive(p, field) ? p.item : '';
  const spent = p => p.itemConsumed || p.itemLost || ['used','removed'].includes(p.itemState);
  const distinct = arr => Array.from(new Set(arr));
  const uncertain = new Set([
    'Shell Side Arm', 'Foul Play', 'Knock Off', 'Acrobatics', 'Hex', 'Brine', 'Assurance',
    'Avalanche', 'Revenge', 'Payback', 'Pursuit', 'Lash Out', 'Temper Flare', 'Rage Fist',
    'Fusion Bolt', 'Fusion Flare', 'Retaliate', 'Round', 'Rollout', 'Ice Ball', 'Fury Cutter',
    'Echoed Voice', 'Eruption', 'Water Spout', 'Dragon Energy', 'Last Respects', 'Trump Card',
  ]);
  const speedEffects = ['Quick Claw', 'Custap Berry', 'Lagging Tail', 'Full Incense'];
  const pointGrid = [0, 8, 16, 24, 32];
  function blank(reason, ignored) {
    return { used: 0, ignored, conflicts: 0, tested: 0, matched: 0, best: null,
      candidates: [], extremes: [], items: [], natures: [], ranges: {}, stats: [], reason };
  }
  function priority(p, m, field) {
    if (!m || m.flags?.charge || ['Stall','Quick Draw'].includes(p.ability) ||
        speedEffects.includes(activeItem(p, field))) return null;
    let value = m.priority || 0;
    if (m.name === 'Grassy Glide' && field.terrain === 'Grassy' && B.priorityContext(p, field).grounded) value++;
    if (p.ability === 'Prankster' && m.category === 'Status') value++;
    if (p.ability === 'Gale Wings' && m.type === 'Flying') {
      const h = B.priorityContext(p, field);
      if (h.currentHP === h.maxHP) value++;
    }
    return value;
  }
  function prepare(row, raw, s, base, field) {
    if (!row?.me || row.foe?.species !== s.name || row.failed || row.critical || row.crit ||
        row.multiHit || row.multihit || row.hits > 1 || row.indirect || row.ambiguous ||
        row.substitute || row.missed || row.residual || row.blocked || row.priorityChanged) return;
    const me = { ...C.effective(row.me) }, mine = dex.get(me.species);
    const foe = { ...row.foe, ability: row.foe.ability || raw.ability || base.ability || s.abilities[0] };
    const f = { ...(row.field || field) };
    if (!mine || !B.validatePokemon(me).valid || !B.validatePokemon(C.effective(foe)).valid ||
        f.critical || f.isCrit || f.hits > 1) return;
    // The current item could have been acquired later. A directly recorded
    // historical item takes precedence for the hit that occurred at that time.
    if (!foe.item && !spent(foe)) {
      if (raw.itemState === 'acquired') return;
      foe.item = raw.item || '';
    }
    if (row.kind === 'order') {
      if (!['own','foe'].includes(row.first) || !mine.moves.includes(row.ownMove) ||
          !s.moves.includes(row.foeMove) || row.forced || row.quick || row.quickClaw) return;
      const left = priority(me, moves.get(row.ownMove), f);
      const right = priority(C.effective(foe), moves.get(row.foeMove), f);
      if (left == null || right == null || left !== right) return;
      return { kind: 'order', stat: 'spe', me, foe, field: f, first: row.first, foeMove: row.foeMove };
    }
    if (f.isWonderRoom || f.attackerSide?.isPowerTrick || f.defenderSide?.isPowerTrick) return;
    if (row.kind !== 'damage' || !['own','foe'].includes(row.side)) return;
    const ours = row.side === 'own', m = moves.get(row.move);
    if (!m || !(ours ? mine : s).moves.includes(m.name) || m.category === 'Status' || m.basePower <= 0 ||
        m.multihit || m.multiaccuracy || m.willCrit || m.flags?.charge ||
        m.overrideOffensivePokemon || m.overrideDefensivePokemon || uncertain.has(m.name)) return;
    const exact = row.beforeHP != null || row.afterHP != null;
    const before = exact ? row.beforeHP : row.before, after = exact ? row.afterHP : row.after;
    if (!(before > after && after > 0) || !Number.isFinite(before) || !Number.isFinite(after) ||
        (exact ? !Number.isInteger(before) || !Number.isInteger(after) : before > 100)) return;
    const a = ours ? me : C.effective(foe), d = ours ? foe : me;
    if (a.ability === 'Parental Bond' || (d.ability === 'Disguise' && d.species === 'Mimikyu')) return;
    if (exact) d.currentHP = before;
    else { d.hpPercent = before; delete d.currentHP; }
    const physical = m.category === 'Physical';
    const stat = ours ? m.overrideDefensiveStat || (physical ? 'def' : 'spd')
      : m.overrideOffensiveStat || (physical ? 'atk' : 'spa');
    const board = ours ? f : { ...f, attackerSide: f.defenderSide || {}, defenderSide: f.attackerSide || {} };
    return { kind:'damage', stat, me, foe, field: board, ours, move:m.name, foeMove:ours ? '' : m.name,
      before, exact, delta:before-after };
  }

  // Always keep the species prior. Joint samples retune two dimensions
  // (including HP plus the matching defence) without spending over 66 points.
  function spreads(prior, stats, fixed, speeds, knownFloor) {
    if (fixed) return [prior];
    const map = new Map();
    const hpFloor = knownFloor ?? 0;
    // Exact HP at the upper envelope can be either full HP or partial HP
    // one point above it. Multiscale distinguishes those even off the grid.
    const grid = (k, values) => k === 'hp' && knownFloor != null
      ? distinct([...values,hpFloor,Math.min(hpFloor+1,32)]) : values;
    // Leave unassigned points unknown. Inferring a slower opponent or a
    // weaker attack says nothing about where the remaining points went.
    // When an investment must increase, spend unobserved offence/speed
    // before cutting bulk. Keep observed stats last and honour known HP.
    const order = ['atk','spa','spe','hp','def','spd'];
    const trim = [...order.filter(k => !stats.includes(k)), ...order.filter(k => stats.includes(k))];
    const record = changes => {
      const p = { ...prior, hp: Math.max(prior.hp,hpFloor), ...changes };
      if (p.hp < hpFloor) return;
      let excess = sum(p) - 66;
      for (const k of trim) {
        if (excess <= 0) break;
        if (k in changes) continue;
        const take = Math.min(excess, k === 'hp' ? p.hp-hpFloor : p[k]);
        p[k] -= take; excess -= take;
      }
      if (!legal(p)) return;
      const id = stats.map(k => p[k]).join(',');
      if (!map.has(id)) map.set(id, p);
    };
    // Combine feasible speed boundaries with each sampled damage build.
    // A tie at e.g. 26 points can coexist with a non-default defence.
    const add = speeds ? changes => {
      for (const spe of speeds) record({...changes,spe});
    } : record;
    const axes = stats.filter(k => k !== 'spe' || !speeds);
    add({});
    // A one-point adjustment can explain a hit. Before changing several
    // axes at once, also test each exact bulk value on the prior build.
    for (const k of axes) if (['hp','def','spd'].includes(k))
      for (let n = 0; n <= 32; n++) add({[k]:n});
    for (const k of axes) for (const x of grid(k,pointGrid)) {
      add({[k]:x});
      for (const l of axes) if (l < k)
        for (const y of grid(l,pointGrid)) add({[k]:x,[l]:y});
    }
    if (axes.length >= 3) {
      // Cover mixed endurance, offence and speed when three or more
      // independent constraints meet. This is a sample, not an EV solver.
      for (let i=0; i<axes.length; i++) for (let j=0; j<i; j++) for (let l=0; l<j; l++)
        for (const x of grid(axes[i],[0,16,32])) for (const y of grid(axes[j],[0,16,32]))
          for (const z of grid(axes[l],[0,16,32]))
          if (x+y+z <= 66) add({[axes[i]]:x,[axes[j]]:y,[axes[l]]:z});
    }
    return [...map.values()];
  }

  // The order evaluator caches equivalent natures/items. Only the two ends
  // of each compatible interval and the prior are needed for the nearest
  // build. A tie has its own weight, so preserve its boundaries as well.
  function speedSamples(prior, checks, names, pool) {
    if (!checks.length) return null;
    const values = new Set([prior.spe]);
    const trial = {...points(),hp:prior.hp};
    for (const n of names) for (const it of pool) {
      let last = 0;
      for (let spe=0; spe<=32; spe++) {
        trial.spe = spe;
        let weight = 1;
        for (const check of checks) {
          weight *= check(trial,n,it);
          if (!weight) break;
        }
        if (last !== weight) {
          if (last) values.add(spe-1);
          if (weight) values.add(spe);
        }
        last = weight;
      }
      if (last) values.add(32);
    }
    return [...values];
  }

  function itemPool(raw, base, s, rows) {
    if (raw.item || spent(raw) || s.requiredItem) return [raw.item || s.requiredItem || 'none'];
    const pool = [base.item, 'none'];
    if (rows.some(x => x.kind === 'order')) pool.push('Choice Scarf','Iron Ball');
    if (rows.some(x => x.kind === 'damage' && x.ours && x.stat === 'spd')) pool.push('Assault Vest');
    for (const r of rows) if (r.kind === 'damage' && !r.ours) {
      if (r.stat === 'atk') pool.push('Choice Band','Muscle Band');
      if (r.stat === 'spa') pool.push('Choice Specs','Wise Glasses');
      pool.push('Life Orb','Expert Belt');
    }
    const status = [...(raw.moves || []), ...(raw.observedMoves || []), ...rows.map(r => r.foeMove)]
      .some(n => moves.get(n)?.category === 'Status');
    return distinct(pool).filter(n => n === 'none' || (items.has(n) && !items.get(n).megaStone &&
      !speedEffects.includes(n) && !(status && n === 'Assault Vest') &&
      !(raw.choiceHint === null && n.startsWith('Choice '))));
  }

  // Reuse a roll table only across candidates identical in the affected
  // stat and item effect. HP percentage conversion stays per candidate.
  function evaluator(r, maxHP) {
    const cache = new Map();
    const { me, field, stat, ours } = r;
    const order = r.kind === 'order';
    function effect(item) {
      if (!item || field.isMagicRoom || spent(r.foe) ||
          (r.foe.ability === 'Klutz' && r.foe.abilityState !== 'suppressed')) return '';
      if (order) return ['Choice Scarf','Iron Ball'].includes(item) ? item : '';
      if (ours) {
        if (item === 'Assault Vest' && stat === 'spd') return item;
        if (item.endsWith(' Berry') || item === 'Air Balloon' || item === 'Iron Ball' || item.endsWith(' Seed'))
          return item;
        return '';
      }
      if (['Choice Scarf','Assault Vest','Leftovers','Rocky Helmet','Focus Sash','none'].includes(item)) return '';
      if ((item === 'Choice Band' && stat !== 'atk') || (item === 'Choice Specs' && stat !== 'spa')) return '';
      return item;
    }
    const effects = new Map();
    function evaluate(p, nature, item, repeated) {
      const observed = r.foe.item || item;
      if (!effects.has(observed)) {
        const name = effect(observed);
        if (!cache.has(name)) cache.set(name, []);
        effects.set(observed,cache.get(name));
      }
      const table = effects.get(observed);
      const n = natures.get(nature);
      if (ours && r.exact && r.before > maxHP(p)) return 0;
      // With an exact reading, different HP investments can put the same
      // hit at full or partial HP (e.g. Multiscale).
      const full = ours && r.exact && r.before === maxHP(p);
      const index = (full ? 99 : 0) + p[stat]*3 + (n.plus === stat ? 1 : n.minus === stat ? 2 : 0);
      if (table[index] === undefined) {
        const foe = C.effective({ ...r.foe, item:observed, points:p, nature });
        let value;
        try {
          if (order) {
            const speed = B.battleSpeeds(me, foe, field);
            const earlier = (speed.attacker > speed.defender) !== !!field.isTrickRoom;
            value = speed.attacker === speed.defender ? 0.5 : Number(earlier === (r.first === 'own'));
          } else {
            const a = ours ? me : foe, d = ours ? foe : me;
            const hit = B.calculate(C.observedRanks(a,d,field), C.observedRanks(d,a,field), r.move, field);
            if (hit.move.hits === 1 && !hit.critical.applied && hit.max > 0 &&
                (ours || !r.exact || r.before <= hit.maxHP))
              value = {rolls:hit.distribution, hp:hit.maxHP, support:[]};
          }
        } catch { /* Invalid form, unsupported context or stale input. */ }
        table[index] = value || 0;
      }
      const v = table[index];
      if (order || !v) return v;
      const slot = ours && !r.exact ? p.hp : 0;
      const prior = v.support[slot];
      if (prior) return repeated ? prior.mass : prior.single;
      const hp = ours ? maxHP(p) : v.hp;
      let mass = 0, single = 0;
      for (const roll of v.rolls) {
        if (roll.damage <= 0) continue;
        if (r.exact) {
          if (r.delta === roll.damage) {
            mass += roll.probability;
            single = 1;
          }
        } else {
          const err = Math.abs(100*roll.damage/hp - r.delta);
          if (err <= 2) {
            mass += roll.probability * (1 - err/3);
            // A single low roll can be genuine. Two rounded HP readings
            // alone can account for one point of percentage difference.
            single = Math.max(single, 1 / Math.max(1,err));
          }
        }
      }
      v.support[slot] = {mass,single};
      return repeated ? mass : single;
    }
    return evaluate;
  }

  // Adding an observation must not rebuild every old damage distribution
  // on the UI thread. Memoize against the caller's own row object, guarded
  // by its complete normalized battle state. No cross-match storage.
  const memo = new WeakMap();
  function cached(row, prepared, maxHP) {
    const key = JSON.stringify(prepared);
    const old = memo.get(row);
    if (old?.key === key) return old.evaluate;
    const evaluate = evaluator(prepared,maxHP);
    memo.set(row,{key,evaluate});
    return evaluate;
  }

  // Keep a few realistic boundary builds for the damage and order panels.
  // Select actual matching rows instead of fabricating a "max" spread by
  // combining individually possible values above the 66-point budget.
  function extremes(raw, field, stats, accepted, base) {
    const ends = new Set();
    const boostItem = {
      spe:['Choice Scarf','Iron Ball'], atk:['Choice Band','Light Ball'],
      spa:['Choice Specs','Light Ball'], spd:['Assault Vest'],
      def:[], hp:[],
    };
    const cache = new Map();
    for (const stat of stats) {
      let low = Infinity, high = -Infinity, slow, fast;
      for (const x of accepted) {
        const n = natures.get(x.nature);
        const direction = n.plus === stat ? 1 : n.minus === stat ? -1 : 0;
        const modifier = boostItem[stat].includes(x.item) || x.item.endsWith(' Seed') ? x.item : '';
        const key = [stat,x.points[stat],direction,modifier].join('/');
        if (!cache.has(key)) {
          const p = C.effective({ ...raw, ability: raw.ability || base.ability,
            item:x.item, nature:x.nature, points:x.points });
          delete p.currentHP;
          try { cache.set(key,B.effectiveStats(p,field,'defender')[stat]); }
          catch { cache.set(key,NaN); }
        }
        const value = cache.get(key);
        if (value < low) { low=value; slow=x; }
        if (value > high) { high=value; fast=x; }
      }
      if (slow) ends.add(slow);
      if (fast) ends.add(fast);
    }
    for (const name of ['Choice Scarf','Assault Vest','Choice Band','Choice Specs','Life Orb']) {
      const present = accepted.find(x => x.item === name);
      if (!present) continue;
      ends.add(present);
      const absent = accepted.find(x => x.item !== name);
      if (absent) ends.add(absent);
    }
    return [...ends].slice(0,12);
  }

  function solve(raw, field = {}, seen = {}, rows = []) {
    if (!Array.isArray(rows) || !rows.length) return blank('피해 또는 행동 순서 관측 대기',0);
    const s = dex.get(raw?.species);
    if (!s) return blank('상대 폼 확인 필요',rows.length);
    const base = C.topSpread(s.name) || {};
    const fixed = raw.points || raw.evs;
    const prior = points(fixed || base.points);
    const nature = raw.nature || base.nature || 'Serious';
    const item = raw.item || s.requiredItem || base.item || 'none';
    if (!legal(prior) || !natures.has(nature) || (item !== 'none' && !items.has(item)) ||
        (s.requiredItem && raw.item && raw.item !== s.requiredItem))
      return blank('확인한 배분·성격·도구를 확인하세요',rows.length);
    const prepared = [], source = new Map();
    for (const row of rows) {
      try {
        const v = prepare(row,raw,s,base,field);
        if (v) { prepared.push(v); source.set(v,row); }
      } catch { /* Malformed rows never become live evidence. */ }
    }
    if (!prepared.length) return blank('같은 우선도의 행동 순서 또는 단일 타격의 HP 변화가 필요합니다',rows.length);
    const out = blank('',rows.length-prepared.length);
    out.used = prepared.length;
    out.stats = distinct(prepared.flatMap(r => r.ours ? ['hp',r.stat] : [r.stat]));
    const pool = itemPool(raw,base,s,prepared);
    const names = raw.nature ? [raw.nature] : distinct([nature,'Serious',
      ...[...natures.values()].filter(x=>x.plus).map(x=>x.name)]);
    // A change of Speed nature need not lower Defence. When the evidence
    // cannot tell natures apart, keep unobserved modifiers closest to TOP 1.
    const unmeasured = ['def','spd','atk','spa','spe'].filter(k => !out.stats.includes(k));
    const direction = (n,k) => n.plus === k ? 1 : n.minus === k ? -1 : 0;
    const unmeasuredBulk = unmeasured.filter(k => k === 'def' || k === 'spd');
    const drift = (name,stats) => stats.reduce((d,k) =>
      d + Number(direction(natures.get(name),k) !== direction(natures.get(nature),k)), 0);
    names.sort((a,b) => drift(a,unmeasuredBulk)-drift(b,unmeasuredBulk) ||
      drift(a,unmeasured)-drift(b,unmeasured));
    const hp = new Map();
    const maxima = p => {
      if (!hp.has(p.hp)) hp.set(p.hp, B.priorityContext({species:s.name,points:p},{}).maxHP);
      return hp.get(p.hp);
    };
    // Repeated damage to the same side and stat provides information on
    // the distribution of rolls. Speed and unrelated hits do not.
    const evaluate = prepared.slice().sort((a,b) =>
      Number(a.kind !== 'order')-Number(b.kind !== 'order')).map(r => {
        const check = cached(source.get(r),r,maxima);
        const repeated = r.kind === 'damage' && prepared.some(t =>
          t !== r && t.ours === r.ours && t.stat === r.stat);
        return (p,n,it) => check(p,n,it,repeated);
      });
    const orders = prepared.filter(r => r.kind === 'order').length;
    const speeds = fixed ? null : speedSamples(prior,evaluate.slice(0,orders),names,pool);
    // An absolute HP reading is a lower bound on max HP, not proof that
    // the opponent was at full HP. Never infer less than this bound.
    const observedHP = Math.max(0,...prepared.filter(r=>r.ours && r.exact).map(r=>r.before));
    let hpFloor = 0;
    if (observedHP && !fixed) {
      while (hpFloor < 32 && maxima({...points(),hp:hpFloor}) < observedHP) hpFloor++;
    }
    const list = spreads(prior,out.stats,fixed,speeds,observedHP ? hpFloor : null);
    const accepted = [];
    let fewest = prepared.length;
    for (const p of list) {
      // Count a transfer once, with equal cost for unreassigned points.
      const added = keys.reduce((d,k) => d+Math.max(0,p[k]-prior[k]),0);
      const removed = keys.reduce((d,k) => d+Math.max(0,prior[k]-p[k]),0);
      const offset = Math.max(added,removed);
      for (const n of names) for (const it of pool) {
        out.tested++;
        let misses = 0;
        // Tie-break using proximity to the existing species prior. Keep
        // soft damage evidence from overfitting a single lucky damage roll.
        let score = -offset/48 - (n===nature?0:0.42) - (it===item?0:0.61);
        for (const check of evaluate) {
          const weight = check(p,n,it);
          if (!weight) {
            misses++;
            if (misses >= fewest) break;
          } else score += 0.45*Math.log(weight);
        }
        if (misses) { fewest = Math.min(fewest,misses); continue; }
        accepted.push({points:p,nature:n,item:it,score});
      }
    }
    out.matched = accepted.length;
    if (!accepted.length) {
      out.conflicts = fewest;
      out.reason = '모든 기록에 맞는 표본 없음 · 기존 가정 유지';
      return out;
    }
    accepted.sort((a,b) => b.score-a.score);
    const project = x => ({points:{...x.points}, nature:x.nature, item:x.item});
    out.items = distinct(accepted.map(x=>x.item));
    out.natures = distinct(accepted.map(x=>x.nature));
    for (const k of keys) {
      let min=32, max=0;
      for (const x of accepted) { min=Math.min(min,x.points[k]); max=Math.max(max,x.points[k]); }
      out.ranges[k] = [min,max];
    }
    out.best = project(accepted[0]);
    out.extremes = extremes(raw,field,out.stats,accepted,base).map(project);
    out.candidates = accepted.slice(0,5).map(project);
    out.reason = '대표 배분과 관측값에 맞는 후보 · 전수 조사 아님';
    return out;
  }
  // Use the same eligibility rules before saving a live reading. A move
  // with positive priority, for example, must not become speed evidence.
  function eligible(row) {
    const raw = row?.foe, s = dex.get(raw?.species);
    if (!s) return false;
    const base = C.topSpread(s.name) || {};
    try { return !!prepare(row,raw,s,base,row.field || {}); } catch { return false; }
  }
  g.OpponentFit = Object.freeze({solve,eligible});
})(window);
