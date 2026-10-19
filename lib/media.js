// Hymns and sermons: the catalogue of human recordings (men's voices) built by tools/build-media-map.js.
// The files stream from their own sites (st-takla.org, archive.org); the app keeps only the lists.
// Every answer is in one language: Arabic titles for the Arabic app, English titles for the English app.
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', 'data', 'media', 'catalog.json');
let cat = null;
const load = () => cat || (cat = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : { categories: [], albums: {}, people: {}, groups: {}, sources: {} });
const lng = (l) => (l === 'en' ? 'en' : 'ar');
const total = (a) => a.tracks.reduce((s, t) => s + (t.d || 0), 0);

// categories, each with its albums (no tracks)
function index(lang) {
  const c = load(), l = lng(lang);
  return {
    categories: c.categories.map(k => ({
      id: k.id, title: k[l],
      albums: k.albums.map(id => c.albums[id]).filter(Boolean).map(a => ({
        id: a.id, title: a[l], by: (c.people[a.by] || {})[l] || '', group: a.group ? (c.groups[a.group] || {})[l] || null : null,
        lang: a.lang, count: a.tracks.length, duration: total(a),
      })),
    })),
  };
}

// one album with its tracks
function album(lang, id) {
  const c = load(), l = lng(lang), a = c.albums[id];
  if (!a) return null;
  const k = c.categories.find(x => x.id === a.cat) || {};
  const s = c.sources[a.src] || {};
  return {
    id: a.id, cat: a.cat, catTitle: k[l] || '', title: a[l], by: (c.people[a.by] || {})[l] || '', lang: a.lang, duration: total(a),
    source: { name: s[l] || '', url: s.url || '', licence: (s.licence || {})[l] || '' },
    tracks: a.tracks.map((t, i) => ({ n: i + 1, title: t[l], url: t.url, d: t.d || null, by: t.by ? (c.people[t.by] || {})[l] || '' : '' })),
  };
}

module.exports = { index, album, load };
