// The app's own data against the Bible in this repository (node --test tests/).
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');

process.chdir(path.join(__dirname, '..'));
const bible = require('../lib/bible');

test('every verse of the day exists, with text in Arabic and in English', () => {
  const refs = require('../mobile/src/lib/votd-refs.json');
  assert.ok(refs.length >= 200);
  assert.strictEqual(new Set(refs).size, refs.length, 'no verse twice');
  const bad = [];
  for (const r of refs) {
    const [b, c, v] = r.split('.');
    const ch = bible.getChapter(b, Number(c));
    const verse = ch && ch.verses[Number(v) - 1];
    if (!verse || verse.n !== Number(v) || !String(verse.ar || '').trim() || !String(verse.en || '').trim()) bad.push(r);
  }
  assert.deepStrictEqual(bad, []);
});
