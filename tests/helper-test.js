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
  assert.deepStrictEqual(Object.keys(j).sort(), ['engine', 'images', 'imagesFast', 'model', 'ok', 'tools', 'voice']);
  assert.strictEqual(j.voice, false, 'no voice model: the phone reads');
  assert.strictEqual(j.engine, 'builtin');
  assert.strictEqual(j.tools, false, 'no AI engine: no study tools');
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

test('without an image model, pictures still come (from the AI Horde, slowly): health says so', async () => {
  const h = await (await fetch(BASE + '/health')).json();
  assert.strictEqual(h.images, true);
  assert.strictEqual(h.imagesFast, false);
  // a picture being made that the server does not know: 404; a malformed one: not a route
  assert.strictEqual((await fetch(BASE + '/api/image/0123456789abcdef01')).status, 404);
  assert.strictEqual((await fetch(BASE + '/api/image/../../.env')).status, 404);
});

test('a picture from the AI Horde: a job is started with words and faces kept out, asked about until ready, then reused', async () => {
  const images = require('../helper/images');
  const saved = global.fetch;
  const calls = [];
  let checks = 0;
  global.fetch = async (url, o = {}) => {
    calls.push({ url, body: o.body ? JSON.parse(o.body) : null, headers: o.headers || {} });
    if (url.endsWith('/generate/async')) return { ok: true, status: 202, json: async () => ({ id: 'horde-1' }) };
    if (url.includes('/generate/check/horde-1')) return { ok: true, status: 200, json: async () => (++checks < 2 ? { done: false, queue_position: 3, wait_time: 40 } : { done: true }) };
    if (url.includes('/generate/status/horde-1')) return { ok: true, status: 200, json: async () => ({ generations: [{ img: 'https://r2.example/pic.webp', censored: false }] }) };
    if (url === 'https://r2.example/pic.webp') return { ok: true, status: 200, headers: { get: () => 'image/webp' }, arrayBuffer: async () => new Uint8Array([82, 73, 70, 70]).buffer };
    throw new Error('unexpected ' + url);
  };
  try {
    images._reset();
    const job = await images.startJob({ text: 'He maketh me to lie down in green pastures', ref: 'Psalm 23:2' });
    assert.match(job.id, /^[0-9a-f]{18}$/);
    const start = calls.find((c) => c.url.endsWith('/generate/async'));
    assert.match(start.body.prompt, /green pastures/);
    assert.match(start.body.prompt, /###.*text.*letters.*words.*faces/);
    assert.strictEqual(start.body.nsfw, false);
    assert.strictEqual(start.headers.apikey, '0000000000');
    assert.deepStrictEqual(await images.checkJob(job.id), { done: false, queue: 3, wait: 40 });
    const done = await images.checkJob(job.id);
    assert.deepStrictEqual(done, { done: true, image: 'data:image/webp;base64,UklGRg==' });
    // asked again, or the same verse again: nothing more is sent to the Horde
    const n = calls.length;
    assert.deepStrictEqual(await images.checkJob(job.id), done);
    assert.deepStrictEqual(await images.startJob({ text: 'He maketh me to lie down in green pastures', ref: 'Psalm 23:2' }), { id: null, image: done.image });
    assert.strictEqual(calls.length, n);
    await assert.rejects(images.checkJob('ffffffffffffffffff'), (e) => e.code === 'GONE');
  } finally {
    global.fetch = saved;
    images._reset();
  }
});

test('the study tools: an unknown tool is refused, and without an AI engine they say so', async () => {
  const tool = (body) => fetch(BASE + '/api/tool', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  assert.strictEqual((await tool({ kind: 'sermon' })).status, 400);
  const r = await tool({ kind: 'quiz', book: 'John', chapter: 15, lang: 'en' });
  assert.strictEqual(r.status, 503);
  assert.match((await r.json()).error, /AI/);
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

test('the human voice: refused without a voice model; with one, a man reads reverently, once per text', async () => {
  const r = await fetch(BASE + '/api/speech', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'Blessed are the pure in heart', lang: 'en' }) });
  assert.strictEqual(r.status, 503);
  assert.strictEqual((await fetch(BASE + '/api/speech/0123456789abcdef01.mp3')).status, 404);

  const speech = require('../helper/speech');
  const saved = { fetch: global.fetch, key: process.env.OPENAI_API_KEY, model: process.env.OPENAI_TTS_MODEL };
  const calls = [];
  process.env.OPENAI_API_KEY = 'test-key';
  delete process.env.OPENAI_TTS_MODEL;
  global.fetch = async (url, o = {}) => {
    calls.push({ url, body: o.body ? JSON.parse(o.body) : null });
    if (url.endsWith('/v1/models')) return { ok: true, status: 200, json: async () => ({ data: [{ id: 'gpt-6-luna' }, { id: 'tts-1' }, { id: 'gpt-4o-mini-tts' }] }) };
    return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array([73, 68, 51]).buffer };
  };
  try {
    speech._reset();
    assert.strictEqual(await speech.speechModel(), 'gpt-4o-mini-tts');
    const id = await speech.speak({ text: 'طوبى للأنقياء القلب', lang: 'ar' });
    assert.match(id, /^[0-9a-f]{18}$/);
    const made = calls.find((c) => c.url.endsWith('/audio/speech'));
    assert.strictEqual(made.body.voice, 'onyx');
    assert.match(made.body.instructions, /رجل/);
    assert.deepStrictEqual([...speech.sound(id)], [73, 68, 51]);
    const n = calls.length;
    assert.strictEqual(await speech.speak({ text: 'طوبى للأنقياء القلب', lang: 'ar' }), id);
    assert.strictEqual(calls.length, n, 'the same words are not read twice');
  } finally {
    global.fetch = saved.fetch;
    if (saved.key === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = saved.key;
    if (saved.model !== undefined) process.env.OPENAI_TTS_MODEL = saved.model;
    speech._reset();
  }
});

test('a picture when the Horde has no room for anonymous requests: the job starts anyway and waits for a free painter', async () => {
  const images = require('../helper/images');
  const saved = global.fetch;
  global.fetch = async (url) => {
    if (url.endsWith('/generate/async')) return { ok: false, status: 429, json: async () => ({ message: 'Too many anonymous requests', rc: 'TooManyPrompts' }) };
    throw new Error('unexpected ' + url);
  };
  try {
    images._reset();
    const job = await images.startJob({ text: 'The Lord is my light', ref: 'Psalm 27:1' });
    assert.match(job.id, /^[0-9a-f]{18}$/);
    assert.deepStrictEqual(await images.checkJob(job.id), { done: false, queue: -1, wait: 0 });
  } finally {
    global.fetch = saved;
    images._reset();
  }
});
