/* All times are in seconds. Cues are half-open intervals [start, end). */
(function (root) {
  'use strict';

  const CLOCK = '(?:\\d{1,4}:)?\\d{1,6}:\\d{2}(?:[.,]\\d{1,3})?';
  const TIME = new RegExp('^(' + CLOCK + ')$');
  const RANGE = new RegExp('^(' + CLOCK + ')\\s*-->\\s*(' + CLOCK + ')(?:\\s+(.*))?$');
  const INLINE = new RegExp('<(' + CLOCK + ')>', 'g');
  const BOUNDARY = '(?!\\d|[:,.]\\d)';
  const COPIED = new RegExp('^\\[?(' + CLOCK + ')' + BOUNDARY +
    '(?:\\s*(?:-->|[-–~])\\s*(' + CLOCK + ')' + BOUNDARY + ')?' +
    '\\]?(?::(?=\\s))?\\s*(.*)$');
  const MAX_SECONDS = 36000000;
  const round = n => Math.round(n * 1000) / 1000;
  const pad = n => (n < 10 ? '0' : '') + n;

  function seconds(value) {
    let n;
    if (typeof value === 'number') n = value;
    else if (typeof value === 'string') {
      const t = value.trim().replace(',', '.');
      if (/^\d+(?:\.\d+)?$/.test(t)) n = +t;
      else if (TIME.test(t)) {
        const p = t.split(':').map(Number);
        if (p[p.length - 1] >= 60 || (p.length === 3 && p[1] >= 60)) return NaN;
        n = p.reduce((v, k) => v * 60 + k, 0);
      }
    }
    return n >= 0 && n < MAX_SECONDS ? round(n) : NaN;
  }

  function offset(value) {
    if (!value) return NaN;
    const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?$/i.exec(value);
    if (!m) return seconds(value);
    return seconds(Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0));
  }

  function parseLink(raw) {
    if (typeof raw !== 'string') return null;
    // Match complete URL tokens, then extract only an allowlisted host's video ID.
    // Never forward the original URL, its credentials, or its tracking parameters.
    const tokens = /(^|[\s("'\[<‘“〈《])((?:https?:\/\/)?(?:(?:www\.|m\.|music\.)?youtube\.com|(?:www\.)?youtu\.be|(?:www\.)?youtube-nocookie\.com)\/[^\s<>"'‘’“”〈〉《》]+)/gi;
    let match;
    while ((match = tokens.exec(raw))) {
      let token = match[2].replace(/[)\]}>.,;:!。！？、]+$/, '');
      if (!/^https?:\/\//i.test(token)) token = 'https://' + token;
      let url;
      try { url = new URL(token); } catch (_) { continue; }
      const host = url.hostname.toLowerCase().replace(/^www\./, '');
      const path = url.pathname.replace(/\/$/, '');
      let id;
      if (host === 'youtu.be') id = path.slice(1);
      else if (host === 'youtube-nocookie.com' && path.startsWith('/embed/')) id = path.slice(7);
      else if (['youtube.com', 'm.youtube.com', 'music.youtube.com'].indexOf(host) >= 0) {
        if (path === '/watch') id = url.searchParams.get('v');
        else if (/^\/(shorts|embed|live|v)\//.test(path)) id = path.split('/').slice(2).join('/');
      }
      if (!id || !/^[\w-]{11}$/.test(id)) continue;
      const times = [url.searchParams.get('t'), url.searchParams.get('start'),
        url.hash.slice(1).replace(/^(?:t|start)=/, '')].map(offset);
      return { id, start: times.find(Number.isFinite) || 0 };
    }
    return null;
  }

  // Offsets use UTF-16 code units, the same units as DOM Range. Normalize
  // spaces and CRLF without repeatedly decoding the prefix of a long cue.
  function cleanMarks(source, marks, start, end) {
    const out = [];
    if (!Array.isArray(marks) || !marks.length) return out;
    const leading = source.length - source.trimStart().length;
    let cursor = leading, cr = 0;
    for (const m of marks) {
      if (!m || !Number.isInteger(m.offset) || m.offset < 0 || m.offset >= source.length ||
          !Number.isFinite(m.time) || m.time < start || m.time >= end) continue;
      let pos = Math.max(leading, m.offset);
      while (pos < source.length && /\s/.test(source[pos])) pos++;
      if (pos >= source.length || pos < cursor) continue;
      while (cursor < pos) {
        if (source[cursor] === '\r' && source[cursor + 1] === '\n') cr++;
        cursor++;
      }
      const index = pos - leading - cr, last = out[out.length - 1];
      if (!last || (last.offset < index && last.time < m.time)) out.push({ offset: index, time: m.time });
    }
    return out;
  }

  function combine(start, end, parts) {
    let text = '';
    const marks = [];
    for (const part of parts) {
      if (text) text += '\n';
      for (const m of part.marks) {
        if (m.time >= start && m.time < end && (!marks.length || m.time > marks[marks.length - 1].time))
          marks.push({ offset: text.length + m.offset, time: m.time });
      }
      text += part.text;
    }
    const row = { start, end, text };
    if (marks.length) row.marks = marks;
    return row;
  }

  function normalize(rows) {
    if (!Array.isArray(rows)) return [];
    const byTime = new Map();
    for (const row of rows) {
      if (!row || typeof row.text !== 'string') continue;
      const start = seconds(row.start), end = seconds(row.end);
      const text = row.text.replace(/\r\n?/g, '\n').trim();
      if (!Number.isFinite(start) || !text) continue;
      if (!byTime.has(start)) byTime.set(start, { start, end: 0, lines: new Map() });
      const item = byTime.get(start);
      const marks = cleanMarks(row.text, row.marks, start, end > start ? end : Infinity);
      if (!item.lines.has(text) || item.lines.get(text).marks.length < marks.length)
        item.lines.set(text, { text, marks });
      if (end > start) item.end = Math.max(end, item.end);
    }
    const items = Array.from(byTime.values()).sort((a, b) => a.start - b.start);
    return items.map((item, i) => {
      const next = items[i + 1];
      const end = next ? Math.min(item.end || next.start, next.start) : item.end || round(item.start + 5);
      return combine(item.start, end, item.lines.values());
    });
  }

  function unescapeText(s) {
    const entities = { amp: '&', gt: '>', lt: '<', quot: '"', apos: "'", nbsp: ' ', lrm: '\u200e', rlm: '\u200f' };
    return s.replace(/&(amp|gt|lt|quot|apos|nbsp|lrm|rlm|#\d{1,7}|#x[0-9a-f]{1,6});/gi, (full, key) => {
      if (key[0] !== '#') return entities[key.toLowerCase()];
      const code = key[1].toLowerCase() === 'x' ? parseInt(key.slice(2), 16) : +key.slice(1);
      return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
        ? String.fromCodePoint(code) : full;
    });
  }

  function captionLine(line, start, end, preceding) {
    let s = line.replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/?(?:b|u|i|c|v|ruby|rt|font|lang)(?:[.\s][^>]*)?>/gi, '');
    // Some rolling cues put the old words and new timestamp on one line.
    const firstMark = s.search(INLINE);
    if (firstMark > 0 && preceding && unescapeText(s.slice(0, firstMark)).trim() === preceding) {
      s = s.slice(firstMark);
    }
    const parts = s.split(INLINE), candidates = [];
    let raw = unescapeText(parts[0]);
    for (let i = 1; i < parts.length; i += 2) {
      const phrase = unescapeText(parts[i + 1]), first = phrase.search(/\S/);
      if (first >= 0) candidates.push({ offset: raw.length + first, time: seconds(parts[i]) });
      raw += phrase;
    }
    const marks = cleanMarks(raw, candidates, start, end);
    if (marks.length && marks[0].offset === 0) start = marks[0].time;
    return { start, text: raw.trim(), marks };
  }

  function timed(lines, vtt) {
    const rows = [];
    let previous = [], previousEnd = -1;
    for (let i = 0; i < lines.length; i++) {
      const m = RANGE.exec(lines[i]);
      if (!m) continue;
      const start = seconds(m[1]), end = seconds(m[2]);
      if (!(end > start)) continue;
      const block = [];
      const rolling = vtt && Math.abs(start - previousEnd) < 0.15 && previous.length > 0;
      if (m[3] && !/^(?:align|vertical|line|position|size|region|X1):/i.test(m[3])) {
        const inline = captionLine(m[3], start, end);
        if (inline.text) block.push(inline);
      }
      // YouTube WebVTT sometimes leaves one empty line above the first words.
      if (vtt && !block.length && !lines[i + 1]) i++;
      while (i + 1 < lines.length && lines[i + 1] && !RANGE.test(lines[i + 1])) {
        if (/^\d+$/.test(lines[i + 1]) && RANGE.test(lines[i + 2]) && block.length) break;
        const part = captionLine(lines[++i], start, end,
          rolling && !block.length ? previous[previous.length - 1].text : null);
        if (part.text) block.push(part);
      }
      if (!block.length) continue;
      let skip = 0;
      const last = rows[rows.length - 1];
      if (rolling && last) {
        // A rolling caption carries the preceding lines into its next cue. Short
        // duplicate-only cues bridge the transition. Keep normal repeated speech.
        for (let n = Math.min(8, previous.length, block.length); n > 0; n--) {
          if (n === block.length && end - start > 0.15) continue;
          if (previous.slice(-n).every((p, j) => p.text === block[j].text)) {
            skip = n;
            break;
          }
        }
        if (skip) last.end = skip === block.length ? end : block[skip].start;
      }
      previous = block;
      previousEnd = end;
      if (skip < block.length) {
        rows.push(combine(block[skip].start, end, block.slice(skip)));
      }
    }
    return normalize(rows);
  }

  function parseText(raw) {
    if (typeof raw !== 'string') return [];
    const lines = raw.split(/\r\n?|\n/).map(s => s.trim().replace(/^[\u200b\u200e\u200f\u2066-\u2069]+/, '').trim());
    if (lines.some(s => RANGE.test(s))) {
      return timed(lines, lines.some(s => /^WEBVTT\b|<\d+:\d{2}[.:]|<c[.>]|align:start/i.test(s)));
    }
    const rows = [];
    let active;
    for (const line of lines) {
      if (!line) continue;
      const m = COPIED.exec(line);
      if (m) {
        active = { start: seconds(m[1]), end: seconds(m[2]), lines: [] };
        if ((m[2] && !(active.end > active.start)) || m[3].startsWith('-->')) {
          active = null;
          continue;
        }
        if (m[3]) active.lines.push(line[0] === '[' ? m[3] : m[3].replace(/^[-–|]\s+/, ''));
        rows.push(active);
      } else if (active) active.lines.push(line);
    }
    return normalize(rows.map(r => ({ start: r.start, end: r.end, text: r.lines.join('\n') })));
  }

  function find(rows, t) {
    if (!Array.isArray(rows) || !Number.isFinite(t) || t < 0) return -1;
    let lo = 0, hi = rows.length;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (rows[mid].start <= t) lo = mid + 1;
      else hi = mid;
    }
    return lo && t < rows[lo - 1].end ? lo - 1 : -1;
  }

  function wordTime(row, n) {
    n = Math.min(row.text.length, Math.max(0, Math.floor(n) || 0));
    if (Array.isArray(row.marks) && row.marks.length) {
      let at = row.start, last = -1;
      for (const m of row.marks) {
        if (!m || !Number.isInteger(m.offset) || m.offset <= last || m.offset >= row.text.length ||
            !Number.isFinite(m.time) || m.time < at || m.time >= row.end) continue;
        if (m.offset > n) return at;
        at = m.time;
        last = m.offset;
      }
      if (last >= 0) return at;
    }
    if (/\s/.test(row.text)) {
      while (n > 0 && !/\s/.test(row.text[n - 1])) n--;
    }
    return row.start + Math.min(.97, n / Math.max(1, row.text.length)) * (row.end - row.start);
  }

  function stamp(t) {
    const s = Number.isFinite(t) && t >= 0 ? Math.floor(t) : 0;
    const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
    return (h ? h + ':' + pad(m) : m) + ':' + pad(s % 60);
  }

  function fraction(t) { return ('00' + (Math.round(t * 1000) % 1000)).slice(-3); }

  function toText(rows) {
    return normalize(rows).map(r => '[' + stamp(r.start) +
      (Number.isInteger(r.start) ? '' : '.' + fraction(r.start)) + '] ' + r.text).join('\n');
  }

  function toSrt(rows) {
    const time = t => pad(Math.floor(t / 3600)) + ':' + pad(Math.floor(t / 60) % 60) +
      ':' + pad(Math.floor(t) % 60) + ',' + fraction(t);
    return normalize(rows).map((r, i) => (i + 1) + '\n' + time(r.start) + ' --> ' + time(r.end) +
      '\n' + r.text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/\n{2,}/g, '\n') + '\n').join('\n');
  }

  const api = { parseLink, parseText, normalize, find, wordTime, stamp, toText, toSrt };
  root.Timeline = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis === 'object' ? globalThis : window);
