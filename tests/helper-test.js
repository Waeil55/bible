// The online helper server (helper/server.js): routes, CORS, input checks and the per-device limit (node --test tests/).
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');

const PORT = 18000 + Math.floor(Math.random() * 1000);
const BASE = `http://127.0.0.1:${PORT}`;
let child;

test.before(async () => {
  // no data and no AI key: the routes and the checks are what is tested here
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'helper-'));
  child = spawn(process.execPath, [path.join(__dirname, '..', 'helper', 'server.js')], {
    env: { ...process.env, PORT: String(PORT), API_DIR: empty, AI_PROVIDER: 'builtin', ASK_LIMIT: '3', ASK_ORIGINS: 'https://agape-bible.onrender.com', OPENAI_API_KEY: '', GEMINI_API_KEY: '' },
    stdio: 'ignore',
  });
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(BASE + '/health')).ok) return; } catch { /* starting */ }
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error('helper did not start');
});
test.after(() => child && child.kill());

const ask = (body, headers = {}) => fetch(BASE + '/api/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });

test('health tells the engine without any secret', async () => {
  const r = await fetch(BASE + '/health');
  assert.strictEqual(r.status, 200);
  const j = await r.json();
  assert.deepStrictEqual(Object.keys(j).sort(), ['engine', 'images', 'model', 'ok']);
  assert.strictEqual(j.engine, 'builtin');
});

test('unknown routes are 404, and nothing else is served', async () => {
  assert.strictEqual((await fetch(BASE + '/api/ask')).status, 404);
  assert.strictEqual((await fetch(BASE + '/../.env')).status, 404);
  assert.strictEqual((await fetch(BASE + '/helper/server.js')).status, 404);
});

test('CORS: the site and local pages may ask, other sites may not', async () => {
  const pre = (origin) => fetch(BASE + '/api/ask', { method: 'OPTIONS', headers: { Origin: origin } });
  assert.strictEqual((await pre('https://agape-bible.onrender.com')).headers.get('access-control-allow-origin'), 'https://agape-bible.onrender.com');
  assert.strictEqual((await pre('http://localhost:8081')).headers.get('access-control-allow-origin'), 'http://localhost:8081');
  assert.strictEqual((await pre('https://evil.example')).headers.get('access-control-allow-origin'), null);
});

// each check as its own device (Cloudflare's header, which the helper trusts over X-Forwarded-For)
let n = 0;
const device = () => ({ 'cf-connecting-ip': `192.0.2.${++n}` });

test('bad input is refused before any work', async () => {
  assert.strictEqual((await ask('{not json', device())).status, 400);
  assert.strictEqual((await ask({ question: '   ' }, device())).status, 400);
  assert.strictEqual((await ask({ question: 42 }, device())).status, 400);
  assert.strictEqual((await ask('x'.repeat(1_100_000), device())).status, 413);
});

test('a faked X-Forwarded-For does not make a new device', async () => {
  const codes = [];
  for (let i = 0; i < 4; i++) {
    const r = await ask({ question: 'Who wrote Hebrews?' }, { 'x-forwarded-for': `10.9.9.${i}, 127.0.0.250` });
    codes.push(r.status);
    await r.text();
  }
  assert.deepStrictEqual(codes, [200, 200, 200, 429]);
});

test('each device may ask only ASK_LIMIT questions per 10 minutes', async () => {
  const ip = device();
  const codes = [];
  for (let i = 0; i < 4; i++) {
    const r = await ask({ question: 'Who wrote Hebrews?' }, ip);
    codes.push(r.status);
    await r.text();
  }
  assert.deepStrictEqual(codes, [200, 200, 200, 429]);
});

test('an answer that cannot be made ends with an error event, not a crash', async () => {
  const r = await ask({ question: 'Who wrote Hebrews?' }, device());
  assert.strictEqual(r.status, 200);
  const text = await r.text();
  assert.match(text, /"type":"error"/);
  assert.doesNotMatch(text, /stack|at .*\.js:\d+/, 'no stack traces to readers');
  assert.strictEqual((await fetch(BASE + '/health')).status, 200, 'still running');
});

test('AI pictures are off without an image model: health says so and the route refuses', async () => {
  const h = await (await fetch(BASE + '/health')).json();
  assert.strictEqual(h.images, false);
  const r = await fetch(BASE + '/api/image', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'In the beginning', ref: 'Genesis 1:1' }) });
  assert.strictEqual(r.status, 503);
});

test('a picture: the image model the key lists is used, the prompt keeps words and faces out, the picture is reused', async () => {
  const images = require('../helper/images');
  const saved = { fetch: global.fetch, key: process.env.OPENAI_API_KEY, model: process.env.OPENAI_IMAGE_MODEL };
  const calls = [];
  process.env.OPENAI_API_KEY = 'test-key';
  delete process.env.OPENAI_IMAGE_MODEL;
  global.fetch = async (url, o = {}) => {
    calls.push({ url, body: o.body ? JSON.parse(o.body) : null });
    if (url.endsWith('/v1/models')) return { ok: true, status: 200, json: async () => ({ data: [{ id: 'gpt-6-luna' }, { id: 'gpt-image-9' }] }) };
    return { ok: true, status: 200, json: async () => ({ data: [{ b64_json: '/9j/AAAA' }] }) };
  };
  try {
    images._reset();
    assert.strictEqual(await images.imageModel(), 'gpt-image-9');
    const a = await images.picture({ text: 'The Lord is my shepherd; I shall not want.', ref: 'Psalm 23:1' });
    assert.strictEqual(a, 'data:image/jpeg;base64,/9j/AAAA');
    const gen = calls.find((c) => c.url.endsWith('/images/generations'));
    assert.strictEqual(gen.body.model, 'gpt-image-9');
    assert.match(gen.body.prompt, /No text, letters, numbers or words/);
    assert.match(gen.body.prompt, /No faces or figures of Christ, the saints or any person/);
    const n = calls.length;
    assert.strictEqual(await images.picture({ text: 'The Lord is my shepherd; I shall not want.', ref: 'Psalm 23:1' }), a);
    assert.strictEqual(calls.length, n, 'the same verse is not painted twice');
  } finally {
    global.fetch = saved.fetch;
    if (saved.key === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = saved.key;
    if (saved.model !== undefined) process.env.OPENAI_IMAGE_MODEL = saved.model;
    images._reset();
  }
});
