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

module.exports = { LANGS, index, entry, shardFiles, DIR };
