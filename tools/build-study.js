// Builds the Bible study data under data/study from public-domain sources only:
//
//   Treasury of Scripture Knowledge (cross-references)   crosswire.org  tsk         DistributionLicense=Public Domain
//   Nave's Topical Bible                                 crosswire.org  nave        DistributionLicense=Public Domain
//   Strong's Hebrew and Greek dictionaries (1890)        crosswire.org  StrongsHebrew, StrongsGreek  Public Domain
//   King James Version with Strong's numbers             ebible.org     eng-kjv2006 Public Domain
//   1904 Patriarchal Greek New Testament, with numbers   ebible.org     grcbyz      Public Domain
//
// Unpack each into data/library/.raw/study/x-<name> (git-ignored) and run: node tools/build-study.js
//   https://www.crosswire.org/ftpmirror/pub/sword/packages/rawzip/{tsk,nave,StrongsHebrew,StrongsGreek}.zip
//   https://ebible.org/Scriptures/{eng-kjv2006,grcbyz}_usfm.zip
//
// What it writes (one file per chapter, so a phone only ever downloads what it opens, and keeps it for offline):
//   study/refs/<Book>/<c>.json    { o: chapter outline, v: { verse: [[keyword, [refs]]] }, t: { verse: [topic numbers] } }
//   study/words/<Book>/<c>.json   { e: { verse: "In the {beginning|7225} ..." }, g: { verse: the Greek, written the same way (New Testament) } }
//   (the whole Hebrew and Greek Bible is already in the app as the versions "he" and "grc", numbered like the King James)
//   study/lexicon/<H|G>/<n/100>.json  { n: { w: original word, x: letters, p: say it, d: meaning, k: KJV renders, s: see also } }
//   study/uses/<H|G>/<n/100>.json     { n: { n: how many times, r: [[word, times]], v: [refs, at most USES_KEPT] } }
//   study/lexicon/english.json    { English word: [the words behind it, most used first, like "G26"] }
//   study/topics/index.json       { names: [...], featured: [[number, Arabic name]] }
//   study/topics/<n/100>.json     { number: [line], where a line is text and "#Exod.6.16-20" references }
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.join(__dirname, '..');
const SRC = process.argv[2] || path.join(ROOT, 'data', 'library', '.raw', 'study');
const OUT = path.join(ROOT, 'data', 'study');
const USES_KEPT = 500;
const LONGEST_RANGE = 40; // a topic's reference to more verses than this is not shown under each of them

const BOOKS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'books.json'), 'utf8')).filter((b) => b.testament !== 'DC');
const KJV = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'bible', 'en_kjv.json'), 'utf8'));
const verseCount = {};
BOOKS.forEach((b, i) => { verseCount[b.id] = KJV[i].chapters.map((c) => c.length); });

// the verse really exists in the Bible the app reads
function exists(book, c, v) {
  const b = verseCount[book];
  return !!b && c >= 1 && c <= b.length && v >= 1 && v <= b[c - 1];
}

// How the treasury writes book names
const SHORT = { Ge: 'Gen', Ex: 'Exod', Le: 'Lev', Nu: 'Num', De: 'Deut', Jos: 'Josh', Jud: 'Judg', Ru: 'Ruth', '1Sa': '1Sam', '2Sa': '2Sam', '1Ki': '1Kgs', '2Ki': '2Kgs', '1Ch': '1Chr', '2Ch': '2Chr', Ezr: 'Ezra', Ne: 'Neh', Es: 'Esth', Job: 'Job', Ps: 'Ps', Pr: 'Prov', Ec: 'Eccl', So: 'Song', Isa: 'Isa', Jer: 'Jer', La: 'Lam', Eze: 'Ezek', Da: 'Dan', Ho: 'Hos', Joe: 'Joel', Am: 'Amos', Ob: 'Obad', Jon: 'Jonah', Mic: 'Mic', Na: 'Nah', Hab: 'Hab', Zep: 'Zeph', Hag: 'Hag', Zec: 'Zech', Mal: 'Mal', Mt: 'Matt', Mr: 'Mark', Lu: 'Luke', Joh: 'John', Ac: 'Acts', Ro: 'Rom', '1Co': '1Cor', '2Co': '2Cor', Ga: 'Gal', Eph: 'Eph', Php: 'Phil', Col: 'Col', '1Th': '1Thess', '2Th': '2Thess', '1Ti': '1Tim', '2Ti': '2Tim', Tit: 'Titus', Phm: 'Phlm', Heb: 'Heb', Jas: 'Jas', '1Pe': '1Pet', '2Pe': '2Pet', '1Jo': '1John', '2Jo': '2John', '3Jo': '3John', Jude: 'Jude', Re: 'Rev' };
const USFM = { GEN: 'Gen', EXO: 'Exod', LEV: 'Lev', NUM: 'Num', DEU: 'Deut', JOS: 'Josh', JDG: 'Judg', RUT: 'Ruth', '1SA': '1Sam', '2SA': '2Sam', '1KI': '1Kgs', '2KI': '2Kgs', '1CH': '1Chr', '2CH': '2Chr', EZR: 'Ezra', NEH: 'Neh', EST: 'Esth', JOB: 'Job', PSA: 'Ps', PRO: 'Prov', ECC: 'Eccl', SNG: 'Song', ISA: 'Isa', JER: 'Jer', LAM: 'Lam', EZK: 'Ezek', DAN: 'Dan', HOS: 'Hos', JOL: 'Joel', AMO: 'Amos', OBA: 'Obad', JON: 'Jonah', MIC: 'Mic', NAM: 'Nah', HAB: 'Hab', ZEP: 'Zeph', HAG: 'Hag', ZEC: 'Zech', MAL: 'Mal', MAT: 'Matt', MRK: 'Mark', LUK: 'Luke', JHN: 'John', ACT: 'Acts', ROM: 'Rom', '1CO': '1Cor', '2CO': '2Cor', GAL: 'Gal', EPH: 'Eph', PHP: 'Phil', COL: 'Col', '1TH': '1Thess', '2TH': '2Thess', '1TI': '1Tim', '2TI': '2Tim', TIT: 'Titus', PHM: 'Phlm', HEB: 'Heb', JAS: 'Jas', '1PE': '1Pet', '2PE': '2Pet', '1JN': '1John', '2JN': '2John', '3JN': '3John', JUD: 'Jude', REV: 'Rev' };

const seen = { refs: 0, refsDropped: [], topics: 0, topicRefs: 0, topicRefsDropped: [], words: 0, unmatched: new Set() };

function write(rel, data) {
  const f = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(data));
}

// ---------- SWORD's file formats ----------
// One slot per verse, in Bible order: slots 0-1 are empty, then each book has one and each chapter has one before its verses.
function readCommentary(dir, testament) {
  const bzv = fs.readFileSync(path.join(dir, `${testament}.bzv`));
  const bzs = fs.readFileSync(path.join(dir, `${testament}.bzs`));
  const bzz = fs.readFileSync(path.join(dir, `${testament}.bzz`));
  const blocks = new Map();
  return (slot) => {
    const at = slot * 10;
    if (at + 10 > bzv.length) return '';
    const block = bzv.readUInt32LE(at);
    const off = bzv.readUInt32LE(at + 4);
    const size = bzv.readUInt16LE(at + 8);
    if (!size) return '';
    if (!blocks.has(block)) {
      const o = bzs.readUInt32LE(block * 12);
      const s = bzs.readUInt32LE(block * 12 + 4);
      blocks.clear(); // one at a time: this PC has little memory
      blocks.set(block, zlib.inflateSync(bzz.subarray(o, o + s)));
    }
    return blocks.get(block).subarray(off, off + size).toString('utf8');
  };
}

function readZDictionary(dir) {
  const idx = fs.readFileSync(path.join(dir, 'dict.idx'));
  const dat = fs.readFileSync(path.join(dir, 'dict.dat'));
  const zdx = fs.readFileSync(path.join(dir, 'dict.zdx'));
  const zdt = fs.readFileSync(path.join(dir, 'dict.zdt'));
  const blocks = new Map();
  const out = [];
  for (let i = 0; i < idx.length; i += 8) {
    const o = idx.readUInt32LE(i);
    const n = idx.readUInt32LE(i + 4);
    const rec = dat.subarray(o, o + n);
    let k = 0;
    while (k < rec.length && rec[k] !== 10 && rec[k] !== 13) k++;
    const key = rec.subarray(0, k).toString('utf8');
    if (rec[k] === 13) k++;
    if (rec[k] === 10) k++;
    const bn = rec.readUInt32LE(k);
    const en = rec.readUInt32LE(k + 4);
    if (!blocks.has(bn)) {
      const zo = zdx.readUInt32LE(bn * 8);
      const zs = zdx.readUInt32LE(bn * 8 + 4);
      blocks.set(bn, zlib.inflateSync(zdt.subarray(zo, zo + zs)));
    }
    const b = blocks.get(bn);
    const eo = b.readUInt32LE(4 + en * 8);
    const es = b.readUInt32LE(4 + en * 8 + 4);
    out.push([key, b.subarray(eo, eo + es).toString('utf8').replace(/\0+$/, '')]);
  }
  return out;
}

function readRawDictionary(base) {
  const idx = fs.readFileSync(`${base}.idx`);
  const dat = fs.readFileSync(`${base}.dat`);
  const out = [];
  for (let i = 0; i + 6 <= idx.length; i += 6) {
    const o = idx.readUInt32LE(i);
    const n = idx.readUInt16LE(i + 4);
    out.push(dat.subarray(o, o + n).toString('utf8'));
  }
  return out;
}

// ---------- references ----------
// "Ps 33:6,9; 148:5; Mt 8:3" (the book and the chapter carry over) -> ["Ps.33.6", "Ps.33.9", "Ps.148.5", "Matt.8.3"]
function parseRefs(text, here) {
  const out = [];
  let book = null;
  let chapter = null;
  for (const part of text.replace(/\*\s*[A-Za-z]+\s*:?/g, ' ').split(/[;]/)) {
    const m = /^\s*((?:[123]\s?)?[A-Z][a-z]*)?\.?\s*(.*)$/.exec(part.trim());
    if (!m) continue;
    if (m[1]) {
      const id = SHORT[m[1].replace(/\s/g, '')];
      if (!id) { seen.refsDropped.push(`${here}: ${part.trim()}`); book = null; continue; }
      book = id;
      chapter = null;
    }
    if (!book) continue;
    for (let piece of m[2].split(',')) {
      piece = piece.replace(/[.\s]/g, '');
      if (!piece) continue;
      let cm = /^(\d+):(\d+)(?:-(?:(\d+):)?(\d+))?$/.exec(piece);
      let c;
      let v;
      let c2;
      let v2;
      if (cm) {
        c = +cm[1];
        v = +cm[2];
        c2 = cm[3] ? +cm[3] : c;
        v2 = cm[4] ? +cm[4] : null;
      } else {
        cm = /^(\d+)(?:-(\d+))?$/.exec(piece);
        if (!cm) { seen.refsDropped.push(`${here}: ${piece}`); continue; }
        if (chapter == null) {
          // a book of one chapter, written with the verse alone
          if (verseCount[book] && verseCount[book].length === 1) chapter = 1;
          else { seen.refsDropped.push(`${here}: ${book} ${piece}`); continue; }
        }
        c = chapter;
        v = +cm[1];
        c2 = c;
        v2 = cm[2] ? +cm[2] : null;
      }
      chapter = c2;
      if (!exists(book, c, v) || (v2 != null && !exists(book, c2, v2))) { seen.refsDropped.push(`${here}: ${book} ${piece}`); continue; }
      let ref = `${book}.${c}.${v}`;
      if (v2 != null) ref += c2 !== c ? `-${c2}.${v2}` : `-${v2}`;
      out.push(ref);
      seen.refs++;
    }
  }
  return out;
}

function buildRefs(topicsByVerse) {
  const dir = path.join(SRC, 'x-tsk', 'modules', 'comments', 'zcom', 'tsk');
  const read = { OT: readCommentary(dir, 'ot'), NT: readCommentary(dir, 'nt') };
  const slot = { OT: 2, NT: 2 };
  for (const b of BOOKS) {
    const t = b.testament;
    slot[t]++; // the book's own slot
    verseCount[b.id].forEach((count, ci) => {
      const c = ci + 1;
      slot[t]++; // the chapter's own slot
      const file = { o: [], v: {}, t: {} };
      for (let v = 1; v <= count; v++) {
        const raw = read[t](slot[t]++);
        const groups = [];
        let word = '';
        for (const lineRaw of raw.split(/<br\s*\/?>/)) {
          const line = lineRaw.trim();
          if (!line) continue;
          // the chapter's outline: <scripRef passage="Ge 1:3">3</scripRef> the light;
          const outline = /^<scripRef passage="[^"]*:(\d+)[^"]*">[^<]*<\/scripRef>\s*(.*)$/.exec(line);
          if (outline) { file.o.push([+outline[1], outline[2].replace(/<[^>]+>/g, '').replace(/[;.]\s*$/, '').trim()]); continue; }
          const refs = /<scripRef>/.test(line);
          if (!refs) { word = line.replace(/<[^>]+>/g, '').replace(/\.\s*$/, '').trim(); continue; }
          const list = [];
          for (const m of line.matchAll(/<scripRef>([^<]*)<\/scripRef>/g)) list.push(...parseRefs(m[1], `${b.id} ${c}:${v}`));
          if (!list.length) continue;
          const last = groups[groups.length - 1];
          if (last && last[0] === word) last[1].push(...list);
          else groups.push([word, list]);
        }
        if (groups.length) file.v[v] = groups;
        const topics = topicsByVerse.get(`${b.id}.${c}.${v}`);
        if (topics) file.t[v] = [...topics].sort((x, y) => x - y);
      }
      write(`refs/${b.id}/${c}.json`, file);
    });
  }
}

// ---------- the words: USFM with Strong's numbers ----------
function readUsfm(folder) {
  const out = {};
  for (const name of fs.readdirSync(folder)) {
    if (!/\.usfm$/i.test(name)) continue;
    const text = fs.readFileSync(path.join(folder, name), 'utf8');
    const id = /\\id\s+([A-Z0-9]{3})/.exec(text);
    const book = id && USFM[id[1]];
    if (!book) continue;
    let chapter = 0;
    let verse = 0;
    const chapters = {};
    // the verse's words only: not its notes, nor a Psalm's title before verse 1
    for (const part of text.split(/(?=\\c\s+\d+|\\v\s+\d+)/)) {
      const c = /^\\c\s+(\d+)/.exec(part);
      if (c) { chapter = +c[1]; verse = 0; chapters[chapter] = {}; continue; }
      const v = /^\\v\s+(\d+)(?:-\d+)?\s*([\s\S]*)$/.exec(part);
      if (!v || !chapter) continue;
      verse = +v[1];
      chapters[chapter][verse] = clean(v[2]);
    }
    out[book] = chapters;
  }
  return out;
}

function clean(raw) {
  return raw
    .replace(/¶/g, ' ')
    .replace(/\\f\s[\s\S]*?\\f\*/g, '')
    .replace(/\\x\s[\s\S]*?\\x\*/g, '')
    .replace(/\\\+?w\s+([^|\\]*?)\|[^\\]*?strong="[HG]0*(\d+)[^"]*"[^\\]*?\\\+?w\*/g, (_, word, n) => `{${word.trim()}|${n}}`)
    .replace(/\\\+?w\s+([^|\\]*?)(?:\|[^\\]*?)?\\\+?w\*/g, '$1')
    .replace(/\\(?:d|s\d?|r|mt\d?|ms\d?|sp|cl|cp|rem|h|toc\d?|ip)\b[^\n]*\n?/g, ' ')
    .replace(/\\\+?[a-z]+\d*\*?/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:?!’”)])/g, '$1')
    .replace(/([(“‘])\s+/g, '$1')
    .trim();
}

function buildWords(uses) {
  const english = readUsfm(path.join(SRC, 'x-kjv'));
  const greek = readUsfm(path.join(SRC, 'x-grcbyz'));
  for (const b of BOOKS) {
    const kind = b.testament === 'NT' ? 'G' : 'H';
    verseCount[b.id].forEach((count, ci) => {
      const c = ci + 1;
      const file = { e: {}, ...(kind === 'G' ? { g: {} } : {}) };
      const en = (english[b.id] || {})[c] || {};
      const orig = kind === 'G' ? ((greek[b.id] || {})[c] || {}) : {};
      for (let v = 1; v <= count; v++) {
        if (en[v]) file.e[v] = en[v];
        if (orig[v]) file.g[v] = orig[v];
        // how the King James renders each word, and where
        for (const m of (en[v] || '').matchAll(/\{([^|}]+)\|(\d+)\}/g)) {
          seen.words++;
          const n = +m[2];
          const u = uses[kind].get(n) || { n: 0, r: new Map(), v: [] };
          uses[kind].set(n, u);
          u.n++;
          const w = m[1].toLowerCase().replace(/[^a-z' -]/g, '');
          if (w) u.r.set(w, (u.r.get(w) || 0) + 1);
          const ref = `${b.id}.${c}.${v}`;
          if (u.v.length < USES_KEPT && u.v[u.v.length - 1] !== ref) u.v.push(ref);
        }
      }
      write(`words/${b.id}/${c}.json`, file);
    });
  }
}

function writeUses(uses) {
  // from an English word to the Hebrew and Greek words the King James translates with it
  const english = new Map();
  for (const kind of ['H', 'G']) {
    for (const [n, u] of uses[kind]) {
      for (const [word, times] of u.r) {
        if (!english.has(word)) english.set(word, []);
        english.get(word).push([`${kind}${n}`, times]);
      }
    }
  }
  const lookup = {};
  for (const [word, list] of english) lookup[word] = list.sort((a, b) => b[1] - a[1]).slice(0, 8).map((x) => x[0]);
  write('lexicon/english.json', lookup);
  for (const kind of ['H', 'G']) {
    const shards = new Map();
    for (const [n, u] of uses[kind]) {
      const s = Math.floor(n / 100);
      if (!shards.has(s)) shards.set(s, {});
      shards.get(s)[n] = { n: u.n, r: [...u.r].sort((a, b) => b[1] - a[1]).slice(0, 8), v: u.v };
    }
    for (const [s, data] of shards) write(`uses/${kind}/${s}.json`, data);
  }
}

// ---------- the dictionaries ----------
const words = (s) => s.replace(/\s+/g, ' ').trim();
function meaning(raw) {
  const see = [...raw.matchAll(/see (?:HEBREW|GREEK) for 0*(\d+)/g)].map((m) => +m[1]);
  const text = words(raw.replace(/see (?:HEBREW|GREEK) for 0*\d+/g, ' ').replace(/<[^>]+>/g, ' '));
  const cut = text.indexOf(':--');
  return { d: words(cut >= 0 ? text.slice(0, cut) : text).replace(/[;:,]$/, ''), k: cut >= 0 ? words(text.slice(cut + 3)).replace(/[.]$/, '') : '', s: [...new Set(see)] };
}

function buildLexicons() {
  const greek = {};
  for (const [key, raw] of readZDictionary(path.join(SRC, 'x-StrongsGreek', 'modules', 'lexdict', 'zld', 'strongsgreek'))) {
    const n = parseInt(key, 10);
    const w = /<orth>([^<]*)<\/orth>/.exec(raw);
    const x = /<orth[^>]*type="trans"[^>]*>([^<]*)<\/orth>/.exec(raw);
    const p = /<pron[^>]*>\{?([^<}]*)\}?<\/pron>/.exec(raw);
    const def = /<def>([\s\S]*?)<\/def>/.exec(raw);
    if (!n || !w || !def) continue;
    greek[n] = { w: w[1].trim(), x: x ? x[1].trim() : '', p: p ? p[1].trim() : '', ...meaning(def[1]) };
  }
  const hebrew = {};
  for (const raw of readRawDictionary(path.join(SRC, 'x-StrongsHebrew', 'modules', 'lexdict', 'rawld', 'strongshebrew', 'strongshebrew'))) {
    const m = /^0*(\d+)\\?\r?\n\s*\d+\s+(\S+(?:\s\S+)*?)\s{2,}(\S[^\r\n]*)\r?\n([\s\S]*)$/.exec(raw);
    if (!m) { if (/^\d{5}/.test(raw)) seen.unmatched.add(raw.slice(0, 50)); continue; }
    hebrew[+m[1]] = { w: '', x: m[2].trim(), p: m[3].trim(), ...meaning(m[4]) };
  }
  for (const [kind, data] of [['H', hebrew], ['G', greek]]) {
    const shards = new Map();
    for (const [n, e] of Object.entries(data)) {
      const s = Math.floor(+n / 100);
      if (!shards.has(s)) shards.set(s, {});
      shards.get(s)[n] = e;
    }
    for (const [s, d] of shards) write(`lexicon/${kind}/${s}.json`, d);
  }
  return { hebrew: Object.keys(hebrew).length, greek: Object.keys(greek).length };
}

// ---------- the topics ----------
// The topics a reader looks for first, with their Arabic names, so that Arabic readers can use the English-language index too.
const FEATURED = [
  ['FAITH', 'الإيمان'], ['PRAYER', 'الصلاة'], ['LOVE', 'المحبة'], ['HOPE', 'الرجاء'], ['FORGIVENESS', 'الغفران'], ['REPENTANCE', 'التوبة'], ['SALVATION', 'الخلاص'], ['GRACE OF GOD', 'نعمة الله'], ['MERCY', 'الرحمة'], ['HUMILITY', 'الاتضاع'], ['PATIENCE', 'الصبر'], ['PEACE', 'السلام'], ['JOY', 'الفرح'], ['WISDOM', 'الحكمة'], ['FEAR', 'مخافة الله'], ['HOLY SPIRIT', 'الروح القدس'], ['JESUS, THE CHRIST', 'يسوع المسيح'], ['GOD', 'الله'], ['ANGEL (A SPIRIT)', 'الملائكة'], ['SATAN', 'الشيطان'], ['SIN', 'الخطية'], ['TEMPTATION', 'التجربة'], ['RESURRECTION', 'القيامة'], ['HEAVEN', 'السماء'], ['BAPTISM', 'المعمودية'], ['CHURCH', 'الكنيسة'], ['FASTING', 'الصوم'], ['PRAISE', 'التسبيح'], ['WORSHIP', 'العبادة'], ['THANKFULNESS', 'الشكر'], ['OBEDIENCE', 'الطاعة'], ['RIGHTEOUSNESS', 'البر'], ['HOLINESS', 'القداسة'], ['MARRIAGE', 'الزواج'], ['CHILDREN', 'الأبناء'], ['PARENTS', 'الوالدون'], ['WIDOW', 'الأرملة'], ['AFFLICTIONS AND ADVERSITIES', 'الضيقات'], ['SORROW', 'الحزن'], ['DEATH', 'الموت'], ['LIFE', 'الحياة'], ['WORD OF GOD', 'كلمة الله'], ['COVENANT', 'العهد'], ['MINISTER, CHRISTIAN', 'الخدمة والخدام'], ['CHARITABLENESS', 'الرحمة بالفقراء'], ['POOR', 'الفقراء'], ['RICH, THE', 'الأغنياء'], ['PRIDE', 'الكبرياء'], ['ANGER', 'الغضب'], ['ENVY', 'الحسد'], ['COVETOUSNESS', 'الطمع ومحبة المال'], ['TONGUE', 'اللسان'], ['TRUTH', 'الحق'], ['MARY', 'مريم'], ['MOSES', 'موسى'], ['ABRAHAM', 'إبراهيم'], ['DAVID', 'داود'], ['PAUL', 'بولس'], ['PETER', 'بطرس'], ['JOHN', 'يوحنا'],
];

function titleOf(key) {
  return key.toLowerCase().replace(/(^|[\s,(-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
}

// "Exod.6.16-Exod.6.20" -> "Exod.6.16-20"; a reference to a place that is not in the Bible is left out
function topicRef(osis, name) {
  const [a, b] = osis.split('-');
  const pa = /^([^.]+)\.(\d+)\.(\d+)$/.exec(a);
  if (!pa) return null;
  const [, book, c, v] = pa;
  if (!exists(book, +c, +v)) { seen.topicRefsDropped.push(`${name}: ${osis}`); return null; }
  if (!b) return `${book}.${+c}.${+v}`;
  const pb = /^([^.]+)\.(\d+)\.(\d+)$/.exec(b);
  if (!pb || pb[1] !== book || !exists(book, +pb[2], +pb[3])) { seen.topicRefsDropped.push(`${name}: ${osis}`); return null; }
  return +pb[2] === +c ? `${book}.${+c}.${+v}-${+pb[3]}` : `${book}.${+c}.${+v}-${+pb[2]}.${+pb[3]}`;
}

function eachVerse(ref, fn) {
  const m = /^([^.]+)\.(\d+)\.(\d+)(?:-(?:(\d+)\.)?(\d+))?$/.exec(ref);
  const book = m[1];
  const c = +m[2];
  const v = +m[3];
  const endC = m[4] ? +m[4] : c;
  const endV = m[5] ? +m[5] : v;
  if (endC !== c) { fn(`${book}.${c}.${v}`); return; }
  if (endV - v > LONGEST_RANGE) { fn(`${book}.${c}.${v}`); return; }
  for (let i = v; i <= endV; i++) fn(`${book}.${c}.${i}`);
}

function buildTopics() {
  const raw = readZDictionary(path.join(SRC, 'x-nave', 'modules', 'lexdict', 'zld', 'nave'));
  const names = [];
  const shards = new Map();
  const byVerse = new Map();
  const numberOf = new Map();
  for (const [key, entry] of raw) {
    const def = /<def>([\s\S]*)<\/def>/.exec(entry);
    if (!def) continue;
    const lines = [];
    const n = names.length;
    for (const part of def[1].split(/<lb\s*\/>/)) {
      const tokens = [];
      let text = '';
      const re = /<ref osisRef="([^"]+)"[^>]*>[^<]*<\/ref>|<[^>]+>|([^<]+)/g;
      let m;
      while ((m = re.exec(part))) {
        if (m[1]) {
          const ref = topicRef(m[1], key);
          if (!ref) continue;
          const say = words(text).replace(/^(→\s*)+/, '').replace(/^[;,:.\s]+|[;,\s]+$/g, '');
          if (say) tokens.push(say);
          text = '';
          tokens.push(`#${ref}`);
          seen.topicRefs++;
          eachVerse(ref, (v) => {
            if (!byVerse.has(v)) byVerse.set(v, new Set());
            byVerse.get(v).add(n);
          });
        } else if (m[2]) text += m[2];
      }
      const rest = words(text).replace(/^(→\s*)+/, '').replace(/^[;,:.\s]+|[;,\s]+$/g, '');
      if (rest) tokens.push(rest);
      if (tokens.length) lines.push(tokens);
    }
    if (!lines.length) continue;
    names.push(titleOf(key));
    numberOf.set(key, n);
    const s = Math.floor(n / 100);
    if (!shards.has(s)) shards.set(s, {});
    shards.get(s)[n] = lines;
    seen.topics++;
  }
  for (const [s, d] of shards) write(`topics/${s}.json`, d);
  const featured = [];
  const missing = [];
  for (const [key, ar] of FEATURED) {
    if (numberOf.has(key)) featured.push([numberOf.get(key), ar]);
    else missing.push(key);
  }
  write('topics/index.json', { names, featured });
  return { byVerse, missing };
}

// ---------- all of it ----------
fs.rmSync(OUT, { recursive: true, force: true });
const { byVerse, missing } = buildTopics();
buildRefs(byVerse);
const uses = { H: new Map(), G: new Map() };
buildWords(uses);
writeUses(uses);
const lex = buildLexicons();
write('about.json', { sources: [
  { t: 'Treasury of Scripture Knowledge', use: 'cross-references', licence: 'Public domain', src: 'https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=TSK' },
  { t: "Nave's Topical Bible", use: 'topics', licence: 'Public domain', src: 'https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=Nave' },
  { t: "Strong's Hebrew and Greek dictionaries (1890)", use: 'word study', licence: 'Public domain', src: 'https://www.crosswire.org/sword/modules/ModInfo.jsp?modName=StrongsGreek' },
  { t: 'King James Version with Strong\'s numbers', use: 'word study', licence: 'Public domain', src: 'https://ebible.org/details.php?id=eng-kjv2006' },
  { t: '1904 Patriarchal Greek New Testament', use: 'the Greek text', licence: 'Public domain', src: 'https://ebible.org/details.php?id=grcbyz' },
] });

console.log(`cross-references: ${seen.refs}, ${seen.refsDropped.length} not understood`);
console.log(seen.refsDropped.slice(0, 25).join(' | '));
console.log(`topics: ${seen.topics}, references ${seen.topicRefs}, ${seen.topicRefsDropped.length} to places not in the Bible`);
console.log(seen.topicRefsDropped.slice(0, 12).join(' | '));
if (missing.length) console.log('featured topics not found:', missing.join(' | '));
console.log(`numbered words: ${seen.words}; dictionary: ${lex.hebrew} Hebrew, ${lex.greek} Greek; entries not understood: ${seen.unmatched.size}`, [...seen.unmatched].slice(0, 5));
