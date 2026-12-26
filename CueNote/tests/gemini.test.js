'use strict';
// All responses are local fixtures. Never sends a video or an API key.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const vm = require('node:vm');
const fs = require('node:fs');
const Gemini = require('../app/src/main/assets/gemini.js');

const id = 'abc123XYZ_9';
const row = (start, end, text = '대사입니다.') => ({ start, end, text });
const answer = (rows, complete = true) => ({
  candidates: [{
    finishReason: 'STOP',
    content: { parts: [{ text: JSON.stringify({ rows, complete }) }] }
  }]
});
const clipped = { candidates: [{ finishReason: 'MAX_TOKENS' }] };
const opts = { id, duration: 60 };
const video = body => body.contents[0].parts[0];
const range = body => {
  const m = video(body).videoMetadata;
  return [m.startOffset, m.endOffset];
};
const run = (send, options) => Gemini.transcribe({ ...opts, send, ...options });

test('browser export and canonical request with audio, clipping, structured output', async () => {
  const page = {};
  vm.runInNewContext(fs.readFileSync(require.resolve('../app/src/main/assets/gemini.js'), 'utf8'), page);
  assert.equal(page.Gemini.DEFAULT_MODEL, Gemini.DEFAULT_MODEL);
  const signal = { aborted: false };
  const rows = await run((model, body, sig) => {
    assert.equal(sig, signal);
    assert.equal(model, 'gemini-3.5-flash-lite');
    assert.equal(video(body).fileData.fileUri, 'https://www.youtube.com/watch?v=' + id);
    assert.deepEqual(video(body).videoMetadata.contentLayers, ['AUDIO']);
    assert.deepEqual(range(body), ['0s', '60s']);
    assert.equal(body.generationConfig.responseMimeType, 'application/json');
    assert.deepEqual(body.generationConfig.responseJsonSchema.required, ['rows', 'complete']);
    return answer([row(1.25, 3.5)]);
  }, { signal });
  assert.deepEqual(rows, [row(1.25, 3.5)]);
});

test('public ID, model and duration rejected before transport', async () => {
  let calls = 0;
  for (const arg of [{ id: 'https://example.org' }, { id: 'short' }, { model: 'gemini-../other' },
                     { duration: -1 }, { duration: Infinity }, { duration: 28801 }]) {
    await assert.rejects(run(() => calls++, arg));
  }
  assert.equal(calls, 0);
});

test('unknown length is a single whole-video request and respects custom model', async () => {
  const out = await run((model, body) => {
    assert.equal(model, 'gemini-3.1-flash-lite');
    assert.deepEqual(range(body), [undefined, undefined]);
    return answer([row(3661, 3665)]);
  }, { duration: 0, model: 'gemini-3.1-flash-lite' });
  assert.deepEqual(out, [row(3661, 3665)]);
  let calls = 0;
  await assert.rejects(run(() => { calls++; return clipped; }, { duration: 0 }), /길이/);
  assert.equal(calls, 1);
});

test('continuous partition, local/absolute clocks, cumulative progress, silent middle', async () => {
  const requests = [], progress = [];
  const out = await run(async (_, body) => {
    requests.push(range(body));
    switch (requests.length) {
      case 1: return answer([row(0.5, 3)]);
      case 2: return answer([row(10.5, 12)]);
      case 3: return answer([]);
      default: return answer([row(1198.5, 1200.3)]);
    }
  }, { duration: 1199.75, onProgress: (msg, rows) => progress.push(rows) });
  assert.deepEqual(requests, [['0s','299s'], ['299s','599s'], ['599s','899s'], ['899s','1199.75s']]);
  assert.deepEqual(out, [row(0.5, 3), row(309.5, 311), row(1198.5, 1199.75)]);
  assert.deepEqual(progress[1], [row(0.5, 3)]);
  assert.deepEqual(progress.at(-1), out);
});

test('timestamps, sorting, coincident speech, overlaps and thought parts', async () => {
  const reply = answer([row(4, 5, '두 번째'), row('1.25', 4.5), row(1.25, 4.5), row(1.25, 3, '겹친 말')]);
  const parts = reply.candidates[0].content.parts;
  parts.unshift({ text: 'private', thought: true });
  parts.push({ text: parts[1].text.slice(8) });
  parts[1].text = parts[1].text.slice(0, 8);
  assert.deepEqual(await run(() => reply), [row(1.25, 4, '대사입니다. / 겹친 말'), row(4, 5, '두 번째')]);
});

test('no missing chapter accepted when a clock is invalid', async () => {
  for (const bad of [row(-1, 1), row(null, 3), row(2, 2), row(1, 144), row('NaN', 4), row(61, 64), row(1, 2, ' ')]) {
    await assert.rejects(run(() => answer([row(0, 0.5), bad])), /시간|형식/);
  }
  let calls = 0;
  await assert.rejects(run(() => ++calls === 1 ? answer([]) : answer([row(0,1), row(430, 435)]), { duration: 600 }), /시간/);
});

test('truncation only: split requests exactly cover original interval', async () => {
  const requests = [];
  const out = await run((_, body) => {
    requests.push(range(body));
    if (requests.length === 1) return clipped;
    if (requests.length === 2) return answer([], false);
    return answer([row(0.3, 2)]);
  }, { duration: 120 });
  assert.deepEqual(requests, [['0s','120s'], ['0s','60s'], ['0s','30s'], ['30s','60s'], ['60s','120s']]);
  assert.deepEqual(out, [row(0.3, 2), row(30.3, 32), row(60.3, 62)]);
  let calls = 0;
  await assert.rejects(run(() => { calls++; return clipped; }, { duration: 300 }), /중단/);
  assert.equal(calls, 3);
});

test('aborting before or during transport prevents further work and late callbacks', async () => {
  const signal = { aborted: true };
  let calls = 0, last;
  await assert.rejects(run(() => calls++, { signal }), { name: 'AbortError' });
  assert.equal(calls, 0);
  signal.aborted = false;
  await assert.rejects(run(() => {
    calls++;
    if (calls === 2) signal.aborted = true;
    return answer([row(0, 2)]);
  }, { signal, duration: 900, onProgress: (msg, rows) => { last = rows; } }), { name: 'AbortError' });
  assert.equal(calls, 2);
  assert.deepEqual(last, [row(0, 2)]);
});

test('no automatic repeats on failed requests, oversized input, refusal, malformed or silent result', async () => {
  const failed = [
    [{ error: { code: 429 } }, /한도/],
    [{ candidates: [{ finishReason: 'SAFETY' }] }, /중단/],
    [{ promptFeedback: { blockReason: 'OTHER' } }, /허용/],
    [{ candidates: [{ content: { parts: [{ text: '{' }] } }] }, /형식/],
    [{ usageMetadata: { promptTokenCount: 200000 } }, /사용량/],
    [null, /받지/]
  ];
  for (const [reply, msg] of failed) {
    let calls = 0;
    await assert.rejects(run(() => { calls++; return reply; }, { duration: 600 }), msg);
    assert.equal(calls, 1);
  }
  await assert.rejects(run(() => { throw new Error('네트워크 오류'); }), /네트워크/);
  await assert.rejects(run(() => answer([])), /대사/);
});

test('8-hour boundary: non-overlap and bounded requests', async () => {
  let n = 0;
  const rows = await run((model, body) => {
    assert.deepEqual(range(body), [n * 300 + 's', (n + 1) * 300 + 's']);
    n++;
    return answer([row(5, 10)]);
  }, { duration: 28800 });
  assert.equal(n, 96);
  assert.equal(rows.at(-1).start, 28505);
});
