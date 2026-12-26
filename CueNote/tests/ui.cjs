// Run with Node + playwright. CHROMIUM_PATH may point to a local Chrome binary.
// All requests are intercepted. No media, account, API key or live service is used.
'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const path = require('node:path');

const assets = path.resolve(__dirname, '../app/src/main/assets');
const home = 'https://appassets.androidplatform.net';
const player = 'https://io.hideh11.cuenote';
const id = 'TestID-0123';
const other = 'MockAI_4567';
const srt = [
  '1\n00:00:00,000 --> 00:00:03,000\n첫 번째 대사입니다.',
  '2\n00:00:04,350 --> 00:00:09,300\n가운데를 눌러 이동할 대사입니다.',
  '3\n00:00:12,000 --> 00:00:16,000\n끝 대사입니다.'
].join('\n\n');
const generated = [
  { start: 1, end: 4.5, text: '모의 음성 인식 결과' },
  { start: 5.25, end: 10, text: '문자 그대로 <img src=x> 표시' }
];

function fakeIframeApi() {
  window.YT = {
    Player: class {
      constructor(el, options) {
        this.options = options;
        this.calls = [];
        this.time = options.playerVars.start;
        this.state = -1;
        document.getElementById(el).textContent = '모의 플레이어';
        window.fake = this;
        setTimeout(() => options.events.onReady({ target: this }), 0);
      }
      getVideoData() { return { title: '테스트 강의', video_id: this.options.videoId }; }
      getCurrentTime() { return this.time; }
      getDuration() { return 120; }
      getPlayerState() { return this.state; }
      seekTo(t, allow) { this.calls.push(['seekTo', t, allow]); this.time = t; }
      playVideo() { this.calls.push(['playVideo']); this.state = 1; this.options.events.onStateChange(); }
      pauseVideo() { this.calls.push(['pauseVideo']); this.state = 2; this.options.events.onStateChange(); }
    }
  };
  window.onYouTubeIframeAPIReady();
}

// MainActivity.onPageFinished and its WebMessagePort protocol.
function connect({ share, clipboard, contents, transcript }) {
  const { port1, port2 } = new MessageChannel();
  const config = { key: true, persist: false, speech: true };
  window.hostMock = {
    calls: [],
    event(event, data) { port1.postMessage(JSON.stringify({ event, data })); }
  };
  port1.onmessage = e => {
    const req = JSON.parse(e.data);
    if (!Number.isInteger(req.id) || !req.data) throw Error('Invalid native request');
    window.hostMock.calls.push(req);
    let value = true;
    switch (req.type) {
      case 'config': value = config; break;
      case 'paste': value = clipboard; break;
      case 'import': value = contents; break;
      case 'generate': {
        const text = JSON.stringify({ complete: true, rows: transcript });
        value = { candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }] };
        break;
      }
      case 'clock': return;
      case 'copy': case 'export': case 'openVideo': case 'mic': case 'stopMic': case 'cancel': break;
      default: throw Error('Unexpected native call: ' + req.type);
    }
    port1.postMessage(JSON.stringify({ id: req.id, value }));
  };
  window.postMessage('cuenote', location.origin, [port2]);
  if (share) window.hostMock.event('share', share);
}

let browser;
before(async () => {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
    headless: true, args: ['--disable-gpu']
  });
});
after(async () => { if (browser) await browser.close(); });

async function session(t, width, height, share = '') {
  const page = await browser.newPage({
    viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    serviceWorkers: 'block', locale: 'ko-KR'
  });
  const errors = [];
  t.after(async () => { await page.context().close(); assert.deepEqual(errors, []); });
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(5000);
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    const headers = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Content-Type-Options': 'nosniff' };
    if (url.origin === home && /^\/(index\.html|app\.css|app\.js|timeline\.js|gemini\.js)$/.test(url.pathname)) {
      headers['Content-Security-Policy'] = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
        "img-src 'self' data:; frame-src " + player + "; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
      return route.fulfill({ path: path.join(assets, url.pathname.slice(1)), headers });
    }
    if (url.origin === player && url.pathname === '/player.html') {
      return route.fulfill({ path: path.join(assets, 'player.html'), headers });
    }
    if (url.href === 'https://www.youtube.com/iframe_api') {
      return route.fulfill({ contentType: 'application/javascript', body: '(' + fakeIframeApi.toString() + ')()' });
    }
    if (url.pathname !== '/favicon.ico') errors.push('Unexpected request: ' + url.href);
    return route.abort();
  });
  const clipboard = 'https://youtu.be/' + id + '?si=mock';
  async function load(shared) {
    await page.goto(home + '/index.html');
    await page.evaluate(connect, { share: shared, clipboard, contents: srt, transcript: generated });
  }
  await load(share);
  return { page, load, clipboard };
}

async function video(page, expectedId, start) {
  const iframe = page.locator('#movie iframe');
  await iframe.waitFor();
  const frame = await (await iframe.elementHandle()).contentFrame();
  await frame.waitForFunction(() => !!window.fake);
  const info = await frame.evaluate(() => [fake.options.videoId, fake.options.playerVars.start, fake.options.playerVars.origin]);
  assert.deepEqual(info, [expectedId, start, player]);
  await page.waitForFunction(() => document.querySelector('#title').textContent.includes('테스트 강의'));
  return frame;
}

async function layout(page, landscape) {
  const movie = await page.locator('#movie iframe').boundingBox();
  const cues = await page.locator('#cues').boundingBox();
  const { width, height } = page.viewportSize();
  assert.ok(movie && movie.width >= 200 && movie.height >= 200, JSON.stringify(movie));
  assert.ok(cues && cues.width > 150 && cues.height > 75, JSON.stringify(cues));
  for (const r of [movie, cues]) {
    assert.ok(r.x >= -1 && r.y >= -1 && r.x + r.width <= width + 1 && r.y + r.height <= height + 1, JSON.stringify(r));
  }
  assert.ok(landscape ? movie.x + movie.width <= cues.x + 1 : movie.y + movie.height <= cues.y + 1,
    JSON.stringify({ movie, cues }));
}

const line = i => '#cues .cue[data-index="' + i + '"]';
const action = name => '[data-do="' + name + '"]';

async function tapLine(page, frame, index, start, target = '.words') {
  await frame.evaluate(() => { fake.calls = []; });
  await page.locator(line(index) + ' ' + target).tap();
  await frame.waitForFunction(() => fake.calls.some(call => call[0] === 'playVideo'));
  assert.deepEqual(await frame.evaluate(() => fake.calls.slice(-2)), [['seekTo', start, true], ['playVideo']]);
  await page.locator(line(index) + '.current').waitFor();
}

async function withSubtitles(t) {
  const { page } = await session(t, 412, 915, 'https://www.youtube.com/watch?v=' + id);
  const frame = await video(page, id, 0);
  await page.tap('#cues ' + action('import'));
  await page.locator(line(2)).waitFor();
  return { page, frame };
}

test('phone: invalid URL, clipboard, SRT, cue tap, playback sync and persisted font after relaunch', async t => {
  const { page, load, clipboard } = await session(t, 390, 844);
  const submit = page.locator('#urlForm [type=submit]');
  await page.fill('#url', 'https://youtube.com.bad.invalid/watch?v=' + id);
  await submit.tap();
  await page.locator('#urlError').waitFor();
  assert.equal(await page.locator('#movie iframe').count(), 0);
  await page.fill('#url', '');
  await page.tap(action('pasteUrl'));
  await page.waitForFunction(() => document.querySelector('#url').value || !document.querySelector('#viewer').hidden);
  if (await submit.isVisible()) {
    assert.equal(await page.inputValue('#url'), clipboard);
    await submit.tap();
  }
  const frame = await video(page, id, 0);
  await page.tap('#cues ' + action('import'));
  await page.locator(line(2)).waitFor();
  assert.equal(await page.locator('#cues .cue').count(), 3);
  await layout(page, false);
  await tapLine(page, frame, 1, 4.35);
  // The real player.html reports time every 300 ms across the origin boundary.
  await frame.evaluate(() => { fake.time = 13; });
  await page.locator(line(2) + '.current').waitFor();
  assert.equal(await page.locator('#cues .current').count(), 1);
  const size = () => page.locator(line(0) + ' .words').evaluate(el => parseFloat(getComputedStyle(el).fontSize));
  const initial = await size();
  await page.tap(action('font'));
  await page.locator('#fontRange').evaluate(el => {
    el.value = el.max;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.tap('#shade ' + action('close'));
  const enlarged = await size();
  assert.ok(enlarged > initial, 'Text should enlarge');
  await load('영상 공유\n' + clipboard);
  await page.locator(line(2)).waitFor();
  assert.equal(await size(), enlarged);
  await layout(page, false);
});

test('tablet: Android share, embedded player, explicit Gemini request and navigation from generated text', async t => {
  const { page } = await session(t, 1280, 800, '공유\nhttps://m.youtube.com/shorts/' + other + '?t=8s&si=mock');
  const frame = await video(page, other, 8);
  const requests = () => page.evaluate(() => hostMock.calls.filter(r => r.type === 'generate'));
  await page.tap('#cues ' + action('ai'));
  await page.locator(action('confirmAi')).waitFor();
  assert.equal((await requests()).length, 0);
  await page.tap(action('confirmAi'));
  await page.locator(line(1)).waitFor();
  const sent = await requests();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].data.body.contents[0].parts[0].fileData.fileUri, 'https://www.youtube.com/watch?v=' + other);
  assert.equal(await page.locator(line(1) + ' .words').textContent(), generated[1].text);
  assert.equal(await page.locator('#cues img').count(), 0);
  await layout(page, true);
  await tapLine(page, frame, 1, 5.25);
  await page.evaluate(() => hostMock.event('pause', true));
  await frame.waitForFunction(() => fake.state === 2);
});

test('filtered transcript: tap a middle word including preceding spaces, then its time to restart the cue', async t => {
  const { page, frame } = await withSubtitles(t);
  await page.tap(action('font'));
  assert.equal(await page.isChecked('#wordSeek'), false);
  await page.tap('#wordSeek');
  assert.equal(await page.isChecked('#wordSeek'), true);
  await page.tap('#sheetContent ' + action('close'));
  await page.tap(action('search'));
  await page.fill('#search', '이동할');
  assert.equal(await page.locator('#cues .cue').count(), 1);
  assert.equal(await page.locator(line(1) + ' mark').textContent(), '이동할');
  const text = '가운데를 눌러 이동할 대사입니다.';
  const middle = 4.35 + (text.indexOf('이동할') / text.length) * (9.3 - 4.35);
  await tapLine(page, frame, 1, middle, '.words mark');
  await tapLine(page, frame, 1, 4.35, 'time');
  await page.fill('#search', '없는 단어');
  assert.equal(await page.locator('#cues .cue').count(), 0);
  await page.tap(action('closeSearch'));
  assert.equal(await page.locator('#cues .cue').count(), 3);
  await page.locator(line(1) + '.current').waitFor();
});

test('embedding restrictions: show 101/150 errors and offer the selected second only on explicit external play', async t => {
  const { page, frame } = await withSubtitles(t);
  for (const code of [101, 150]) {
    await frame.evaluate(code => fake.options.events.onError({ data: code }), code);
    await page.waitForFunction(() => document.querySelector('#videoError span').textContent.includes('앱 안에서 재생할 수 없습니다'));
    await page.locator('#videoError').waitFor();
    await page.tap(line(1) + ' .words');
    await page.locator(line(1) + '.current').waitFor();
    assert.match(await page.textContent('#videoError span'), /외부 재생/);
  }
  assert.deepEqual(await frame.evaluate(() => fake.calls), []);
  const external = () => page.evaluate(() => hostMock.calls.filter(req => req.type === 'openVideo').map(req => req.data));
  assert.deepEqual(await external(), []);
  await page.tap('#videoError ' + action('external'));
  await page.waitForFunction(() => hostMock.calls.some(req => req.type === 'openVideo'));
  assert.deepEqual(await external(), [{ video: id, time: 4 }]);
  await page.tap('#videoError ' + action('retry'));
  const next = await video(page, id, 4);
  await page.locator('#videoError').waitFor({ state: 'hidden' });
  await tapLine(page, next, 1, 4.35);
});

test('copy, TXT and SRT send full, correctly timed text to Android even while search narrows the view', async t => {
  const { page } = await withSubtitles(t);
  await page.tap(action('search'));
  await page.fill('#search', '가운데');
  assert.equal(await page.locator('#cues .cue').count(), 1);
  for (const format of ['copy', 'txt', 'srt']) {
    await page.tap('#saveButton');
    await page.tap('#sheetContent ' + action(format));
    await page.locator('#shade').waitFor({ state: 'hidden' });
  }
  const text = '[0:00] 첫 번째 대사입니다.\n[0:04.350] 가운데를 눌러 이동할 대사입니다.\n[0:12] 끝 대사입니다.';
  const sent = await page.evaluate(() => hostMock.calls.filter(req => ['copy','export'].includes(req.type))
    .map(req => [req.type, req.data]));
  assert.deepEqual(sent, [
    ['copy', { text }],
    ['export', { name: 'CueNote_' + id + '.txt', text }],
    ['export', { name: 'CueNote_' + id + '.srt', text: srt + '\n' }]
  ]);
});

test('dictation bridge: explicit start, timed line replacement and ignoring late results after pause', async t => {
  const { page, frame } = await withSubtitles(t);
  await page.tap(action('source'));
  await page.tap('#sheetContent ' + action('mic'));
  await page.selectOption('#language', 'ko-KR');
  const requests = () => page.evaluate(() => hostMock.calls.filter(r => r.type === 'mic').map(r => r.data));
  assert.deepEqual(await requests(), []);
  await page.tap(action('confirmMic'));
  await page.waitForFunction(() => hostMock.calls.some(r => r.type === 'clock' && r.data.playing));
  assert.deepEqual(await requests(), [{ language: 'ko-KR' }]);
  await frame.evaluate(() => { fake.time = 7.5; });
  await page.waitForFunction(() => hostMock.calls.some(r => r.type === 'clock' && r.data.time === 7.5));
  await page.evaluate(() => {
    hostMock.event('line', { start: 5.2, end: 7.5, text: '새 대사' });
    hostMock.event('micPaused', true);
    hostMock.event('line', { start: 17, end: 19, text: '늦게 도착한 대사' });
    hostMock.event('pause', true);
  });
  await frame.waitForFunction(() => fake.state === 2);
  assert.deepEqual(await page.locator('#cues .words').allTextContents(),
    ['첫 번째 대사입니다.', '새 대사', '끝 대사입니다.']);
  await tapLine(page, frame, 1, 5.2);
});

test('imported WebVTT uses a real word timestamp, including after reopening from history', async t => {
  const { page } = await session(t, 384, 790, 'https://youtu.be/'+id);
  await video(page, id, 0);
  await page.tap('#cues '+action('pasteText'));
  await page.fill('#raw','WEBVTT\n\n00:03.000 --> 00:09.000\n어느 <00:07.320><c>단어를</c> 선택했습니다.');
  await page.tap(action('parse'));
  await page.locator(line(0)).waitFor();
  await page.tap(action('back'));
  await page.tap('#history '+action('resume'));
  const frame=await video(page,id,0);
  await page.tap(action('font'));
  await page.check('#wordSeek');
  await page.tap('#sheetContent '+action('close'));
  await page.tap(action('search'));
  await page.fill('#search','단어를');
  await tapLine(page,frame,0,7.32,'.words mark');
  await tapLine(page,frame,0,3,'time');
});

test('a newly shared video detaches the old player and keeps transcripts separate', async t => {
  const { page } = await withSubtitles(t);
  await page.evaluate(share=>hostMock.event('share',share),'https://youtu.be/'+other+'?t=12s');
  await page.waitForFunction(() => document.querySelector('#movie iframe')?.src.includes('MockAI_4567'));
  await video(page,other,12);
  assert.equal(await page.locator('.cue').count(),0);
  await page.tap(action('back'));
  await page.waitForFunction(()=>document.querySelectorAll('.recent').length===2);
  await page.tap(action('manage'));
  await page.locator('.recent .danger').first().tap();
  await page.tap('#accept');
  await page.waitForFunction(()=>document.querySelectorAll('.recent').length===1);
  await page.tap('#history '+action('resume'));
  await page.locator(line(2)).waitFor();
  assert.equal(await page.locator('.cue').count(),3);
});
