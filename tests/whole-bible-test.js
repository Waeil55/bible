// The whole Bible, chapter by chapter: every book and chapter the app lists, in Arabic and English and in every other
// language, is there, with words in it and nothing left over from the files it was made from.
const test = require('node:test');
const assert = require('node:assert');

const bible = require('../lib/bible');
const languages = require('../lib/languages');

const LEFTOVER = /<\/?[a-zA-Z][^>]*>|&[a-zA-Z]+;|&#\d+;|\\[a-zA-Z]+\d*\b|(^|\s)(undefined|NaN|null)(\s|$)|\{\{|\}\}|�/;
// known and looked at: words that really are in the text and look like a leftover to the pattern above
const KNOWN_LEFTOVERS = new Set();

test('the Bible has all 73 books and 1,326 chapters', () => {
  assert.strictEqual(bible.books.length, 73);
  assert.strictEqual(bible.books.reduce((n, b) => n + b.chapters, 0), 1326);
  assert.strictEqual(bible.books.filter((b) => b.testament === 'OT').length, 39);
  assert.strictEqual(bible.books.filter((b) => b.testament === 'NT').length, 27);
  assert.strictEqual(bible.books.filter((b) => b.testament === 'DC').length, 7);
});

test('every chapter has every verse, in Arabic and English, with nothing left over', () => {
  const problems = [];
  let verses = 0;
  const gaps = { ar: 0, en: 0 };
  for (const b of bible.books) {
    for (let c = 1; c <= b.chapters; c++) {
      const ch = bible.getChapter(b.id, c);
      if (!ch) { problems.push(`${b.id} ${c}: no chapter`); continue; }
      if (ch.book.id !== b.id || ch.chapter !== c) problems.push(`${b.id} ${c}: says it is ${ch.book.id} ${ch.chapter}`);
      if (!ch.verses.length) problems.push(`${b.id} ${c}: no verses`);
      ch.verses.forEach((v, i) => {
        verses++;
        const where = `${b.id} ${c}:${v.n}`;
        if (v.n !== i + 1) problems.push(`${where}: out of order (place ${i + 1})`);
        for (const lang of ['ar', 'en']) {
          const text = (v[lang] || '').trim();
          if (!text) {
            // the sources of the Deuterocanon differ in length: the reader shows only the verses a language has
            if (b.testament === 'DC') { gaps[lang]++; continue; }
            problems.push(`${where}: no ${lang}`);
            continue;
          }
          if (LEFTOVER.test(text) && !KNOWN_LEFTOVERS.has(`${where} ${lang}`)) problems.push(`${where} ${lang}: ${text.slice(0, 70)}`);
        }
        if (v.ar && /[A-Za-z]{2}|\[|\]/.test(v.ar)) problems.push(`${where}: an editor's marks in the Arabic: ${v.ar.slice(0, 70)}`);
        if (v.en && /[؀-ۿ]/.test(v.en)) problems.push(`${where}: Arabic letters in the English: ${v.en.slice(0, 70)}`);
      });
    }
  }
  console.log(`  checked ${verses} verses; in the Deuterocanon, verses only one language has: ${gaps.en} without English, ${gaps.ar} without Arabic`);
  assert.deepStrictEqual(problems.slice(0, 40), []);
  assert.ok(verses >= 31102, `${verses} verses`);
});

test('every other language opens for every book it lists, and lines up with the Bible', () => {
  const list = languages.list();
  assert.ok(list.length >= 28, `${list.length} versions`);
  const problems = [];
  const report = [];
  for (const l of list) {
    if (l.code === 'ar' || l.code === 'en') continue;
    assert.ok(l.licence, `${l.code}: its licence`);
    let chapters = 0;
    let filled = 0;
    let total = 0;
    let off = 0;
    for (const id of l.books) {
      const b = languages.book(l.code, id);
      const base = bible.getBook(id);
      if (!b) { problems.push(`${l.code} ${id}: does not open`); continue; }
      if (!base) { problems.push(`${l.code} ${id}: no such book`); continue; }
      if (b.chapters.length > base.chapters) problems.push(`${l.code} ${id}: ${b.chapters.length} chapters, the Bible has ${base.chapters}`);
      b.chapters.forEach((vs, i) => {
        chapters++;
        const own = bible.getChapter(id, i + 1);
        if (own && vs.length && vs.length > own.verses.length) off++;
        vs.forEach((text, j) => {
          total++;
          if ((text || '').trim()) filled++;
          if (text && LEFTOVER.test(text)) problems.push(`${l.code} ${id} ${i + 1}:${j + 1}: ${text.slice(0, 60)}`);
        });
      });
    }
    report.push(`${l.code}: ${l.books.length} books, ${chapters} chapters, ${filled}/${total} verses${off ? `, ${off} chapters longer than the Bible's` : ''}`);
    if (filled < total * 0.9) problems.push(`${l.code}: only ${filled} of ${total} verses have words`);
  }
  console.log('  ' + report.join('\n  '));
  assert.deepStrictEqual(problems.slice(0, 40), []);
});
