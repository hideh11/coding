/* Parse observed Korean event messages in singles. A move announcement
 * records its use, not its success or any implied side effects.
 * Grammar checked against Korean Champions btl_attack_syn, btl_std and btl_set
 * in abcboy101/poke-corpus, revision 454bdc303e0b10f24035c36fe6b489b53b1f8513.
 * Deduplication across different frames belongs to the battle timeline. */
(function (env) {
  'use strict';
  const catalog = env.CHAMPIONS_DATA;
  const species = new Map(catalog.species.map((p) => [p.name, p]));
  const clean = (s) => s.normalize('NFKC').replace(/[\s\u200b-\u200f\ufeff"“”‘’'…·・]/g, '');
  const dict = (list) => new Map(list.filter((t) => t.ko).map((t) => [clean(t.ko), t.name]));
  const items = dict(catalog.items),
    moves = dict(catalog.moves),
    abilities = dict(catalog.abilities);
  const itemNames = [...items.keys()].sort((a, b) => b.length - a.length);
  const stats = {
    특수공격: 'spa',
    특수방어: 'spd',
    명중률: 'accuracy',
    명중율: 'accuracy',
    회피율: 'evasion',
    회피률: 'evasion',
    스피드: 'spe',
    공격: 'atk',
    방어: 'def',
    특공: 'spa',
    특방: 'spd',
    명중: 'accuracy',
    회피: 'evasion',
  };
  const hpLoss = /^HP(?:100|[1-9]\d?)%→0%$/i;
  const unique = (a) => [...new Set(a.filter((x) => species.has(x)))];
  const entry = (n) => (typeof n === 'string' ? n : n?.species);
  function aliases(n) {
    const p = species.get(n);
    if (!p) return [];
    const [label, detail] = p.ko.split(' (');
    const names = [p.ko, label];
    if (detail?.endsWith('로토무)')) names.push(detail.slice(0, -1));
    if (detail && /^(알로라|히스이|가라르|팔데아)의/.test(detail))
      names.push(detail.split('의')[0] + label);
    if (p.mega) {
      const base = species.get(p.baseSpecies)?.ko.split(' (')[0] || label.replace(/^메가/, '').replace(/[XYZ]$/, '');
      names.push(base, label.replace(/^메가/, ''));
      if (/[XYZ]$/.test(label)) {
        for (const variant of [label, label.replace(/^메가/, '')]) {
          names.push(variant.slice(0, -1) + variant.slice(-1).toLowerCase());
          // The Korean OCR reads the final Z as a 2 in the name.
          // Scope the alias strictly to the currently identified Z form.
          if (variant.endsWith('Z')) names.push(variant.slice(0, -1) + '2');
        }
      }
    }
    return [...new Set(names.map(clean))];
  }
  function participants(ctx) {
    const team = Array.isArray(ctx.team) ? ctx.team : [];
    const own = entry(team[ctx.active]),
      foe = entry(ctx.foe);
    const preview = unique(Array.isArray(ctx.preview) ? ctx.preview.map(entry) : []);
    const indexes = { own: [], foe: [] };
    if (own) indexes.own = [own];
    else indexes.own = unique(team.filter((p) => p?.selected === true).map(entry));
    if (foe) indexes.foe = [foe];
    else {
      const seen = Object.entries(ctx.seen || {}).map(([name, p]) => entry(p) || name);
      indexes.foe = unique([...seen, ...(preview.length === 6 ? preview : [])]);
    }
    return ['own', 'foe']
      .flatMap((side) =>
        indexes[side].flatMap((n) =>
          aliases(n).map((label) => ({
            side,
            species: n,
            label,
            active: n === (side === 'own' ? own : foe) ? (side === 'own' ? team[ctx.active] : ctx.foe) : null,
          })),
        ),
      )
      .sort((a, b) => b.label.length - a.label.length);
  }
  function actor(s, roster) {
    const marker = s.match(/^(상대(?:편|측|방)?의?|우리(?:편|팀)?의?|아군의?|내포켓몬)/)?.[0] || '';
    const side = marker.startsWith('상대') ? 'foe' : 'own';
    s = s.slice(marker.length);
    const first = roster.find((row) => s.startsWith(row.label));
    if (!first) return null;
    const choices = roster.filter((row) => row.label === first.label && (!marker || row.side === side));
    if (choices.length !== 1) return null;
    const who = choices[0],
      rest = s.slice(who.label.length);
    if (!marker && who.side === 'foe') {
      // Scrolled HP rows and detached badges lack an opponent prefix.
      if (
        !who.active ||
        !(
          hpLoss.test(rest) ||
          (rest.startsWith('의') && (abilities.has(rest.slice(1)) || items.has(rest.slice(1))))
        )
      )
        return null;
    }
    return { side: who.side, species: who.species, rest, active: who.active };
  }
  const globals = [
    ['weather', 'Sun', /^(?:햇살이강해졌다|날씨가쾌청해졌다)$/],
    ['weather', 'Rain', /^비가(?:내리기시작했다|내리기시작하였다)$/],
    ['weather', 'Snow', /^눈이(?:내리기시작했다|내리기시작하였다)$/],
    ['weather', 'Sand', /^모래바람이불기시작했다$/],
    ['weather', '', /^(?:(?:비가|눈이)그쳤다|햇살이원래대로(?:되)?돌아왔다|모래바람이가라앉았다)$/],
    ['terrain', 'Grassy', /^발밑에풀이무성해졌다$/],
    ['terrain', 'Misty', /^발밑이안개로자욱해졌다$/],
    ['terrain', 'Electric', /^발밑에전기가흐르기시작했다$/],
    ['terrain', 'Psychic', /^발밑에서이상한느낌이든다$/],
    ['terrain', '', /^발밑의(?:풀이|안개가|전기가|이상한느낌이)사라졌다$/],
    ['field', true, /^중력이강해졌다$/, 'isGravity'],
    ['field', false, /^중력이원래대로(?:되)?돌아왔다$/, 'isGravity'],
    ['field', true, /^지니게한도구의효과가없어지는공간을만들어냈다$/, 'isMagicRoom'],
    ['field', false, /^매직룸이해제되어도구의효과가원래대로(?:되)?돌아왔다$/, 'isMagicRoom'],
    ['field', true, /^(?:시공을뒤틀었다|트릭룸이펼쳐졌다)$/, 'isTrickRoom'],
    ['field', false, /^(?:뒤틀린시공이원래대로(?:되)?돌아왔다|트릭룸이해제됐다)$/, 'isTrickRoom'],
  ];
  const screens = [
    ['isReflect', '리플렉터', '물리공격에강해졌다'],
    ['isLightScreen', '빛의장막', '특수공격에강해졌다'],
    ['isAuroraVeil', '오로라베일', '물리공격과특수공격에강해졌다'],
    ['isTailwind', '순풍', '순풍이불기시작했다'],
  ];
  // A noisy glyph is tolerable only in a long, fixed result sentence.
  // Never guess a team, allow a fuzzy move announcement or drop the verb.
  function nearPhrase(s, target) {
    if (s === target) return true;
    if (Math.abs(s.length - target.length) > 1 || !/^[가-힣]+$/.test(s)) return false;
    let i = 0;
    while (s[i] === target[i]) i++;
    if (s.length === target.length) return s.slice(i + 1) === target.slice(i + 1);
    return s.length > target.length
      ? s.slice(i + 1) === target.slice(i)
      : s.slice(i) === target.slice(i + 1);
  }
  function sideEffect(s) {
    if (/^(?:에게|에)순풍이불기시작했다$/.test(s)) return { key: 'isTailwind', value: true };
    if (/^의순풍이(?:멈췄다|멈추었다|그쳤다)$/.test(s)) return { key: 'isTailwind', value: false };
    const start = s.match(/^[은는](.+)로(.+강해졌다)$/);
    const cast = s.match(/^(?:[은는](.+?)[을를]펼쳤다|(?:의|에)(.+?)[이가]펼쳐졌다)$/);
    const end = s.match(/^의(.+?)[이가](?:없어졌다|사라졌다|깨졌다|해제됐다|해제되었다)$/);
    if (!start && !cast && !end) return null;
    for (const [key, label, result] of screens) {
      if (key === 'isTailwind') continue;
      if (start) {
        const name = start[1].replace(/으$/, '');
        if (
          (name === label && nearPhrase(start[2], result)) ||
          (start[2] === result && nearPhrase(name, label))
        )
          return { key, value: true };
      }
      if (cast && (cast[1] || cast[2]) === label) return { key, value: true };
      if (end && nearPhrase(end[1], label)) return { key, value: false };
    }
    return null;
  }
  function source(input) {
    if (Array.isArray(input)) input = input.filter((s) => typeof s === 'string').join('\n');
    return typeof input === 'string' ? input : '';
  }
  // A failed move still counts as an action. Keep it out of the state changes.
  function failed(input) {
    const line = /^(?:그러나|그런데)?(?:[가-힣]{1,15}에게는|(?:오로라베일|리플렉터|빛의장막|순풍)[은는이가])?실패(?:하고말았다|했다|하였다)$/;
    // Single-line notices can have an unrelated OCR line above them.
    return source(input)
      .slice(0, 4096)
      .normalize('NFKC')
      .split(/[!.。]+/)
      .some((part) => line.test(clean(part)) || part.split(/[\r\n]+/).some((s) => line.test(clean(s))));
  }
  // A detached second line carries no team information. Match it only
  // against a pending announcement that the caller can still attribute.
  function screenResult(input, pending) {
    if (pending?.kind !== 'side' || !pending.value || !['own', 'foe'].includes(pending.side)) return null;
    const result = screens.find(([key]) => key === pending.key)?.[2];
    return result && clean(source(input).slice(0, 4096)).replace(/[!.。]+$/, '') === result ? pending : null;
  }
  const sides = [
    ['isSR', /^의?주변에뾰족한바위가떠다니기시작했다$/, /^주변의스텔스록이사라졌다$/],
    ['isStickyWeb', /^의?발밑에끈적끈적네트가펼쳐졌다$/, /^발밑의끈적끈적네트가사라졌다$/],
    ['spikes', /^의?발밑에압정이뿌려졌다$/, /^발밑의압정이사라졌다$/],
    ['toxicSpikes', /^의?발밑에독압정이뿌려졌다$/, /^발밑의독압정이사라졌다$/],
  ];
  const status = [
    ['tox', /^(?:몸에맹독이퍼졌다|맹독에중독(?:됐다|되었다))$/],
    ['psn', /^(?:몸에독이퍼졌다|독에중독(?:됐다|되었다))$/],
    ['brn', /^(?:화상을입었다|화상상태가되었다)$/],
    ['par', /^(?:마비되었다|마비됐다|마비되어기술이나오기어려워졌다)$/],
    ['slp', /^(?:잠들어버렸다|잠들었다|잠이들어건강해졌다)$/],
    ['frz', /^(?:얼어붙었다|얼었다)$/],
    [
      '',
      /^(?:독은말끔하게해독됐다|독이해독됐다|화상이나았다|마비가풀렸다|몸저림이풀렸다|얼음이녹았다|얼음상태가나았다|눈을떴다|상태가원래대로(?:되)?돌아왔다|상태를원래대로되돌렸다)$/,
    ],
  ];
  // Only an observed result can change stages. An announced move, ability
  // or item never implies a target, successful action or number of stages.
  const direction = /^(.+?)[이가도](?:함께|동시에|각각|모두)?((?:매우)?크게|대폭|[1-6](?:단계|랭크))?(올라갔다|올랐다|상승했다|상승하였다|떨어졌다|내려갔다|하락했다|하락하였다)$/;
  const extreme = /^(.+?)[이가](최고치|최대치|최저치|최소치)까지(올라갔다|떨어졌다|내려갔다)$/;
  // A named stat that cannot go any higher/lower gives an absolute
  // observation. A generic failure or an ability blocking a drop does not.
  const capped = /^(.+?)[이가은는도](?:더(?:는|이상은?)?|이이상은?)(올라가지않는다|오르지않는다|올라갈수없다|오를수없다|떨어지지않는다|내려가지않는다|떨어질수없다|내려갈수없다)$/;
  function statKeys(text) {
    const keys = [];
    for (const part of text.split(/와|과|,|및/)) {
      const key = Object.prototype.hasOwnProperty.call(stats, part) && stats[part];
      if (!key || keys.includes(key)) return [];
      keys.push(key);
    }
    return keys;
  }
  function boost(s) {
    const cap = s.match(capped);
    if (cap) {
      const value = /^[오올]/.test(cap[2]) ? 6 : -6;
      return statKeys(cap[1]).map((key) => ({ kind: 'boost', key, value, absolute: true }));
    }
    // A combined positive/negative report carries a direction for each
    // clause. Do not infer a second stat from an unstated move effect.
    const joint = s.match(/^(.+?)(오르|올라가|올랐|상승하|상승했|떨어지|떨어졌|내려가|내려갔|하락하|하락했)고,?(.+)$/);
    if (!joint) return singleBoost(s);
    const left = singleBoost(joint[1] + (/^(?:오|올|상승)/.test(joint[2]) ? '올라갔다' : '떨어졌다'));
    const right = singleBoost(joint[3]);
    if (!left.length || !right.length || left.some((a) => right.some((b) => b.key === a.key))) return [];
    return [...left, ...right];
  }
  function singleBoost(s) {
    const limit = s.match(extreme);
    if (limit) {
      const top = /^최[고대]/.test(limit[2]);
      if (top !== (limit[3] === '올라갔다')) return [];
      return statKeys(limit[1]).map((key) => ({ kind: 'boost', key, value: top ? 6 : -6, absolute: true }));
    }
    // Keep the direction vocabulary closed. OCR errors in a verb ending
    // are reviewable only when the complete stem is unambiguous.
    const fixed = s.replace(/떨어셨다$/, '떨어졌다').replace(/올라갔따$/, '올라갔다');
    const m = fixed.match(direction);
    if (!m) return [];
    const n = m[2] === '매우크게' ? 3 : /^(크게|대폭)$/.test(m[2]) ? 2 : Number(m[2]?.[0]) || 1;
    const value = /^(?:올|상승)/.test(m[3]) ? n : -n;
    return statKeys(m[1]).map((key) => ({
      kind: 'boost', key, value, ...(fixed !== s ? { review: true } : {}),
    }));
  }
  function liveActor(who) {
    const p = who?.active;
    return p && !p.fainted && p.status !== 'fnt' && p.hpPercent !== 0 && p.currentHP !== 0;
  }
  // A line ending in the possessive particle can arrive in a separate
  // frame. The caller owns its short lifetime, match and turn checks.
  function rankPrefix(input, ctx = {}) {
    const label = clean(source(input));
    if (!ctx || label.length > 36 || !label.endsWith('의')) return null;
    const who = actor(label, participants(ctx));
    if (!liveActor(who) || who.rest !== '의') return null;
    return { side: who.side, species: who.species, label };
  }
  function rankResult(input, ctx, prefix) {
    if (!prefix?.label || typeof prefix.label !== 'string') return [];
    const current = rankPrefix(prefix.label, ctx);
    if (!current || current.side !== prefix.side || current.species !== prefix.species) return [];
    const text = source(input).trim();
    if (!text || text.length > 120) return [];
    const body = clean(text).replace(/[!.。]+$/u, '');
    return boost(body).map((event) => ({
      ...event, side: current.side, species: current.species, text: current.label + ' ' + text,
    }));
  }
  // Two adjacent Hangul glyphs can merge into one (팬텀 → 팸, 펌).
  // Never apply a guessed glyph without confirmation. Reject competing
  // actors, a missing opponent prefix and a direction without a stat.
  function mergedLabel(short, label) {
    if (short.length !== 1 || label.length !== 2 || !/^[가-힣]{3}$/.test(short + label)) return false;
    const [lead, vowel, tail] = short.normalize('NFD');
    const first = label[0].normalize('NFD'), last = label[1].normalize('NFD');
    return lead === first[0] && !!tail && tail === last[2] && (vowel === first[1] || vowel === last[1]);
  }
  function reviewRank(lines, roster) {
    if (lines.length < 2 || lines.length > 3 || lines.some((line) => line.length > 90)) return [];
    const changes = boost(clean(lines[lines.length - 1]));
    if (!changes.length || changes.some((e) => e.absolute)) return [];
    const parts = lines.map(clean);
    // Only tolerate a short band of segmentation noise between actor
    // and outcome. Never swallow a move, another action or a negation.
    if (parts.length === 3 && !/^[=()|가-힣ᄀ-ᇿ0-9]{1,6}$/u.test(parts[1])) return [];
    if (parts.length === 3 && (/상대|아군|우리|공격|방어|명중|회피|스피드|크게|랭크|단계|실패|않|없|의/.test(parts[1]) ||
        moves.has(parts[1]) || roster.some((p) => parts[1].includes(p.label)))) return [];
    const m = parts[0].match(/^(상대(?:편|측|방)?의?)?([가-힣XYZ2]+?)(의)?$/);
    if (!m) return [];
    const side = m[1] ? 'foe' : 'own';
    const rows = roster.filter((row) => {
      if (!liveActor(row) || (m[1] && row.side !== side)) return false;
      if (m[2] === row.label) return true;
      if (m[3]) return mergedLabel(m[2], row.label);
      // OCR can omit the particle and the last consonant at a line
      // boundary. A matching prefix alone must never count as a name.
      const label = row.label.normalize('NFD'), read = m[2].normalize('NFD');
      return label.length === read.length + 1 && label.startsWith(read) &&
        /[ᆨ-ᇂ]$/.test(label) && m[2].length === row.label.length;
    });
    if (rows.length !== 1 || rows[0].side !== side) return [];
    return changes.map((e) => ({ ...e, side, species: rows[0].species, review: true }));
  }
  // Match only the actual actor. A name from the six-member preview is not
  // sufficient evidence for updating a current Choice lock.
  function selectable(who, move) {
    const p = who.active;
    if (!move || !p || p.fainted || p.hpPercent === 0 || p.currentHP === 0 || p.status === 'fnt')
      return false;
    if (who.side === 'own') {
      if (p.selected === false) return false;
      const ownMoves = Array.isArray(p.moves) ? p.moves.filter(Boolean) : [];
      if (ownMoves.length) return ownMoves.includes(move);
    }
    return species.get(who.species)?.moves?.includes(move);
  }
  function lockMessage(s, roster, ctx) {
    // A blocked selection is evidence of an existing lock. It is NOT
    // another use of the locked move, nor a use of the rejected move.
    const m = s.match(/^(구애머리띠|구애안경|구애스카프)의효과로(.{1,24})밖에쓸수없다$/u);
    if (!m) return [];
    const who = roster.find((row) => row.side === 'own' && row.active);
    const p = who?.active,
      item = items.get(m[1]),
      value = moves.get(m[2]);
    if (
      !p ||
      !item ||
      p.item !== item ||
      p.itemState ||
      p.itemConsumed ||
      p.itemLost ||
      ctx.field?.isMagicRoom ||
      (p.ability === 'Klutz' && p.abilityState !== 'suppressed') ||
      !selectable(who, value)
    )
      return [];
    return [{ kind: 'lock', side: 'own', species: who.species, item, value }];
  }
  function outcome(s) {
    // The second line can survive even when OCR cannot read a trainer's name.
    const m = s.match(/^(?:[\p{L}\p{N}_ー-]{1,18}[와과]의)?승부에서(이겼다|졌다|비겼다)$/u);
    if (m) return { 이겼다: 'win', 졌다: 'loss', 비겼다: 'draw' }[m[1]];
    // No guarantee of an awarded win/loss for interruptions or timeouts.
    if (
      /^(?:승부가무효가되었습니다|항복으로대전이중지되었습니다|(?:상대의|당신의)?제한시간이되었습니다|일정시간동안(?:상대가)?조작하지않았습니다)(?:대전을종료합니다)?$/.test(
        s,
      )
    )
      return 'unknown';
    return '';
  }
  const resultLabels = { win: '승리', loss: '패배', draw: '무승부', unknown: '종료 · 결과 미확인' };
  // Only a numbered heading or an explicit transition is evidence of a
  // turn. A bare duration ("2턴") also appears on the field/status screen.
  function turnMessage(message) {
    if (!message.includes('턴') || /\d\s+\d/.test(message)) return null;
    const s = message.replace(/[\s\u200b-\u200f\ufeff]/g, '');
    const end = s.match(/(?:종료|끝|[이가]?종료(?:되었|됐)(?:다|습니다)|[이가]?끝났(?:다|습니다))$/);
    const marker = end || s.match(/(?:시작|[이가]?시작(?:됩니다|(?:되었|됐)(?:다|습니다)))$/);
    const heading = marker ? s.slice(0, marker.index) : s;
    if (end && /^(?:이번)?턴$/.test(heading)) return { kind: 'turnEnd', value: null };
    if (!marker && /^\d+턴$/.test(heading)) return null;
    const m = heading.match(/^(?:제?(\d{1,3})(?:턴째?|번째턴)|턴[:#]?(\d{1,3}))$/);
    const value = m && Number(m[1] || m[2]);
    return value ? { kind: end ? 'turnEnd' : 'turn', value } : null;
  }
  const boundary = (e) => e.kind === 'turn' || e.kind === 'turnEnd';
  function changes(message, roster, ctx, announced) {
    const s = clean(message);
    const end = outcome(s);
    if (end) return [{ kind: 'end', value: end }];
    if (s.startsWith('구애')) return lockMessage(s, roster, ctx);
    const turn = turnMessage(message);
    if (turn) return [turn];
    if (/^(?:모든상태가원래대로(?:되)?돌아왔다|모든포켓몬의능력변화가사라졌다)$/.test(s))
      return [{ kind: 'clearBoosts', side: 'both', value: true }];
    for (const [kind, value, re, key] of globals) if (re.test(s)) return [{ kind, value, key: key || '' }];
    const team = s.match(/^(우리(?:편|팀|측)|아군|상대(?:편|팀|측|방)?)(.+)$/);
    if (team) {
      const side = team[1].startsWith('상대') ? 'foe' : 'own';
      const screen = sideEffect(team[2]);
      if (screen) return [{ kind: 'side', side, ...screen }];
      for (const [key, on, off] of sides) {
        const value = on.test(team[2]);
        if (value || off.test(team[2])) return [{ kind: 'side', side, key, value }];
      }
    }
    const who = actor(s, roster);
    if (!who) return [];
    const { side, species: name, rest } = who;
    const result = [];
    const emit = (kind, value, extra = {}) => result.push({ kind, value, side, species: name, ...extra });
    const possessed = rest.startsWith('의');
    const effect = rest.replace(/^(?:의|[은는이가])/, '');
    const boosts = liveActor(who) && /^(?:의|은|는)/.test(rest) ? boost(effect) : [];
    if ((/^(?:쓰러졌다|기절했다)$/.test(effect) && !possessed) || hpLoss.test(rest)) emit('faint', true);
    else if (possessed && announced && selectable(who, moves.get(effect))) emit('move', moves.get(effect));
    else if (effect === '도발에넘어가버렸다') emit('volatile', true, { key: 'taunted' });
    else if (effect === '도발의효과가풀렸다') emit('volatile', false, { key: 'taunted' });
    else if (
      /^(?:(?:이제)?도망칠수없다|(?:배수의진을쳐서|문어굳히기때문에)도망칠수없게되었다|(?:불꽃의|마그마의)?소용돌이(?:속)?에갇혔다|(?:모래지옥|집게덫)에붙잡혔다|.+에게(?:조이기를당했다|휘감겼다))$/.test(
        effect,
      )
    )
      emit('volatile', true, { key: 'trapped' });
    else if (
      /^(?:조이기|김밥말이|바다회오리|회오리불꽃|마그마스톰|모래지옥|집게덫|문어굳히기)(?:으)?로부터풀려났다$/.test(
        effect,
      )
    )
      emit('volatile', false, { key: 'trapped' });
    else if (effect === '시공을뒤틀었다') return [{ kind: 'field', key: 'isTrickRoom', value: true }];
    else if (
      /^능력변화가(?:원래대로(?:되)?돌아왔다|사라졌다)$/.test(effect) ||
      (possessed && effect === '상태가원래대로되돌아왔다')
    )
      emit('clearBoosts', true);
    else if (possessed && abilities.has(effect)) {
      const ability = abilities.get(effect);
      if (species.get(name)?.abilities?.includes(ability)) emit('ability', ability);
    } else if (possessed && items.has(effect)) emit('item', 'revealed', { item: items.get(effect) });
    else if (boosts.length) return boosts.map((e) => ({ ...e, side, species: name }));
    else {
      // For Knock Off the second name owns the lost item. Do not infer a
      // transfer to the attacker, or item use from an unnamed damage effect.
      const target = actor(effect, roster);
      if (target && target.rest.startsWith('의') && /탁쳐서떨(?:구었|궜)다$/.test(target.rest)) {
        const m = target.rest.match(/^의(.+?)[을를]탁쳐서떨(?:구었|궜)다$/);
        if (m && items.has(m[1]))
          return [
            {
              kind: 'item',
              value: 'removed',
              item: items.get(m[1]),
              side: target.side,
              species: target.species,
            },
          ];
        return [];
      }
      if (liveActor(target) && target.rest.startsWith('의') && target.side === side)
        return boost(target.rest.slice(1)).map((e) => ({ ...e, side, species: target.species }));
      const stolen = target?.rest.match(/^(?:으)?로부터(.+?)[을를]빼앗았다$/);
      if (stolen && items.has(stolen[1]) && who.side !== target.side) {
        const item = items.get(stolen[1]);
        return [
          { kind: 'item', value: 'removed', item, side: target.side, species: target.species },
          { kind: 'item', value: 'acquired', item, side, species: name },
        ];
      }
      if (/^도구(?:를잃었다|가떨어졌다|가없어졌다)$/.test(effect)) {
        const p = who.active;
        return p?.item && !p.itemState && catalog.items.some((t) => t.name === p.item)
          ? [{ kind: 'item', value: 'removed', item: p.item, side, species: name }]
          : [];
      }
      const reduced = effect.match(/^입는데미지를(.+?)[이가]약하게했다$/);
      if (reduced && items.get(reduced[1])?.endsWith(' Berry'))
        return [{ kind: 'item', item: items.get(reduced[1]), value: 'used', side, species: name }];
      const itemName = itemNames.find((n) => effect.startsWith(n));
      if (itemName) {
        const item = items.get(itemName),
          suffix = effect.slice(itemName.length);
        const used = () => emit('item', 'used', { item });
        const revealed = () => emit('item', 'revealed', { item });
        const cure = suffix.match(/^(?:으)?로(.+)$/);
        const isBerry = item.endsWith(' Berry');
        if (item === 'Air Balloon' && /^이터졌다$/.test(suffix)) used();
        else if (item === 'Air Balloon' && suffix === '때문에떠있다') revealed();
        else if (item === 'Focus Sash' && suffix === '로버텼다') used();
        else if (item === 'Focus Band' && suffix === '로버텼다') revealed();
        else if (item === 'Quick Claw' && suffix === '으로행동이빨라졌다') revealed();
        else if (item === 'White Herb' && suffix === '로상태를원래대로되돌렸다') used();
        else if (/^[을를](?:내던졌다|사용했다|소모했다)$/.test(suffix)) used();
        else if (/^[을를]먹었다$/.test(suffix) && isBerry) used();
        else if (/^[을를](?:떨어뜨렸다|잃었다|빼앗겼다)$/.test(suffix)) emit('item', 'removed', { item });
        else if (/^[을를](?:손에넣었다|주워왔다|수확했다)$/.test(suffix)) emit('item', 'acquired', { item });
        else if (possessed && /^[을를]빼앗았다$/.test(suffix)) emit('item', 'removed', { item });
        else if (
          isBerry &&
          cure &&
          /^(?:(?:HP|체력)[이가을를](?:조금)?회복(?:됐다|되었다|했다)|혼란이풀렸다|.+의PP를회복했다)$/.test(
            cure[1],
          )
        )
          used();
        else if (isBerry && cure && status.some(([v, re]) => !v && re.test(cure[1]))) {
          used();
          emit('status', '');
        } else if (item === 'Toxic Orb' && suffix === '때문에맹독에중독됐다') {
          revealed();
          emit('status', 'tox');
        } else if (item === 'Flame Orb' && suffix === '때문에화상을입었다') {
          revealed();
          emit('status', 'brn');
        }
      } else if (possessed && (/^(?:특성)/.test(effect) || /발동했다$/.test(effect))) {
        const ability = abilities.get(effect.replace(/^특성[:]?/, '').replace(/(?:이|가)?발동했다$/, ''));
        if (ability && species.get(name)?.abilities?.includes(ability)) emit('ability', ability);
      } else if (/때문에얼음이녹았다$/.test(effect)) {
        emit('status', '');
      } else {
        for (const [v, re] of status)
          if (re.test(effect)) {
            emit('status', v);
            break;
          }
      }
    }
    return result;
  }
  function parse(input, ctx = {}) {
    input = source(input);
    if (!input || !ctx) return [];
    const roster = participants(ctx);
    const seen = new Map(),
      result = [];
    const normalized = input.slice(0, 4096).normalize('NFKC');
    const history = /로그|기록|리플레이|다시보기|(?:이전|지난|직전)턴/.test(clean(normalized));
    const lines = normalized.split(/([.!?。;；]+)/u);
    for (let j = 0; j < lines.length; j += 2) {
      const phrase = lines[j];
      if (lines[j + 1]?.includes('?')) continue;
      const pending = [];
      let matched = 0;
      const parts = phrase
        .split(/[\r\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      for (let i = 0; i < parts.length; i++) {
        // If a wrapped prefix failed validation, never retry its following
        // line as an unmarked own-side message.
        if (
          i > 0 &&
          /^(?:상대(?:편|측|방)?의?|우리(?:편|팀)?의?|아군의?|내포켓몬)$/.test(clean(parts[i - 1]))
        )
          continue;
        // Join wrapped clauses first. Shortest-first would consume a two-line
        // berry or ability message as a bare item notification.
        for (let n = Math.min(parts.length - i, 6); n >= 1; n--) {
          const text = parts.slice(i, i + n).join(' ');
          if (text.length > 220) continue;
          // Never promote a truncated prefix such as a wrapped stat label,
          // an item tooltip, or a forbidden move to a move announcement.
          const announced = i + n === parts.length && (lines[j + 1] || '').includes('!');
          const events = changes(text, roster, ctx, announced);
          if (
            events[0]?.kind === 'end' &&
            (n > 2 || (i > 0 && /^(?:상대|우리편|상대편|당신|내가)[은는이가]?$/.test(clean(parts[i - 1]))))
          )
            continue;
          if (!events.length) continue;
          for (const e of events) pending.push({ e, text });
          matched += n;
          i += n - 1;
          break;
        }
      }
      if (!history && !pending.length) {
        for (const e of reviewRank(parts, roster)) pending.push({ e, text: parts.join(' ') });
      }
      // A wrapped prefix or suffix may turn a heading into a countdown,
      // history label or instruction. Do not retry just the matching lines.
      const allowTurn =
        !history &&
        matched === parts.length &&
        input.length <= 4096 &&
        !lines[j + 1]?.includes('..') &&
        !(/\d$/.test(phrase) && lines[j + 1] === '.' && /^\d/.test(lines[j + 2] || '')) &&
        !(/^\d/.test(phrase) && lines[j - 1] === '.' && /\d$/.test(lines[j - 2] || ''));
      for (const { e, text } of pending) {
        if (boundary(e) && !allowTurn) continue;
        const event = { side: '', species: '', key: '', ...e };
        const key = JSON.stringify({ ...event, review: undefined });
        const row = { ...event, text: e.kind === 'end' ? resultLabels[e.value] : text };
        if (!seen.has(key)) {
          seen.set(key, result.length);
          result.push(row);
        } else if (result[seen.get(key)].review && !event.review) result[seen.get(key)] = row;
      }
    }
    // Multiple headings from one frame usually come from a scrolled log.
    // A numbered end and the following start are independent observations.
    const starts = result.filter((e) => e.kind === 'turn');
    const ends = result.filter((e) => e.kind === 'turnEnd' && e.value !== null);
    const conflict =
      starts.length > 1 ||
      ends.length > 1 ||
      (starts.length &&
        ends.length &&
        starts[0].value !== ends[0].value + Number(result.indexOf(ends[0]) < result.indexOf(starts[0])));
    for (let i = result.length - 1; i >= 0; i--) {
      const e = result[i];
      if ((conflict && boundary(e)) || (e.kind === 'turnEnd' && e.value === null && ends.length))
        result.splice(i, 1);
    }
    const outcomes = new Set(result.filter((e) => e.kind === 'end').map((e) => e.value));
    if (outcomes.size > 1) {
      // Prefer an explicit verdict over a preceding timeout. If two verdicts
      // disagree, skip both rather than changing the recorded result.
      outcomes.delete('unknown');
      return result.filter((e) => e.kind !== 'end' || (outcomes.size === 1 && e.value !== 'unknown'));
    }
    return result;
  }
  env.EventText = { parse, failed, screenResult, rankPrefix, rankResult };
})(window);
