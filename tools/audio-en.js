// English recordings besides Michael Armenta's complete King James reading (tools/build-audio-map.js), all LibriVox
// (public domain), all men, all reading the King James text the app shows:
//   - the four chapters Armenta skipped (EN_NOT_READ in build-audio-map.js): Exodus 22 read by Darren L. Slider,
//     2 Chronicles 4 and 8 by Sundiata, Job 14 by Peter Tucker;
//   - 1-2 Maccabees (KJV Apocrypha) read by "ancientchristian", in place of the Douay-Rheims reading, whose wording is
//     not the app's text.
// Judith, Wisdom, Sirach and Baruch stay Ron Altman's Douay-Rheims: LibriVox has no King James reading of Judith,
// Sirach or Baruch, and its KJV Wisdom is read by an unnamed volunteer whose voice could not be confirmed as a man's.
// Voices checked by pitch over time (Slider ~99 Hz, Sundiata ~120 Hz, Tucker ~145 Hz, ancientchristian ~105 Hz).
// A file holding several chapters gets each chapter's start and end estimated from the length of its text (only the
// chapters wanted are mapped; the others in the file are Armenta's).
//   node tools/audio-en.js          (rewrites only these chapters in data/audio.json)
const fs = require('fs');
const path = require('path');
const bible = require('../lib/bible');

const OUT = path.join(__dirname, '..', 'data', 'audio.json');
const INTRO = 16, OUTRO = 6; // seconds of LibriVox's announcement at the start of a file and "end of section" at its end

const CREDITS = {
  enFill: { name: 'LibriVox — Exodus 22 read by Darren L. Slider, 2 Chronicles 4 and 8 by Sundiata, Job 14 by Peter Tucker (public domain)', url: 'https://librivox.org/2-chronicles-by-king-james-version/' },
  enDeutero: { name: 'LibriVox — Tobit read by Glenn O\'Brien, 1–2 Maccabees by ancientchristian (King James); Judith, Wisdom, Sirach and Baruch from the Douay-Rheims read by Ron Altman (public domain)', url: 'https://librivox.org/1-maccabees-by-king-james-version-kjv/' },
};
// [book, chapter, LibriVox project, section number]
const FILL = [['Exod', 22, 1990, 14], ['2Chr', 4, 5981, 2], ['2Chr', 8, 5981, 3], ['Job', 14, 9792, 14]];
const MACCABEES = { '1Macc': 15171, '2Macc': 15172 };
// [start, end] in seconds where the reader was heard saying "Chapter N" (Whisper base.en with word times over two minutes
// around each estimate, 2026-11-07); a chapter he announces without the word keeps its estimate
const HEARD = {
  'Exod.22': [1188, 1468], '2Chr.4': [22, 309.5], '2Chr.8': [369.5, 617.6],
  '1Macc.1': [14.1, 502.7], '1Macc.2': [502.7, 1021], '1Macc.3': [1021, 1554.8], '1Macc.4': [1554.8, 2073.7], '1Macc.5': [2073.7, 2714],
  '1Macc.6': [16, 618.1], '1Macc.7': [618.1, 1024.1], '1Macc.8': [1024.1, 1372.9], '1Macc.9': [1372.9, 2034.7], '1Macc.10': [2034.7, 2862],
  '1Macc.11': [16, 683.2], '1Macc.12': [683.2, 1155.9], '1Macc.13': [1155.9, 1640.5], '1Macc.14': [1640.5, 2112.3], '1Macc.15': [2112.3, 2525.6], '1Macc.16': [2525.6, 2784],
  '2Macc.1': [16, 334.4], '2Macc.2': [334.4, 627.7], '2Macc.3': [627.7, 1045.7], '2Macc.4': [1045.7, 1556.8], '2Macc.5': [1556.8, 1879],
  '2Macc.6': [16, 364.8], '2Macc.7': [364.8, 823.6], '2Macc.8': [823.6, 1253.4], '2Macc.9': [1253.4, 1621.6], '2Macc.10': [1621.6, 2027],
  '2Macc.11': [16, 369.5], '2Macc.12': [369.5, 936], '2Macc.13': [936, 1217.6], '2Macc.14': [1217.6, 1725.6], '2Macc.15': [1725.6, 2178],
};

const textLen = (id, c) => { const ch = bible.getChapter(id, c); return ch ? ch.verses.reduce((n, v) => n + (v.en || '').length + 12, 40) : 0; };
const https = (u) => u.replace('http://', 'https://');
const project = async (id) => (await (await fetch(`https://librivox.org/api/feed/audiobooks/?id=${id}&format=json&extended=1`)).json()).books[0];
// "Chapters 4-6", "Exodus 17-22", "Chapter 14" -> [from, to]
const chaptersIn = (title) => { const n = (String(title).match(/\d+/g) || []).map(Number); return n.length ? [n[0], n[n.length - 1]] : null; };

// the chapters `want` of a LibriVox section (a file of the chapters from..to) into map.en
function place(map, id, s, want, cr) {
  const [from, to] = chaptersIn(s.title) || []; if (!from) return 0;
  const url = https(s.listen_url); const B = (map.en[id] = map.en[id] || {}); let n = 0;
  if (from === to) { if (want.includes(from)) { B[from] = { url, cr }; n++; } return n; }
  const lens = []; for (let c = from; c <= to; c++) lens.push(textLen(id, c));
  const total = lens.reduce((a, b) => a + b, 0) || 1; const usable = Math.max(1, Number(s.playtime) - INTRO - OUTRO);
  let acc = 0;
  lens.forEach((len, k) => {
    const c = from + k; const start = INTRO + usable * acc / total; acc += len; const end = INTRO + usable * acc / total;
    const [s0, s1] = HEARD[`${id}.${c}`] || [Math.round(start * 10) / 10, Math.round(end * 10) / 10];
    if (want.includes(c)) { B[c] = { url, start: s0, end: s1, cr }; n++; }
  });
  return n;
}

async function addEnglish(map) {
  Object.assign(map.credits, CREDITS); let n = 0;
  for (const [id, c, proj, sec] of FILL) {
    const s = (await project(proj)).sections.find(x => Number(x.section_number) === sec);
    const got = s ? place(map, id, s, [c], 'enFill') : 0;
    if (!got) console.log(`  ? ${id} ${c}: not found in LibriVox project ${proj}`); n += got;
  }
  for (const [id, proj] of Object.entries(MACCABEES)) {
    const book = bible.getBook(id); const all = Array.from({ length: book.chapters }, (_, k) => k + 1);
    map.en[id] = {}; // the Douay-Rheims entries go
    for (const s of (await project(proj)).sections) n += place(map, id, s, all, 'enDeutero');
    if (Object.keys(map.en[id]).length !== book.chapters) console.log(`  ? ${id}: ${Object.keys(map.en[id]).length}/${book.chapters} chapters`);
  }
  return n;
}

module.exports = { addEnglish };

if (require.main === module) (async () => {
  const map = JSON.parse(fs.readFileSync(OUT, 'utf8'));
  const n = await addEnglish(map);
  fs.writeFileSync(OUT, JSON.stringify(map));
  console.log(`English chapters placed: ${n}`);
})();
