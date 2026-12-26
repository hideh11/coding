'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const T = require('../app/src/main/assets/timeline');
const id = 'AbC-dEf_129';
const cue = (start, end, text) => ({ start, end, text });
const mark = (offset, time) => ({ offset, time });

test('shared Android text, short URLs and timestamps', () => {
  assert.deepEqual(T.parseLink('공유 영상\n https://youtu.be/' + id + '?si=X&t=1h02m3s'), {id, start:3723});
  assert.deepEqual(T.parseLink('클립 (www.youtu.be/' + id + '#t=33.5s).'), {id, start:33.5});
  assert.deepEqual(T.parseLink('“https://www.youtube.com/watch?list=test&v=' + id + '&start=187”'), {id, start:187});
  assert.deepEqual(T.parseLink('youtu.be/' + id + '?t=03%3A45'), {id, start:225});
  assert.deepEqual(T.parseLink('youtu.be/' + id + '?t=no&start=4m'), {id, start:240});
  assert.deepEqual(T.parseLink('youtu.be/' + id + '?t=0&start=5'), {id, start:0});
});

test('mobile, music, Shorts, streams, embeds and private-mode embeds', () => {
  for (const u of [
    'https://music.youtube.com/watch?v=', 'https://m.youtube.com/watch?v=',
    'https://youtube.com/shorts/', 'http://www.youtube.com/live/',
    'youtube.com/embed/', 'https://www.youtube-nocookie.com/embed/',
    'https://youtube.com/v/', 'https://YOUTU.BE/'
  ]) assert.deepEqual(T.parseLink(u + id), {id, start:0}, u);
});

test('rejects non-video links, lookalikes and invalid IDs', () => {
  for (const bad of [
    null, 0, '', id, 'https://youtu.be/short', 'https://youtu.be/' + id + 'X',
    'https://youtube.com/playlist?list=' + id, 'https://youtube.com/watch?v=' + id + '%2F',
    'https://youtube.com.example.org/watch?v=' + id, 'https://example.com/youtu.be/' + id,
    'https://username:password@youtube.com/watch?v=' + id, 'https://music.youtu.be/' + id,
    'https://notyoutu.be/' + id, 'javascript:https://youtu.be/' + id,
    'https://host/?next=https://youtu.be/' + id, 'https://youtube.com@bad.example/watch?v=' + id,
    'https://www.youtube.com/shorts/' + id + '/other', 'https://youtu.be/abc-%3Cscript%3E'
  ]) assert.equal(T.parseLink(bad), null, String(bad));
});

test('SRT handles CRLF, BOM, multiline cues, tags, entities, gaps and literal math', () => {
  const raw = '\ufeff1\r\n00:00:02,234 --> 00:00:03,500\r\n<i>안녕</i> &amp; hello\r\n2 < 5\r\n\r\n' +
    '2\r\n00:00:09,000 --> 00:00:11,250\r\n&#x1f4a1; 여기는 &#39;한국&#39;입니다.\r\n';
  assert.deepEqual(T.parseText(raw), [
    cue(2.234, 3.5, '안녕 & hello\n2 < 5'), cue(9, 11.25, "💡 여기는 '한국'입니다.")
  ]);
});

test('VTT keeps new words and drops rolling captions plus short transition duplicates', () => {
  const source = [
    'WEBVTT', 'Kind: captions', 'Language: ko', '',
    '00:00:00.000 --> 00:00:02.990 align:start position:0%', '',
    '첫<00:00:00.480><c> 번째</c>', '',
    '00:00:02.990 --> 00:00:03.000 align:start position:0%',
    '첫 번째', '',
    '00:00:03.000 --> 00:00:06.000 align:start position:0%',
    '첫 번째', '<00:00:03.200><c>둘째</c><00:00:04.300><c> 줄</c>', '',
    '00:00:06.000 --> 00:00:09.000 align:start position:0%',
    '둘째 줄', '마지막'
  ].join('\n');
  assert.deepEqual(T.parseText(source), [
    {...cue(0, 3.2, '첫 번째'), marks: [mark(2, .48)]},
    {...cue(3.2, 6, '둘째 줄'), marks: [mark(0, 3.2), mark(3, 4.3)]},
    cue(6, 9, '마지막')
  ]);
});

test('standard VTT preserves intentional repeated speech, cue IDs and gaps', () => {
  const source = 'WEBVTT\n\nNOTE first\nignore\n\nid1\n00:01.100 --> 00:02.310\n예\n\nid2\n' +
    '00:02.310 --> 00:03.000\n예\n\n00:05.000 --> 00:06.000\n예\n아니요';
  assert.deepEqual(T.parseText(source), [cue(1.1, 2.31, '예'), cue(2.31, 3, '예'), cue(5, 6, '예\n아니요')]);
});

test('single-line rolling VTT starts new words at the inline cue time', () => {
  const source = 'WEBVTT\n\n0:00.000 --> 0:02.000\nHello <c>friend</c>\n\n' +
    '0:02.000 --> 0:04.000\nHello friend<0:02.060><c> is here</c>';
  assert.deepEqual(T.parseText(source), [cue(0, 2, 'Hello friend'),
    {...cue(2.06, 4, 'is here'), marks: [mark(0, 2.06)]}]);
});

test('VTT marks use the decoded multiline UTF-16 text, skipping spaces before each marked word', () => {
  const source = 'WEBVTT\n\n00:05.000 --> 00:12.000\n' +
    '<i>&#x1f4a1; &amp; A</i><00:06.080><c>   첫째</c>\n' +
    '<00:08.111><b>둘째</b><00:10.200>&nbsp;셋째';
  const text = '💡 & A   첫째\n둘째 셋째';
  const rows = T.parseText(source);
  assert.deepEqual(rows, [{...cue(5, 12, text), marks: [
    mark(text.indexOf('첫'), 6.08), mark(text.indexOf('둘'), 8.111), mark(text.indexOf('셋'), 10.2)
  ]}]);
  assert.deepEqual(T.normalize(rows), rows);
  assert.equal(T.wordTime(rows[0], text.indexOf('A')), 5);
  assert.equal(T.wordTime(rows[0], text.indexOf('첫')), 6.08);
  assert.equal(T.wordTime(rows[0], text.indexOf('둘') + 1), 8.111);
  assert.equal(T.wordTime(rows[0], text.length), 10.2);
});

test('invalid timestamps, reverse order and markers beyond the trimmed interval are ignored', () => {
  const rows = T.parseText('WEBVTT\n\n00:02.000 --> 00:06.000\n' +
    '<00:01.000>가<00:03.000>나<00:02.900>다<00:61.300>라<00:06.000>마<00:05.800>');
  assert.deepEqual(rows, [{...cue(2,6,'가나다라마'), marks:[mark(1,3)]}]);
  assert.equal(T.wordTime(rows[0], 4), 3);
  assert.deepEqual(T.normalize(rows.concat(cue(2.8,7,'다음'))), [cue(2,2.8,'가나다라마'),cue(2.8,7,'다음')]);
});

test('merged and repeated cues preserve valid marks after trimming and CRLF conversion', () => {
  const original = {...cue(3,10,'  A\r\n B  '), marks:[mark(-1,3),mark(2,4),mark(5,5),mark(99,6)]};
  const rows = T.normalize([original, original, {...cue(3,11,'C'),marks:[mark(0,8)]}]);
  assert.deepEqual(rows, [{...cue(3,11,'A\n B\nC'), marks:[mark(0,4),mark(3,5),mark(5,8)]}]);
  assert.deepEqual(T.normalize(rows), rows);
});

test('word seek falls back to the start of a word or proportional unspaced text when no marks exist', () => {
  const row = cue(1, 10, '하나 둘 세 글자');
  assert.equal(T.wordTime(row, 4), 4);
  assert.equal(T.wordTime({...row, marks:[mark(-1, 2),mark(999, 3)]}, 4), 4);
  assert.equal(T.wordTime(cue(0, 8, '가나다라'), 2), 4);
  assert.equal(T.wordTime(cue(0, 100, '가나'), 2), 97);
});

test('copied transcript handles separate lines, inline text and fractional clocks', () => {
  assert.deepEqual(T.parseText('자막\n0:00\n첫 대사\n이어지는 문장\n\n0:03 다음 대사\n' +
    '[00:00:05.150] [음악]\n1:02:03마지막'), [
      cue(0, 3, '첫 대사\n이어지는 문장'), cue(3, 5.15, '다음 대사'),
      cue(5.15, 3723, '[음악]'), cue(3723, 3728, '마지막')
    ]);
  assert.deepEqual(T.parseText('[00:05.1 --> 00:07,22] hi\n[00:10 ~ 00:12] there'),
    [cue(5.1, 7.22, 'hi'), cue(10, 12, 'there')]);
  assert.deepEqual(T.parseText('65:20 내용'), [cue(3920, 3925, '내용')]);
});

test('time ranges on the same line and punctuation after a copied clock', () => {
  assert.deepEqual(T.parseText('00:01 --> 00:04 hi\n00:05 --> 00:08 there'),
    [cue(1,4,'hi'), cue(5,8,'there')]);
  assert.deepEqual(T.parseText('0:00: 대사\n0:01 - 대사2'),
    [cue(0,1,'대사'), cue(1,6,'대사2')]);
  assert.deepEqual(T.parseText(T.toText([cue(0,5,'- 대사')])), [cue(0,5,'- 대사')]);
});

test('rejects text without usable timestamps, invalid intervals, missing speech', () => {
  for (const raw of [
    null, 5, '', '제목만 있는 텍스트', 'WEBVTT\n\n', '0:00\n0:01\n',
    '0:00 --> 잘못된 구간', '[0:05 - 0:03] 역순',
    '0:60 hello', '0:68:03 hi', '00:03.500 --> 00:02.100\n역순',
    '00:00:10.000 --> 00:00:10.000\n빈 구간'
  ]) assert.deepEqual(T.parseText(raw), []);
});

test('normalization sorts and deduplicates, clips overlaps, leaves original untouched', () => {
  const source = [
    {start: 8, text: 'end'}, cue('0:03', 12, 'a'), cue(0, 1, 'first'),
    cue(3.0001, 7, 'a'), cue(3, 6, 'b'), cue('4.2', '00:07.000', ' c '),
    cue(-1, 2, 'bad'), cue(null, 1, 'bad'), cue(NaN, 6, 'bad'), cue(60, 70, '  '),
    null, {start: 600, text: 15}
  ];
  const sorted = [cue(0, 1, 'first'), cue(3, 4.2, 'a\nb'), cue(4.2, 7, 'c'), cue(8,13,'end')];
  assert.deepEqual(T.normalize(source), sorted);
  assert.deepEqual(T.normalize(sorted), sorted);
  assert.equal(source[0].start, 8);
  assert.equal(source[1].end, 12);
});

test('playback lookup excludes gaps and each exact end, includes each exact start', () => {
  const rows = [cue(1, 3, 'A'), cue(3, 5.4, 'B'), cue(6, 8, 'C')];
  for (const [t, expected] of [
    [-5,-1], [0,-1], [0.999,-1], [1,0], [2.999,0], [3,1], [5.4,-1], [5.999,-1],
    [6,2], [8,-1], [10,-1], [NaN,-1], [Infinity,-1]
  ]) assert.equal(T.find(rows, t), expected, String(t));
  assert.equal(T.find([], 0), -1);
});

test('lookup works on long talks without scanning all rows', () => {
  let reads = 0;
  const rows = new Proxy(Array.from({length: 20000}, (_, i) => cue(i * 2, i * 2 + 1, 'x')), {
    get(a, name) { reads++; return a[name]; }
  });
  assert.equal(T.find(rows, 36410.03), 18205);
  assert.ok(reads < 25);
});

test('formatted clocks and export round-trips retain fractional positions and literal text', () => {
  assert.deepEqual([0, 7, 63.999, 3599.9, 3600, 7203].map(T.stamp),
    ['0:00','0:07','1:03','59:59','1:00:00','2:00:03']);
  const original = [cue(0, 3.501, '시작'), cue(3.501, 3664.07, '<b> & 2 > 1'), cue(3664.07, 3669.07, '끝')];
  assert.match(T.toSrt(original), /00:00:03,501 --> 01:01:04,070/);
  assert.deepEqual(T.parseText(T.toSrt(original)), original);
  assert.deepEqual(T.parseText(T.toText(original)), original);
  assert.equal(T.toSrt([]), '');
  assert.equal(T.toText([]), '');
});

test('script works in a WebView-style context without CommonJS', () => {
  const ctx = { URL };
  vm.runInNewContext(fs.readFileSync(require.resolve('../app/src/main/assets/timeline'), 'utf8'), ctx);
  assert.equal(ctx.Timeline.parseLink('https://youtu.be/' + id).id, id);
  assert.equal(ctx.Timeline.parseText('0:00 예')[0].text, '예');
});
