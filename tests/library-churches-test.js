// The Library's shelves for the other churches (Catholic, Evangelical, hymns) and the Coptic-language book.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const C = require('../tools/free-library-catalog');
const { LETTERS, RESPONSES, PRAYERS } = require('../tools/build-coptic-book');

const LIB = path.join(__dirname, '..', 'data', 'library');
const catalog = (lang) => JSON.parse(fs.readFileSync(path.join(LIB, lang, 'catalog.json'), 'utf8'));

test('the other churches have their shelves, each with books', () => {
  const cat = catalog('en');
  for (const id of ['free-catholic', 'free-evangelical', 'free-hymns']) {
    const k = cat.categories.find((c) => c.id === id);
    assert.ok(k, `${id} is in the catalog`);
    const n = k.sections.reduce((s, x) => s + x.books.length, 0);
    assert.ok(n >= 5, `${id} has books (${n})`);
  }
});

test('every book on those shelves is free of copyright: each named person died long enough ago', () => {
  const cat = catalog('en');
  const last = C.lastDeath();
  for (const [id, b] of Object.entries(cat.books)) {
    if (!['free-catholic', 'free-evangelical', 'free-hymns'].includes(b.cat)) continue;
    const book = JSON.parse(fs.readFileSync(path.join(LIB, 'en', id, 'book.json'), 'utf8'));
    const years = [...book.pd.matchAll(/\(d\. (\d+)( BC)?\)/g)].map((m) => Number(m[1]) * (m[2] ? -1 : 1));
    assert.ok(years.length, `${id} names its people`);
    for (const y of years) assert.ok(y <= last, `${id}: died ${y}, after ${last}`);
  }
});

test('the rules keep out polemics and other religions on the new shelves', () => {
  const row = (o) => ({ Type: 'Text', Language: 'en', LoCC: 'BX', Title: 'A book', Subjects: 'Christian life', ...o });
  assert.strictEqual(C.otherShelfOf(row({ Authors: 'Spurgeon, C. H., 1834-1892' })), 'free-evangelical');
  assert.strictEqual(C.otherShelfOf(row({ Authors: 'Newman, John Henry, 1801-1890' })), 'free-catholic');
  assert.strictEqual(C.otherShelfOf(row({ Authors: 'Watts, Isaac, 1674-1748', Subjects: 'Hymns, English' })), 'free-hymns');
  assert.strictEqual(C.otherShelfOf(row({ Authors: 'Spurgeon, C. H., 1834-1892', Subjects: 'Anti-Catholicism; Controversial literature' })), null);
  assert.strictEqual(C.otherShelfOf(row({ Authors: 'Smith, Joseph, 1805-1844' })), null);
  assert.strictEqual(C.otherShelfOf(row({ Authors: 'Lewis, C. S., 1898-1963' })), null);
});

test('the Coptic-language book is in both languages, first in the Library', () => {
  assert.strictEqual(LETTERS.length, 32);
  assert.ok(RESPONSES.length >= 10 && PRAYERS.length >= 3);
  for (const lang of ['ar', 'en']) {
    const cat = catalog(lang);
    assert.strictEqual(cat.categories[0].id, 'coptic-language');
    const book = JSON.parse(fs.readFileSync(path.join(LIB, lang, 'coptic-language', 'book.json'), 'utf8'));
    assert.strictEqual(book.ch.length, 3);
    const alphabet = JSON.parse(fs.readFileSync(path.join(LIB, lang, 'coptic-language', '1.json'), 'utf8')).html;
    for (const [cap] of LETTERS) assert.ok(alphabet.includes(cap), `${lang}: letter ${cap}`);
    // only the tags the app's reader shows
    for (let n = 1; n <= 3; n++) {
      const html = JSON.parse(fs.readFileSync(path.join(LIB, lang, 'coptic-language', `${n}.json`), 'utf8')).html;
      assert.deepStrictEqual([...new Set(html.match(/<\/?([a-z0-9]+)/g).map((t) => t.replace(/[</]/g, '')))].filter((t) => !['p', 'b', 'br', 'h3'].includes(t)), []);
    }
  }
});
