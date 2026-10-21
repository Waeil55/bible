// The Bible dictionaries (built by tools/fetch-dictionary.js): the index of a language, and one entry at a time.
//   data/dictionary/<lang>/index.json      { name, source, letters, count, rows: [[id, headword, keys, letter]] }
//   data/dictionary/<lang>/e/<shard>.json  { id: { t: title, h: light html, s?: source page } }
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', 'data', 'dictionary');
const LANGS = ['ar', 'en'];
const lang = (l) => (l === 'ar' ? 'ar' : 'en');
// which file holds an entry (the same rule as in tools/fetch-dictionary.js)
const shardOf = (l, id) => (l === 'ar' ? id.split('_')[0] : id[0]).toUpperCase();

const indexes = {};
function indexFile(l) { return path.join(DIR, lang(l), 'index.json'); }
function index(l) {
  l = lang(l);
  if (!(l in indexes)) indexes[l] = fs.existsSync(indexFile(l)) ? fs.readFileSync(indexFile(l), 'utf8') : null;
  return indexes[l]; // the JSON text, sent as it is
}
const shards = new Map();
function entry(l, id) {
  l = lang(l); id = String(id || '');
  if (!/^[\w-]{1,40}$/.test(id)) return null;
  const k = l + '/' + shardOf(l, id);
  if (!shards.has(k)) {
    const f = path.join(DIR, l, 'e', shardOf(l, id) + '.json');
    shards.set(k, fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {});
    if (shards.size > 40) shards.delete(shards.keys().next().value);
  }
  const e = shards.get(k)[id];
  return e ? { id, ...e } : null;
}
function shardFiles(l) { const d = path.join(DIR, lang(l), 'e'); return fs.existsSync(d) ? fs.readdirSync(d).filter(f => f.endsWith('.json')) : []; }

// A word index over the entries' text, for the Bible Helper ("who was the first king of Israel?" finds the entry that
// says it). The same form as the Library's index (lib/library.js): docs = entry ids, shards of word -> entries as gaps
// in base 36; names = the Arabic entries that are the name of a person or a place (NAME_ENTRY; English answers find
// names by their capital letters).
// Built on first use; tools/build-static.js writes it for the static site.
const textIndexes = {};
// an entry on a person or a place: "اسم عبري معناه …", "(داود المرنم …) اسم …", "ومعنى الاسم …", "مدينة …"
const NAME_ENTRY = /اسم|معنى|معني|^(\([^)]*\))?\s*(مدينة|قرية|جبل|نهر|بحر|بلدة|أرض)/;
function textIndex(l) {
  l = lang(l);
  if (textIndexes[l]) return textIndexes[l];
  const { words, key, shardOf, SHARDS } = require('./library');
  const docs = [], names = [], post = new Map();
  for (const f of shardFiles(l)) {
    const all = JSON.parse(fs.readFileSync(path.join(DIR, l, 'e', f), 'utf8'));
    for (const [id, e] of Object.entries(all)) {
      const d = docs.length; docs.push(id);
      const text = (e.h || '').replace(/<[^>]+>/g, ' ');
      if (l === 'ar' && NAME_ENTRY.test(text.replace(/[ً-ْـ]/g, '').trim().slice(0, 90))) names.push(d);
      for (const w of new Set(words((e.t || '') + ' ' + text).map(key))) { let p = post.get(w); if (!p) post.set(w, p = []); p.push(d); }
    }
  }
  const shards = Array.from({ length: SHARDS }, () => ({}));
  for (const [w, p] of post) { let last = 0; shards[shardOf(w)][w] = p.map(d => { const g = (d - last).toString(36); last = d; return g; }).join(','); }
  return (textIndexes[l] = { meta: { shards: SHARDS, docs, names }, shards });
}

module.exports = { LANGS, index, entry, shardFiles, textIndex, DIR };
