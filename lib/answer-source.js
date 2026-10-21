// Where the Bible Helper's own answers (lib/answer.js) read from on the server: the files under data/, through
// lib/bible.js, commentary.js, search.js, dictionary.js and library.js. The static site gives lib/answer.js the same
// functions over its JSON files (tools/static/static-api.js).
const bible = require('./bible');
const commentary = require('./commentary');

module.exports = function nodeSource() {
  const search = require('./search');
  const dictionary = require('./dictionary');
  const library = require('./library');
  const verses = {}, dicts = {};
  return {
    chapter: (b, c) => bible.getChapter(b, c),
    // every verse of the Bible in one language: [{ b, c, v, t }]
    verses(L) {
      if (!verses[L]) {
        const out = [];
        for (const b of bible.books) for (let c = 1; c <= b.chapters; c++) { const ch = bible.getChapter(b.id, c); if (ch) for (const v of ch.verses) if (v[L]) out.push({ b: b.id, c, v: v.n, t: v[L] }); }
        verses[L] = out;
      }
      return verses[L];
    },
    commentary: (L, a, b, c) => commentary.read(L, a, b, c),
    passages: (q, o) => search.passages(q, { ...o, read: commentary.read }),
    dict: (L) => (dicts[L] = dicts[L] || JSON.parse(dictionary.index(L) || 'null')),
    dictEntry: (L, id) => dictionary.entry(L, id),
    dictMeta: (L) => dictionary.textIndex(L).meta,
    dictShard: (L, i) => dictionary.textIndex(L).shards[i],
    libCatalog: (L) => library.catalog(L),
    libMeta: (L) => library.index(L).meta,
    libShard: (L, i) => library.index(L).shards[i],
    libBook: (L, id) => library.book(L, id),
    libChapter: (L, id, n) => library.chapter(L, id, n),
  };
};
