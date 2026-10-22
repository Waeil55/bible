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
  assert.deepStrictEqual(Object.keys(j).sort(), ['engine', 'model', 'ok']);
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
