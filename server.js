// Agape Bible - Arabic/English Holy Bible reader with Coptic Orthodox commentaries and an AI "Bible Helper" chat.
// All explanations are stored data (the pastors' own Arabic and English texts); AI is used only to answer questions.
require('./lib/env')();
const express = require('express');
const path = require('path');
const fs = require('fs');
const bible = require('./lib/bible');
const commentary = require('./lib/commentary');
const search = require('./lib/search');
const ai = require('./lib/ai');
const verses = require('./lib/verses');
const pages = require('./lib/pages');
const languages = require('./lib/languages');
const dictionary = require('./lib/dictionary');
const media = require('./lib/media');
const library = require('./lib/library');

const PORT = Number(process.env.PORT || 3000);
const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/assets', express.static(path.join(__dirname, 'assets')));

// The phone app (mobile/) asks its questions here (EXPO_PUBLIC_HELPER_URL), so the AI key stays on this server.
// Pages on other sites may call it only from this computer or the home network (the app's web preview), or from
// the origins listed in ASK_ORIGINS. Each device may ask ASK_LIMIT questions per 10 minutes (default 30), so a
// paid key cannot be run up by one caller.
const ASK_ORIGINS = String(process.env.ASK_ORIGINS || 'https://askholybible.com,https://www.askholybible.com,https://agape-bible.onrender.com,https://askholybible.pages.dev').split(',').map(s => s.trim()).filter(Boolean);
const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3})(:\d+)?$/;
app.use('/api/ask', (req, res, next) => {
  const origin = req.get('origin');
  if (origin && (LOCAL_ORIGIN.test(origin) || ASK_ORIGINS.includes(origin))) {
    res.set({ 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Content-Type, x-gemini-key', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' });
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
const ASK_LIMIT = Number(process.env.ASK_LIMIT || 30);
const asked = new Map(); // ip -> times of the last questions
app.use('/api/ask', (req, res, next) => {
  if (req.method !== 'POST') return next();
  const now = Date.now(); const ip = req.ip || 'unknown';
  const recent = (asked.get(ip) || []).filter(t => now - t < 10 * 60 * 1000);
  if (recent.length >= ASK_LIMIT) return res.status(429).json({ error: 'too many questions, try again in a few minutes' });
  recent.push(now); asked.set(ip, recent);
  if (asked.size > 5000) asked.clear();
  next();
});

function sse(res) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.flushHeaders && res.flushHeaders();
  return (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);
}
function errPayload(e) {
  return { type: 'error', code: e.code || e.status || 'ERROR', message: e.message || String(e) };
}

app.get('/api/config', async (req, res) => {
  const bgDir = path.join(__dirname, 'assets');
  const bg = fs.existsSync(bgDir) ? fs.readdirSync(bgDir).find(f => /^background\.(jpe?g|png|webp)$/i.test(f)) : null;
  // the helper always works (built-in answers); `engine` says whether an AI engine is also available
  res.json({ background: bg ? `/assets/${bg}` : null, engine: await ai.status(), authors: commentary.AUTHORS });
});

// The pastors' explanation of one verse (Arabic, and Fr. Malaty's English edition where it has it).
app.get('/api/verse/:book/:chapter/:verse', (req, res) => {
  const ch = Number(req.params.chapter), v = Number(req.params.verse);
  if (!bible.getBook(req.params.book) || !Number.isInteger(ch) || !Number.isInteger(v)) return res.status(404).json({ error: 'not found' });
  res.json(verses.forVerse(req.params.book, ch, v));
});

app.get('/api/books', (req, res) => res.json(bible.publicBooks()));

// The Bible in the other languages: the list (each by its own name), and one book's text in one of them.
// `audio`: how many chapters have a human recording (0: none in that language)
app.get('/api/bibles', (req, res) => res.json(languages.list().map(l => ({ ...l, audio: pages.audioCount(l.code) }))));
app.get('/api/text/:lang/:book', (req, res) => { const b = languages.book(req.params.lang, req.params.book); b ? res.json(b) : res.status(404).json({ error: 'not found' }); });

app.get('/api/chapter/:book/:chapter', (req, res) => {
  const ch = bible.getChapter(req.params.book, req.params.chapter);
  if (!ch) return res.status(404).json({ error: 'not found' });
  ch.commentaryChapters = commentary.available(req.params.book);
  res.json(ch);
});

app.get('/api/commentary/:book/:chapter', (req, res) => {
  const ch = Number(req.params.chapter);
  if (!bible.getBook(req.params.book) || !Number.isInteger(ch) || ch < 0) return res.status(404).json({ error: 'not found' });
  res.json(commentary.getChapter(req.params.book, ch));
});

// The Bible Helper: Q&A grounded in the stored commentaries, streamed.
app.post('/api/ask', async (req, res) => {
  const { question, book, chapter, verse, lang, author, voice, history } = req.body || {};
  if (!question || typeof question !== 'string' || !question.trim()) return res.status(400).json({ error: 'question required' });
  const send = sse(res);
  try {
    // x-gemini-key: the reader's own Gemini key, saved in the app on their device (public/ai-key.js); never stored here
    const geminiKey = String(req.get('x-gemini-key') || '').trim().slice(0, 200) || undefined;
    const r = await ai.answer({ question: question.trim().slice(0, 4000), book, chapter, verse, lang, author, voice: !!voice, history: Array.isArray(history) ? history : [], geminiKey }, (t) => {
      if (res.destroyed) throw Object.assign(new Error('the reader stopped the answer'), { code: 'CLOSED' }); // stop writing a closed answer
      send({ type: 'delta', text: t });
    });
    send({ type: 'done', sources: r.sources, model: r.model, engine: r.engine, fallback: r.fallback || null });
  } catch (e) {
    if (e.code === 'CLOSED') return res.end();
    console.error('ask:', e.message);
    send(errPayload(e));
  }
  res.end();
});

app.get('/api/search', (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.json([]);
  res.json(search.query(q, { limit: Number(req.query.limit) || 10 }));
});

// The Agpeya (Coptic book of hours), Arabic or English.
app.get('/api/agpeya/:lang', (req, res) => res.json(pages.agpeyaIndex(req.params.lang)));
app.get('/api/agpeya/:lang/:id', (req, res) => { const h = pages.agpeyaHour(req.params.lang, req.params.id); h ? res.json(h) : res.status(404).json({ error: 'not found' }); });

// Human-read recordings: where the chapter (or Agpeya hour) is in which file.
app.get('/api/audio/:lang/:book/:chapter', (req, res) => res.json(pages.chapterAudio(req.params.lang, req.params.book, Number(req.params.chapter))));
app.get('/api/agpeya-audio/:lang/:id', (req, res) => res.json(pages.agpeyaAudio(req.params.lang, req.params.id)));
// Hymns and sermons (lib/media.js): the categories and albums, and one album's recordings.
app.get('/api/media/:lang', (req, res) => res.json(media.index(req.params.lang)));
app.get('/api/media/:lang/:album', (req, res) => { const a = media.album(req.params.lang, req.params.album); a ? res.json(a) : res.status(404).json({ error: 'not found' }); });

// The day's readings (Coptic Katameros) and the Synaxarium. `date` is the reader's own civil date (YYYY-MM-DD).
app.get('/api/katameros/:lang', (req, res) => res.json(pages.readings(req.params.lang, req.query.date)));
app.get('/api/synaxarium/:lang', (req, res) => { const s = pages.synaxarium(req.params.lang, req.query); s ? res.json(s) : res.status(404).json({ error: 'not found' }); });
// The day's Synaxarium read aloud and recorded in the app: the audio is the request body, the duration and the
// paragraph marks come in the query (?duration=seconds&marks=[{i,t}]).
app.use('/recordings/synaxarium', express.static(pages.REC_DIR, { maxAge: '1y' }));
app.get('/api/synaxarium-audio/:lang/:m/:d', (req, res) => res.json(pages.synaxRecording(req.params.lang, req.params.m, req.params.d)));
app.put('/api/synaxarium-audio/:lang/:m/:d', express.raw({ type: 'audio/*', limit: '120mb' }), (req, res) => {
  try {
    let marks = []; try { marks = JSON.parse(req.query.marks || '[]'); } catch {}
    res.json(pages.saveSynaxRecording(req.params.lang, req.params.m, req.params.d, req.get('content-type'), req.body, { duration: req.query.duration, marks }));
  } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});
// Timings of the recordings (where each verse starts), measured by the app and kept here.
app.get('/api/timing/:kind/:lang/:id', (req, res) => res.json(pages.getTiming(req.params.kind, req.params.lang, req.params.id)));
app.put('/api/timing/:kind/:lang/:id', express.json({ limit: '2mb' }), (req, res) => {
  try { res.json(pages.saveTiming(req.params.kind, req.params.lang, req.params.id, req.body)); } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
});
// A recording from one of the recordings' sites, passed through so the app can measure it (the sites allow no cross-site reads).
app.get('/api/audio-proxy', async (req, res) => {
  const u = String(req.query.u || '');
  if (!pages.audioAllowed(u)) return res.status(400).json({ error: 'not a recording site' });
  try {
    // a part of the file (Range), so the app can read just the stretch it needs from a long recording
    const range = /^bytes=\d*-\d*$/.test(req.get('range') || '') ? req.get('range') : null;
    const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 AgapeBibleApp/1.0', ...(range ? { Range: range } : {}) }, redirect: 'follow' });
    if (!r.ok || !r.body) return res.status(502).json({ error: 'HTTP ' + r.status });
    res.status(r.status === 206 ? 206 : 200);
    res.set('Content-Type', r.headers.get('content-type') || 'audio/mpeg');
    if (r.headers.get('content-length')) res.set('Content-Length', r.headers.get('content-length'));
    if (r.headers.get('content-range')) res.set('Content-Range', r.headers.get('content-range'));
    res.set('Cache-Control', 'no-store');
    const body = require('stream').Readable.fromWeb(r.body).on('error', () => res.end());
    body.pipe(res);
    res.on('close', () => { if (!res.writableFinished) body.destroy(); }); // the app stopped reading
  } catch (e) { if (!res.headersSent) res.status(502).json({ error: e.message }); }
});
app.delete('/api/synaxarium-audio/:lang/:m/:d', (req, res) => res.json({ deleted: pages.deleteSynaxRecording(req.params.lang, req.params.m, req.params.d) }));

// The church books Library: catalogue, a book, a chapter, and the word index (meta, or one shard).
app.get('/api/library/:lang', (req, res) => res.json(library.catalog(req.params.lang)));
app.get('/api/library/:lang/:book', (req, res) => { const b = library.book(req.params.lang, req.params.book); b ? res.json(b) : res.status(404).json({ error: 'not found' }); });
app.get('/api/library/:lang/:book/:n', (req, res) => { const c = library.chapter(req.params.lang, req.params.book, req.params.n); c ? res.json(c) : res.status(404).json({ error: 'not found' }); });
app.get('/api/library-index/:lang', (req, res) => res.json(library.index(req.params.lang).meta));
app.get('/api/library-index/:lang/:shard', (req, res) => { const s = library.index(req.params.lang).shards[Number(req.params.shard)]; s ? res.json(s) : res.status(404).json({ error: 'not found' }); });

// Search the Bible text (all words, or a quoted phrase).
app.get('/api/bible-search', (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.json({ total: 0, results: [] });
  if (languages.has(req.query.lang)) return res.json(languages.search(req.query.lang, q, { limit: Math.min(500, Number(req.query.limit) || 100), testament: ['OT', 'NT', 'DC'].includes(req.query.t) ? req.query.t : null }));
  res.json(pages.searchBible(q, { lang: req.query.lang === 'en' ? 'en' : 'ar', limit: Math.min(500, Number(req.query.limit) || 100), testament: ['OT', 'NT', 'DC'].includes(req.query.t) ? req.query.t : null }));
});

// The Bible dictionary: the index of one language (loaded once by the app), and one entry.
app.get('/api/dictionary/:lang', (req, res) => { const j = dictionary.index(req.params.lang); j ? res.type('json').send(j) : res.status(404).json({ error: 'not found' }); });
app.get('/api/dictionary/:lang/:id', (req, res) => { const e = dictionary.entry(req.params.lang, req.params.id); e ? res.json(e) : res.status(404).json({ error: 'not found' }); });

app.get('/api/status', async (req, res) => res.json({ commentary: commentary.stats(), index: search.status(), engine: await ai.status() }));

app.listen(PORT, async () => {
  console.log(`Ask Holy Bible running at http://localhost:${PORT}`);
  const e = await ai.status();
  console.log(`Bible Helper: ${e.engine === 'builtin' ? 'built-in answers from the stored explanations (no AI needed)' : e.label}`);
  // Warm the search index in the background.
  setTimeout(() => { try { const s = search.status(); console.log(`search index: ${s.docs} commentary chapters, ${s.terms} terms`); } catch (e) { console.warn('index:', e.message); } }, 50);
  setTimeout(() => { try { for (const l of ['ar', 'en']) console.log(`library index (${l}): ${library.index(l).meta.docs.length} chapters`); } catch (e) { console.warn('library index:', e.message); } }, 100);
  // the Bible Helper's word index of the dictionary entries
  setTimeout(() => { try { for (const l of ['ar', 'en']) dictionary.textIndex(l); } catch (e) { console.warn('dictionary index:', e.message); } }, 150);
});
