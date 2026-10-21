// The human-read recordings of the Bible in the app's other languages (data/bible/langs), for data/audio.json.
// Only men's voices, and only the translation the app shows in that language. Each reader was checked by voice:
// pitch (autocorrelation F0; men read at ~85-165 Hz) and, where the pitch was high, the formants (vocal tract
// length; every man measured had F3 below ~2750 Hz, every woman above ~2900 Hz). Sections by other readers of the
// same projects (most of them women) are left out by the list of readers below.
//   Latin: LibriVox, the Clementine Vulgate read by Roberto Lionello ("bedwere"), still being recorded; his own copy
//          of the finished sections on archive.org (public domain by LibriVox's rule, as he says there). Genesis to
//          Psalm 93 (Vulgate numbers), Tobit, Judith, Esther 1-8 (his Esther 9-16 holds the Greek additions, which
//          the app's text does not have).
//   Hebrew: LibriVox Genesis read by Israel Radvinsky (public domain), and the Tanakh read by Rabbi Dan Be'eri
//          (archive.org, CC BY-SA 3.0, one file per book; only the books he narrated: his sung ones are left out).
//   Spanish (Reina-Valera 1909): LibriVox; John and Romans 1-14 read by arturo, 1 Chronicles by Marreran,
//          Isaiah 53-60 by Rodrigo Hinojosa.
//   German (Luther 1912): LibriVox; Matthew and John read by Christian Al-Kadi, Romans to Philemon (not
//          1-2 Corinthians, Philippians, Colossians) by DomBombadil.
//   Dutch (Statenvertaling): LibriVox; John and Revelation read by sv1637.
//   Chinese (Union Version, both scripts): LibriVox Matthew; the parts a man reads (chapters 12-23 and 26-28).
// A file holding several chapters gets each chapter's start and end estimated from the length of its text; the app
// then measures the recording the first time it plays (except `est`: a whole book in one file, hours long, which
// the browser cannot measure; the estimate stays). `lv`: a LibriVox file (a spoken announcement opens it).
//   node tools/audio-langs.js          (rewrites only these languages in data/audio.json)
const fs = require('fs');
const path = require('path');
const bible = require('../lib/bible');
const languages = require('../lib/languages');

const OUT = path.join(__dirname, '..', 'data', 'audio.json');
const LV_INTRO = 16, LV_OUTRO = 6; // seconds of LibriVox's announcement at the start of a file and "end of section" at its end

const CREDITS = {
  la: { name: 'LibriVox — Biblia Sacra juxta Vulgatam Clementinam, read by Roberto Lionello (public domain)', url: 'https://archive.org/details/Vulgata_Clementina' },
  he: { name: 'Tanakh read by Rabbi Dan Be\'eri — archive.org (CC BY-SA 3.0)', url: 'https://archive.org/details/TanakhAudioRecordingByRabbiDanBeeri-BookByBook' },
  heLv: { name: 'LibriVox — Bible (Hebrew) Genesis, read by Israel Radvinsky (public domain)', url: 'https://librivox.org/the-bible-the-book-of-genesis/' },
  es: { name: 'LibriVox — Reina-Valera 1909, read by arturo, Marreran and Rodrigo Hinojosa (public domain)', url: 'https://librivox.org/el-evangelio-segun-san-juan-version-reina-valera/' },
  de: { name: 'LibriVox — Lutherbibel 1912, read by Christian Al-Kadi and DomBombadil (public domain)', url: 'https://librivox.org/bible-lu1912-nt-01-matthaeus-0903/' },
  nl: { name: 'LibriVox — Statenvertaling, read by sv1637 (public domain)', url: 'https://librivox.org/bible-sv-nt-04-het-evangelie-van-johannes-by-statenvertaling/' },
  zh: { name: 'LibriVox — 和合本 Gospel of Matthew, the chapters a man reads (public domain)', url: 'https://archive.org/details/gospel_matthew_chinese_1007_librivox' },
};

// a chapter's weight in a file: its letters (not vowel marks, cantillation or spaces), plus a little for "Chapter N"
const letters = (s) => (String(s || '').match(/[\p{L}\p{N}]/gu) || []).length;
function chapterWeight(lang, id, c) {
  const b = languages.book(lang, id); const vs = (b && b.chapters[c - 1]) || [];
  const n = vs.reduce((a, v) => a + letters(v) + 3, 0);
  return n ? n + 12 : 0;
}
const secsOf = (x) => { const s = String(x || ''); if (!s.includes(':')) return Number(s) || 0; return s.split(':').map(Number).reduce((a, v) => a * 60 + v, 0); };
const https = (u) => u.replace(/^http:\/\//, 'https://');

// one file -> its chapters in map[lang][id]: a file of one chapter plays whole; a file of several, each its estimated part
function addFile(map, lang, id, from, to, url, secs, o) {
  const book = bible.getBook(id); if (!book || from < 1 || to > book.chapters || to < from) return 0;
  const extra = { cr: o.cr, ...(o.lv ? { lv: 1 } : {}), ...(o.est ? { est: 1 } : {}) };
  const L = (map[lang] = map[lang] || {}); const B = (L[id] = L[id] || {});
  if (from === to && !o.est) { B[from] = { url, ...extra }; return 1; }
  const w = []; for (let c = from; c <= to; c++) w.push(chapterWeight(o.textLang || lang, id, c));
  const tot = w.reduce((a, b) => a + b, 0) || 1;
  const intro = o.intro || 0, usable = Math.max(1, secs - intro - (o.outro || 0));
  let acc = 0;
  w.forEach((x, k) => {
    const start = intro + usable * acc / tot; acc += x; const end = intro + usable * acc / tot;
    B[from + k] = { url, start: Math.round(start * 10) / 10, end: Math.round(end * 10) / 10, ...extra };
  });
  return w.length;
}

const getJson = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`${r.status} ${u}`); return r.json(); };
const lvBook = async (id) => (await getJson(`https://librivox.org/api/feed/audiobooks/?id=${id}&format=json&extended=1`)).books[0];
const iaFiles = async (item) => ((await getJson(`https://archive.org/metadata/${item}`)).files || []);
// "Capítulo 01", "1 - Kapitel 01 bis 03", "Caps 53 y 54", "Hoofdstuk 1", "Chapter 12-13" -> [from, to]
function chaptersIn(title) {
  const n = (String(title).replace(/^\d+\s*-\s*/, '').match(/\d+/g) || []).map(Number); return n.length ? [n[0], n[n.length - 1]] : null;
}

// LibriVox projects: [project id, book, readers whose sections are used]
const LV_PROJECTS = {
  es: [[1795, 'John', ['arturo']], [2701, 'Rom', ['arturo']], [16449, '1Chr', ['Marreran']], [10282, 'Isa', ['Rodrigo Hinojosa']]],
  de: [[2952, 'Matt', ['Christian Al-Kadi']], [4037, 'John', ['Christian Al-Kadi']]],
  nl: [[11674, 'John', ['sv1637']], [11937, 'Rev', ['sv1637']]],
};
// DomBombadil's Pauline letters (Luther 1912), titled by book: "Römer 1-5", "Galater", "1. Thessalonicher"
const DE_PAUL = { 'römer': 'Rom', galater: 'Gal', epheser: 'Eph', '1. thessalonicher': '1Thess', '2. thessalonicher': '2Thess', '1. timotheus': '1Tim', '2. timotheus': '2Tim', titus: 'Titus', philemon: 'Phlm' };
// the Vulgate's book names in Roberto Lionello's titles ("Liber Primus Regum 1-8")
const LA_BOOKS = [
  [/genesis/i, 'Gen'], [/exodus/i, 'Exod'], [/leviticus/i, 'Lev'], [/numeri/i, 'Num'], [/deuteronom/i, 'Deut'], [/josue/i, 'Josh'], [/judicum/i, 'Judg'], [/ruth/i, 'Ruth'],
  [/primus regum/i, '1Sam'], [/secundus regum/i, '2Sam'], [/tertius regum/i, '1Kgs'], [/quartus regum/i, '2Kgs'], [/primus paralipomenon/i, '1Chr'], [/secundus paralipomenon/i, '2Chr'],
  [/esdr/i, 'Ezra'], [/nehemi/i, 'Neh'], [/tobi/i, 'Tob'], [/judith/i, 'Jdt'], [/esther/i, 'Esth'], [/\bjob\b/i, 'Job'], [/psalm/i, 'Ps'], [/proverbi/i, 'Prov'],
  [/ecclesiastes\b/i, 'Eccl'], [/canticum/i, 'Song'], [/sapienti/i, 'Wis'], [/ecclesiasticus/i, 'Sir'], [/isai/i, 'Isa'], [/jeremi/i, 'Jer'], [/lamentation/i, 'Lam'], [/baruch/i, 'Bar'],
  [/ezechiel/i, 'Ezek'], [/daniel/i, 'Dan'], [/osee/i, 'Hos'], [/joel/i, 'Joel'], [/amos/i, 'Amos'], [/abdi/i, 'Obad'], [/jonas/i, 'Jonah'], [/mich/i, 'Mic'], [/nahum/i, 'Nah'],
  [/habacuc/i, 'Hab'], [/sophoni/i, 'Zeph'], [/agg/i, 'Hag'], [/zachari/i, 'Zech'], [/malachi/i, 'Mal'], [/primus machab/i, '1Macc'], [/secundus machab/i, '2Macc'],
];
// Vulgate (Greek) psalm numbers -> the app's (Hebrew): 9 is 9-10, 113 is 114-115, 114-115 are 116, 146-147 are 147
function psalmVtoH(n, isEnd) {
  if (n < 9) return n; if (n === 9) return isEnd ? 10 : 9; if (n <= 112) return n + 1; if (n === 113) return isEnd ? 115 : 114;
  if (n <= 115) return 116; if (n <= 145) return n + 1; if (n <= 147) return 147; return n;
}
// Rabbi Be'eri's narrated books (the sung ones: Ezra, Psalms, Song of Songs, Nahum, Habakkuk, Zephaniah, Zechariah, Malachi)
const HE_BEERI = {
  '02_exodus': 'Exod', '03_leviticus': 'Lev', '04_numbers': 'Num', '05_deuteronomy': 'Deut', '06_joshua': 'Josh', '07_judges': 'Judg', '08_ruth': 'Ruth',
  '09_1-samuel': '1Sam', '10_2-samuel': '2Sam', '11_1-kings': '1Kgs', '12_2-kings': '2Kgs', '17_esther': 'Esth', '18_job': 'Job', '20_proverbs': 'Prov',
  '21_ecclesiastes': 'Eccl', '23_isaiah': 'Isa', '25_lamentations': 'Lam', '27_daniel': 'Dan', '31_obadiah': 'Obad', '32_jonah': 'Jonah', '37_haggai': 'Hag',
};
const HE_LAST = { Isa: 37 }; // his Isaiah stops at chapter 37
const ZH_MATT_MAN = [5, 6, 7, 8, 9, 11, 12]; // the files of LibriVox's Chinese Matthew a man reads (01-04 and 10: women)

async function addLanguages(map) {
  const n = {};
  const count = (lang, k) => { n[lang] = (n[lang] || 0) + k; };
  for (const [k, v] of Object.entries(CREDITS)) map.credits[k] = v;

  // LibriVox projects read by one man, or the sections a man reads
  for (const [lang, list] of Object.entries(LV_PROJECTS)) for (const [pid, id, readers] of list) {
    for (const s of (await lvBook(pid)).sections) {
      if (!s.listen_url || !s.readers.length || !s.readers.every(r => readers.includes(r.display_name))) continue;
      const ch = chaptersIn(s.title); if (!ch) continue;
      count(lang, addFile(map, lang, id, ch[0], ch[1], https(s.listen_url), Number(s.playtime), { cr: lang, lv: 1, intro: LV_INTRO, outro: LV_OUTRO }));
    }
  }
  // German: DomBombadil's letters of Paul
  for (const f of await iaFiles('briefe_paulus_auswahl_1506_librivox')) {
    if (!/_64kb\.mp3$/.test(f.name)) continue;
    const m = String(f.title || '').match(/^\d+\s*-\s*(.+?)(?:\s+(\d+)\s*-\s*(\d+))?$/); const id = m && DE_PAUL[m[1].toLowerCase()]; if (!id) continue;
    const from = Number(m[2] || 1), to = Number(m[3] || bible.getBook(id).chapters);
    count('de', addFile(map, 'de', id, from, to, `https://archive.org/download/briefe_paulus_auswahl_1506_librivox/${f.name}`, secsOf(f.length), { cr: 'de', lv: 1, intro: LV_INTRO, outro: LV_OUTRO }));
  }
  // Latin: Roberto Lionello's Vulgate ("001 - Genesis 1-12")
  for (const f of await iaFiles('Vulgata_Clementina')) {
    if (!/_128kb\.mp3$/.test(f.name)) continue;
    const t = String(f.title || '').replace(/^\d+\s*-\s*/, ''); const hit = LA_BOOKS.find(([rx]) => rx.test(t)); if (!hit) continue;
    const id = hit[1]; const r = t.match(/(\d+)\s*-\s*(\d+)\s*$/);
    let from = r ? Number(r[1]) : 1, to = r ? Number(r[2]) : bible.getBook(id).chapters;
    if (id === 'Ps') { from = psalmVtoH(from, false); to = psalmVtoH(to, true); }
    count('la', addFile(map, 'la', id, from, to, `https://archive.org/download/Vulgata_Clementina/${f.name}`, secsOf(f.length), { cr: 'la', lv: 1, intro: LV_INTRO, outro: LV_OUTRO }));
  }
  // Hebrew: Genesis from LibriVox (a file a chapter), then Rabbi Be'eri's narrated books (a file a book)
  for (const s of (await lvBook(519)).sections) {
    const ch = chaptersIn(s.title); if (!ch || !s.listen_url) continue;
    count('he', addFile(map, 'he', 'Gen', ch[0], ch[1], https(s.listen_url), Number(s.playtime), { cr: 'heLv', lv: 1 }));
  }
  for (const f of await iaFiles('TanakhAudioRecordingByRabbiDanBeeri-BookByBook')) {
    const id = HE_BEERI[f.name.replace(/\.mp3$/i, '')]; if (!id || !/\.mp3$/i.test(f.name)) continue;
    const to = HE_LAST[id] || bible.getBook(id).chapters;
    count('he', addFile(map, 'he', id, 1, to, `https://archive.org/download/TanakhAudioRecordingByRabbiDanBeeri-BookByBook/${f.name}`, secsOf(f.length), { cr: 'he', est: 1, intro: 2, outro: 1 }));
  }
  // Chinese: Matthew, the files a man reads ("05 - Chapter 12-13"); the same recording for both scripts
  for (const f of await iaFiles('gospel_matthew_chinese_1007_librivox')) {
    const k = Number((f.name.match(/_(\d+)_cuv_64kb\.mp3$/) || [])[1]); if (!ZH_MATT_MAN.includes(k)) continue;
    const ch = chaptersIn(f.title); if (!ch) continue;
    for (const lang of ['zh-Hans', 'zh-Hant']) count(lang, addFile(map, lang, 'Matt', ch[0], ch[1], `https://archive.org/download/gospel_matthew_chinese_1007_librivox/${f.name}`, secsOf(f.length), { cr: 'zh', lv: 1, intro: LV_INTRO, outro: LV_OUTRO, textLang: 'zh-Hans' }));
  }
  return n;
}
// the languages this file fills (and nothing else in data/audio.json)
const LANGS = ['la', 'he', 'es', 'de', 'nl', 'zh-Hans', 'zh-Hant'];

module.exports = { addLanguages, LANGS };

if (require.main === module) (async () => {
  const map = JSON.parse(fs.readFileSync(OUT, 'utf8'));
  for (const l of LANGS) delete map[l];
  const n = await addLanguages(map);
  fs.writeFileSync(OUT, JSON.stringify(map));
  console.log('Chapters with a recording:', Object.entries(n).map(([l, k]) => `${l} ${k}`).join(', '));
})();
