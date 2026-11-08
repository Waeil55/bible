// For tools/timings/align.py: every Arabic and English Bible recording that plays as a plain file (data/audio.json),
// with the chapters it holds, in order, and the verse texts the app shows (so a word's index is the page's word index).
// SoundCloud tracks (played only in SoundCloud's player) and whole-book files (est) are left out.
//   node tools/timings/export.js > recordings.json
const bible = require('../../lib/bible');
const audio = require('../../data/audio.json');

const out = [];
for (const lang of ['ar', 'en']) {
  const byUrl = new Map();
  for (const b of bible.books) {
    for (const [c, a] of Object.entries(audio[lang][b.id] || {})) {
      if (!a.url || a.est) continue;
      const ch = bible.getChapter(b.id, c); if (!ch) continue;
      if (!byUrl.has(a.url)) byUrl.set(a.url, { lang, url: a.url, chapters: [] });
      byUrl.get(a.url).chapters.push({ id: `${b.id}.${c}`, book: b.id, start: a.start ?? null, end: a.end ?? null,
        texts: ch.verses.map(v => (lang === 'ar' ? v.ar : v.en) || '') });
    }
  }
  for (const f of byUrl.values()) { f.chapters.sort((x, y) => (x.start || 0) - (y.start || 0)); out.push(f); }
}
process.stdout.write(JSON.stringify(out));
