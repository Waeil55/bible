// Agape Bible on a static host (GitHub Pages): answers the app's /api/* calls from the JSON files that
// tools/build-static.js wrote under api/, so the same front-end runs with no server. Loaded before the app's scripts,
// and only by the static build (the local server never serves this file).
// What needs a server is left out: recording the Synaxarium (hidden), and measured timings are kept in this browser only.
(function () {
  'use strict';
  const BASE = new URL('.', document.currentScript.src).href; // e.g. https://user.github.io/bible/
  const realFetch = window.fetch.bind(window);
  document.documentElement.classList.add('static-site');
  const css = document.createElement('style');
  css.textContent = '#synRec{display:none!important}'; // recording the day's Synaxarium needs the server to keep the file
  document.head.appendChild(css);

  // the service worker lives in the site's folder, not at the domain's root
  if (navigator.serviceWorker) {
    const reg = navigator.serviceWorker.register.bind(navigator.serviceWorker);
    navigator.serviceWorker.register = (u, o) => reg(typeof u === 'string' && u.startsWith('/') ? BASE + u.slice(1) : u, o);
  }

  // ---------- the static files (a small cache in memory; the service worker keeps them offline) ----------
  const mem = new Map();
  function getJ(rel) {
    if (mem.has(rel)) { const p = mem.get(rel); mem.delete(rel); mem.set(rel, p); return p; }
    const p = realFetch(BASE + 'api/' + rel).then(r => (r.ok ? r.json() : null)).catch(() => null);
    p.then(x => { if (x === null) mem.delete(rel); });
    mem.set(rel, p);
    if (mem.size > 120) mem.delete(mem.keys().next().value);
    return p;
  }
  const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
  const notFound = () => json({ error: 'not found' }, 404);
  const lng = (l) => (l === 'en' ? 'en' : 'ar');
  // the Bible's recordings are in more languages ("de", "zh-Hans"): their own files, or none
  const alng = (l) => (/^[a-z]{2,3}(-[A-Z][a-z]{3})?$/.test(String(l)) ? l : 'ar');
  const enc = encodeURIComponent;

  // ---------- the lib modules run here as they run on the server (bible, commentary, fs and path are stand-ins) ----------
  let config = null, books = null, searchDocs = null;
  const chapters = new Map();   // "Book.c" -> chapter (for the helper)
  const comms = new Map();      // "Book.c" -> { author: { ar, en } }
  const bibleStub = { books: [], getBook: (id) => bibleStub.books.find(b => b.id === id) || null, getChapter: (id, c) => chapters.get(id + '.' + c) || null, publicBooks: () => bibleStub.books };
  // the explanation's plain text (the files keep only its html), made when first needed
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
  // lib/ai.js loads the Claude SDK (used only by the local server); here the reader's own Gemini key is the engine
  class Anthropic { constructor() { throw Object.assign(new Error('Claude is not available on this site'), { code: 'NO_API_KEY' }); } }
  Anthropic.BadRequestError = class extends Error {};
  const processStub = { env: {} };
  const stubs = { fs: fsStub, path: { join: (...a) => a.join('/') }, './bible': bibleStub, './commentary': commStub, '@anthropic-ai/sdk': Anthropic };
  const defs = {
/*__LIB_MODULES__*/
  };
  const loaded = {};
  function req(name) {
    if (stubs[name]) return stubs[name];
    if (!loaded[name]) { const m = { exports: {} }; loaded[name] = m; defs[name](m, m.exports, req, '', processStub); }
    return loaded[name].exports;
  }

  async function boot() {
    if (books) return;
    [config, books] = await Promise.all([getJ('config.json'), getJ('books.json')]);
    bibleStub.books.push(...(books || []));
    Object.assign(commStub.AUTHORS, (config && config.authors) || {});
    req('./answer').setSource(answerSource);
  }

  // What the Bible Helper's own answers (lib/answer.js) read, over this site's files (the server reads data/ through
  // lib/answer-source.js; the functions are the same).
  const verseLists = {};
  const answerSource = {
    chapter: (b, c) => chapterFile(b, c),
    verses: (l) => (verseLists[l] = verseLists[l] || realFetch(BASE + `api/bible-text/${lng(l)}.json`).then(r => r.json()).then(all => {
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
  async function commFile(book, c) {
    const k = book + '.' + Number(c);
    if (!comms.has(k)) { const f = await getJ(`commentary/${enc(book)}/${Number(c)}.json`); if (!f) return null; comms.set(k, f); if (comms.size > 60) comms.delete(comms.keys().next().value); }
    return comms.get(k);
  }
  async function chapterFile(book, c) {
    const k = book + '.' + Number(c);
    if (!chapters.has(k)) { const f = await getJ(`chapter/${enc(book)}/${Number(c)}.json`); if (!f) return null; chapters.set(k, f); }
    return chapters.get(k);
  }

  // the search index: the list of explanations, and the shards of the words in a question
  async function searchFor(q) {
    if (!searchDocs) {
      searchDocs = await getJ('search/docs.json'); if (!searchDocs) return null;
      searchDocs.postings = {};
      req('./search').__setIndex(searchDocs);
    }
    const s = req('./search');
    const shardOf = (t) => { let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0; return h % searchDocs.shards; };
    const need = [...new Set(s.__queryTerms(q).map(shardOf))];
    const parts = await Promise.all(need.map(i => getJ(`search/t/${i}.json`)));
    for (const p of parts) if (p) Object.assign(searchDocs.postings, p);
    return s;
  }

  // ---------- routes ----------
  async function commentaryRoute(book, c) {
    if (!bibleStub.getBook(book) || !(Number(c) >= 0)) return notFound();
    const cm = await commFile(book, c); if (!cm) return json([]);
    return json(Object.keys(commStub.AUTHORS).filter(a => cm[a] && cm[a].ar).map(a => {
      const { ar, en } = cm[a];
      return { author: a, authorName: commStub.AUTHORS[a], book, chapter: Number(c), source: ar.source, ar: { html: ar.html, chars: ar.chars },
        en: en ? { html: en.html, chars: en.chars, source: en.source, sourceName: en.sourceName, translator: en.translator, range: en.range || null } : null };
    }));
  }
  async function verseRoute(book, c, v) {
    if (!bibleStub.getBook(book)) return notFound();
    const cm = await commFile(book, c); if (!cm) return json([]);
    const { segmentFor } = req('./verses');
    return json(Object.keys(commStub.AUTHORS).filter(a => cm[a]).map(a => {
      const { ar, en } = cm[a];
      return { author: a, authorName: commStub.AUTHORS[a], source: ar ? ar.source : null, ar: ar ? segmentFor(ar, v) : null, en: en ? segmentFor(en, v) : null,
        enSource: en ? { source: en.source, sourceName: en.sourceName } : null, hasChapter: { ar: Boolean(ar), en: Boolean(en) } };
    }));
  }

  // The online helper server (helper/server.js, address in helper/url.txt): its AI writes the answer from the same
  // explanations and verses, with the key kept on that server. Unreachable or busy: the answer is made here instead.
  const HELPER_URL = /*__HELPER_URL__*/'';
  async function askHelper(body, geminiKey, signal) {
    if (!HELPER_URL || body.voice) return null;
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 90000);
    if (signal) signal.addEventListener('abort', () => ctl.abort());
    try {
      const r = await realFetch(HELPER_URL + '/api/ask', {
        method: 'POST', signal: ctl.signal,
        headers: { 'Content-Type': 'application/json', ...(geminiKey ? { 'x-gemini-key': geminiKey } : {}) },
        body: JSON.stringify({ question: body.question, book: body.book, chapter: body.chapter, verse: body.verse, lang: body.lang, author: body.author, history: body.history }),
      });
      clearTimeout(t);
      return r.ok && r.body ? new Response(r.body, { headers: { 'Content-Type': 'text/event-stream; charset=utf-8' } }) : null;
    } catch { clearTimeout(t); return null; }
  }

  // The Bible Helper (lib/ai.js, as on the server): with the reader's Gemini key (saved in Settings, public/ai-key.js)
  // Gemini writes the answer from the pastors' explanations; without it, the built-in answers. Streamed like the server.
  async function askRoute(body, signal) {
    const question = String((body && body.question) || '').trim().slice(0, 4000);
    if (!question) return json({ error: 'question required' }, 400);
    const { book, chapter, verse, author, voice } = body;
    const lang = body.lang || (/[؀-ۿ]/.test(question) ? 'ar' : 'en');
    let geminiKey = ''; try { geminiKey = localStorage.getItem('agape-gemini-key') || ''; } catch {}
    const online = await askHelper({ ...body, question, lang }, geminiKey, signal);
    if (online) return online;
    const builtin = req('./builtin');
    // With a key, fetch what the AI engine is given to read (lib/ai.js reads it at once): the open chapter, the verse
    // and chapters named in the question, and the explanations that best match it. The built-in answer
    // (lib/answer.js) fetches what it needs itself, through answerSource.
    const want = [];
    if (book && chapter != null) { want.push([book, Number(chapter)]); await chapterFile(book, chapter).catch(() => null); }
    const tv = builtin.targetVerse({ question, book, chapter, verse });
    if (tv) { want.push([tv.book, tv.chapter]); await chapterFile(tv.book, tv.chapter); }
    if (geminiKey) {
      for (const r of req('./refs').findRefs(question).slice(0, 4)) want.push([r.book, r.chapter]);
      const s = await searchFor(question);
      if (s) for (const l of new Set(['ar', lng(lang)])) for (const d of s.query(question, { limit: 12, lang: l })) want.push([d.book, d.chapter]);
    }
    await Promise.all(want.map(([b, c]) => commFile(b, c)));

    const te = new TextEncoder(); let ctl = null, closed = false;
    const stream = new ReadableStream({ start(c) { ctl = c; }, cancel() { closed = true; } });
    const send = (o) => { if (!closed) ctl.enqueue(te.encode(`data: ${JSON.stringify(o)}\n\n`)); };
    if (signal) signal.addEventListener('abort', () => { closed = true; });
    (async () => {
      try {
        const history = Array.isArray(body.history) ? body.history : [];
        const r = await req('./ai').answer({ question, book, chapter, verse, lang, author, voice: !!voice, history, geminiKey: geminiKey || undefined }, (t) => {
          if (closed) throw Object.assign(new Error('the reader stopped the answer'), { code: 'CLOSED' });
          send({ type: 'delta', text: t });
        });
        send({ type: 'done', sources: r.sources, model: r.model, engine: r.engine, fallback: r.fallback || null });
      } catch (e) {
        if (!e || e.code !== 'CLOSED') { console.warn('helper:', e); send({ type: 'error', code: (e && e.code) || 'ERROR', message: (e && e.message) || String(e) }); }
      }
      if (!closed) { closed = true; ctl.close(); }
    })();
    return new Response(stream, { headers: { 'Content-Type': 'text/event-stream; charset=utf-8' } });
  }

  // Bible text search (lib/pages.js searchBible), over the text of the language asked for.
  const normAr = (s) => s.replace(/[ً-ٰٟـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
  const normEn = (s) => s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ');
  const verseIx = {};
  async function verseIndex(l) {
    if (!verseIx[l]) verseIx[l] = getJ(`bible-text/${l}.json`).then(all => {
      const out = []; const norm = l === 'ar' ? normAr : normEn;
      for (const [book, testament, chs] of all || []) chs.forEach((vs, ci) => vs.forEach((text, vi) => out.push({ book, testament, chapter: ci + 1, verse: vi + 1, text, n: ' ' + norm(text || '') + ' ' })));
      return out;
    });
    return verseIx[l];
  }
  async function bibleSearch(q, lang, limit, testament) {
    const isAr = /[؀-ۿ]/.test(q) || lang === 'ar';
    const norm = isAr ? normAr : normEn;
    const phrases = [...q.matchAll(/"([^"]+)"|«([^»]+)»/g)].map(m => norm(m[1] || m[2]).trim()).filter(Boolean);
    const words = norm(q.replace(/"[^"]+"|«[^»]+»/g, ' ')).split(/\s+/).filter(w => w.length > 1);
    if (!words.length && !phrases.length) return { total: 0, results: [] };
    const results = []; let total = 0;
    for (const v of await verseIndex(isAr ? 'ar' : 'en')) {
      if (testament && v.testament !== testament) continue;
      if (!words.every(w => v.n.includes(w)) || !phrases.every(p => v.n.includes(p))) continue;
      total++;
      if (results.length < limit) results.push({ book: v.book, chapter: v.chapter, verse: v.verse, text: v.text });
    }
    return { total, lang: isAr ? 'ar' : 'en', results };
  }

  // Searching the Bible in another language (lib/languages.js search): over its books' files.
  const normX = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ');
  async function langIndex(code) {
    if (!verseIx[code]) verseIx[code] = getJ('bibles.json').then(async (list) => {
      const l = (list || []).find(x => x.code === code); if (!l) return [];
      const files = await Promise.all(l.books.map(id => realFetch(BASE + `api/text/${enc(code)}/${enc(id)}.json`).then(r => (r.ok ? r.json() : null)).catch(() => null)));
      const out = [];
      for (const f of files) {
        if (!f) continue; const bk = bibleStub.getBook(f.book);
        f.chapters.forEach((vs, ci) => vs.forEach((text, vi) => { if (text) out.push({ book: f.book, testament: bk && bk.testament, chapter: ci + 1, verse: vi + 1, text, n: ' ' + normX(text) + ' ' }); }));
      }
      return out;
    });
    return verseIx[code];
  }
  async function langSearch(code, q, limit, testament) {
    const phrases = [...q.matchAll(/"([^"]+)"|«([^»]+)»|„([^“]+)“/g)].map(m => normX(m[1] || m[2] || m[3]).trim()).filter(Boolean);
    const words = normX(q.replace(/"[^"]+"|«[^»]+»|„[^“]+“/g, ' ')).split(/\s+/).filter(w => w.length > 1 || /[฀-๿　-鿿가-힯]/.test(w));
    if (!words.length && !phrases.length) return { total: 0, lang: code, results: [] };
    const results = []; let total = 0;
    for (const v of await langIndex(code)) {
      if (testament && v.testament !== testament) continue;
      if (!words.every(w => v.n.includes(w)) || !phrases.every(p => v.n.includes(p))) continue;
      total++;
      if (results.length < limit) results.push({ book: v.book, chapter: v.chapter, verse: v.verse, text: v.text });
    }
    return { total, lang: code, results };
  }

  // Daily readings (lib/pages.js readings): a downloaded date has its own file; another date gets the readings of the
  // same Coptic day (the same weekday when possible) from a downloaded year.
  const todayParts = () => { const t = new Date(); return { y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate() }; };
  async function katameros(lang, date) {
    const C = req('./coptic'); const l = lng(lang);
    const g = C.parseIso(date) || todayParts(); const iso = C.iso(g);
    const idx = await getJ(`katameros/${l}/index.json`);
    if (idx && idx.days[iso]) { const f = await getJ(`katameros/${l}/${iso}.json`); if (f) return f; }
    const c = C.toCoptic(g);
    const out = { date: iso, weekday: C.weekday(g), coptic: { ...c, month: C.MONTHS[l][c.m - 1] }, prev: C.iso(C.addDays(g, -1)), next: C.iso(C.addDays(g, 1)),
      range: idx ? idx.range : null, approx: null, title: '', items: [] };
    if (!idx) return out;
    const same = Object.keys(idx.days).filter(d => d !== iso && idx.days[d].r && idx.days[d].key === C.key(c));
    const from = same.find(d => C.weekday(C.parseIso(d)) === C.weekday(g)) || same[0] || null;
    const f = from && await getJ(`katameros/${l}/${from}.json`);
    return f ? { ...out, approx: from, title: f.title, items: f.items } : out;
  }
  // The Synaxarium of a Coptic day (lib/pages.js synaxarium).
  async function synaxarium(lang, p) {
    const C = req('./coptic'); const l = lng(lang);
    const g = C.parseIso(p.get('date')) || todayParts();
    const c = p.get('m') && p.get('d') ? { m: Number(p.get('m')), d: Number(p.get('d')) } : C.toCoptic(g);
    const max = (mm) => (mm === 13 ? 6 : 30);
    if (!(c.m >= 1 && c.m <= 13 && c.d >= 1 && c.d <= max(c.m))) return null;
    const step = (k) => { let mm = c.m, dd = c.d + k; if (dd < 1) { mm = mm === 1 ? 13 : mm - 1; dd = max(mm); } else if (dd > max(mm)) { mm = mm === 13 ? 1 : mm + 1; dd = 1; } return { m: mm, d: dd }; };
    const s = await getJ(`synaxarium/${l}/${C.key(c)}.json`);
    const y = C.toCoptic(g).y; const civil = c.m === 13 && c.d > C.monthDays(y, 13) ? null : C.iso(C.fromCoptic({ y, ...c }));
    const cc = civil ? { ...c, y } : c;
    return { coptic: { ...cc, month: C.MONTHS[l][cc.m - 1] }, date: civil, prev: step(-1), next: step(1), months: C.MONTHS[l], heading: s ? s.heading : '', intro: s ? s.intro : '', saints: s ? s.saints : [] };
  }

  // Timings measured in this browser are kept in this browser (there is no server to keep them for everyone).
  const tKey = (kind, l, id) => `agape-timing:${kind}:${l}:${id}`;
  const localTiming = (kind, l, id) => { try { const s = localStorage.getItem(tKey(kind, l, id)); return s ? JSON.parse(s) : null; } catch { return null; } };
  // the site's own word-by-word timing (tools/timings/align.py) wins over one this browser measured
  const offline = (t) => !!t && t.method === 'align-1';
  function saveTiming(kind, l, id, t) {
    if (!['bible', 'agpeya'].includes(kind) || !t || !Array.isArray(t.starts) || !t.starts.length) return json({ error: 'bad timing' }, 400);
    const rec = { ...t, saved: Date.now() };
    try { localStorage.setItem(tKey(kind, l, id), JSON.stringify(rec)); } catch { /* storage full or blocked: measured again next time */ }
    return json(rec);
  }
  async function chapterAudio(l, book, c) {
    const a = await getJ(`audio/${l}/${enc(book)}/${Number(c)}.json`); if (!a) return null;
    const t = a.url && !offline(a.timing) ? localTiming('bible', l, a.id) : null;
    return t ? { ...a, start: t.start, end: t.end, timing: t.url === a.url ? t : a.timing } : a;
  }
  async function agpeyaAudio(l, id) {
    const a = await getJ(`agpeya-audio/${l}/${enc(id)}.json`); if (!a) return null;
    const t = localTiming('agpeya', l, id);
    return t && t.url === a.url ? { ...a, timing: t } : a;
  }

  const sizes = {};
  const fileSize = (u) => (sizes[u] = sizes[u] || realFetch(u, { method: 'HEAD' }).then(r => Number(r.headers.get('content-length')) || 0).catch(() => { delete sizes[u]; return 0; }));

  async function route(url, method, init) {
    await boot();
    const seg = url.pathname.split('/').slice(2).map(decodeURIComponent); // after "/api/"
    const p = url.searchParams; const [r, a, b, c] = seg;
    if (method === 'POST' && r === 'ask') { let body = {}; try { body = JSON.parse(init.body || '{}'); } catch {} return askRoute(body, init.signal); }
    if (method === 'PUT' && r === 'timing') { let t = null; try { t = JSON.parse(init.body || 'null'); } catch {} return saveTiming(a, alng(b), c, t); }
    if (method !== 'GET' && method !== 'HEAD') return json({ error: 'not available on this site' }, 405);
    switch (r) {
      case 'config': return json(config);
      case 'books': return json(books);
      case 'chapter': { const ch = await chapterFile(a, b); return ch ? json(ch) : notFound(); }
      case 'bibles': return json((await getJ('bibles.json')) || []);
      case 'text': { const x = await getJ(`text/${enc(a)}/${enc(b)}.json`); return x ? json(x) : notFound(); }
      case 'commentary': return commentaryRoute(a, b);
      case 'verse': return verseRoute(a, Number(b), Number(c));
      case 'search': {
        const q = String(p.get('q') || '').trim(); if (!q) return json([]);
        const s = await searchFor(q); return json(s ? s.query(q, { limit: Number(p.get('limit')) || 10 }) : []);
      }
      case 'bible-search': {
        const q = String(p.get('q') || '').trim(); if (!q) return json({ total: 0, results: [] });
        const t = p.get('t'), l = p.get('lang');
        if (l && l !== 'ar' && l !== 'en') return json(await langSearch(l, q, Math.min(500, Number(p.get('limit')) || 100), ['OT', 'NT', 'DC'].includes(t) ? t : null));
        return json(await bibleSearch(q, p.get('lang') === 'en' ? 'en' : 'ar', Math.min(500, Number(p.get('limit')) || 100), ['OT', 'NT', 'DC'].includes(t) ? t : null));
      }
      case 'agpeya': { const x = await getJ(b ? `agpeya/${lng(a)}/${enc(b)}.json` : `agpeya/${lng(a)}.json`); return x ? json(x) : b ? notFound() : json([]); }
      case 'audio': return json(await chapterAudio(alng(a), b, c));
      case 'agpeya-audio': return json(await agpeyaAudio(lng(a), b));
      case 'media': { const x = await getJ(b ? `media/${lng(a)}/${enc(b)}.json` : `media/${lng(a)}.json`); return x ? json(x) : notFound(); }
      case 'katameros': return json(await katameros(a, p.get('date')));
      case 'synaxarium': { const s = await synaxarium(a, p); return s ? json(s) : notFound(); }
      case 'synaxarium-audio': return json(null); // no recordings are kept on this site
      case 'timing': { const site = await getJ(`timing/${enc(a)}/${alng(b)}/${enc(c)}.json`); return json((!offline(site) && localTiming(a, alng(b), c)) || site); }
      case 'audio-proxy': {
        // no server to pass a recording through: read it directly where the recording's site allows it (archive.org does)
        // (www.archive.org redirects without allowing it, so go to archive.org itself; st-takla.org and anchor.fm do not allow it)
        let u; try { u = new URL(String(p.get('u') || '')); } catch { return json({ error: 'not a recording site' }, 400); }
        if (u.protocol !== 'https:' || !['archive.org', 'www.archive.org'].includes(u.host)) return json({ error: 'the recording\'s site does not allow reading it here' }, 502);
        u.host = 'archive.org';
        try {
          const range = new Headers(init.headers || {}).get('range');
          const r = await realFetch(u.href, { headers: range ? { Range: range } : {}, signal: init.signal });
          if (r.status !== 206 || r.headers.get('content-range')) return r;
          // archive.org does not let another site see Content-Range; its size (Content-Length of the whole file) is visible
          const body = await r.arrayBuffer();
          const total = await fileSize(u.href);
          const first = Number((/bytes=(\d+)-/.exec(range) || [])[1] || 0);
          const h = new Headers({ 'Content-Type': r.headers.get('content-type') || 'audio/mpeg', 'Content-Length': String(body.byteLength) });
          if (total) h.set('Content-Range', `bytes ${first}-${first + body.byteLength - 1}/${total}`);
          return new Response(body, { status: 206, headers: h });
        }
        catch (e) { if (e && e.name === 'AbortError') throw e; return json({ error: 'the recording\'s site does not allow reading it here' }, 502); }
      }
      case 'dictionary': { const x = await getJ(b ? `dictionary/${lng(a)}/${enc(b)}.json` : `dictionary/${lng(a)}.json`); return x ? json(x) : notFound(); }
      case 'library': { const x = await getJ(`library/${lng(a)}/${b ? `${enc(b)}/${c ? enc(c) : 'book'}` : 'catalog'}.json`); return x ? json(x) : notFound(); }
      case 'library-index': { const x = await getJ(`library/${lng(a)}/index/${b ? enc(b) : 'meta'}.json`); return x ? json(x) : notFound(); }
      case 'status': return json({ static: true });
      default: return notFound();
    }
  }

  window.fetch = function (input, init) {
    let url; try { url = new URL(typeof input === 'string' || input instanceof URL ? String(input) : input.url, location.href); } catch { return realFetch(input, init); }
    if (url.origin !== location.origin || !url.pathname.startsWith('/api/')) return realFetch(input, init);
    const opts = init || {};
    const method = String(opts.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
    return route(url, method, opts).catch((e) => { if (e && e.name === 'AbortError') throw e; console.warn('static api:', url.pathname, e); return json({ error: String(e && e.message || e) }, 500); });
  };
})();
