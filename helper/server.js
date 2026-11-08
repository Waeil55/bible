// The Bible Helper's AI, online: one small server that answers POST /api/ask for the website and the phone app with
// the AI key kept here (OPENAI_API_KEY or GEMINI_API_KEY in this host's settings), never in the app or the pages.
// It runs the same lib/ modules as the website and the phone, over the website's published data files
// (API_DIR, built next to it, or API_BASE online), reading only the pieces each question needs, so it fits a small
// free host.
// No packages to install:  node helper/server.js
//   PORT            port to listen on (default 8787)
//   API_DIR         the data files on disk, e.g. dist/api after `node tools/build-static.js dist` (on Render)
//   API_BASE        or online (default https://waeil55.github.io/bible/api/)
//   AI_PROVIDER     openai | gemini | builtin (default: the key that is set)
//   OPENAI_API_KEY / OPENAI_MODEL, GEMINI_API_KEY / GEMINI_MODEL
//   ASK_ORIGINS     web pages allowed to ask (default the site: askholybible.com, www, agape-bible.onrender.com), comma separated
//   PROXY_KEY       shared secret with the askholybible.com proxy (functions/api), so it can pass on the visitor's address
//   FIREBASE_PROJECT_ID  the Firebase project whose config/platform switches the paid AI off (lib/platform.js)
//   ASK_LIMIT       questions per device per 10 minutes (default 30)
//   IMAGE_LIMIT     AI pictures per device per day (default 8), with OPENAI_IMAGE_MODEL (helper/images.js)
//   KEEP_AWAKE      0: let the free host put the server to sleep (by default it visits itself to stay awake)
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

const LIB = path.join(__dirname, '..', 'lib');
const images = require('./images');
const speech = require('./speech');
// a local .env (when run on this computer), without overriding what the host sets
try {
  for (const line of fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    // (PORT there is the main server's)
    if (m && m[2] && m[1] !== 'PORT' && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch { /* no .env: the host's settings */ }

const PORT = Number(process.env.PORT || 8787);
const API_BASE = (process.env.API_BASE || 'https://waeil55.github.io/bible/api/').replace(/\/?$/, '/');
const ASK_ORIGINS = (process.env.ASK_ORIGINS || 'https://askholybible.com,https://www.askholybible.com,https://agape-bible.onrender.com,https://askholybible.pages.dev').split(',').map(s => s.trim()).filter(Boolean);
const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3})(:\d+)?$/;
const ASK_LIMIT = Number(process.env.ASK_LIMIT || 30);
// how long an answer waits for the AI to name the verses that answer the question (KEY_VERSES_MS; measured: it
// usually takes 0.7–2.7 s, and the answer's own model call cannot start before it)
const KEY_VERSES_MS = Number(process.env.KEY_VERSES_MS || 1800);
const lng = (l) => (l === 'en' ? 'en' : 'ar');
const enc = encodeURIComponent;

// ---------- the data files (a small cache in memory) ----------
// some hosts cannot reach github.io over IPv6: look addresses up IPv4 first
require('dns').setDefaultResultOrder('ipv4first');
const mem = new Map();
let failures = 0;
// API_DIR: the data files built next to this server (node tools/build-static.js dist -> dist/api), read from disk
const API_DIR = process.env.API_DIR ? path.resolve(__dirname, '..', process.env.API_DIR) : '';
function getJ(rel) {
  if (mem.has(rel)) { const p = mem.get(rel); mem.delete(rel); mem.set(rel, p); return p; }
  const p = API_DIR
    ? fs.promises.readFile(path.join(API_DIR, ...rel.split('/').map(decodeURIComponent)), 'utf8').then(JSON.parse)
      .catch(e => { if (failures++ < 20) console.error(`data file ${rel}:`, e.code || e.message); return null; })
    : fetch(API_BASE + rel, { signal: AbortSignal.timeout(30000), headers: { 'User-Agent': 'agape-bible-helper' } })
    .then(r => { if (r.ok) return r.json(); throw new Error(`HTTP ${r.status}`); })
    .catch(e => { if (failures++ < 20) console.error(`data file ${rel}:`, e.message, e.cause ? `(${e.cause.code || e.cause.message})` : ''); return null; });
  p.then(x => { if (x === null) mem.delete(rel); });
  mem.set(rel, p);
  if (mem.size > 150) mem.delete(mem.keys().next().value);
  return p;
}

// ---------- the lib modules, run as on the website (bible, commentary and fs are stand-ins over the data files) ----------
let config = null, books = null, searchDocs = null;
const chapters = new Map();
const comms = new Map();
const bibleStub = { books: [], getBook: (id) => bibleStub.books.find(b => b.id === id) || null, getChapter: (id, c) => chapters.get(id + '.' + c) || null, publicBooks: () => bibleStub.books };
const plain = (html) => html.replace(/<br>/g, '\n').replace(/<\/(p|h3)>/g, '\n\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
const commStub = {
  AUTHORS: {},
  read: (lang, author, book, c) => {
    const m = comms.get(book + '.' + Number(c)); const r = m && m[author] && m[author][lng(lang)];
    if (r && r.text == null) r.text = plain(r.html || '');
    return r || null;
  },
  fingerprint: () => (searchDocs ? searchDocs.fingerprint : ''),
  allArabic: function* () {}, allEnglish: function* () {},
};
const fsStub = { existsSync: () => false, readFileSync: () => { throw new Error('no files here'); }, writeFileSync: () => {}, statSync: () => ({ mtimeMs: 0 }), readdirSync: () => [] };
class Anthropic { constructor() { throw Object.assign(new Error('Claude is not set up on this server'), { code: 'NO_API_KEY' }); } }
Anthropic.BadRequestError = class extends Error {};
const stubs = { fs: fsStub, path: { join: (...a) => a.join('/') }, './bible': bibleStub, './commentary': commStub, '@anthropic-ai/sdk': Anthropic };
// search.js keeps its index in module variables: these lines let this server hand it the index (as scripts/build-engine.js does)
const EXTRA = { search: 'module.exports.__setIndex = (x) => { index = x; lastCheck = Date.now(); }; module.exports.__queryTerms = queryTerms;' };
const loaded = {};
function req(name) {
  if (stubs[name]) return stubs[name];
  if (!loaded[name]) {
    const base = name.replace(/^\.\//, '');
    const src = fs.readFileSync(path.join(LIB, base + '.js'), 'utf8').replace(/\brequire\(/g, '__req(') + '\n' + (EXTRA[base] || '');
    const m = { exports: {} }; loaded[name] = m;
    new Function('module', 'exports', '__req', '__dirname', 'process', src)(m, m.exports, req, '', process);
  }
  return loaded[name].exports;
}

async function commFile(book, c) {
  const k = book + '.' + Number(c);
  if (!comms.has(k)) { const f = await getJ(`commentary/${enc(book)}/${Number(c)}.json`); if (!f) return null; comms.set(k, f); if (comms.size > 60) comms.delete(comms.keys().next().value); }
  return comms.get(k);
}
async function chapterFile(book, c) {
  const k = book + '.' + Number(c);
  if (!chapters.has(k)) { const f = await getJ(`chapter/${enc(book)}/${Number(c)}.json`); if (!f) return null; chapters.set(k, f); if (chapters.size > 80) chapters.delete(chapters.keys().next().value); }
  return chapters.get(k);
}
async function searchFor(q) {
  if (!searchDocs) {
    const docs = await getJ('search/docs.json'); if (!docs) return null;
    searchDocs = { ...docs, postings: {} };
    req('./search').__setIndex(searchDocs);
  }
  const s = req('./search');
  const shardOf = (t) => { let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0; return h % searchDocs.shards; };
  const need = [...new Set(s.__queryTerms(q).map(shardOf))];
  const parts = await Promise.all(need.map(i => getJ(`search/t/${i}.json`)));
  for (const p of parts) if (p) Object.assign(searchDocs.postings, p);
  return s;
}
const verseLists = {};
const answerSource = {
  chapter: (b, c) => chapterFile(b, c),
  verses: (l) => (verseLists[l] = verseLists[l] || getJ(`bible-text/${lng(l)}.json`).then(all => {
    const out = [];
    for (const [b, , chs] of all || []) chs.forEach((vs, ci) => vs.forEach((t, vi) => { if (t) out.push({ b, c: ci + 1, v: vi + 1, t }); }));
    return out;
  }).catch(() => { delete verseLists[l]; return []; })),
  commentary: async (l, a, b, c) => { await commFile(b, c); return commStub.read(l, a, b, c); },
  passages: async (q, o) => {
    const s = await searchFor(q); if (!s) return [];
    const top = s.query(q, { limit: o.chapters || 6, lang: o.lang });
    await Promise.all(top.map(d => commFile(d.book, d.chapter)));
    return s.passages(q, { ...o, read: commStub.read });
  },
  dict: (l) => getJ(`dictionary/${lng(l)}.json`),
  dictEntry: (l, id) => getJ(`dictionary/${lng(l)}/${enc(id)}.json`),
  dictMeta: (l) => getJ(`dictionary-index/${lng(l)}/meta.json`),
  dictShard: (l, i) => getJ(`dictionary-index/${lng(l)}/${i}.json`),
  libCatalog: (l) => getJ(`library/${lng(l)}/catalog.json`),
  libMeta: (l) => getJ(`library/${lng(l)}/index/meta.json`),
  libShard: (l, i) => getJ(`library/${lng(l)}/index/${i}.json`),
  libBook: (l, id) => getJ(`library/${lng(l)}/${enc(id)}/book.json`),
  libChapter: (l, id, n) => getJ(`library/${lng(l)}/${enc(id)}/${Number(n)}.json`),
};

let booted = null;
function boot() {
  if (!booted) booted = (async () => {
    [config, books] = await Promise.all([getJ('config.json'), getJ('books.json')]);
    if (!config || !books) throw new Error('the data files could not be read from ' + (API_DIR || API_BASE));
    bibleStub.books.push(...books);
    Object.assign(commStub.AUTHORS, config.authors || {});
    req('./answer').setSource(answerSource);
  })().catch(e => { booted = null; throw e; });
  return booted;
}

// ---------- POST /api/ask: the same events as the project's server.js ----------
// Answers already given, for the same question about the same place (a new conversation only, not a follow-up):
// sent again at once. Kept in memory for a day, the latest 300.
const answered = new Map();
const ANSWER_TTL = 24 * 60 * 60 * 1000;
const answerKey = (b, lang) => JSON.stringify([String(b.question).trim().replace(/\s+/g, ' ').toLowerCase(), lang, b.book || '', b.chapter || '', b.verse || '', b.author || '', (b.page && b.page.title) || '', b.style || '']);

// The events: { type: 'status', step } while the answer is being prepared ('search': finding the verses and the
// explanations, 'read': reading what the pastors wrote, 'write': the AI is writing), then 'delta's and 'done'.
async function ask(body, send, isClosed) {
  const t0 = Date.now(); const took = {};
  const mark = (k) => { took[k] = Date.now() - t0; };
  await boot();
  const question = String(body.question || '').trim().slice(0, 4000);
  const { book, chapter, verse, author } = body;
  const lang = body.lang || (/[؀-ۿ]/.test(question) ? 'ar' : 'en');
  const builtin = req('./builtin');
  const engine = await req('./providers').active({ geminiKey: body.geminiKey });
  const history = Array.isArray(body.history) ? body.history.slice(-8) : [];
  // A question about suicide, self-harm or abuse: a fixed message pointing to real people comes first, and the answer
  // is personal, so it is never cached (lib/safety.js).
  const crisis = req('./safety').crisis(question);
  if (crisis) send({ type: 'delta', text: `${req('./safety').message(crisis, lang)}\n\n---\n\n` });
  const key = !history.length && !body.geminiKey && !crisis ? answerKey(body, lang) : null;
  const hit = key && answered.get(key);
  if (hit && Date.now() - hit.at < ANSWER_TTL) {
    // the same words again, a paragraph at a time
    for (const p of hit.text.split(/(?<=\n\n)/)) send({ type: 'delta', text: p });
    send({ type: 'done', sources: hit.sources, model: hit.model, engine: hit.engine, next: hit.next || [], cached: true });
    return;
  }
  send({ type: 'status', step: 'search' });
  // the page the reader has open in the app (a title and its text, kept short)
  const page = body.page && typeof body.page === 'object' ? { title: String(body.page.title || '').slice(0, 200), text: String(body.page.text || '').slice(0, 6000) } : null;
  const tv = builtin.targetVerse({ question, book, chapter, verse });
  const ai = engine.id !== 'builtin';
  // at once: the verses that answer a question that names none (the AI names them), what the built-in answer finds
  // (verses, the dictionary, the church books), and the data files of the open chapter, the named verses and the
  // explanations that best match the question
  const versesP = ai && !tv
    ? req('./ai').keyVerses({ question, book, chapter, page, geminiKey: body.geminiKey }).catch((e) => { console.error('keyVerses:', e && e.message); return []; })
    : Promise.resolve([]);
  const want = [];
  const filesP = (async () => {
    if (book && chapter != null) { want.push([book, Number(chapter)]); await chapterFile(book, chapter).catch(() => null); }
    if (tv) { want.push([tv.book, tv.chapter]); await chapterFile(tv.book, tv.chapter).catch(() => null); }
    if (ai) {
      for (const r of req('./refs').findRefs(question).slice(0, 4)) want.push([r.book, r.chapter]);
      const s = await searchFor(question);
      // (the explanations the AI is given: the best six in the question's language, as lib/ai.js gatherSources picks)
      if (s) for (const d of s.query(question, { limit: 6, lang: lng(lang) })) want.push([d.book, d.chapter]);
    }
    mark('files');
  })();
  // the verses the AI names are worth a short wait, not a long one: past KEY_VERSES_MS the answer goes on from the
  // open chapter and the explanations found (the AI's verses, if they come late, are simply not used)
  const verses = await Promise.race([versesP, new Promise((ok) => setTimeout(() => ok([]), KEY_VERSES_MS))]); mark('verses');
  await filesP;
  // what the built-in answer finds (the dictionary, the church books, verses by their words): only for a question no
  // verse answers; otherwise the verses found and their explanations are the answer's ground (and the search would
  // take the small server's time)
  const evidenceP = ai && !tv && !verses.length ? req('./answer').evidence({ question, book, chapter, verse, lang, author }).then((x) => { mark('evidence'); return x; }) : ai ? Promise.resolve(false) : null;
  if (evidenceP) evidenceP.catch(() => null);
  if (isClosed()) return;
  send({ type: 'status', step: 'read' });
  await Promise.all(verses.map((v) => { want.push([v.book, v.chapter]); return chapterFile(v.book, v.chapter).catch(() => null); }));
  await Promise.all(want.map(([b, c]) => commFile(b, c)));
  mark('read');
  if (isClosed()) return;
  send({ type: 'status', step: 'write' });
  // the questions the reader may ask next, found while the answer is written
  const nextP = ai ? req('./ai').followUps({ question, lang, geminiKey: body.geminiKey }).catch(() => []) : Promise.resolve([]);
  const style = ['simple', 'deep'].includes(body.style) ? body.style : null;
  let first = 0;
  const r = await req('./ai').answer({ question, book, chapter, verse, lang, author, voice: false, history, geminiKey: body.geminiKey, page, verses, evidence: evidenceP, style }, (t) => {
    if (isClosed()) throw Object.assign(new Error('the reader stopped the answer'), { code: 'CLOSED' });
    if (!first) { first = 1; mark('first'); }
    send({ type: 'delta', text: t });
  });
  mark('total');
  // only the times, never the question
  console.log(`ask ${lang} ${r.engine}: ${Object.entries(took).map(([k, v]) => `${k} ${v}`).join(', ')} ms`);
  const next = r.fallback ? [] : await Promise.race([nextP, new Promise((ok) => setTimeout(() => ok([]), 3000))]);
  send({ type: 'done', sources: r.sources, model: r.model, engine: r.engine, fallback: r.fallback || null, next, safety: crisis || null });
  if (key && r.engine !== 'builtin' && !r.fallback && r.text) {
    answered.set(key, { at: Date.now(), text: r.text, sources: r.sources, model: r.model, engine: r.engine, next });
    if (answered.size > 300) answered.delete(answered.keys().next().value);
  }
}

// Answers that outlive a dropped connection. On a weak signal or a change of network the reader's request can drop in
// the middle of an answer. A question sent with an id is answered to the end whatever happens to the connection, and
// its events are kept ten minutes: asking again with the same id and the number of events already received ("resume")
// sends the rest, then the answer as it goes on, so nothing is written twice and nothing is lost.
const runs = new Map();
const RUN_TTL = 10 * 60 * 1000;
function startRun(id, body) {
  const run = { events: [], done: false, subs: new Set(), at: Date.now() };
  runs.set(id, run);
  for (const [k, r] of runs) if (r.done && Date.now() - r.at > RUN_TTL) runs.delete(k);
  if (runs.size > 300) runs.delete(runs.keys().next().value);
  const push = (o) => { run.events.push(o); for (const s of run.subs) s(o); };
  ask(body, push, () => false)
    .catch((e) => { console.error('ask:', e && e.message); push({ type: 'error', code: (e && e.code) || 'ERROR', message: 'The helper could not answer. Try again.' }); })
    .finally(() => { run.done = true; run.at = Date.now(); for (const s of run.subs) s(null); });
  return run;
}

// The device asking. Render's edge (Cloudflare) sets CF-Connecting-IP / True-Client-IP itself, so callers cannot fake
// them; X-Forwarded-For keeps whatever the caller sent at its start, so only its last entry (added by the proxy) counts.
function safeEqual(a, b) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && require('crypto').timingSafeEqual(x, y);
}

function clientIp(req) {
  const h = req.headers;
  // The askholybible.com proxy (functions/api) reaches us from Cloudflare's own address, so it passes the
  // visitor's address with the shared PROXY_KEY; without the right key the header is ignored.
  const key = process.env.PROXY_KEY;
  if (key && h['x-proxy-key'] && h['x-visitor-ip'] && safeEqual(String(h['x-proxy-key']), key)) return String(h['x-visitor-ip']).trim();
  const cf = String(h['cf-connecting-ip'] || h['true-client-ip'] || '').trim();
  if (cf) return cf;
  const xff = String(h['x-forwarded-for'] || '').split(',').map(s => s.trim()).filter(Boolean);
  return xff.length ? xff[xff.length - 1] : String(req.socket.remoteAddress || 'unknown');
}

const asked = new Map(); // device -> times of its last questions
function allowed(ip) {
  const now = Date.now();
  const recent = (asked.get(ip) || []).filter(t => now - t < 10 * 60 * 1000);
  if (recent.length >= ASK_LIMIT) return false;
  recent.push(now); asked.set(ip, recent);
  if (asked.size > 5000) asked.clear();
  return true;
}

const server = http.createServer(async (req_, res) => {
  // nothing here is a page to show or keep: no sniffing, no framing, no caching, no referrer
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
  const origin = req_.headers.origin;
  if (origin && (LOCAL_ORIGIN.test(origin) || ASK_ORIGINS.includes(origin))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-gemini-key');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Expose-Headers', 'X-Resumable');
    // the browser asks this once, not before every question (one trip less each time on a slow line)
    res.setHeader('Access-Control-Max-Age', '86400');
    res.setHeader('Vary', 'Origin');
  }
  const url = new URL(req_.url, 'http://x');
  if (req_.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  if (req_.method === 'GET' && url.pathname === '/ping') { res.writeHead(204); return res.end(); }
  if (req_.method === 'GET' && (url.pathname === '/' || url.pathname === '/health')) {
    void warm();
    const e = await req('./providers').active().catch(() => ({ id: 'builtin' }));
    // images: AI pictures can be made (the OpenAI key, or else the AI Horde); imagesFast: in seconds (the key)
    const fast = Boolean(await images.imageModel().catch(() => null));
    // voice: a human voice for Listen (the key's voice model)
    const voice = Boolean(await speech.speechModel().catch(() => null));
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: true, engine: e.id, model: e.model || null, images: true, imagesFast: fast, tools: e.id !== 'builtin', voice }));
  }
  // an AI picture to go behind shared verses: { text, ref } -> { image } (a data address) or { job } to ask about
  if (req_.method === 'POST' && url.pathname === '/api/image') return picture(req_, res);
  const jobPath = url.pathname.match(/^\/api\/image\/([0-9a-f]{18})$/);
  if (req_.method === 'GET' && jobPath) {
    try { const r = await images.checkJob(jobPath[1]); res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(r)); }
    catch (e) { res.writeHead(e && e.code === 'GONE' ? 404 : 502, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: 'The picture could not be made. Try again.' })); }
  }
  // a human voice for Listen: { text, lang } -> { url } of the sound, which is then fetched (and can stream)
  if (req_.method === 'POST' && url.pathname === '/api/speech') return voice(req_, res);
  const soundPath = url.pathname.match(/^\/api\/speech\/([0-9a-f]{18})\.mp3$/);
  if (req_.method === 'GET' && soundPath) {
    const audio = speech.sound(soundPath[1]);
    if (!audio) { res.writeHead(404, { 'Content-Type': 'application/json' }); return res.end('{"error":"gone"}'); }
    res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Content-Length': audio.length, 'Cache-Control': 'private, max-age=600' });
    return res.end(audio);
  }
  // the study tools: a chapter quiz, related verses, verses found by meaning
  if (req_.method === 'POST' && url.pathname === '/api/tool') return tool(req_, res);
  if (req_.method !== 'POST' || url.pathname !== '/api/ask') { res.writeHead(404, { 'Content-Type': 'application/json' }); return res.end('{"error":"not found"}'); }
  let raw = '';
  for await (const chunk of req_) { raw += chunk; if (raw.length > 1e6) { res.writeHead(413); return res.end(); } }
  let body;
  try { body = JSON.parse(raw || '{}'); } catch { res.writeHead(400, { 'Content-Type': 'application/json' }); return res.end('{"error":"bad json"}'); }
  if (!body.question || typeof body.question !== 'string' || !body.question.trim()) { res.writeHead(400, { 'Content-Type': 'application/json' }); return res.end('{"error":"question required"}'); }
  const id = typeof body.id === 'string' && /^[\w-]{8,64}$/.test(body.id) ? body.id : null;
  const known = id ? runs.get(id) : null;
  // (taking up an answer already being written asks the AI nothing more: only a new question counts)
  if (!known && !allowed(clientIp(req_))) { res.writeHead(429, { 'Content-Type': 'application/json' }); return res.end('{"error":"too many questions, try again in a few minutes"}'); }
  const gk = String(req_.headers['x-gemini-key'] || '').trim().slice(0, 200);
  body.geminiKey = gk || undefined;
  // (X-Resumable: this answer can be taken up again, so the app goes on with the words it has rather than start again)
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no', ...(id ? { 'X-Resumable': '1' } : {}) });
  let closed = false; res.on('close', () => { closed = true; });
  const send = (o) => { if (!closed) res.write(`data: ${JSON.stringify(o)}\n\n`); };
  // a line every 10 s while nothing else comes, so a slow network or a proxy does not take the quiet stream for a dead one
  const beat = setInterval(() => { if (!closed) res.write(': ·\n\n'); }, 10000);
  try {
    if (!id) await ask(body, send, () => closed);
    else {
      const run = known || startRun(id, body);
      // asked to go on with an answer this server no longer has (it was restarted): the answer starts again
      const resume = Math.max(0, Math.floor(Number(body.resume) || 0));
      if (resume && !known) send({ type: 'restart' });
      await new Promise((done) => {
        for (const o of run.events.slice(known ? resume : 0)) send(o);
        if (run.done) return done();
        const finish = () => { run.subs.delete(sub); done(); };
        const sub = (o) => { if (o) send(o); else finish(); };
        run.subs.add(sub);
        res.on('close', finish);
      });
    }
  }
  catch (e) { if (!e || e.code !== 'CLOSED') { console.error('ask:', e && e.message); send({ type: 'error', code: (e && e.code) || 'ERROR', message: 'The helper could not answer. Try again.' }); } }
  finally { clearInterval(beat); }
  res.end();
});

// ---------- POST /api/tool ----------
// { kind: 'quiz', book, chapter, lang } -> { questions: [{ q, options, answer, verse, why }] }
// { kind: 'related', book, chapter, verse, lang } / { kind: 'meaning', query, lang } -> { verses: [{ book, chapter, verse, text, why }] }
// Every verse named is checked against the Bible text (a reference that does not exist is left out). Kept a day.
const tooled = new Map();
async function tool(req_, res) {
  const json = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (!allowed(clientIp(req_))) return json(429, { error: 'too many questions, try again in a few minutes' });
  let raw = '';
  for await (const chunk of req_) { raw += chunk; if (raw.length > 20000) return json(413, { error: 'too long' }); }
  let b;
  try { b = JSON.parse(raw || '{}'); } catch { return json(400, { error: 'bad json' }); }
  const lang = b.lang === 'en' ? 'en' : 'ar';
  if (!['quiz', 'related', 'meaning'].includes(b.kind)) return json(400, { error: 'unknown tool' });
  const geminiKey = String(req_.headers['x-gemini-key'] || '').trim().slice(0, 200) || undefined;
  // the tools are written by the AI: without an engine there is nothing to give
  const engine = await req('./providers').active({ geminiKey }).catch(() => ({ id: 'builtin' }));
  if (engine.id === 'builtin') return json(503, { error: 'The study tools need the helper’s AI.' });
  const key = JSON.stringify([b.kind, lang, b.book || '', b.chapter || '', b.verse || '', String(b.query || '').trim().toLowerCase(), Number(b.seed) || 0]);
  const hit = tooled.get(key);
  if (hit && Date.now() - hit.at < ANSWER_TTL) return json(200, hit.out);
  try {
    await boot();
    const ai = req('./ai');
    let out;
    if (b.kind === 'quiz') {
      if (!b.book || !(Number(b.chapter) >= 1)) return json(400, { error: 'book and chapter required' });
      if (!(await chapterFile(b.book, Number(b.chapter)))) return json(404, { error: 'no such chapter' });
      const questions = await ai.quiz({ book: b.book, chapter: Number(b.chapter), lang, geminiKey });
      if (!questions) return json(502, { error: 'The quiz could not be made. Try again.' });
      out = { questions };
    } else if (b.kind === 'related' || b.kind === 'meaning') {
      let found;
      if (b.kind === 'related') {
        if (!b.book || !(Number(b.chapter) >= 1) || !(Number(b.verse) >= 1)) return json(400, { error: 'book, chapter and verse required' });
        if (!(await chapterFile(b.book, Number(b.chapter)))) return json(404, { error: 'no such chapter' });
        found = await ai.related({ book: b.book, chapter: Number(b.chapter), verse: Number(b.verse), lang, geminiKey });
      } else {
        const query = String(b.query || '').trim();
        if (!query) return json(400, { error: 'query required' });
        found = await ai.meaning({ query, lang, geminiKey });
      }
      if (!found) return json(404, { error: 'no such verse' });
      // the words of each verse, in the reader's language (a verse that is not there is left out)
      await Promise.all(found.map(v => chapterFile(v.book, v.chapter).catch(() => null)));
      const verses = found.map(v => { const ch = chapters.get(v.book + '.' + v.chapter); const x = ch && ch.verses[v.verse - 1]; return x ? { ...v, text: x[lang] || x.en } : null; }).filter(Boolean);
      out = { verses };
    } else return json(400, { error: 'unknown tool' });
    tooled.set(key, { at: Date.now(), out });
    if (tooled.size > 300) tooled.delete(tooled.keys().next().value);
    return json(200, out);
  } catch (e) {
    console.error('tool:', e && e.message);
    return json(502, { error: 'The helper could not answer. Try again.' });
  }
}

async function voice(req_, res) {
  const json = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (!(await speech.speechModel().catch(() => null))) return json(503, { error: 'the voice is not available' });
  let raw = '';
  for await (const chunk of req_) { raw += chunk; if (raw.length > 20000) return json(413, { error: 'too long' }); }
  let body;
  try { body = JSON.parse(raw || '{}'); } catch { return json(400, { error: 'bad json' }); }
  const text = String(body.text || '').trim().slice(0, 4000);
  if (!text) return json(400, { error: 'text required' });
  if (!speech.allowedSpeech(clientIp(req_))) return json(429, { error: 'too much listening today, try again tomorrow' });
  try { return json(200, { url: `/api/speech/${await speech.speak({ text, lang: body.lang })}.mp3` }); }
  catch (e) { console.error('speech:', e && e.message); return json(502, { error: 'The voice could not be made. Try again.' }); }
}

async function picture(req_, res) {
  const json = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  const fast = await images.imageModel().catch(() => null);
  let raw = '';
  for await (const chunk of req_) { raw += chunk; if (raw.length > 20000) return json(413, { error: 'too long' }); }
  let body;
  try { body = JSON.parse(raw || '{}'); } catch { return json(400, { error: 'bad json' }); }
  const text = String(body.text || '').trim().slice(0, 1500);
  const ref = String(body.ref || '').trim().slice(0, 100);
  if (!text) return json(400, { error: 'text required' });
  if (!images.allowedPicture(clientIp(req_))) return json(429, { error: 'too many pictures today, try again tomorrow' });
  try {
    // with the OpenAI key's image model: the picture itself; otherwise a job on the AI Horde to ask about
    if (fast) return json(200, { image: await images.picture({ text, ref }) });
    const j = await images.startJob({ text, ref });
    return json(200, j.image ? { image: j.image } : { job: j.id });
  } catch (e) { console.error('picture:', e && e.message); return json(502, { error: 'The picture could not be made. Try again.' }); }
}

// Warmed when the server starts (and when it is woken): the data files and the search index read once, so the first
// question after a start or a sleep does not wait for them (about 8 s on the small free server).
let warmed = null;
function warm() {
  warmed = warmed || boot().then(() => searchFor('God love')).then(() => Promise.all([chapterFile('John', 1), commFile('John', 1)])).catch(err => { warmed = null; console.error('warm:', err.message); });
  return warmed;
}

// The free host puts a server to sleep after 15 minutes without a visit, and waking it takes about a minute: a reader's
// question after a quiet spell waited all that time. Where the host gives the server's own address
// (RENDER_EXTERNAL_URL), the server visits itself every 10 minutes through it and stays awake.
const SELF = process.env.KEEP_AWAKE === '0' ? '' : (process.env.RENDER_EXTERNAL_URL || '').replace(/\/$/, '');
if (SELF) setInterval(() => { fetch(`${SELF}/ping`, { signal: AbortSignal.timeout(30000) }).catch((e) => console.error('keep awake:', e.message)); }, 10 * 60 * 1000).unref();

server.listen(PORT, async () => {
  const e = await req('./providers').active();
  console.log(`Bible Helper server on port ${PORT} · engine: ${e.label || e.id} · data: ${API_DIR || API_BASE}${SELF ? ' · kept awake' : ''}`);
  void warm();
});
