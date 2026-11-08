// The Bible study data and the free books: complete, pointing only at real verses, and from sources free of copyright.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const STUDY = path.join(ROOT, 'data', 'study');
const read = (rel) => JSON.parse(fs.readFileSync(path.join(STUDY, rel), 'utf8'));
const books = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'books.json'), 'utf8'));
const canon = books.filter((b) => b.testament !== 'DC');
const kjv = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'bible', 'en_kjv.json'), 'utf8'));
const counts = Object.fromEntries(canon.map((b, i) => [b.id, kjv[i].chapters.map((c) => c.length)]));
const REF = /^([^.]+)\.(\d+)\.(\d+)(?:-(?:(\d+)\.)?(\d+))?$/;

function assertReal(ref, where) {
  const m = REF.exec(ref);
  assert.ok(m, `${where}: ${ref} is not a reference`);
  const b = counts[m[1]];
  assert.ok(b, `${where}: ${ref}: no such book`);
  const c = +m[2];
  assert.ok(c >= 1 && c <= b.length, `${where}: ${ref}: no such chapter`);
  assert.ok(+m[3] >= 1 && +m[3] <= b[c - 1], `${where}: ${ref}: no such verse`);
  const endC = m[4] ? +m[4] : c;
  const endV = m[5] ? +m[5] : +m[3];
  assert.ok(endC >= 1 && endC <= b.length && endV >= 1 && endV <= b[endC - 1], `${where}: ${ref}: the range ends outside the chapter`);
}

test('every chapter has its study files, and every reference points at a real verse', () => {
  let refs = 0;
  let verses = 0;
  let english = 0;
  for (const b of canon) {
    counts[b.id].forEach((count, i) => {
      const c = i + 1;
      const r = read(`refs/${b.id}/${c}.json`);
      const w = read(`words/${b.id}/${c}.json`);
      for (const [v, groups] of Object.entries(r.v)) {
        assert.ok(+v >= 1 && +v <= count, `${b.id} ${c}: refs for verse ${v}`);
        for (const [, list] of groups) for (const ref of list) { assertReal(ref, `${b.id} ${c}:${v}`); refs++; }
      }
      for (let v = 1; v <= count; v++) {
        verses++;
        if (w.e[v]) english++;
      }
      assert.strictEqual(!!w.g, b.testament === 'NT', `${b.id} ${c}: the Greek belongs to the New Testament`);
    });
  }
  assert.strictEqual(verses, 31102);
  assert.strictEqual(english, verses, 'every verse has its numbered English');
  assert.ok(refs > 290000, `${refs} cross-references`);
});

test('the numbered words carry no leftover marks', () => {
  for (const [b, c] of [['Gen', 1], ['Ps', 119], ['Isa', 53], ['Matt', 5], ['John', 3], ['Rom', 8], ['Rev', 22]]) {
    const w = read(`words/${b}/${c}.json`);
    for (const text of [...Object.values(w.e), ...Object.values(w.g || {})]) {
      assert.ok(!/[\\|¶]/.test(text.replace(/\{[^}]*\}/g, '')), `${b} ${c}: ${text.slice(0, 80)}`);
      assert.ok(!/\{[^}|]*\}/.test(text), `${b} ${c}: a word with no number: ${text.slice(0, 80)}`);
    }
  }
});

test('the dictionary explains the words people look for', () => {
  const lookup = read('lexicon/english.json');
  assert.ok(lookup.love.includes('G26'), 'love -> agape');
  assert.ok(lookup.love.includes('H157'), 'love -> aheb');
  const agape = read('lexicon/G/0.json')[26];
  assert.strictEqual(agape.w, 'ἀγάπη');
  assert.match(agape.d, /love/);
  const elohim = read('lexicon/H/4.json')[430];
  assert.match(elohim.x, /elohiym/);
  assert.match(elohim.d, /gods/);
  const uses = read('uses/H/4.json')[430];
  assert.ok(uses.n > 2000);
  assert.ok(uses.v.length <= 500);
  uses.v.slice(0, 50).forEach((r) => assertReal(r, 'H430'));
});

test('the topics open, and their references are real', () => {
  const { names, featured } = read('topics/index.json');
  assert.ok(names.length > 5000);
  assert.ok(featured.length >= 50);
  for (const [n, ar] of featured) {
    assert.ok(names[n], `featured topic ${n}`);
    assert.match(ar, /[؀-ۿ]/);
  }
  const faith = names.indexOf('Faith');
  const lines = read(`topics/${Math.floor(faith / 100)}.json`)[faith];
  assert.ok(lines.length > 5);
  let seen = 0;
  for (const line of lines) for (const piece of line) if (piece.startsWith('#')) { assertReal(piece.slice(1), 'Faith'); seen++; }
  assert.ok(seen > 100);
});

test('every study source is public domain', () => {
  const { sources } = read('about.json');
  assert.ok(sources.length >= 5);
  for (const s of sources) assert.strictEqual(s.licence, 'Public domain', s.t);
});

test('the published site puts the study files where the app asks for them', () => {
  // the app reads <data host>/api/study/... (mobile/src/lib/study.ts through its api/ base); the static build must
  // copy data/study there, as it writes every other data file under api/
  const app = fs.readFileSync(path.join(ROOT, 'mobile', 'src', 'lib', 'study.ts'), 'utf8');
  assert.match(app, /getJSON<[^>]+>\(`study\/refs\//, 'the app asks for study/... under its api base');
  const build = fs.readFileSync(path.join(ROOT, 'tools', 'build-static.js'), 'utf8');
  const copy = /copyDir\(path\.join\(ROOT, 'data', 'study'\), path\.join\(OUT, ([^)]*)\)\)/.exec(build);
  assert.ok(copy, 'build-static copies data/study');
  assert.strictEqual(copy[1].replace(/\s/g, ''), "'api','study'", `data/study is published at ${copy[1]}, not api/study`);
});

test('every free book says why it is free, and opens', () => {
  const lib = path.join(ROOT, 'data', 'library', 'en');
  const catalog = JSON.parse(fs.readFileSync(path.join(lib, 'catalog.json'), 'utf8'));
  const free = Object.keys(catalog.books).filter((id) => id.startsWith('free-'));
  assert.ok(free.length >= 150, `${free.length} free books`);
  const listed = new Set(catalog.categories.flatMap((k) => k.sections.flatMap((s) => s.books)));
  const year = new Date().getFullYear();
  for (const id of free) {
    assert.ok(listed.has(id), `${id} is on a shelf`);
    const b = JSON.parse(fs.readFileSync(path.join(lib, id, 'book.json'), 'utf8'));
    assert.ok(b.pd, `${id}: why it is free`);
    assert.ok(b.src && /^https:\/\//.test(b.src), `${id}: where it came from`);
    assert.ok(b.ch.length >= 1, `${id}: has chapters`);
    // every named person's death year, where it is given, is long enough ago
    for (const m of b.pd.matchAll(/\(d\. (\d{4})\)/g)) assert.ok(+m[1] <= year - 71, `${id}: ${b.pd}`);
    assert.ok(fs.existsSync(path.join(lib, id, `${b.ch.length}.json`)), `${id}: its last chapter`);
  }
  for (const k of catalog.categories.filter((c) => c.id.startsWith('free-'))) assert.ok(k.note, `${k.id} says the books come from every tradition`);
});

test('the timeline: every event in both languages, in order, and its verses real in both', () => {
  const bible = require(path.join(ROOT, 'lib', 'bible'));
  const tl = read('timeline.json');
  // the Arabic and English Deuterocanon are numbered differently in places (1 Maccabees 1 runs three verses apart),
  // so a reference there shows the right verse in both only once someone has read it in both: add it here after that
  const DC_READ = new Set(['1Macc.1.1', '1Macc.2.27', '1Macc.4.56', '2Macc.6.2', '2Macc.6.30', '2Macc.7.9']);
  const dc = new Set(books.filter((b) => b.testament === 'DC').map((b) => b.id));
  const ids = new Set();
  let last = -Infinity;
  let events = 0;
  for (const era of tl.eras) {
    assert.ok(era.id && !ids.has(era.id), `era id ${era.id}`);
    ids.add(era.id);
    assert.ok(era.en && era.ar && era.events.length, `era ${era.id}`);
    for (const e of era.events) {
      const where = `${era.id}: ${e.en}`;
      events++;
      for (const k of ['en', 'ar', 'enNote', 'arNote']) assert.ok(typeof e[k] === 'string' && e[k].trim(), `${where}: ${k}`);
      assert.ok(/[؀-ۿ]/.test(e.ar) && /[؀-ۿ]/.test(e.arNote), `${where}: the Arabic is Arabic`);
      assert.ok(e.from === undefined || e.from === 'tradition' || e.from === 'history', `${where}: from`);
      assert.ok(e.refs.length || e.from === 'history', `${where}: the Bible's verses for it`);
      if (e.y !== undefined) {
        assert.ok(Number.isInteger(e.y) && e.y !== 0, `${where}: year`);
        assert.ok(e.y >= last, `${where}: ${e.y} comes after ${last}`);
        last = e.y;
      }
      if (e.y2 !== undefined) assert.ok(e.y !== undefined && e.y2 > e.y && e.y2 !== 0 && (e.y2 < 0) === (e.y < 0), `${where}: span`);
      for (const ref of e.refs) {
        const m = REF.exec(ref);
        assert.ok(m, `${where}: ${ref}`);
        if (dc.has(m[1])) assert.ok(DC_READ.has(ref), `${where}: ${ref} has not been read in both languages`);
        else assertReal(ref, where);
        const ch = bible.getChapter(m[1], +m[2]);
        const endC = m[4] ? +m[4] : +m[2];
        assert.strictEqual(endC, +m[2], `${where}: ${ref}: keep a reference inside one chapter`);
        const hi = m[5] ? +m[5] : +m[3];
        const vs = ch.verses.filter((v) => v.n >= +m[3] && v.n <= hi);
        assert.strictEqual(vs.length, hi - +m[3] + 1, `${where}: ${ref}: every verse there`);
        for (const v of vs) assert.ok(v.en && v.en.trim() && v.ar && v.ar.trim(), `${where}: ${ref}: ${v.n} in both languages`);
      }
    }
  }
  assert.ok(events >= 100, `${events} events`);
});
