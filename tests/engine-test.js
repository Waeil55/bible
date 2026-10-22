// The Bible Helper's built-in engine over this repository's data (node --test tests/).
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');

process.chdir(path.join(__dirname, '..'));
const { segmentFor } = require('../lib/verses');
const builtin = require('../lib/builtin');
const answerer = require('../lib/answer');
const { findRefs } = require('../lib/refs');
const citeCheck = require('../lib/cite-check');
const answerSource = require('../lib/answer-source');

test('a verse before the first marked verse gets the opening of the explanation', () => {
  const rec = { html: '<p>' + 'Opening words about verse one. '.repeat(20) + '</p><p>verse two</p>', verseIndex: [{ at: 0, v: [2] }] };
  rec.verseIndex[0].at = rec.html.indexOf('<p>verse two');
  const seg = segmentFor(rec, 1);
  assert.ok(seg, 'a segment');
  assert.deepStrictEqual(seg.verses, [1, 1]);
  assert.match(seg.html, /Opening words/);
  assert.strictEqual(segmentFor({ html: '<p>x</p>', verseIndex: [] }, 1), null);
});

test('references are read in both languages', () => {
  const en = findRefs('Read John 3:16 and Genesis 1');
  // (in the Bible's order)
  assert.deepStrictEqual(en.map(r => [r.book, r.chapter, r.verse || null]), [['Gen', 1, null], ['John', 3, 16]]);
  const ar = findRefs('اقرأ يوحنا 3: 16');
  assert.deepStrictEqual(ar.map(r => [r.book, r.chapter, r.verse]), [['John', 3, 16]]);
});

test('a quoted verse and an unquoted one are both found', async () => {
  for (const q of ['What does "I am the true vine" mean?', 'ما معنى أنا الكرمة الحقيقية؟']) {
    const r = await builtin.answer({ question: q, lang: /[؀-ۿ]/.test(q) ? 'ar' : 'en' });
    assert.ok(r.sources.some(s => s.kind === 'bible' && s.book === 'John' && s.chapter === 15 && s.verse === 1), q);
  }
});

test('a follow-up ("فسر", "explain more") explains the verse asked about before, in its own language', async () => {
  const history = [{ role: 'user', content: 'What does "I am the true vine" mean?' }];
  const fu = await answerer.followUpVerse('فسر', history, 'ar');
  assert.deepStrictEqual(fu, { book: 'John', chapter: 15, verse: 1 });
  assert.strictEqual(answerer.followUpQuestion(fu, 'ar'), 'فسر يوحنا 15: 1');
  assert.strictEqual(answerer.followUpQuestion(fu, 'en'), 'explain John 15:1');
  assert.strictEqual(await answerer.followUpVerse('فسر', [], 'ar'), null);
  assert.strictEqual(await answerer.followUpVerse('Who wrote Hebrews?', history, 'en'), null);
});

test('common words do not pass for a verse ("who is the holy spirit" goes to the dictionary)', async () => {
  const r = await builtin.answer({ question: 'who is the holy spirit?', lang: 'en' });
  assert.ok(r.sources.length > 0);
  assert.strictEqual(r.sources[0].kind, 'dict');
});

test('every answer is in the language of the question', async () => {
  for (const [q, l] of [['How many years did Methuselah live?', 'en'], ['كم سنة عاش متوشالح؟', 'ar']]) {
    const r = await builtin.answer({ question: q, lang: l });
    if (l === 'en') assert.ok(!/[؀-ۿ]/.test(r.text), 'no Arabic in an English answer');
    else assert.ok(/[؀-ۿ]/.test(r.text), 'Arabic answer');
    assert.match(r.text, l === 'en' ? /nine hundred sixty and nine|969/ : /تسع م[ئا]ة|969/);
  }
});

test('a verse quoted a few words after its reference is checked too ("In John 15:1, He says, “…”")', async () => {
  const src = answerSource();
  const en = await citeCheck.check('In John 15:1, He says, “I am the true vine, And My Father is the vinedresser.” The Father cares for it.', 'en', src);
  assert.match(en.text, /“I am the true vine, and my Father is the husbandman\.” The Father/);
  const ar = await citeCheck.check('في يوحنا 15: 1 يقول الرب: «أنا الكرمة الحقيقية وأبي هو الفلاح الماهر»', 'ar', src);
  assert.match(ar.text, /الكرّام»/);
  // another verse quoted after a full stop is not taken for the reference's own words
  const other = 'John 15:1 shows the Father as the vinedresser. Elsewhere Paul says, “For to me to live is Christ, and to die is gain.”';
  assert.strictEqual((await citeCheck.check(other, 'en', src)).text, other);
});

test('an answer keeps to one script: a Hebrew word in an Arabic answer is taken out', () => {
  assert.strictEqual(citeCheck.oneLanguage('فلا يستقيم ذلك. לכן فوجود النبوات ليس دليل تحريف.', 'ar'), 'فلا يستقيم ذلك. فوجود النبوات ليس دليل تحريف.');
  assert.strictEqual(citeCheck.oneLanguage('الكلمة (λόγος) كان الله.', 'ar'), 'الكلمة كان الله.');
  assert.strictEqual(citeCheck.oneLanguage('المسيح (يوحنا 1: 1) هو الكلمة.', 'ar'), 'المسيح (يوحنا 1: 1) هو الكلمة.');
});
