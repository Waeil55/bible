// The church books Library (data/library/<lang>/, made by tools/fetch-library.js): the catalogue, the books and their
// chapters, and a word index for searching inside the books. The index is cut into shards by word, so the app fetches
// only the shards of the words it looks for: the same files on the server and on the static site (tools/build-static.js).
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', 'data', 'library');
const lng = (l) => (l === 'en' ? 'en' : 'ar');
const SHARDS = 256;

const catalogs = {};
function catalog(lang) {
  lang = lng(lang);
  if (!catalogs[lang]) {
    const f = path.join(DIR, lang, 'catalog.json');
    catalogs[lang] = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : { lang, categories: [], books: {} };
  }
  return catalogs[lang];
}
const known = (lang, id) => typeof id === 'string' && Object.prototype.hasOwnProperty.call(catalog(lang).books, id);
function book(lang, id) {
  if (!known(lang, id)) return null;
  return JSON.parse(fs.readFileSync(path.join(DIR, lng(lang), id, 'book.json'), 'utf8'));
}
function chapter(lang, id, n) {
  n = Number(n);
  if (!known(lang, id) || !Number.isInteger(n) || n < 1) return null;
  const f = path.join(DIR, lng(lang), id, `${n}.json`);
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
}

// ---------- the word index ----------
// Words are compared without Arabic diacritics, with the alef / ya / ta-marbuta forms unified, and English in lower case
// without accents (public/library.js does the same to the words searched for).
const norm = (s) => s.normalize('NFKD').replace(/[̀-ًͯ-ٰٟـ]/g, '').toLowerCase()
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
const words = (s) => norm(s).match(/[a-z0-9]{2,}|[ء-ي]{2,}/g) || [];
// the form a word is indexed under: Arabic without the article and what joins it (ال، وال، بال، فال، كال، لل),
// English without a plural or possessive s
const key = (w) => {
  if (/^[a-z0-9]+$/.test(w)) return w.length > 3 ? w.replace(/(?:'s|s)$/, '') : w;
  const m = /^(وال|بال|فال|كال|لل|ال)(.{2,})$/.exec(w); return m ? m[2] : w;
};
const shardOf = (w) => { let h = 0; for (let i = 0; i < w.length; i++) h = (h * 31 + w.charCodeAt(i)) >>> 0; return h % SHARDS; };
const plain = (h) => h.replace(/<br>/g, '\n').replace(/<\/(p|h3)>/g, '\n').replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

// docs: [bookId, chapter] per chapter; each shard maps a word (its key) to the chapters holding it, as gaps between chapter
// numbers in base 36 ("0,3,1z"). Every word is kept (in this library even the commonest words, such as "Christ", are
// searched for); `common` stays for words to leave out, none at present.
const indexes = {};
function index(lang) {
  lang = lng(lang);
  if (indexes[lang]) return indexes[lang];
  const cat = catalog(lang);
  const docs = [], post = new Map();
  for (const c of cat.categories) for (const s of c.sections) for (const id of s.books) {
    const b = book(lang, id); if (!b) continue;
    b.ch.forEach((ch, i) => {
      const d = docs.length; docs.push([id, i + 1]);
      const x = chapter(lang, id, i + 1);
      for (const w of new Set(words(b.t + ' ' + ch.t + ' ' + (x ? plain(x.html) : '')).map(key))) { let p = post.get(w); if (!p) post.set(w, p = []); p.push(d); }
      // the words of the chapter's title also under "^word" (the Bible Helper looks for a chapter on the question's
      // subject: "معمودية الأطفال", "Paedobaptism (Infant Baptism)")
      for (const w of new Set(words(ch.t).map(key))) { let p = post.get('^' + w); if (!p) post.set('^' + w, p = []); p.push(d); }
    });
  }
  const shards = Array.from({ length: SHARDS }, () => ({}));
  const common = [];
  for (const [w, p] of post) {
    let last = 0; shards[shardOf(w)][w] = p.map(d => { const g = (d - last).toString(36); last = d; return g; }).join(',');
  }
  return (indexes[lang] = { meta: { shards: SHARDS, docs, common }, shards });
}

module.exports = { catalog, book, chapter, index, SHARDS, words, key, shardOf };
