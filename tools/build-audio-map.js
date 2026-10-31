// Builds data/audio.json: where the human-read recording of every chapter is.
//   Arabic: St-Takla.org's own recordings, one file per chapter (Smith & Van Dyke text), and its Agpeya recordings.
//   English: LibriVox "Bible (KJV), Complete", read by Michael Armenta (public domain). A file holds several
//            chapters, so each chapter's start and end in the file are estimated from the length of its text.
//   English Agpeya: "The Agpeya Book of Hours" podcast, its set D (audio from agpeya.org; one man reads every hour),
//            one episode per hour. The Veil has no recording in either language.
//   The other languages (Latin, Hebrew, Spanish, German, Dutch, Chinese): tools/audio-langs.js.
// The app plays these files straight from those sites; nothing is downloaded here except the lists.
//   node tools/build-audio-map.js
const fs = require('fs');
const path = require('path');
const bible = require('../lib/bible');
const { addLanguages } = require('./audio-langs');

const OUT = path.join(__dirname, '..', 'data', 'audio.json');
const TAKLA = 'https://st-takla.org/Multimedia/BibleAudioFiles_normalized/person1_without_music/www.St-Takla.org--';
// our book id -> st-takla audio code (number.CODE)
const AR_CODES = {
  Gen: '01.GEN', Exod: '02.EXO', Lev: '03.LEV', Num: '04.NUM', Deut: '05.DEU', Josh: '06.JOS', Judg: '07.JDG', Ruth: '08.RUT', '1Sam': '09.1SA', '2Sam': '10.2SA',
  '1Kgs': '11.1KI', '2Kgs': '12.2KI', '1Chr': '13.1CH', '2Chr': '14.2CH', Ezra: '15.EZR', Neh: '16.NEH', Esth: '17.EST', Job: '18.JOB', Ps: '19.PSA', Prov: '20.PRO',
  Eccl: '21.ECC', Song: '22.SNG', Isa: '23.ISA', Jer: '24.JER', Lam: '25.LAM', Ezek: '26.EZE', Dan: '27.DAN', Hos: '28.HOS', Joel: '29.JOE', Amos: '30.AMO',
  Obad: '31.OBA', Jonah: '32.JON', Mic: '33.MIC', Nah: '34.NAH', Hab: '35.HAB', Zeph: '36.ZEP', Hag: '37.HAG', Zech: '38.ZEC', Mal: '39.MAL',
  Matt: '40.MAT', Mark: '41.MAR', Luke: '42.LUK', John: '43.JOH', Acts: '44.ACT', Rom: '45.ROM', '1Cor': '46.1CO', '2Cor': '47.2CO', Gal: '48.GAL', Eph: '49.EPH',
  Phil: '50.PHI', Col: '51.COL', '1Thess': '52.1TH', '2Thess': '53.2TH', '1Tim': '54.1TI', '2Tim': '55.2TI', Titus: '56.TIT', Phlm: '57.PHM', Heb: '58.HEB',
  Jas: '59.JAM', '1Pet': '60.1PE', '2Pet': '61.2PE', '1John': '62.1JO', '2John': '63.2JO', '3John': '64.3JO', Jude: '65.JUD', Rev: '66.REV',
};
// chapters LibriVox's section titles include but the reader skipped (heard by tools/timings/align.py: the file goes from the
// chapter before straight to "Chapter N+1"; Exodus 22 is in neither the 11-22 file nor the next one): no English recording
const EN_NOT_READ = { Exod: [22], '2Chr': [4, 8], Job: [14] };
const AGPEYA_AR ='https://st-takla.org/Multimedia/00-St-Takla.org_Coptic-Audio-Files/06-Arabic-Agbeya-Book-of-Prayers/Avva-Antonious-Team/St-Takla.org__Agbeya_';
const AGPEYA_FILES = { prime: '01-Baker', terce: '02-El-Talta', sext: '03-El-Satta', none: '04-El-Tas3a', vespers: '05-El-Ghoroob', compline: '06-El-Noum', midnight: '07-Nos-El-Leil' };
const AGPEYA_EN_FEED = 'https://anchor.fm/s/29e2d35c/podcast/rss';
// episode titles "D02. The First Hour: Morning Prayer (English)" -> our hour ids
const AGPEYA_EN_HOURS = { First: 'prime', Third: 'terce', Sixth: 'sext', Ninth: 'none', Eleventh: 'vespers', Twelfth: 'compline', Midnight: 'midnight' };

// LibriVox section titles ("Genesis Ch. 1 - 14", "Psalms 1 - 32", "Phillipians Ch. 1 - 4") -> our ids
const EN_NAMES = { 'song of solomon': 'Song', phillipians: 'Phil', philippians: 'Phil', psalms: 'Ps' };
function idFor(name) {
  const n = name.toLowerCase().trim();
  if (EN_NAMES[n]) return EN_NAMES[n];
  const b = bible.books.find(x => x.en.toLowerCase() === n && x.index < 66);
  return b ? b.id : null;
}
// seconds of the LibriVox announcement at the start of each file, and of "end of section" at its end
const INTRO = 16, OUTRO = 6;

(async () => {
  const map = { ar: {}, en: {}, agpeya: { ar: {}, en: {} }, credits: {
    ar: { name: 'St-Takla.org', url: 'https://st-takla.org/Multimedia/012-AudioBible-Araby-index.html' },
    en: { name: 'LibriVox — Bible (KJV), Complete, read by Michael Armenta (public domain)', url: 'https://librivox.org/bible-kjv-complete/' },
    agpeya: { name: 'St-Takla.org — Avva Antonious team', url: 'https://st-takla.org/Multimedia/006-Agpeya-index.html' },
    agpeyaEn: { name: 'The Agpeya Book of Hours podcast — English hours, audio from agpeya.org', url: 'https://anchor.fm/the-agpeya-book-of-hours' },
  } };

  // Arabic Bible: one file per chapter
  for (const [id, code] of Object.entries(AR_CODES)) {
    const b = bible.getBook(id); map.ar[id] = {};
    for (let c = 1; c <= b.chapters; c++) map.ar[id][c] = { url: `${TAKLA}${code}${String(c).padStart(id === 'Ps' ? 3 : 2, '0')}.m4a` };
  }
  for (const [id, f] of Object.entries(AGPEYA_FILES)) map.agpeya.ar[id] = { url: `${AGPEYA_AR}${f}.mp3` };

  // English Agpeya: one podcast episode per hour (only set D; the other sets mix in Arabic or cover a few hours)
  const feed = await (await fetch(AGPEYA_EN_FEED)).text();
  for (const item of feed.split('<item>').slice(1)) {
    const hour = (item.match(/<title>(?:<!\[CDATA\[)?\s*D\d+\.\s*The (\w+) Hour/) || [])[1];
    const url = (item.match(/<enclosure url="([^"]+)"/) || [])[1];
    if (AGPEYA_EN_HOURS[hour] && url) map.agpeya.en[AGPEYA_EN_HOURS[hour]] = { url: url.replace(/&amp;/g, '&') };
  }

  // English Bible: chapters inside LibriVox files
  const u = `https://librivox.org/api/feed/audiobooks/?title=${encodeURIComponent('^Bible (KJV), Complete')}&format=json&extended=1`;
  const book = (await (await fetch(u)).json()).books[0];
  let mapped = 0;
  for (const s of book.sections) {
    const m = s.title.match(/^(.*?)\s*(?:Ch\.)?\s*(\d+)\s*(?:-\s*(\d+))?\s*$/);
    if (!m) { console.log('  ? ', s.title); continue; }
    const id = idFor(m[1].replace(/\s*Ch\.?$/, ''));
    if (!id) { console.log('  ? book', s.title); continue; }
    const from = Number(m[2]), to = Number(m[3] || m[2]);
    const secs = Number(s.playtime);
    const skipped = EN_NOT_READ[id] || [];
    // each chapter's share of the file, by the length of its text (plus a little for "Chapter N")
    const lens = [];
    for (let c = from; c <= to; c++) { const ch = !skipped.includes(c) && bible.getChapter(id, c); lens.push(ch ? ch.verses.reduce((n, v) => n + (v.en || '').length + 12, 40) : 0); }
    const total = lens.reduce((a, b) => a + b, 0) || 1;
    const usable = Math.max(1, secs - INTRO - OUTRO);
    map.en[id] = map.en[id] || {};
    let acc = 0;
    lens.forEach((len, k) => {
      const c = from + k;
      const start = INTRO + usable * acc / total; acc += len;
      const end = INTRO + usable * acc / total;
      if (!map.en[id][c] && !skipped.includes(c)) { map.en[id][c] = { url: s.listen_url.replace('http://', 'https://'), start: Math.round(start * 10) / 10, end: Math.round(end * 10) / 10 }; mapped++; }
    });
  }
  // ---------- the deuterocanonical books (men's readings that play as plain audio files) ----------
  // English: LibriVox (public domain). Tobit: KJV read by Glenn O'Brien, one file per chapter (the app's own KJV text).
  //   1-2 Maccabees: Douay-Rheims read by Ron Altman, one file per chapter. Judith, Wisdom, Sirach, Baruch: Ron Altman's
  //   complete Douay-Rheims Bible (several chapters a file; each chapter's place estimated from the length of its text).
  // Arabic: Tobit and Judith read by Fr. Barsoum Ishak (archive.org, one file per chapter); his Wisdom, Sirach and
  //   1 Maccabees are on SoundCloud (below).
  map.credits.enDeutero = { name: 'LibriVox — Tobit (KJV) read by Glenn O\'Brien; Douay-Rheims read by Ron Altman (public domain)', url: 'https://librivox.org/bible-dra-complete-by-douay-rheims-version-drv/' };
  map.credits.arDeutero = { name: 'القمص برسوم إسحق — archive.org', url: 'https://archive.org/details/tobit_01' };
  const lv = async (id) => (await (await fetch(`https://librivox.org/api/feed/audiobooks/?id=${id}&format=json&extended=1`)).json()).books[0];
  const https = (u) => u.replace('http://', 'https://');
  const textLen = (id, c) => { const ch = bible.getChapter(id, c); return ch ? ch.verses.reduce((n, v) => n + (v.en || '').length + 12, 40) : 0; };
  let dc = 0;
  // Tobit (KJV), "Chapter 01" ... one file each
  for (const s of (await lv(10456)).sections) {
    const c = Number((s.title.match(/(\d+)/) || [])[1]); if (!c) continue;
    (map.en.Tob = map.en.Tob || {})[c] = { url: https(s.listen_url), cr: 'enDeutero' }; dc++;
  }
  // 1-2 Maccabees (Douay-Rheims), "Book 1, Chap.1" ... one file each
  for (const s of (await lv(18031)).sections) {
    const m = s.title.match(/Book\s*(\d)\D+(\d+)/); if (!m) continue;
    const id = m[1] === '1' ? '1Macc' : '2Macc';
    (map.en[id] = map.en[id] || {})[Number(m[2])] = { url: https(s.listen_url), cr: 'enDeutero' }; dc++;
  }
  // Judith, Wisdom, Sirach, Baruch inside Ron Altman's complete reading ("Sirach 16-29")
  const DRA_IDS = { judith: 'Jdt', wisdom: 'Wis', sirach: 'Sir', baruch: 'Bar' };
  for (const s of (await lv(18352)).sections) {
    const m = s.title.match(/^(\w+)\s+(\d+)\s*-\s*(\d+)$/); const id = m && DRA_IDS[m[1].toLowerCase()]; if (!id) continue;
    const from = Number(m[2]), to = Number(m[3]);
    const lens = []; for (let c = from; c <= to; c++) lens.push(textLen(id, c));
    const total = lens.reduce((a, b) => a + b, 0) || 1; const usable = Math.max(1, Number(s.playtime) - INTRO - OUTRO);
    let acc = 0; map.en[id] = map.en[id] || {};
    lens.forEach((len, k) => {
      const start = INTRO + usable * acc / total; acc += len; const end = INTRO + usable * acc / total;
      map.en[id][from + k] = { url: https(s.listen_url), start: Math.round(start * 10) / 10, end: Math.round(end * 10) / 10, cr: 'enDeutero' }; dc++;
    });
  }
  // Arabic Tobit and Judith: "أصحاح 12 سفر طوبيا ... .mp3"
  for (const [item, id] of [['tobit_01', 'Tob'], ['judith01', 'Jdt']]) {
    const meta = await (await fetch(`https://archive.org/metadata/${item}`)).json();
    for (const f of meta.files || []) {
      const c = Number((f.name.match(/^أصحاح\s*(\d+)/) || [])[1]); if (!c || !/\.mp3$/i.test(f.name)) continue;
      (map.ar[id] = map.ar[id] || {})[c] = { url: `https://archive.org/download/${item}/${encodeURIComponent(f.name)}`, cr: 'arDeutero' }; dc++;
    }
  }
  // Arabic Wisdom, Sirach and 1 Maccabees: Fr. Barsoum Ishak's SoundCloud playlists, one track per chapter. SoundCloud
  //   tracks play only in SoundCloud's own player, so these entries carry `sc` (the track for the player) instead of `url`.
  //   Each playlist page lists its track ids; SoundCloud's oEmbed gives each track's title ("أصحاح 12 | سفر الحكمة | ...").
  //   Chapters a playlist leaves out are looked up by the address pattern of that book. (Baruch and 2 Maccabees are not recorded yet.)
  map.credits.arSoundcloud = { name: 'القمص برسوم إسحق — SoundCloud', url: 'https://soundcloud.com/barsoum_elkomos_eshak/sets' };
  const SC_USER = 'https://soundcloud.com/barsoum_elkomos_eshak';
  const SC_SETS = { Wis: ['vvrup8bumtra', 'hekma'], Sir: ['ccyv8jocv79e', 'ibn-sera5-'], '1Macc': ['gov4azcu3hy9', '01mekabiin'] };
  const UA = { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36' } };
  const oembed = async (u) => { try { const r = await fetch(`https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(u)}`, UA); return r.ok ? await r.json() : null; } catch { return null; } };
  const trackOf = (o) => (decodeURIComponent((o.html.match(/url=([^&"]+)/) || [])[1] || '').match(/tracks\/(\d+)/) || [])[1];
  for (const [id, [set, prefix]] of Object.entries(SC_SETS)) {
    const html = await (await fetch(`${SC_USER}/sets/${set}`, UA)).text();
    const hyd = JSON.parse((html.match(/window\.__sc_hydration = (\[.*?\]);<\/script>/s) || [])[1] || '[]');
    const ids = ((hyd.find(x => x.hydratable === 'playlist') || {}).data || { tracks: [] }).tracks.map(t => t.id);
    const book = bible.getBook(id); const got = {};
    for (const t of ids) {
      const o = await oembed(`https://api.soundcloud.com/tracks/${t}`);
      const c = o && Number((o.title.match(/أصحاح\s*(\d+)/) || [])[1]);
      if (c && c <= book.chapters) got[c] = String(t);
    }
    for (let c = 1; c <= book.chapters; c++) {
      if (got[c]) continue;
      const o = await oembed(`${SC_USER}/${prefix}${String(c).padStart(2, '0')}`);
      if (o && Number((o.title.match(/أصحاح\s*(\d+)/) || [])[1]) === c) got[c] = trackOf(o);
    }
    for (const [c, t] of Object.entries(got)) if (t) { (map.ar[id] = map.ar[id] || {})[c] = { sc: `https://api.soundcloud.com/tracks/${t}`, cr: 'arSoundcloud' }; dc++; }
    console.log(`  SoundCloud ${id}: ${Object.keys(got).length}/${book.chapters}`);
  }
  console.log(`Deuterocanonical chapters: ${dc}`);
  const other = await addLanguages(map);
  console.log('Other languages:', Object.entries(other).map(([l, k]) => `${l} ${k}`).join(', '));

  fs.writeFileSync(OUT, JSON.stringify(map));
  const arCount = Object.values(map.ar).reduce((n, b) => n + Object.keys(b).length, 0);
  console.log(`Arabic chapters: ${arCount}; English chapters: ${mapped}; Agpeya hours: Arabic ${Object.keys(map.agpeya.ar).length}, English ${Object.keys(map.agpeya.en).length}`);
})();
