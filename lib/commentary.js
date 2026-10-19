// Access to the collected Coptic Orthodox commentaries on disk.
//   data/commentary/ar/<author>/<Book>/<chapter>.json  - crawled Arabic originals
//   data/commentary/en/<author>/<Book>/<chapter>.json  - the pastor's own published English edition (tools/build-malaty-en.js, tools/crawl-shenouda.js)
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', 'data', 'commentary');
// aka: words that name the pastor in a question ("what does Pope Shenouda say…"), lower case
const AUTHORS = {
  malaty: { id: 'malaty', ar: 'القمص تادرس يعقوب ملطي', en: 'Fr. Tadros Yacoub Malaty', short: { ar: 'القمص تادرس يعقوب ملطي', en: 'Fr. Tadros Y. Malaty' }, aka: ['ملطي', 'malaty'] },
  fekry: { id: 'fekry', ar: 'القمص أنطونيوس فكري', en: 'Fr. Antonious Fekry', short: { ar: 'القمص أنطونيوس فكري', en: 'Fr. Antonious Fekry' }, aka: ['فكري', 'fekry', 'fikry'] },
  encyclopedia: { id: 'encyclopedia', ar: 'الموسوعة الكنسية لتفسير الكتاب المقدس (كنيسة مارمرقس بمصر الجديدة)', en: 'Church Encyclopedia of Bible Commentary (St. Mark Church, Heliopolis)', short: { ar: 'الموسوعة الكنسية', en: 'Church Encyclopedia' }, aka: ['الموسوعة', 'encyclopedia'] },
  makarios: { id: 'makarios', ar: 'الأنبا مكاريوس الأسقف العام', en: 'H.G. Bishop Makarios', short: { ar: 'الأنبا مكاريوس', en: 'Bishop Makarios' }, aka: ['مكاريوس', 'makarios', 'macarius'] },
  yoannes: { id: 'yoannes', ar: 'القمص يوأنس الأنبا بولا', en: 'Fr. Yoannes Anba Bola', short: { ar: 'القمص يوأنس الأنبا بولا', en: 'Fr. Yoannes Anba Bola' }, aka: ['يوأنس', 'يوانس', 'yoannes'] },
  lamey: { id: 'lamey', ar: 'القمص داود لمعي', en: 'Fr. Dawood Lamey', short: { ar: 'القمص داود لمعي', en: 'Fr. Dawood Lamey' }, aka: ['لمعي', 'lamey', 'lamie'] },
  fayez: { id: 'fayez', ar: 'القمص يوحنا فايز زخاري', en: 'Fr. Youhanna Fayez Zakhary', short: { ar: 'القمص يوحنا فايز', en: 'Fr. Youhanna Fayez' }, aka: ['فايز', 'زخاري', 'fayez', 'zakhary'] },
  shenouda: { id: 'shenouda', ar: 'قداسة البابا شنوده الثالث', en: 'H.H. Pope Shenouda III', short: { ar: 'البابا شنوده الثالث', en: 'Pope Shenouda III' }, aka: ['شنوده', 'شنودة', 'shenouda', 'shenoda'] },
};

function file(lang, author, book, chapter) {
  return path.join(ROOT, lang, author, book, `${chapter}.json`);
}

function read(lang, author, book, chapter) {
  const f = file(lang, author, book, chapter);
  if (!fs.existsSync(f)) return null;
  try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; }
}

function write(lang, author, book, chapter, record) {
  const f = file(lang, author, book, chapter);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(record));
}

// All commentary entries for a chapter: Arabic original plus English cache state.
function getChapter(book, chapter) {
  const out = [];
  for (const author of Object.keys(AUTHORS)) {
    const ar = read('ar', author, book, chapter);
    if (!ar) continue;
    const en = read('en', author, book, chapter);
    out.push({
      author, authorName: AUTHORS[author], book, chapter: Number(chapter),
      source: ar.source, ar: { html: ar.html, chars: ar.text.length },
      en: en ? { html: en.html, chars: (en.text || '').length, source: en.source, sourceName: en.sourceName, translator: en.translator, range: en.range || null } : null,
    });
  }
  return out;
}

function available(book) {
  // which chapters have commentary for a book (any author)
  const set = new Set();
  for (const author of Object.keys(AUTHORS)) {
    const dir = path.join(ROOT, 'ar', author, book);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) if (f.endsWith('.json')) set.add(Number(f.slice(0, -5)));
  }
  return [...set].sort((a, b) => a - b);
}

// Cheap fingerprint of the stored explanations (file count + newest change), without reading the files.
function fingerprint() {
  let count = 0, newest = 0;
  for (const lang of ['ar', 'en']) {
    const base = path.join(ROOT, lang);
    if (!fs.existsSync(base)) continue;
    for (const author of fs.readdirSync(base)) {
      const adir = path.join(base, author);
      if (!fs.statSync(adir).isDirectory()) continue;
      for (const book of fs.readdirSync(adir)) {
        const bdir = path.join(adir, book);
        if (!fs.statSync(bdir).isDirectory()) continue;
        for (const f of fs.readdirSync(bdir)) { if (!f.endsWith('.json')) continue; count++; newest = Math.max(newest, fs.statSync(path.join(bdir, f)).mtimeMs); }
      }
    }
  }
  return `${count}:${Math.round(newest)}`;
}

// Iterate all English (pastor's own edition) documents.
function* allEnglish() { yield* allLang('en'); }

// Iterate all Arabic commentary documents (used by the search index builder).
function* allArabic() { yield* allLang('ar'); }

function* allLang(lang) {
  const base = path.join(ROOT, lang);
  if (!fs.existsSync(base)) return;
  for (const author of fs.readdirSync(base)) {
    const adir = path.join(base, author);
    if (!fs.statSync(adir).isDirectory()) continue;
    for (const book of fs.readdirSync(adir)) {
      const bdir = path.join(adir, book);
      if (!fs.statSync(bdir).isDirectory()) continue;
      for (const f of fs.readdirSync(bdir)) {
        if (!f.endsWith('.json')) continue;
        let rec;
        try { rec = JSON.parse(fs.readFileSync(path.join(bdir, f), 'utf8')); } catch { continue; } // file still being written
        if (!rec || typeof rec.text !== 'string') continue;
        yield { lang, author, book, chapter: Number(f.slice(0, -5)), text: rec.text, html: rec.html, mtime: fs.statSync(path.join(bdir, f)).mtimeMs };
      }
    }
  }
}

function stats() {
  let docs = 0, chars = 0; const perAuthor = {};
  for (const d of allArabic()) { docs++; chars += d.text.length; perAuthor[d.author] = (perAuthor[d.author] || 0) + 1; }
  return { docs, chars, perAuthor };
}

module.exports = { AUTHORS, read, write, getChapter, available, allArabic, allEnglish, fingerprint, stats };
