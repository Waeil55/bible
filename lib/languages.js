// The Bible in more languages (data/bible/langs, built by tools/fetch-bibles.js), besides the Arabic and English
// of lib/bible.js. Every text is in the app's verse numbering, so verse n of a chapter is the same verse in all of them.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const bible = require('./bible');

const DIR = path.join(__dirname, '..', 'data', 'bible', 'langs');
const index = fs.existsSync(path.join(DIR, 'index.json')) ? JSON.parse(fs.readFileSync(path.join(DIR, 'index.json'), 'utf8')) : [];
const byCode = new Map(index.map(l => [l.code, l]));

// Arabic and English first (lib/bible.js), then the others; each named in its own script and in the app's two languages
const ALL_IDS = bible.books.map(b => b.id);
function list() {
  return [
    { code: 'ar', name: 'العربية', ar: 'العربية', en: 'Arabic', dir: 'rtl', title: 'Smith & Van Dyke', ed: { ar: 'ترجمة فاندايك', en: 'Smith & Van Dyke' }, licence: 'Public domain', books: ALL_IDS },
    { code: 'en', name: 'English', ar: 'الإنجليزية', en: 'English', dir: 'ltr', title: 'King James Version', ed: { ar: 'ترجمة الملك جيمس', en: 'King James Version' }, licence: 'Public domain', books: ALL_IDS },
    ...index.map(({ code, name, ar, en, dir, title, ed, licence, sources, books }) => ({ code, name, ar, en, dir, title, ed, licence, sources, books })),
  ];
}

// one language's whole text, read when first asked for (a few kept in memory)
const cache = new Map();
function load(code) {
  if (cache.has(code)) { const d = cache.get(code); cache.delete(code); cache.set(code, d); return d; }
  if (!byCode.has(code)) return null;
  const f = path.join(DIR, `${code}.json.gz`); if (!fs.existsSync(f)) return null;
  const d = JSON.parse(zlib.gunzipSync(fs.readFileSync(f)).toString('utf8'));
  cache.set(code, d);
  if (cache.size > 4) cache.delete(cache.keys().next().value);
  return d;
}

// a book in one language: { code, book, name, chapters: [[verse, ...], ...] }, or null when the language does not have it
function book(code, id) {
  const d = load(code); if (!d || !d.books[id]) return null;
  return { code, book: id, name: (d.names && d.names[id]) || null, chapters: d.books[id] };
}

// Searching a language's text: compared without accents and vowel marks (Greek, Hebrew, Coptic, Latin letters...).
const norm = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ');
const verseIx = new Map();
function search(code, q, { limit = 100, testament = null } = {}) {
  const d = load(code); if (!d) return { total: 0, lang: code, results: [] };
  if (!verseIx.has(code)) {
    const out = [];
    for (const b of bible.books) (d.books[b.id] || []).forEach((vs, ci) => vs.forEach((text, vi) => { if (text) out.push({ book: b.id, testament: b.testament, chapter: ci + 1, verse: vi + 1, text, n: ' ' + norm(text) + ' ' }); }));
    verseIx.clear(); verseIx.set(code, out); // one language's index at a time
  }
  const phrases = [...q.matchAll(/"([^"]+)"|«([^»]+)»|„([^“]+)“/g)].map(m => norm(m[1] || m[2] || m[3]).trim()).filter(Boolean);
  // words; in a script written without spaces (Chinese, Japanese, Thai) the whole query is one piece of text
  const words = norm(q.replace(/"[^"]+"|«[^»]+»|„[^“]+“/g, ' ')).split(/\s+/).filter(w => w.length > 1 || /[฀-๿　-鿿가-힯]/.test(w));
  if (!words.length && !phrases.length) return { total: 0, lang: code, results: [] };
  const results = []; let total = 0;
  for (const v of verseIx.get(code)) {
    if (testament && v.testament !== testament) continue;
    if (!words.every(w => v.n.includes(w)) || !phrases.every(p => v.n.includes(p))) continue;
    total++;
    if (results.length < limit) results.push({ book: v.book, chapter: v.chapter, verse: v.verse, text: v.text });
  }
  return { total, lang: code, results };
}

module.exports = { list, book, search, has: (code) => byCode.has(code), norm };
