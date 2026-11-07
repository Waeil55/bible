// Data for the app's other pages: the Agpeya, searching the Bible text, the daily readings and the Synaxarium.
const fs = require('fs');
const path = require('path');
const bible = require('./bible');

const DATA = path.join(__dirname, '..', 'data');

// ---------- Agpeya (data/agpeya/<lang>.json, built by tools/fetch-agpeya.js) ----------
const agpeyaCache = {};
function agpeya(lang) {
  if (!agpeyaCache[lang]) {
    const f = path.join(DATA, 'agpeya', `${lang === 'en' ? 'en' : 'ar'}.json`);
    agpeyaCache[lang] = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : { hours: [] };
  }
  return agpeyaCache[lang];
}
const agpeyaIndex = (lang) => agpeya(lang).hours.map(h => ({ id: h.id, title: h.title, sections: h.sections.map(s => s.title) }));
function agpeyaHour(lang, id) {
  const h = agpeya(lang).hours.find(x => x.id === id);
  return h ? { id: h.id, title: h.title, source: h.source, html: h.html, sections: h.sections } : null;
}

// ---------- Bible text search ----------
// Arabic is compared without diacritics and with the alef/ya/ta-marbuta forms unified.
const normAr = (s) => s.replace(/[ً-ٰٟـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
const normEn = (s) => s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ');
let verseIndex = null;
function buildVerseIndex() {
  verseIndex = [];
  for (const b of bible.books) {
    for (let c = 1; c <= b.chapters; c++) {
      const ch = bible.getChapter(b.id, c); if (!ch) continue;
      for (const v of ch.verses) verseIndex.push({ book: b.id, chapter: c, verse: v.n, ar: v.ar, en: v.en, nar: ' ' + normAr(v.ar || '') + ' ', nen: ' ' + normEn(v.en || '') + ' ' });
    }
  }
}
// All words must appear (in any order); a quoted phrase must appear as written.
function searchBible(q, { lang = 'ar', limit = 100, testament = null } = {}) {
  if (!verseIndex) buildVerseIndex();
  const isAr = /[؀-ۿ]/.test(q) || lang === 'ar';
  const norm = isAr ? normAr : normEn;
  const phrases = [...q.matchAll(/"([^"]+)"|«([^»]+)»/g)].map(m => norm(m[1] || m[2]).trim()).filter(Boolean);
  const words = norm(q.replace(/"[^"]+"|«[^»]+»/g, ' ')).split(/\s+/).filter(w => w.length > 1);
  if (!words.length && !phrases.length) return { total: 0, results: [] };
  const field = isAr ? 'nar' : 'nen';
  const tOf = testament ? new Set(bible.books.filter(b => b.testament === testament).map(b => b.id)) : null;
  const results = []; let total = 0;
  for (const v of verseIndex) {
    if (tOf && !tOf.has(v.book)) continue;
    const t = v[field];
    if (!words.every(w => t.includes(w)) || !phrases.every(p => t.includes(p))) continue;
    total++;
    if (results.length < limit) results.push({ book: v.book, chapter: v.chapter, verse: v.verse, text: isAr ? v.ar : v.en });
  }
  return { total, lang: isAr ? 'ar' : 'en', results };
}

// ---------- Human-read recordings (data/audio.json, built by tools/build-audio-map.js) ----------
let audioMap = null;
const audioData = () => (audioMap = audioMap || (fs.existsSync(path.join(DATA, 'audio.json')) ? JSON.parse(fs.readFileSync(path.join(DATA, 'audio.json'), 'utf8')) : { ar: {}, en: {}, agpeya: {}, credits: {} }));
// the languages with recordings of the Bible: Arabic, English and some of the others (tools/audio-langs.js)
const audioLangs = () => Object.keys(audioData()).filter(k => k !== 'agpeya' && k !== 'credits');
const audioLang = (lang) => (lang === 'en' || lang === 'ar' || audioLangs().includes(lang) ? lang : null);
// how many chapters of a language have a recording (0: none at all)
const audioCount = (lang) => Object.values(audioData()[audioLang(lang)] || {}).reduce((n, b) => n + Object.keys(b).length, 0);
function chapterAudio(lang, book, chapter) {
  const m = audioData(); const l = audioLang(lang);
  const a = l && m[l][book] && m[l][book][chapter];
  // cr: a reading credited apart (the deuterocanon); sc: a SoundCloud track (played in SoundCloud's own player)
  // lv: a LibriVox file (opens with LibriVox's announcement); est: a whole book in one long file (not measured)
  if (!a) return null;
  // the measured places (when this recording was measured) replace the estimated ones; `group`: the chapters that share
  // the file, in order, so one measurement of the file times them all
  const id = `${book}.${chapter}`; const timing = a.url ? getTiming('bible', l, id) : null;
  const group = a.url && a.start != null ? (urlIndex(l)[a.url] || []).map(([b, c]) => `${b}.${c}`) : [id];
  return { url: a.url, sc: a.sc, start: timing ? timing.start : a.start, end: timing ? timing.end : a.end, credit: m.credits[a.cr] || m.credits[l],
    kind: 'bible', lang: l, id, group, timing: timing && timing.url === a.url ? timing : null, ...(a.lv ? { lv: 1 } : {}), ...(a.est ? { est: 1 } : {}) };
}
function agpeyaAudio(lang, id) {
  const m = audioData(); const a = m.agpeya[lang === 'en' ? 'en' : 'ar'];
  if (!a || !a[id]) return null;
  const l = lang === 'en' ? 'en' : 'ar'; const timing = getTiming('agpeya', l, id);
  return { ...a[id], credit: (lang === 'en' && m.credits.agpeyaEn) || m.credits.agpeya, kind: 'agpeya', lang: l, id, group: [id], timing: timing && timing.url === a[id].url ? timing : null };
}
// recording url -> the chapters in it, in order (English LibriVox files hold several chapters)
const urlIdx = {};
function urlIndex(l) {
  if (urlIdx[l]) return urlIdx[l];
  const m = audioData(); const ix = {};
  for (const b of bible.books) for (const [c, a] of Object.entries((m[l] || {})[b.id] || {})) if (a.url) (ix[a.url] = ix[a.url] || []).push([b.id, Number(c), a.start || 0]);
  for (const k of Object.keys(ix)) ix[k].sort((x, y) => x[2] - y[2]);
  return (urlIdx[l] = ix);
}

// ---------- Daily readings (Katameros) and Synaxarium (data/katameros, data/synaxarium; tools/fetch-katameros.js) ----------
const coptic = require('./coptic');
const fileCache = {};
function dataFile(dir, lang) {
  // re-read when the downloader has written a newer file
  const f = path.join(DATA, dir, `${lang === 'en' ? 'en' : 'ar'}.json`);
  const mtime = fs.existsSync(f) ? fs.statSync(f).mtimeMs : 0;
  const k = dir + '/' + lang;
  if (!fileCache[k] || fileCache[k].mtime !== mtime) {
    let data = { days: {}, passages: {} };
    try { if (mtime) data = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { if (fileCache[k]) return fileCache[k].data; } // (a file being written)
    fileCache[k] = { mtime, data };
  }
  return fileCache[k].data;
}
const todayParts = () => { const t = new Date(); return { y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate() }; };
const copticInfo = (c, lang) => ({ ...c, month: coptic.MONTHS[lang === 'en' ? 'en' : 'ar'][c.m - 1] });
// The readings of a civil date. A date outside the downloaded range (or one the site gives no readings for) gets the
// readings of the same Coptic day (and the same weekday when possible) from another downloaded year; `approx` names that date.
function readings(lang, date) {
  const g = coptic.parseIso(date) || todayParts();
  const iso = coptic.iso(g); const c = coptic.toCoptic(g);
  const db = dataFile('katameros', lang);
  const dates = Object.keys(db.days);
  const hasReadings = (x) => x && x.items.some(i => i.k === 'r');
  let day = db.days[iso]; let from = null;
  if (!hasReadings(day) && dates.length) {
    const same = dates.filter(d => d !== iso && hasReadings(db.days[d]) && coptic.key(db.days[d].coptic) === coptic.key(c));
    from = same.find(d => coptic.weekday(coptic.parseIso(d)) === coptic.weekday(g)) || same[0] || null;
    if (from) day = db.days[from];
  }
  const out = { date: iso, weekday: coptic.weekday(g), coptic: copticInfo(c, lang), prev: coptic.iso(coptic.addDays(g, -1)), next: coptic.iso(coptic.addDays(g, 1)),
    range: dates.length ? { from: dates[0], to: dates[dates.length - 1] } : null, approx: from, title: '', items: [] };
  if (!day) return out;
  out.title = day.title;
  out.items = day.items.map(x => (x.k === 'r' ? { k: 'r', ref: x.ref, book: x.book, c: x.c, v: x.v, verses: lang === 'en' ? kjvVerses(x.book, db.passages[x.p] || []) : db.passages[x.p] || [] } : x));
  return out;
}
// The English readings in the King James Version, the app's own public-domain English Bible: the text collected with
// the Katameros is the New King James Version, which may not be republished whole (© Thomas Nelson). The
// deuterocanonical readings stay as collected (Douay-Rheims, public domain, numbered differently from the KJV Apocrypha).
function kjvVerses(book, verses) {
  const b = bible.getBook(book);
  if (!b || b.testament === 'DC') return verses;
  return verses.map(([c, v, text]) => {
    const ch = bible.getChapter(book, c);
    const kjv = ch && ch.verses[v - 1] && ch.verses[v - 1].en;
    return [c, v, kjv || text];
  });
}
// The Synaxarium of a Coptic day (month 1-13, day), or of a civil date.
function synaxarium(lang, { date, m, d } = {}) {
  const g = coptic.parseIso(date) || todayParts();
  const c = m && d ? { m: Number(m), d: Number(d) } : coptic.toCoptic(g);
  const max = (mm) => (mm === 13 ? 6 : 30);
  if (!(c.m >= 1 && c.m <= 13 && c.d >= 1 && c.d <= max(c.m))) return null;
  const step = (k) => { let mm = c.m, dd = c.d + k; if (dd < 1) { mm = mm === 1 ? 13 : mm - 1; dd = max(mm); } else if (dd > max(mm)) { mm = mm === 13 ? 1 : mm + 1; dd = 1; } return { m: mm, d: dd }; };
  const s = dataFile('synaxarium', lang).days[coptic.key(c)] || null;
  // the civil date of this Coptic day in the Coptic year of `date` (or of today)
  const y = coptic.toCoptic(g).y; const civil = c.m === 13 && c.d > coptic.monthDays(y, 13) ? null : coptic.iso(coptic.fromCoptic({ y, ...c }));
  return { coptic: copticInfo(civil ? { ...c, y } : c, lang), date: civil, prev: step(-1), next: step(1), months: coptic.MONTHS[lang === 'en' ? 'en' : 'ar'], heading: s ? s.heading : '', intro: s ? s.intro : '', saints: s ? s.saints : [] };
}

// ---------- Synaxarium recordings made in the app (data/recordings/synaxarium/<lang>/<month>-<day>.<ext> + .json) ----------
// A reader records a day's Synaxarium on the page; marks say when each paragraph starts, so playback follows the text.
const REC_DIR = path.join(DATA, 'recordings', 'synaxarium');
const REC_TYPES = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3', 'audio/aac': 'aac', 'audio/wav': 'wav' };
function recKey(lang, m, d) {
  const mm = Number(m), dd = Number(d);
  if (!(mm >= 1 && mm <= 13 && dd >= 1 && dd <= (mm === 13 ? 6 : 30))) return null;
  return { dir: path.join(REC_DIR, lang === 'en' ? 'en' : 'ar'), name: `${mm}-${dd}`, lang: lang === 'en' ? 'en' : 'ar' };
}
function synaxRecording(lang, m, d) {
  const k = recKey(lang, m, d); if (!k) return null;
  const meta = path.join(k.dir, k.name + '.json');
  if (!fs.existsSync(meta)) return null;
  try {
    const j = JSON.parse(fs.readFileSync(meta, 'utf8'));
    if (!fs.existsSync(path.join(k.dir, j.file))) return null;
    return { url: `/recordings/synaxarium/${k.lang}/${encodeURIComponent(j.file)}?v=${j.saved}`, duration: j.duration, marks: j.marks || [], saved: j.saved };
  } catch { return null; }
}
function saveSynaxRecording(lang, m, d, mime, body, { duration, marks } = {}) {
  const k = recKey(lang, m, d); if (!k) throw Object.assign(new Error('bad day'), { status: 400 });
  const ext = REC_TYPES[String(mime || '').split(';')[0].trim().toLowerCase()];
  if (!ext) throw Object.assign(new Error('not an audio recording'), { status: 415 });
  if (!body || !body.length) throw Object.assign(new Error('empty recording'), { status: 400 });
  fs.mkdirSync(k.dir, { recursive: true });
  deleteSynaxRecording(lang, m, d); // one recording per day and language
  const file = `${k.name}.${ext}`;
  fs.writeFileSync(path.join(k.dir, file), body);
  const clean = (Array.isArray(marks) ? marks : []).map(x => ({ i: Math.max(0, Math.floor(Number(x.i) || 0)), t: Math.max(0, Number(x.t) || 0) })).filter(x => Number.isFinite(x.t)).slice(0, 500);
  fs.writeFileSync(path.join(k.dir, k.name + '.json'), JSON.stringify({ file, mime, duration: Math.max(0, Number(duration) || 0), marks: clean, saved: Date.now(), size: body.length }));
  return synaxRecording(lang, m, d);
}
function deleteSynaxRecording(lang, m, d) {
  const k = recKey(lang, m, d); if (!k || !fs.existsSync(k.dir)) return false;
  let gone = false;
  for (const f of fs.readdirSync(k.dir)) if (f.startsWith(k.name + '.')) { fs.unlinkSync(path.join(k.dir, f)); gone = true; }
  return gone;
}

// ---------- Where each verse / section really is in a recording (data/timings/<kind>/<lang>/<id>.json) ----------
// Measured offline for every Arabic and English Bible recording, word by word (tools/timings/align.py, method "align-1"),
// or else by the app from the reader's pauses the first time a recording plays, then kept for every later play.
// kind "bible": id "Book.chapter", { start, end, starts: [verse start, seconds in the file] }; kind "agpeya": id = hour.
const TIMING_DIR = path.join(DATA, 'timings');
const timingFile = (kind, lang, id) => {
  if (!['bible', 'agpeya'].includes(kind) || !/^[A-Za-z0-9]{1,12}(\.\d{1,3})?$/.test(id)) return null;
  return path.join(TIMING_DIR, kind, (kind === 'bible' && audioLang(lang)) || (lang === 'en' ? 'en' : 'ar'), id + '.json');
};
function getTiming(kind, lang, id) {
  const f = timingFile(kind, lang, id);
  try { return f && fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; } catch { return null; }
}
function saveTiming(kind, lang, id, t) {
  const f = timingFile(kind, lang, id); if (!f) throw Object.assign(new Error('bad id'), { status: 400 });
  const num = (x) => Math.round(Math.max(0, Number(x) || 0) * 100) / 100;
  if (!t || !Array.isArray(t.starts) || !t.starts.length || t.starts.length > 400) throw Object.assign(new Error('bad timing'), { status: 400 });
  const starts = t.starts.map(num);
  for (let i = 1; i < starts.length; i++) if (starts[i] < starts[i - 1]) throw Object.assign(new Error('times out of order'), { status: 400 });
  // ph: for each verse / section, its phrases' [start, end] (phrases end at punctuation), for following word by word
  const ph = Array.isArray(t.ph) && t.ph.length === starts.length
    ? t.ph.map(list => (Array.isArray(list) ? list.slice(0, 80).map(p => [num(p && p[0]), num(p && p[1])]) : []))
    : null;
  // wd: for each verse / section, the time each of its words is spoken (from speech recognition)
  const wd = Array.isArray(t.wd) && t.wd.length === starts.length ? t.wd.map(list => (Array.isArray(list) ? list.slice(0, 400).map(num) : [])) : null;
  const rec = { start: num(t.start), end: num(t.end), starts, ph, wd, url: String(t.url || '').slice(0, 500), method: String(t.method || '').slice(0, 40), saved: Date.now() };
  // the offline word-by-word timing of the same recording stays; a browser's measurement is rougher
  const old = getTiming(kind, lang, id);
  if (old && old.method === 'align-1' && old.url === rec.url) return old;
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(rec));
  return rec;
}
// the recordings come from these sites only (the app reads them through its own server to measure them)
const AUDIO_HOSTS = ['st-takla.org', 'archive.org', 'www.archive.org', 'anchor.fm'];
const audioAllowed = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && AUDIO_HOSTS.includes(x.host); } catch { return false; } };

module.exports = { agpeyaIndex, agpeyaHour, searchBible, chapterAudio, agpeyaAudio, audioLangs, audioCount, readings, synaxarium, synaxRecording, saveSynaxRecording, deleteSynaxRecording, REC_DIR, getTiming, saveTiming, audioAllowed };
