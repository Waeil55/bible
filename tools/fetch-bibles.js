// Builds the Bible text in more languages, from public-domain (or openly licensed) USFM editions on ebible.org:
//   data/bible/langs/<code>.json.gz   { code, books: { <book id>: [[verse, ...], ...] } }
//   data/bible/langs/index.json       the languages, their own names, direction, sources and licences
// Every text is put in the app's verse numbering (the King James / Van Dyke numbering of data/bible/*.json):
// each source book is matched to the versification it follows (English, Hebrew, Septuagint, Vulgate, Russian
// Synodal), and its verses are carried to the English numbering through the Copenhagen Alliance versification
// mappings (via the Hebrew "original" numbering). A psalm title goes at the start of verse 1, as in the Van Dyke.
// Nothing is dropped inside the app's books: a source verse with no place of its own joins the verse before it.
// Usage: node tools/fetch-bibles.js [--cache DIR] [--only fr,de] [--report]
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'bible', 'langs');
const args = process.argv.slice(2);
const opt = (k) => { const a = args.find(x => x.startsWith(`--${k}=`)); if (a) return a.split('=')[1]; const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : null; };
const cacheDir = opt('cache');
const only = opt('only') ? opt('only').split(',') : null;
const report = args.includes('--report');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AgapeBibleApp/1.0 (personal study use)';
const VRS = 'https://raw.githubusercontent.com/Copenhagen-Alliance/versification-specification/master/versification-mappings/standard-mappings/';

// code (BCP 47), own name, direction, the ebible.org editions (later ones fill books the first lacks), licence
const PD = 'Public domain';
const BY_SA = 'CC BY-SA 4.0';
const LANGS = [
  { code: 'cop', name: 'Ⲙⲉⲧⲣⲉⲙⲛ̀ⲭⲏⲙⲓ', en: 'Coptic (Bohairic)', ar: 'القبطية (البحيرية)', dir: 'ltr', lower: true, parts: ['copbhc'], title: 'Bohairic New Testament (G. Horner, 1898–1905)', licence: PD, ed: { ar: 'العهد الجديد بالقبطية البحيرية (طبعة هورنر، 1898–1905)', en: 'Bohairic New Testament (G. Horner, 1898–1905)' } },
  { code: 'grc', name: 'Ἑλληνικά', en: 'Greek', ar: 'اليونانية', dir: 'ltr', parts: ['grcbrent', 'grcbyz'], title: 'Septuagint (Brenton edition) · Patriarchal Greek New Testament (1904)', licence: PD, ed: { ar: 'الترجمة السبعينية (طبعة برنتون) والعهد الجديد البطريركي (1904)', en: 'Septuagint (Brenton edition) and the Patriarchal Greek New Testament (1904)' } },
  { code: 'he', name: 'עברית', en: 'Hebrew', ar: 'العبرية', dir: 'rtl', hebrew: true, nameFrom: 'toc1', parts: ['hboWLC', 'hebsg'], title: 'Westminster Leningrad Codex · New Testament of Salkinson and Ginsburg', licence: PD, ed: { ar: 'مخطوطة لينينغراد (وستمنستر) والعهد الجديد لسالكنسون وغينسبرغ', en: 'Westminster Leningrad Codex and the Salkinson–Ginsburg New Testament' } },
  { code: 'la', name: 'Latina', en: 'Latin', ar: 'اللاتينية', dir: 'ltr', parts: ['latVUC'], title: 'Clementine Vulgate (1592)', licence: PD, ed: { ar: 'الفولجاتا الكليمنتية (1592)', en: 'Clementine Vulgate (1592)' } },
  { code: 'fr', name: 'Français', en: 'French', ar: 'الفرنسية', dir: 'ltr', parts: ['fraLSG'], title: 'Louis Segond (1910)', licence: PD, ed: { ar: 'ترجمة لوي سيغون (1910)', en: 'Louis Segond (1910)' } },
  { code: 'es', name: 'Español', en: 'Spanish', ar: 'الإسبانية', dir: 'ltr', parts: ['spaRV1909'], title: 'Reina-Valera (1909)', licence: PD, ed: { ar: 'ترجمة رينا فاليرا (1909)', en: 'Reina-Valera (1909)' } },
  { code: 'de', name: 'Deutsch', en: 'German', ar: 'الألمانية', dir: 'ltr', parts: ['deu1912'], title: 'Lutherbibel (1912)', licence: PD, ed: { ar: 'ترجمة لوثر (1912)', en: 'Luther Bible (1912)' } },
  { code: 'ru', name: 'Русский', en: 'Russian', ar: 'الروسية', dir: 'ltr', parts: ['russyn'], title: 'Синодальный перевод (Synodal, 1876)', licence: PD, ed: { ar: 'الترجمة السينودسية (1876)', en: 'Synodal Translation (1876)' } },
  { code: 'pt', name: 'Português', en: 'Portuguese', ar: 'البرتغالية', dir: 'ltr', parts: ['porbrbsl'], title: 'Bíblia Portuguesa Mundial', licence: PD, ed: { ar: 'الكتاب المقدس البرتغالي العالمي', en: 'World Portuguese Bible' } },
  { code: 'it', name: 'Italiano', en: 'Italian', ar: 'الإيطالية', dir: 'ltr', parts: ['ita1885'], title: 'Diodati (1885)', licence: PD, ed: { ar: 'ترجمة ديوداتي (1885)', en: 'Diodati (1885)' } },
  { code: 'nl', name: 'Nederlands', en: 'Dutch', ar: 'الهولندية', dir: 'ltr', parts: ['nld'], title: 'De Heilige Schrift (Statenvertaling, 1917)', licence: PD, ed: { ar: 'ترجمة الدولة الهولندية (1917)', en: 'Statenvertaling (1917)' } },
  { code: 'cs', name: 'Čeština', en: 'Czech', ar: 'التشيكية', dir: 'ltr', parts: ['ces1613'], title: 'Bible kralická (1613)', licence: PD, ed: { ar: 'كتاب كراليتسه المقدس (1613)', en: 'Kralice Bible (1613)' } },
  { code: 'pl', name: 'Polski', en: 'Polish', ar: 'البولندية', dir: 'ltr', parts: ['polubg'], title: 'Uwspółcześniona Biblia Gdańska (2018)', licence: 'CC BY-ND 4.0 (Fundacja Wrota Nadziei)', ed: { ar: 'ترجمة غدانسك المحدّثة (2018)', en: 'Updated Gdańsk Bible (2018)' } },
  { code: 'uk', name: 'Українська', en: 'Ukrainian', ar: 'الأوكرانية', dir: 'ltr', parts: ['ukr1871'], title: 'Біблія, пер. П. Куліша та І. Пулюя (1905)', licence: PD, ed: { ar: 'ترجمة كوليش وبوليوي (1905)', en: 'Kulish–Pulyui translation (1905)' } },
  { code: 'sr', name: 'Српски', en: 'Serbian', ar: 'الصربية', dir: 'ltr', parts: ['srp1868'], title: 'Даничић-Караџић (1868)', licence: PD, ed: { ar: 'ترجمة دانيتشيتش وكاراجيتش (1868)', en: 'Daničić–Karadžić translation (1868)' } },
  { code: 'hr', name: 'Hrvatski', en: 'Croatian', ar: 'الكرواتية', dir: 'ltr', parts: ['hrv'], title: 'Sveta Biblija (Ivan Šarić)', licence: PD, ed: { ar: 'ترجمة إيفان شاريتش', en: 'Ivan Šarić translation' } },
  { code: 'zh-Hans', name: '中文（简体）', en: 'Chinese (Simplified)', ar: 'الصينية (المبسطة)', dir: 'ltr', cjk: true, parts: ['cmn-cu89s'], title: '和合本 (Chinese Union Version)', licence: PD, ed: { ar: 'ترجمة الاتحاد الصينية (بالحروف المبسطة)', en: 'Chinese Union Version (simplified)' } },
  { code: 'zh-Hant', name: '中文（繁體）', en: 'Chinese (Traditional)', ar: 'الصينية (التقليدية)', dir: 'ltr', cjk: true, parts: ['cmn-cu89t'], title: '和合本 (Chinese Union Version)', licence: PD, ed: { ar: 'ترجمة الاتحاد الصينية (بالحروف التقليدية)', en: 'Chinese Union Version (traditional)' } },
  { code: 'ko', name: '한국어', en: 'Korean', ar: 'الكورية', dir: 'ltr', parts: ['kor'], title: '한국어 성경 (1910)', licence: PD, ed: { ar: 'الترجمة الكورية (1910)', en: 'Korean Bible (1910)' } },
  { code: 'ja', name: '日本語', en: 'Japanese', ar: 'اليابانية', dir: 'ltr', cjk: true, parts: ['jpnm'], title: 'フリーダム・バイブル (Freedom Bible)', licence: PD, ed: { ar: 'كتاب الحرية المقدس', en: 'Freedom Bible' } },
  { code: 'vi', name: 'Tiếng Việt', en: 'Vietnamese', ar: 'الفيتنامية', dir: 'ltr', parts: ['vie1934'], title: 'Kinh Thánh (1934)', licence: PD, ed: { ar: 'الترجمة الفيتنامية (1934)', en: 'Vietnamese Bible (1934)' } },
  { code: 'th', name: 'ไทย', en: 'Thai', ar: 'التايلاندية', dir: 'ltr', parts: ['thafb'], title: 'พระคัมภีร์แห่งเสรีภาพ (Freedom Bible)', licence: PD, ed: { ar: 'كتاب الحرية المقدس', en: 'Freedom Bible' } },
  { code: 'fa', name: 'فارسی', en: 'Persian', ar: 'الفارسية', dir: 'rtl', parts: ['pesOPV'], title: 'ترجمه قدیم (Old Persian Version, 1895)', licence: PD, ed: { ar: 'الترجمة الفارسية القديمة (1895)', en: 'Old Persian Version (1895)' } },
  { code: 'ur', name: 'اردو', en: 'Urdu', ar: 'الأردية', dir: 'rtl', parts: ['urdgvu'], title: 'کتابِ مقدّس (Urdu Geo Version)', licence: 'CC BY-NC-ND 4.0 (Urdu Geo Version)', ed: { ar: 'ترجمة أردو جيو', en: 'Urdu Geo Version' } },
  { code: 'hi', name: 'हिन्दी', en: 'Hindi', ar: 'الهندية', dir: 'ltr', parts: ['hin2017'], title: 'इंडियन रिवाइज्ड वर्जन (IRV, 2019)', licence: BY_SA + ' (Bridge Connectivity Solutions)', ed: { ar: 'الترجمة الهندية المنقحة (2019)', en: 'Indian Revised Version (2019)' } },
  { code: 'ta', name: 'தமிழ்', en: 'Tamil', ar: 'التاميلية', dir: 'ltr', parts: ['tam2017'], title: 'இண்டியன் ரிவைஸ்டு வெர்ஸன் (IRV, 2019)', licence: BY_SA + ' (Bridge Connectivity Solutions)', ed: { ar: 'الترجمة الهندية المنقحة (2019)', en: 'Indian Revised Version (2019)' } },
  { code: 'sw', name: 'Kiswahili', en: 'Swahili', ar: 'السواحيلية', dir: 'ltr', parts: ['swhulb'], title: 'Biblia Takatifu (Unlocked Literal Bible)', licence: BY_SA + ' (Door43 World Missions Community)', ed: { ar: 'الكتاب المقدس الحرفي المفتوح', en: 'Unlocked Literal Bible' } },
  { code: 'tl', name: 'Tagalog', en: 'Tagalog', ar: 'التاغالوغية', dir: 'ltr', parts: ['tglulb'], title: 'Banal na Bibliya (Unlocked Literal Bible)', licence: BY_SA + ' (Door43 World Missions Community)', ed: { ar: 'الكتاب المقدس الحرفي المفتوح', en: 'Unlocked Literal Bible' } },
];

// USFM book codes -> the app's book ids (data/books.json)
const USFM = {
  GEN: 'Gen', EXO: 'Exod', LEV: 'Lev', NUM: 'Num', DEU: 'Deut', JOS: 'Josh', JDG: 'Judg', RUT: 'Ruth', '1SA': '1Sam', '2SA': '2Sam',
  '1KI': '1Kgs', '2KI': '2Kgs', '1CH': '1Chr', '2CH': '2Chr', EZR: 'Ezra', NEH: 'Neh', EST: 'Esth', JOB: 'Job', PSA: 'Ps', PRO: 'Prov',
  ECC: 'Eccl', SNG: 'Song', ISA: 'Isa', JER: 'Jer', LAM: 'Lam', EZK: 'Ezek', DAN: 'Dan', HOS: 'Hos', JOL: 'Joel', AMO: 'Amos',
  OBA: 'Obad', JON: 'Jonah', MIC: 'Mic', NAM: 'Nah', HAB: 'Hab', ZEP: 'Zeph', HAG: 'Hag', ZEC: 'Zech', MAL: 'Mal',
  MAT: 'Matt', MRK: 'Mark', LUK: 'Luke', JHN: 'John', ACT: 'Acts', ROM: 'Rom', '1CO': '1Cor', '2CO': '2Cor', GAL: 'Gal', EPH: 'Eph',
  PHP: 'Phil', COL: 'Col', '1TH': '1Thess', '2TH': '2Thess', '1TI': '1Tim', '2TI': '2Tim', TIT: 'Titus', PHM: 'Phlm', HEB: 'Heb',
  JAS: 'Jas', '1PE': '1Pet', '2PE': '2Pet', '1JN': '1John', '2JN': '2John', '3JN': '3John', JUD: 'Jude', REV: 'Rev',
  TOB: 'Tob', JDT: 'Jdt', WIS: 'Wis', SIR: 'Sir', BAR: 'Bar', '1MA': '1Macc', '2MA': '2Macc',
};
// books a source may give under another code when it lacks the usual one (Greek Esther, Greek Daniel)
const STAND_IN = { ESG: 'EST', DAG: 'DAN' };

const books = require(path.join(ROOT, 'data', 'books.json'));
const loadJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, ''));
const en = [...loadJson(path.join(ROOT, 'data', 'bible', 'en_kjv.json')), ...loadJson(path.join(ROOT, 'data', 'bible', 'en_deutero.json'))];
// the app's verse count of every chapter (KJV numbering; the Arabic has the same)
const SHAPE = Object.fromEntries(books.map(b => [b.id, en[b.index].chapters.map(c => c.length)]));
const BOOK = Object.fromEntries(books.map(b => [b.id, b]));

async function fetchBuffer(url, cacheName) {
  const cached = cacheDir ? path.join(cacheDir, cacheName) : null;
  if (cached && fs.existsSync(cached)) return fs.readFileSync(cached);
  const res = await fetch(url, { headers: { 'User-Agent': UA }, redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (cached) { fs.mkdirSync(path.dirname(cached), { recursive: true }); fs.writeFileSync(cached, buf); }
  await new Promise(r => setTimeout(r, 800)); // politely, one file at a time
  return buf;
}

// minimal zip reader (central directory + inflateRaw)
function unzip(buf) {
  const files = new Map();
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) throw new Error('not a zip file');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('bad central directory');
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28), extraLen = buf.readUInt16LE(p + 30), commentLen = buf.readUInt16LE(p + 32);
    const lh = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString('utf8');
    const start = lh + 30 + buf.readUInt16LE(lh + 26) + buf.readUInt16LE(lh + 28);
    const data = buf.subarray(start, start + csize);
    files.set(name, () => (method === 8 ? zlib.inflateRawSync(data) : method === 0 ? data : (() => { throw new Error('unsupported zip method ' + method); })()));
    p += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

const clean = (s) => s.replace(/\s+/g, ' ').replace(/\s+([,.;:!?»)\]])/g, '$1').trim();
// One USFM book -> { code, verses: [[chapter, verse, text], ...] } in the source's own order; a psalm title (\d) is verse 0.
function parseUsfm(text) {
  let code = null; const heads = {};
  text = text.replace(/^﻿/, '')
    .replace(/\\f\s[\s\S]*?\\f\*/g, ' ').replace(/\\fe\s[\s\S]*?\\fe\*/g, ' ').replace(/\\x\s[\s\S]*?\\x\*/g, ' ')
    .replace(/\\(fig|rq|va|vp|ca|cat|jmp)\s[\s\S]*?\\\1\*/g, ' ')
    .replace(/\|[^\\\n]*?(?=\\\+?[a-z0-9]+\*)/g, '') // word attributes: \w word|strong="..."\w*
    .replace(/'(?:l s="[^"'\n]*"|\/l|seg(?: type="[^"'\n]*")?|\/seg)'/g, '') // the Leningrad Codex's large, small and suspended letters, left as tags in quotes: 'l s="H8085"'שְׁמַ'seg type="x-large"'ע'seg''/l'
    .replace(/\\(c|v|d|s\d?|ms\d?|mr|r|cl|cp|sp|ip\w*|is\d?|io\d?|iot|imt\d?|mt\d?|h|toc\d|ide|rem|sts|periph)\b/g, '\n\\$1');
  const verses = [];
  let ch = 0, cur = null;
  for (const raw of text.split('\n')) {
    const line = raw.trim(); if (!line) continue;
    const m = line.match(/^\\([a-z0-9]+)\s?([\s\S]*)$/);
    if (!m) { if (cur) cur[2] += ' ' + line; continue; }
    const [, mk, rest] = m;
    if (mk === 'id') { code = rest.trim().slice(0, 3).toUpperCase(); continue; }
    if (/^(h|toc[12])$/.test(mk)) { heads[mk] = heads[mk] || clean(rest.replace(/\\\+?[a-z0-9]+\*?/g, '')); cur = null; continue; }
    if (mk === 'c') { ch = parseInt(rest, 10); cur = null; continue; }
    if (mk === 'v') { const vm = rest.match(/^(\d+)[a-z]?(?:-\d+[a-z]?)?\s*([\s\S]*)$/); if (!vm || !ch) { cur = null; continue; } cur = [ch, parseInt(vm[1], 10), vm[2]]; verses.push(cur); continue; }
    if (mk === 'd') { // a psalm's title (before its first verse); later ones are headings (Psalm 119's letters)
      if (ch && !(verses.length && verses[verses.length - 1][0] === ch)) { cur = [ch, 0, rest]; verses.push(cur); } else cur = null;
      continue;
    }
    if (/^(p|q\d?|qr|qc|qm\d?|m|mi|pi\d?|li\d?|b|nb|pc|pmo|pm|pmc|pmr|pr|cls|ph\d?|lh|lf|lim\d?|tr|th\d?|tc\d?|thr\d?|tcr\d?)$/.test(mk)) { if (cur) cur[2] += ' ' + rest; continue; }
    cur = null; // headings, titles, introductions, remarks: not verse text
  }
  // character markers go (an opening marker with the one space that belongs to it), and so do cross references kept in the text
  for (const v of verses) {
    v[2] = clean(v[2].replace(/\\bdit\s*\([^)]*\)\s*\\bdit\*/g, ' ').replace(/\\\+?[a-z0-9]+\*/g, '').replace(/\\\+?[a-z0-9]+ ?/g, '')
      .replace(/\(\d+:\d+\)/g, ' ').replace(/[~]/g, ' ').replace(/\/\//g, ' '));
  }
  return { code, heads, verses: verses.filter(v => v[2]) };
}

// ---- versification ----
const parseRef = (s) => { const m = s.match(/^(\w{3}) (\d+):(\d+)(?:[a-z])?(?:-(\d+))?/); return m && { b: m[1], c: +m[2], v1: +m[3], v2: m[4] ? +m[4] : +m[3] }; };
// pairs this system's verse -> the original (Hebrew) numbering, one verse at a time
function expand(mapped) {
  const out = new Map();
  for (const [from, to] of Object.entries(mapped)) {
    const a = parseRef(from), b = parseRef(to); if (!a || !b) continue;
    const na = a.v2 - a.v1 + 1, nb = b.v2 - b.v1 + 1;
    for (let i = 0; i < na; i++) {
      const k = `${a.b} ${a.c}:${a.v1 + i}`;
      if (out.has(k)) continue; // the first mapping of a verse wins
      out.set(k, `${b.b} ${b.c}:${b.v1 + Math.min(i, nb - 1)}`);
    }
  }
  return out;
}
async function loadSystems() {
  const sys = {};
  for (const name of ['eng', 'org', 'lxx', 'vul', 'rso', 'rsc']) {
    const j = JSON.parse((await fetchBuffer(VRS + name + '.json', `vrs/${name}.json`)).toString('utf8'));
    const max = {}; for (const [b, list] of Object.entries(j.maxVerses)) max[b] = list.map(Number);
    sys[name] = { name, max, toOrg: expand(j.mappedVerses || {}) };
  }
  // the English numbering, from the original: the reverse of eng's own mapping
  sys.eng.fromOrg = new Map(); for (const [e, o] of sys.eng.toOrg) if (!sys.eng.fromOrg.has(o)) sys.eng.fromOrg.set(o, e);
  return sys;
}

// A source verse's place in the app (English numbering) when the book follows versification S: [app id, chapter, verse] or null.
function place(S, sys, code, asCode, c, v) {
  const key = `${code} ${c}:${v}`;
  const org = S.toOrg.get(key) || key;
  const eng = sys.eng.fromOrg.get(org) || org;
  let [b, cv] = eng.split(' ');
  if (b === code && asCode !== code) b = asCode; // Greek Esther / Daniel read as Esther / Daniel
  const id = USFM[b]; if (!id) return null; // a book the app does not have (Prayer of Manasseh, 3 Maccabees...)
  let [ch, vs] = cv.split(':').map(Number);
  const shape = SHAPE[id];
  if (!(ch >= 1 && ch <= shape.length)) return null;
  if (vs === 0) vs = 1; // a psalm title opens verse 1
  if (vs > shape[ch - 1]) vs = shape[ch - 1]; // a verse beyond the chapter joins its last verse
  return [id, ch, vs];
}
// How well a book lines up with the English (King James) text when read in versification S: the correlation
// of verse lengths, chapter by chapter (a translation's long and short verses are long and short in every language).
function lineUp(S, sys, bk, asCode) {
  const got = new Map();
  let placed = 0;
  for (const [c, v, text] of bk.verses) {
    const p = place(S, sys, bk.code, asCode, c, v); if (!p) continue;
    placed++;
    const k = p.join(':'); got.set(k, (got.get(k) || 0) + text.length);
  }
  const xs = [], ys = [];
  for (const [k, n] of got) {
    const [id, ch, vs] = k.split(':'); const b = BOOK[id];
    const e = en[b.index].chapters[ch - 1]?.[vs - 1]; if (e == null) continue;
    xs.push(n); ys.push(e.length);
  }
  if (xs.length < 5) return -1;
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < xs.length; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
  return sxx && syy ? (sxy / Math.sqrt(sxx * syy)) * (placed / bk.verses.length) : -1; // verses left without a place count against it
}

// one language: all its sources' books -> { <app book id>: chapters }
function build(lang, sources, sys) {
  const out = {}; // app id -> Map(chapter -> Map(verse -> [[order, text], ...]))
  const used = {}; // app id -> which source / system
  let order = 0;
  for (const src of sources) {
    const codes = new Set(src.books.map(b => b.code));
    for (const bk of src.books) {
      const code = bk.code;
      // the book under its usual code, or a stand-in when the source lacks the usual book
      const asCode = STAND_IN[code] && !codes.has(STAND_IN[code]) ? STAND_IN[code] : code;
      // the versification it follows: the one that lines it up best with the English text (English itself unless another is clearly better)
      let best = null;
      for (const s of ['eng', 'org', 'lxx', 'vul', 'rso', 'rsc']) {
        if (!sys[s].max[code] && s !== 'eng') continue;
        const f = lineUp(sys[s], sys, bk, asCode) - (s === 'eng' ? 0 : 0.002);
        if (!best || f > best.f) best = { s, f };
      }
      const S = sys[best.s];
      for (const [c, v, text] of bk.verses) {
        const p = place(S, sys, code, asCode, c, v); if (!p) continue;
        const [id, ch, vs] = p;
        if (out[id] && used[id].src !== src.id && !used[id].from.includes(code)) continue; // an earlier source has this book
        if (!out[id]) { out[id] = new Map(); used[id] = { src: src.id, from: [], sys: best.s, fit: best.f }; }
        if (!used[id].from.includes(code)) used[id].from.push(code);
        const chap = out[id].get(ch) || new Map(); out[id].set(ch, chap);
        const list = chap.get(vs) || []; chap.set(vs, list);
        list.push([order++, text]);
      }
    }
  }
  const result = {}, stats = {}, names = {};
  for (const b of books) {
    if (!out[b.id]) continue;
    const chapters = SHAPE[b.id].map((n, ci) => {
      const chap = out[b.id].get(ci + 1) || new Map();
      return Array.from({ length: n }, (_, vi) => (chap.get(vi + 1) || []).sort((x, y) => x[0] - y[0]).map(x => x[1]).join(' '));
    });
    const filled = chapters.reduce((s, c) => s + c.filter(Boolean).length, 0), total = SHAPE[b.id].reduce((a, n) => a + n, 0);
    if (filled < total * 0.5) continue; // too little of the book to show
    result[b.id] = chapters;
    const own = sources.flatMap(s => s.books).find(x => USFM[x.code] === b.id || (USFM[STAND_IN[x.code]] === b.id && used[b.id].from.includes(x.code)));
    const name = own && ((lang.nameFrom && own.heads[lang.nameFrom]) || own.heads.toc2 || own.heads.h || own.heads.toc1);
    if (name) names[b.id] = titleCase(name.replace(/\s*\([^)]*\)\s*$/, ''));
    stats[b.id] = { sys: used[b.id].sys, fit: used[b.id].fit, src: used[b.id].src, from: used[b.id].from.join('+'), filled, total };
  }
  return { result, stats, names };
}

// a book name printed in capitals (ΣΕΙΡΑΧ, IESU FILII SIRACH) reads better in the usual case
const titleCase = (n) => (n === n.toUpperCase() && n !== n.toLowerCase() ? n.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (m, a, c) => a + c.toUpperCase()) : n);
const hebrewMarks = (s) => s.replace(/[֑-ֽ֯׀]/g, '').replace(/\s*׃/g, '׃').replace(/\s*־\s*/g, '־').replace(/(^|\s)[פס](?=\s|$)/g, '').replace(/\s+/g, ' ').trim(); // the open / closed paragraph marks (פ ס) go too; cantillation, meteg and paseq go; vowels stay

(async () => {
  const sys = await loadSystems();
  fs.mkdirSync(OUT, { recursive: true });
  const indexFile = path.join(OUT, 'index.json');
  const index = fs.existsSync(indexFile) ? loadJson(indexFile) : [];
  for (const L of LANGS) {
    if (only && !only.includes(L.code)) continue;
    const sources = [];
    for (const id of L.parts) {
      const zip = unzip(await fetchBuffer(`https://ebible.org/Scriptures/${id}_usfm.zip`, `ebible/${id}_usfm.zip`));
      const bks = [];
      for (const [name, get] of zip) {
        if (!/\.usfm$/i.test(name)) continue;
        const p = parseUsfm(get().toString('utf8'));
        if (!p.code || !p.verses.length) continue;
        if (L.hebrew) for (const v of p.verses) v[2] = hebrewMarks(v[2]);
        if (L.lower) for (const v of p.verses) v[2] = v[2].toLowerCase();
        if (L.code === 'fr') for (const v of p.verses) v[2] = v[2].replace(/([’'])\s+(?=\p{L})/gu, '$1'); // l’Éternel, as printed
        bks.push(p);
      }
      sources.push({ id, books: bks });
    }
    const { result, stats, names } = build(L, sources, sys);
    const ids = Object.keys(result);
    const json = JSON.stringify({ code: L.code, names, books: result });
    const gz = zlib.gzipSync(json, { level: 9 });
    fs.writeFileSync(path.join(OUT, `${L.code}.json.gz`), gz);
    const verses = Object.values(stats).reduce((s, x) => s + x.filled, 0);
    const entry = {
      code: L.code, name: L.name, en: L.en, ar: L.ar, dir: L.dir, title: L.title, ed: L.ed, licence: L.licence,
      sources: L.parts.map(id => `https://ebible.org/${id}/`), books: ids, verses,
      testaments: ['OT', 'NT', 'DC'].filter(t => books.some(b => b.testament === t && result[b.id])),
    };
    const i = index.findIndex(x => x.code === L.code); if (i >= 0) index[i] = entry; else index.push(entry);
    console.log(`${L.code.padEnd(8)} ${String(ids.length).padStart(2)} books  ${String(verses).padStart(5)} verses  ${(json.length / 1048576).toFixed(1)} MB (${(gz.length / 1048576).toFixed(2)} MB gz)  missing: ${books.filter(b => !result[b.id]).map(b => b.id).join(' ') || '-'}`);
    if (report) for (const [id, s] of Object.entries(stats)) if (s.sys !== 'eng' || s.filled < s.total || s.fit < 0.8) console.log(`    ${id.padEnd(7)} ${s.sys} ${s.fit.toFixed(3)} ${s.from} ${s.filled}/${s.total}`);
  }
  index.sort((a, b) => LANGS.findIndex(x => x.code === a.code) - LANGS.findIndex(x => x.code === b.code));
  fs.writeFileSync(indexFile, '[\n' + index.map(e => JSON.stringify(e)).join(',\n') + '\n]\n'); // a language a line
  console.log('wrote', OUT);
})().catch(e => { console.error(e.stack || e.message); process.exit(1); });
