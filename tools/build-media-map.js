// Builds data/media/catalog.json: Coptic Orthodox hymns and sermons, human recordings in men's voices only.
// The app plays the files straight from their sites; only the lists (titles, where each file is, how long it is) are kept.
//   st-takla.org: the files it hosts itself on its Multimedia pages (hymns of named male cantors, a bishop's Tasbeha,
//     sermons). Pages that only link to other sites (RealAudio/WMA on old church sites) are left out.
//   archive.org: sermons put there by the churches themselves under Creative Commons licences (BY-NC-ND, CC0):
//     the Canadian Coptic Centre (Arabic) and St. Mary & St. John, San Ramon / NorCalCopts (English).
// Albums whose singers are not named (choirs, "various singers", whole liturgies with the congregation) are left out:
// the app plays men's voices only.
//   node tools/build-media-map.js            (pages and lengths are kept in data/media/.cache, so a second run is quick;
//                                             NOPROBE=1 skips measuring the lengths of new files)
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', 'data', 'media', 'catalog.json');
const CACHE = path.join(__dirname, '..', 'data', 'media', '.cache');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AgapeBibleApp/1.0 (personal study use)';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const MM = 'https://st-takla.org/Multimedia/';

// ---------- who sings or speaks ----------
const P = {
  boshra: { ar: 'المعلم بشرى عزيز', en: 'Cantor Boshra Aziz' },
  ayad: { ar: 'المعلم إبراهيم عياد', en: 'Cantor Ibrahim Ayad' },
  farag: { ar: 'المعلم فرج عبد المسيح', en: 'Cantor Farag Abdel-Messih' },
  gad: { ar: 'المعلم جاد لويس', en: 'Cantor Gad Lewis' },
  youannes: { ar: 'نيافة الأنبا يوأنس', en: 'H.G. Bishop Youannes' },
  gregorios: { ar: 'نيافة الأنبا غريغوريوس', en: 'H.G. Bishop Gregorios' },
  botros: { ar: 'القمص بطرس البراموسي', en: 'Fr. Botros El-Baramousy' },
  mina: { ar: 'نيافة الأنبا مينا', en: 'H.G. Bishop Mina' },
  dawood: { ar: 'القمص داود لمعي', en: 'Fr. Dawood Lamey' },
  angelos: { ar: 'أبونا أنجيلوس', en: 'Fr. Angelos' },
  malaty: { ar: 'القمص تادرس يعقوب ملطي', en: 'Fr. Tadros Y. Malaty' },
  angaelos: { ar: 'نيافة الأنبا أنجيلوس', en: 'H.G. Bishop Angaelos' },
  david: { ar: 'أبونا ديفيد عبد السيد', en: 'Fr. David Abdelsayed' },
  girgis: { ar: 'أبونا بولس جرجس', en: 'Fr. Paul Girgis' },
};

// ---------- where the recordings come from, and on what terms ----------
const SOURCES = {
  takla: {
    ar: 'موقع الأنبا تكلا هيمانوت', en: 'St-Takla.org', url: 'https://st-takla.org/Multimedia/_Multimedia-index.html',
    terms: 'Files hosted by St-Takla.org itself, offered there for free listening and download; the site the app already uses for its Bible and Agpeya recordings.',
  },
  ccc: {
    ar: 'المركز القبطي الكندي، على أرشيف الإنترنت', en: 'Canadian Coptic Centre, on the Internet Archive', url: 'https://archive.org/search?query=creator%3A%22Canadian+Coptic+Centre%22',
    licence: { ar: 'رخصة المشاع الإبداعي', en: 'Creative Commons BY-NC-ND 3.0 / CC0' }, terms: 'Uploaded by the church under Creative Commons BY-NC-ND 3.0 (one item CC0): free, non-commercial, unchanged, with credit.',
  },
  smsj: {
    ar: 'كنيسة السيدة العذراء ومار يوحنا القبطية الأرثوذكسية، سان رامون، على أرشيف الإنترنت', en: 'St. Mary & St. John Coptic Orthodox Church, San Ramon, on the Internet Archive', url: 'https://archive.org/details/Frtadrosmalaty-TheMissionOfTheChurch',
    licence: { ar: 'رخصة المشاع الإبداعي', en: 'Creative Commons BY-NC-ND 3.0' }, terms: 'Uploaded by the church under Creative Commons BY-NC-ND 3.0: free, non-commercial, unchanged, with credit.',
  },
};

// ---------- the catalogue: categories, then albums ----------
const CATEGORIES = [
  { id: 'tasbeha', ar: 'التسبحة', en: 'Midnight Praise' },
  { id: 'liturgy', ar: 'القداس ورفع البخور', en: 'Liturgy and Incense' },
  { id: 'seasons', ar: 'ألحان الأعياد والأصوام', en: 'Feasts and Fasts' },
  { id: 'sermons', ar: 'عظات', en: 'Sermons' },
];
const G = {
  feasts: { ar: 'الأعياد السيدية', en: 'Feasts of the Lord' },
  year: { ar: 'السنة القبطية', en: 'The Coptic year' },
  fasts: { ar: 'الأصوام', en: 'Fasts' },
  pascha: { ar: 'البصخة والقيامة', en: 'Holy Week and Resurrection' },
  church: { ar: 'ألحان الكنيسة', en: 'Hymns of the Church' },
  arabic: { ar: 'بالعربية', en: 'In Arabic' },
  english: { ar: 'بالإنجليزية', en: 'In English' },
};
const tk = (...pages) => pages.map(p => (p.startsWith('http') ? p : MM + p));
const BA = 'hymns/boshra-aziz/';
const BB = '02-Hymns/Moalem-Boshra-Aziz';
// st-takla albums: { id, cat, group, ar, en, by, pages }; archive.org albums: { ..., ia: [[item, file pattern?, ar title, en title]] }
const ALBUMS = [
  // Midnight Praise
  { id: 'tasbeha-boshra', cat: 'tasbeha', ar: 'ألحان التسبحة', en: 'Hymns of the Midnight Praise', by: 'boshra', pages: tk(`${BB}--Tasbeha-01.html`, `${BB}--Tasbeha-02.html`) },
  { id: 'praises-boshra', cat: 'tasbeha', ar: 'ألحان المدائح والإبصاليات', en: 'Praises and Psalis', by: 'boshra', pages: tk(BA + 'praises-1.html') },
  { id: 'kiahk-tasbeha-youannes', cat: 'tasbeha', ar: 'التسبحة الكيهكية', en: 'The Kiahk Midnight Praise', by: 'youannes', pages: tk('05-Praise-Tasbeha/06-Al-Tasbe7a-Al-Kiahkiya-Anba-Youannes.html') },
  // Liturgy and incense
  { id: 'basil-boshra', cat: 'liturgy', ar: 'ألحان القداس الباسيلي', en: 'Hymns of the Liturgy of St. Basil', by: 'boshra', pages: tk(BA + 'teaching-basil-liturgy.html') },
  { id: 'gregorian-boshra', cat: 'liturgy', ar: 'ألحان القداس الغريغوري', en: 'Hymns of the Liturgy of St. Gregory', by: 'boshra', pages: tk(BA + 'teaching-gergorian-liturgy.html') },
  { id: 'deacon-boshra', cat: 'liturgy', ar: 'مردات الشماس في رفع البخور', en: 'The Deacon\'s Responses: Raising of Incense', by: 'boshra', pages: tk(BA + 'deacon-prayers.html') },
  { id: 'patriarch-boshra', cat: 'liturgy', ar: 'ألحان استقبال الأب البطريرك', en: 'Hymns for the Patriarch', by: 'boshra', pages: tk(BA + 'patriarch.html') },
  { id: 'papal-gad', cat: 'liturgy', ar: 'الألحان البابوية', en: 'Papal Hymns', by: 'gad', pages: tk('02-Hymns/Papal-Hymns_Cantor-Gad-Lewis.html') },
  // Feasts and fasts
  { id: 'nayrouz-ayad', cat: 'seasons', group: 'year', ar: 'ألحان عيد النيروز', en: 'Hymns of the Nayrouz (Coptic New Year)', by: 'ayad', pages: tk('02-Hymns/Coptic-Nayrouz-Al7an-Nairooz_Ibrahim-Ayad.html') },
  { id: 'nayrouz-farag', cat: 'seasons', group: 'year', ar: 'ألحان رأس السنة القبطية', en: 'Hymns of the Coptic New Year', by: 'farag', pages: tk('02-Hymns/CopticNewYear-Nayrouz-Alhan_Farag-Abdel-Massih.html') },
  { id: 'nayrouz-cross-boshra', cat: 'seasons', group: 'year', ar: 'من النيروز إلى عيد الصليب', en: 'From the Nayrouz to the Feast of the Cross', by: 'boshra', pages: tk(BA + 'nairous-cross-1.html', BA + 'nairous-cross-2.html') },
  { id: 'cross-boshra', cat: 'seasons', group: 'year', ar: 'ألحان عيد الصليب', en: 'Hymns of the Feast of the Cross', by: 'boshra', pages: tk(BA + 'cross-1.html') },
  { id: 'kiahk-boshra', cat: 'seasons', group: 'year', ar: 'ألحان شهر كيهك', en: 'Hymns of the Month of Kiahk', by: 'boshra', pages: tk(`${BB}--Alhan-Shahr-Keyahk-Learn-01.html`, `${BB}--Alhan-Shahr-Keyahk-Learn-02.html`, `${BB}--Alhan-Shahr-Keyahk-Learn-03.html`, BA + 'kiahk-4.html') },
  { id: 'kiahk-liturgy-boshra', cat: 'seasons', group: 'year', ar: 'ألحان قداس شهر كيهك', en: 'Hymns of the Kiahk Liturgy', by: 'boshra', pages: tk(BA + 'kiahk-liturgy-1.html', BA + 'kiahk-liturgy-2.html', BA + 'kiahk-liturgy-3.html') },
  { id: 'nativity-boshra', cat: 'seasons', group: 'feasts', ar: 'ألحان عيد الميلاد', en: 'Hymns of the Nativity', by: 'boshra', pages: tk(`${BB}--Alhan-El-Milad-Nativity-Learn-01.html`, `${BB}--Alhan-El-Milad-Nativity-Learn-02.html`, `${BB}--Alhan-El-Milad-Nativity-Learn-03.html`, `${BB}--Alhan-El-Milad-Nativity-Learn-04.html`, BA + 'nativity-5.html') },
  { id: 'epiphany-boshra', cat: 'seasons', group: 'feasts', ar: 'ألحان عيد الغطاس', en: 'Hymns of the Epiphany', by: 'boshra', pages: tk(BA + 'epiphany-1.html') },
  { id: 'egypt-boshra', cat: 'seasons', group: 'feasts', ar: 'ألحان عيد دخول المسيح أرض مصر', en: 'Hymns of the Entry of Christ into Egypt', by: 'boshra', pages: tk(BA + 'egypt-1.html', BA + 'egypt-2.html', BA + 'egypt-3.html', BA + 'egypt-4.html') },
  { id: 'feasts-boshra', cat: 'seasons', group: 'feasts', ar: 'ألحان أعياد متنوعة', en: 'Hymns of Various Feasts', by: 'boshra', pages: tk(BA + 'feasts-1.html') },
  { id: 'jonah-boshra', cat: 'seasons', group: 'fasts', ar: 'ألحان صوم يونان', en: 'Hymns of Jonah\'s Fast', by: 'boshra', pages: tk(`${BB}--Great-Lent-Jonah-1.html`, `${BB}--Great-Lent-Jonah-2.html`) },
  { id: 'lent-boshra', cat: 'seasons', group: 'fasts', ar: 'ألحان الصوم الكبير', en: 'Hymns of Great Lent', by: 'boshra', pages: tk(`${BB}--Great-Lent-Tasbeha.html`, `${BB}--Great-Lent-Incense.html`, `${BB}--Great-Lent-Liturgy-1.html`, `${BB}--Great-Lent-Liturgy-2.html`, `${BB}--Great-Lent-Liturgy-3.html`, `${BB}--Great-Lent-Liturgy-4.html`, BA + 'great-lent-5.html') },
  { id: 'apostles-boshra', cat: 'seasons', group: 'fasts', ar: 'ألحان صوم وعيد الرسل', en: 'Hymns of the Apostles\' Fast and Feast', by: 'boshra', pages: tk(BA + 'apostles-fast.html', `${BB}--Feast-of-the-Apostles-Hymns-01.html`) },
  { id: 'holy-week-boshra', cat: 'seasons', group: 'pascha', ar: 'ألحان أسبوع الآلام', en: 'Hymns of Holy Week', by: 'boshra', pages: tk(...[1, 2, 3, 4, 5, 6, 7].map(n => `${BB}--Holy-Week-Alhan-0${n}.html`)) },
  { id: 'resurrection-boshra', cat: 'seasons', group: 'pascha', ar: 'ألحان القيامة والخماسين', en: 'Hymns of the Resurrection and the Holy Fifty Days', by: 'boshra', pages: tk(...[1, 2, 3, 4, 5].map(n => `${BB}_Alhan-Resurrection-n-Khamaseen-0${n}.html`)) },
  // Sermons
  { id: 'gregorios-1984', cat: 'sermons', group: 'arabic', ar: 'عظات مختارة عام 1984', en: 'Selected Sermons, 1984', by: 'gregorios', pages: tk('04-Sermons/001-Coptic-3ezat/H-G-Bishop-Ghrighorious-CopticSermons-01-1984.html') },
  // Fr. Botros El-Baramousy: one album per year, from the pages his index lists (filled in below)
  { id: 'botros', cat: 'sermons', group: 'arabic', by: 'botros', index: MM + 'sermons/fr-botros-elbaramousy/index.html' },
  { id: 'mina', cat: 'sermons', group: 'arabic', ar: 'عظات', en: 'Sermons', by: 'mina', src: 'ccc', ia: [
    ['SermonArabicBishopMinaSaturday17Aug13MaryTheServant', null, 'مريم الخادمة', 'Mary the Servant'],
    ['SermonArabicBishopMinaFriday16Aug13HonorYourFatherAndMother', null, 'أكرم أباك وأمك', 'Honour Your Father and Mother'],
    ['ArabicSermonBishopMinaSaturday20140125LifeOfAbandonment', null, 'حياة التسليم', 'The Life of Surrender'],
    ['ArabicSermonBishopMinaThursday21Aug2014SaintMaryFeast', null, 'عيد السيدة العذراء', 'The Feast of St. Mary'],
  ] },
  { id: 'dawood-come', cat: 'sermons', group: 'arabic', ar: 'تعالوا إليّ', en: 'Come to Me', by: 'dawood', src: 'ccc', ia: [
    ['SermonArabicFrDawoodLameySaturday25Aug12ComeToMe04', /Come-To-Me-(\d+)\.mp3$/, 'تعالوا إليّ {n}', 'Come to Me {n}'],
  ] },
  { id: 'dawood-love', cat: 'sermons', group: 'arabic', ar: 'المحبة', en: 'Love', by: 'dawood', src: 'ccc', ia: [
    ['SermonArabicFrDawoodLameyMonday27Aug12Love1', null, 'المحبة 1', 'Love 1'],
    ['SermonArabicFrDawoodLameyMonday27Aug12Love2', null, 'المحبة 2', 'Love 2'],
  ] },
  { id: 'angelos-2008', cat: 'sermons', group: 'arabic', ar: 'عظة', en: 'A Sermon', by: 'angelos', src: 'ccc', ia: [
    ['SermonArabicFrAngelosFriday25Apr08', null, 'عظة يوم 25 أبريل 2008', 'Sermon of 25 April 2008'],
  ] },
  { id: 'malaty-en', cat: 'sermons', group: 'english', lang: 'en', ar: 'عظات بالإنجليزية', en: 'Sermons', by: 'malaty', src: 'smsj', ia: [
    ['Frtadrosmalaty-TheMissionOfTheChurch', null, 'رسالة الكنيسة', 'The Mission of the Church'],
    ['Fr.TadrosY.Malaty-TemptationsOfChrist', null, 'تجارب المسيح', 'The Temptations of Christ'],
    ['Fr.TadrosY.Malaty-WashingTheFeetOfMen', null, 'غسل أرجل الناس', 'Washing the Feet of Men'],
  ] },
  { id: 'nccyc-2010', cat: 'sermons', group: 'english', lang: 'en', ar: 'محاضرات مؤتمر الشباب 2010', en: 'Youth Conference Lectures, 2010', by: 'angaelos', src: 'smsj', ia: [
    ['Nccyc2010-Lecture1-ImportanceOfHavingABalancedLife', null, 'أهمية الحياة المتوازنة', 'The Importance of a Balanced Life'],
    ['Nccyc2010-Lecture2-HarmonyBetweenMindEmotionBodyAndSpirit', null, 'التناغم بين العقل والمشاعر والجسد والروح', 'Harmony of Mind, Emotion, Body and Spirit', 'david'],
    ['Nccyc2010-Lecture3-LivingAsAGoodChristianWithTheRecentTechnology', null, 'الحياة المسيحية مع التكنولوجيا الحديثة', 'Living as a Christian with Today\'s Technology'],
    ['Nccyc2010-Lecture4-LearningHowToGiveGloryToGodInAllAspectsOfLife', null, 'تمجيد الله في كل جوانب الحياة', 'Giving Glory to God in All of Life'],
    ['Nccyc2010-Lecture5-WrapUp', null, 'الختام', 'Closing Words'],
  ] },
  { id: 'girgis-2016', cat: 'sermons', group: 'english', lang: 'en', ar: 'صوت في العاصفة', en: 'A Voice in the Storm', by: 'girgis', src: 'ccc', ia: [
    ['FatherPaulGirgisSermonServantsDay', /frpaulgirgissermon\.mp3$/, 'صوت في العاصفة: مؤتمر الخدام 2016', 'A Voice in the Storm: Servants’ Conference, 2016'],
  ] },
];
// titles the pages give badly (a file name's end -> { ar, en })
const FIX = {
  'Basil-liturgy-teaching-Coptic-2.mp3': { en: 'St. Basil\'s Liturgy, teaching the Coptic hymns - part 2' },
  'Basil-liturgy-teaching-Coptic-3.mp3': { en: 'St. Basil\'s Liturgy, teaching the Coptic hymns - part 3' },
  '2-okireyos-metaso-basily.mp3': { en: 'O Kyrios Metasou, Coptic' },
  'enfoty-nai-nan-large-1.mp3': { ar: 'إفنوتي ناي نان الكبيرة - ج1', en: 'Efnouti Nai Nan, long tune - 1' },
  'enfoty-nai-nan-large-2.mp3': { ar: 'إفنوتي ناي نان الكبيرة - ج2', en: 'Efnouti Nai Nan, long tune - 2' },
  'priests-liturgy-1.mp3': { ar: 'تعليم ألحان الكهنة في القداس', en: 'The priest\'s hymns of the Liturgy, teaching' },
};
const BOTROS_YEAR =(y) => ({ ar: y ? `عظات بيت الخلوة ${y}` : 'عظات متنوعة', en: y ? `Retreat House Sermons, ${y}` : 'Various Sermons' });
const AR_MONTHS = { january: 'يناير', february: 'فبراير', march: 'مارس', april: 'أبريل', may: 'مايو', june: 'يونيو', july: 'يوليو', august: 'أغسطس', september: 'سبتمبر', october: 'أكتوبر', november: 'نوفمبر', december: 'ديسمبر' };

// ---------- fetching (cached) ----------
fs.mkdirSync(CACHE, { recursive: true });
const cacheFile = (u) => path.join(CACHE, u.replace(/^https?:\/\//, '').replace(/[^\w.-]+/g, '_').slice(-180));
async function get(u, { json = false } = {}) {
  const f = cacheFile(u);
  if (fs.existsSync(f)) { const s = fs.readFileSync(f, 'utf8'); return json ? JSON.parse(s) : s; }
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(u, { headers: { 'User-Agent': UA } });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const buf = Buffer.from(await r.arrayBuffer());
      let s;
      if (json) s = buf.toString('utf8');
      else { try { s = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { s = new TextDecoder('windows-1256').decode(buf); } } // the site's pages are UTF-8 or Windows-1256, whatever they declare
      fs.writeFileSync(f, s);
      await sleep(700); // politely
      return json ? JSON.parse(s) : s;
    } catch (e) { if (i === 3) throw e; await sleep(1500 * (i + 1)); }
  }
}

// ---------- one st-takla album page -> tracks with Arabic and English titles ----------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', hellip: '…', ndash: '–', mdash: '—' };
const ents = (s) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e) => (e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e.toLowerCase()] ?? all));
const isAr = (w) => /[؀-ۿ]/.test(w);
const isEn = (w) => /[A-Za-z]/.test(w);
// the site's words around each file ("Download hymn:", "استمع", "mp3"...) are not part of the title
function cleanEn(s) {
  return s.replace(/\b(download|listen|dld)\b\s*(the\s+)?(coptic\s+)?(hymn|sermon|lahn|la7n)?\s*:?/gi, ' ').replace(/\.?\b(mp3|wav|m4a)\b/gi, ' ')
    .replace(/\s+/g, ' ').replace(/^[\s\-–:,.)/]+|[\s\-–:,(/]+$/g, '').trim();
}
function cleanAr(s) {
  return s.replace(/(^|\s)(تحميل|حمل|حمّل)\s+(لحن|عظة|ترنيمة)\s*:/g, ' ').replace(/(^|\s)(تحميل|حمل|حمّل|استمع|إستمع|استماع)(?=\s|$|:):?/g, ' ').replace(/(^|\s)(تحميل|حمل|حمّل)(?=\s)/g, ' ')
    .replace(/\s+/g, ' ').replace(/^[\s\-–:،,.)]+|[\s\-–:،,(]+$/g, '').trim();
}
// words -> the Arabic part and the English part (numbers and marks go with the words around them)
function split(text) {
  const out = { ar: [], en: [] }; let cur = null, run = [];
  const flush = () => { if (cur && run.length) out[cur].push(run.join(' ')); run = []; };
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const k = isAr(w) ? 'ar' : isEn(w) ? 'en' : null;
    if (k && cur && k !== cur) flush();
    if (k) cur = k;
    run.push(w);
  }
  flush();
  return out;
}
const fileTitle = (u) => decodeURIComponent(u.split('/').pop()).replace(/\.\w+$/, '').replace(/^www\.st-takla\.org_*-*/i, '').replace(/Moalem-Boshra-Aziz-*|boshra-aziz-*/gi, '').replace(/^[\d_-]+/, '').replace(/[-_]+/g, ' ').trim();

function parseAlbumPage(html, pageUrl) {
  let body = html.slice(Math.max(0, html.indexOf('id="bodytext"')));
  const end = body.search(/<!-- footer with contacts -->|href="[^"]*\/Holy-Bible_\.html"/);
  if (end > 0) body = body.slice(0, end);
  // the page as text with a mark where each file is linked (its <a> is often left unclosed, so link texts are just text)
  const parts = []; // { text } or { url }
  const re = /<a\b[^>]*href=["']([^"']+\.(?:mp3|m4a))["'][^>]*>|<audio[\s\S]*?<\/audio>|<[^>]+>|[^<]+/gi;
  for (const m of body.matchAll(re)) {
    if (m[1]) {
      // a link closed before the next link or table cell: its words ("Download hymn: …", "تحميل لحن: …") are the title
      const rest = body.slice(m.index + m[0].length, m.index + m[0].length + 1500);
      const close = rest.search(/<\/a>/i), next = rest.search(/<a\b|<td\b|<tr\b/i);
      const atext = close >= 0 && (next < 0 || close < next) ? ents(rest.slice(0, close).replace(/<[^>]+>/g, ' ')) : '';
      parts.push({ url: new URL(m[1].replace(/&amp;/g, '&'), pageUrl).href.replace(/^http:/, 'https:'), atext });
    }
    else if (m[0][0] !== '<') parts.push({ text: ents(m[0]) });
  }
  // only files the site hosts itself
  const own = (u) => /^https:\/\/(www\.)?st-takla\.org\//i.test(u);
  const order = [];
  for (const p of parts) if (p.url && own(p.url) && !order.includes(p.url)) order.push(p.url);
  if (!order.length) return [];
  const first = (u) => parts.findIndex(p => p.url === u), last = (u) => parts.map(p => p.url).lastIndexOf(u);
  const textOf = (a, b) => parts.slice(a, b).filter(p => !p.url).map(p => p.text).join(' ').replace(/\s+/g, ' ');
  const tracks = order.map(u => ({ url: u, bits: [textOf(first(u), last(u))] })); // the words between a file's own links
  // an item's number: "3)" or "3 -" where the page has them (the last one), else the first "3" standing alone
  const numberAt = (text, n) => [...text.matchAll(new RegExp(`(^|\\s)${n}\\s*(\\)|-)(?=\\s|$)`, 'g'))].pop() || new RegExp(`(^|\\s)${n}(?=\\s|$)`).exec(text);
  const cutAtNumber = (text, n) => { const m = numberAt(text, n); return m ? [text.slice(0, m.index), text.slice(m.index + m[0].length)] : [text, '']; };
  // before the first file: from its number on (the page's own heading comes before it; a second page of an
  // album goes on counting where the first stopped)
  const head0 = textOf(0, first(order[0])) + ' ';
  const start = Number(([...head0.matchAll(/(?:^|\s)(\d+)\s*(?:\)|-)(?=\s)/g)].pop() || [])[1]) || 1;
  tracks[0].bits.push(cutAtNumber(head0, start)[1]);
  // between two files: the end of the first's title, the next number, the start of the next one's title
  // (no next number: the next file is a second part of the same item); after the last file: up to "listen to all"
  // or the list of the album's pages ("1 | 2 | 3")
  let expect = start + 1;
  order.forEach((u, i) => {
    const gap = textOf(last(u) + 1, i + 1 < order.length ? first(order[i + 1]) : parts.length) + ' ';
    if (i + 1 < order.length) {
      if (numberAt(gap, expect)) { const [tail, head] = cutAtNumber(gap, expect++); tracks[i].bits.push(tail); tracks[i + 1].bits.push(head); }
      else { tracks[i].bits.push(gap); tracks[i + 1].partOf = tracks[i].partOf || tracks[i]; }
    } else tracks[i].bits.push(gap.split(/Listen to all|استمع لكل|استماع لكل|إستمع لكل|Related|تقصير الرابط|\S+\s*\|\s*\d|\d\s*\|/)[0]);
  });
  // the first words in each language that are more than the site's "download / listen"
  const pick = (chunks, clean, re) => chunks.map(clean).find(x => (x.match(re) || []).length >= 3) || '';
  const titles = (text) => { const s = split(text); return { ar: pick(s.ar, cleanAr, /[\u0621-\u064A]/g), en: pick(s.en, cleanEn, /[A-Za-z]/g) }; };
  for (const t of tracks) {
    const own = titles(parts.filter(p => p.url === t.url).map(p => p.atext).join(' '));
    if (own.ar && own.en) Object.assign(t, own, { linked: true }); else Object.assign(t, titles(t.bits.join(' ')));
  }
  for (const t of tracks) if (t.partOf && !t.linked && !t.partOf.linked) { const n = tracks.filter(x => x.partOf === t.partOf).indexOf(t) + 2; t.ar = `${t.partOf.ar} - ${n}`; t.en = `${t.partOf.en} - ${n}`; }
  return tracks.map(t => ({ url: t.url, ar: t.ar, en: t.en || fileTitle(t.url), ...FIX[Object.keys(FIX).find(k => t.url.endsWith(k))] }));
}

// ---------- how long a recording is: the first bytes of the file (MP3 frame header, Xing/VBRI, or MP4 'mvhd') ----------
const BR = { 1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], 2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160] };
const SR = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
function mp3Duration(buf, total) {
  let i = 0;
  if (buf.toString('latin1', 0, 3) === 'ID3') i = 10 + ((buf[6] & 127) << 21 | (buf[7] & 127) << 14 | (buf[8] & 127) << 7 | (buf[9] & 127));
  for (; i + 4 < buf.length; i++) {
    if (buf[i] !== 0xff || (buf[i + 1] & 0xe0) !== 0xe0) continue;
    const ver = (buf[i + 1] >> 3) & 3, layer = (buf[i + 1] >> 1) & 3, bri = buf[i + 2] >> 4, sri = (buf[i + 2] >> 2) & 3;
    if (ver === 1 || layer !== 1 || bri === 0 || bri === 15 || sri === 3) continue; // layer III only
    const kbps = BR[ver === 3 ? 1 : 2][bri], rate = SR[ver][sri], spf = ver === 3 ? 1152 : 576;
    const mono = (buf[i + 3] >> 6) === 3;
    const side = ver === 3 ? (mono ? 17 : 32) : (mono ? 9 : 17);
    const x = buf.toString('latin1', i + 4 + side, i + 8 + side);
    if ((x === 'Xing' || x === 'Info') && buf.readUInt32BE(i + 8 + side) & 1) return Math.round(buf.readUInt32BE(i + 12 + side) * spf / rate);
    if (buf.toString('latin1', i + 36, i + 40) === 'VBRI') return Math.round(buf.readUInt32BE(i + 36 + 14) * spf / rate);
    return total ? Math.round((total - i) * 8 / (kbps * 1000)) : null;
  }
  return null;
}
function mp4Duration(buf) {
  const k = buf.indexOf('mvhd', 0, 'latin1'); if (k < 0) return null;
  const v = buf[k + 4];
  return v === 1 ? Math.round(Number(buf.readBigUInt64BE(k + 4 + 24)) / buf.readUInt32BE(k + 4 + 20)) : Math.round(buf.readUInt32BE(k + 4 + 16) / buf.readUInt32BE(k + 4 + 12));
}
const durFile = path.join(CACHE, 'durations.json');
const durs = fs.existsSync(durFile) ? JSON.parse(fs.readFileSync(durFile, 'utf8')) : {};
async function probe(u) {
  if (u in durs) return durs[u];
  let d = null;
  try {
    const r = await fetch(u, { headers: { 'User-Agent': UA, Range: 'bytes=0-65535' } });
    if (r.status === 404) d = -1; // gone: left out
    else if (r.ok) {
      const buf = Buffer.from(await r.arrayBuffer());
      const total = Number((r.headers.get('content-range') || '').split('/')[1]) || Number(r.headers.get('content-length')) || 0;
      d = /\.m4a$/i.test(u) ? mp4Duration(buf) : mp3Duration(buf, total);
      if (d === null) d = 0;
    }
  } catch (e) { console.log('   ? ', u, e.message); }
  if (d !== null) { durs[u] = d; fs.writeFileSync(durFile, JSON.stringify(durs)); }
  await sleep(400);
  return d;
}

// ---------- build ----------
(async () => {
  const albums = {};
  let skipped = 0;
  async function takla(def, pages) {
    const tracks = [];
    for (const p of pages) {
      const html = await get(p);
      if (!html) { console.log('  no page', p); continue; }
      for (const t of parseAlbumPage(html, p)) if (!tracks.some(x => x.url === t.url)) tracks.push(t);
    }
    return tracks;
  }
  for (const def of ALBUMS) {
    if (def.index) { // Fr. Botros: an index of monthly pages
      const html = await get(def.index);
      const pages = [...new Set([...html.matchAll(/href=["']([^"']*(retreat-house-\d{4}-\w+|dateless-collection-\d+)\.html)["']/g)].map(m => new URL(m[1], def.index).href))];
      const byYear = new Map();
      for (const p of pages) { const y = (p.match(/retreat-house-(\d{4})/) || [])[1] || ''; if (!byYear.has(y)) byYear.set(y, []); byYear.get(y).push(p); }
      const years = [...byYear.keys()].sort((a, b) => (b || '0').localeCompare(a || '0'));
      for (const y of years) {
        const id = `botros-${y || 'various'}`;
        const T = BOTROS_YEAR(y);
        const list = byYear.get(y).sort((a, b) => { const mo = (u) => Object.keys(AR_MONTHS).indexOf((u.match(/-(\w+)\.html$/) || [])[1]); return y ? mo(a) - mo(b) : a.localeCompare(b, 'en', { numeric: true }); });
        albums[id] = { ...def, id, ...T, index: undefined, src: 'takla', tracks: await takla(def, list) };
      }
      continue;
    }
    if (def.ia) {
      const tracks = [];
      for (const [item, pat, ar, en, by] of def.ia) {
        const meta = await get(`https://archive.org/metadata/${item}`, { json: true });
        const lic = meta.metadata.licenseurl || '';
        if (!/creativecommons\.org\/(licenses|publicdomain)\//.test(lic)) { console.log('  no licence, skipped:', item); continue; }
        // each recording the church put there, as MP3 (archive.org's own MP3 copy where the original is another format)
        const stem = (n) => n.replace(/\.\w+$/, '');
        const originals = [...new Set(meta.files.filter(f => f.source === 'original' && /\.(mp3|m4a|wav|wma|flac|ogg)$/i.test(f.name)).map(f => stem(f.name)))];
        const files = originals.map(s => meta.files.find(f => f.name === s + '.mp3') || meta.files.find(f => f.name === s + '.m4a')).filter(Boolean)
          .sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
        for (const f of files) {
          const n = pat ? Number((f.name.match(pat) || [])[1]) : null;
          if (pat && !n) continue;
          const len = String(f.length || '').includes(':') ? f.length.split(':').reduce((a, b) => a * 60 + Number(b), 0) : Math.round(Number(f.length) || 0);
          tracks.push({ url: `https://archive.org/download/${encodeURIComponent(item)}/${encodeURIComponent(f.name)}`, ar: ar.replace('{n}', n), en: en.replace('{n}', n), d: len || null, by: by || undefined, lic, page: `https://archive.org/details/${item}` });
        }
      }
      albums[def.id] = { ...def, ia: undefined, tracks };
      continue;
    }
    albums[def.id] = { ...def, src: 'takla', tracks: await takla(def, def.pages) };
  }

  // lengths of the st-takla files (and which still exist)
  const all = Object.values(albums).flatMap(a => a.tracks.filter(t => t.d === undefined));
  console.log(`probing ${all.length} files…`);
  let k = 0;
  for (const t of all) { if (process.env.NOPROBE) break; t.d = await probe(t.url); if (++k % 50 === 0) console.log(`  ${k}/${all.length}`); }

  // the catalogue as the app reads it
  const out = { builtAt: new Date().toISOString().slice(0, 10), sources: SOURCES, people: P, groups: G, categories: CATEGORIES.map(c => ({ ...c, albums: [] })), albums: {} };
  for (const a of Object.values(albums)) {
    const tracks = a.tracks.filter(t => { if (t.d === -1) { skipped++; return false; } return true; })
      .map(t => ({ ar: t.ar || '', en: t.en || '', url: t.url, d: t.d || null, ...(t.by ? { by: t.by } : {}), ...(t.lic ? { lic: t.lic, page: t.page } : {}) }));
    if (!tracks.length) { console.log('  empty album:', a.id); continue; }
    out.albums[a.id] = { id: a.id, cat: a.cat, group: a.group || null, ar: a.ar, en: a.en, by: a.by, lang: a.lang || (a.cat === 'sermons' ? 'ar' : 'cop'), src: a.src || 'takla', pages: a.pages || (a.src === 'takla' ? undefined : undefined), tracks };
    out.categories.find(c => c.id === a.cat).albums.push(a.id);
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  // a report: counts, missing titles
  let n = 0, secs = 0;
  for (const c of out.categories) {
    console.log(`\n${c.en}`);
    for (const id of c.albums) {
      const a = out.albums[id]; n += a.tracks.length; const s = a.tracks.reduce((x, t) => x + (t.d || 0), 0); secs += s;
      const noAr = a.tracks.filter(t => !t.ar).length;
      console.log(`  ${id.padEnd(24)} ${String(a.tracks.length).padStart(4)} tracks  ${(s / 3600).toFixed(1)} h${noAr ? `  (${noAr} without an Arabic title)` : ''}`);
    }
  }
  console.log(`\n${n} tracks, ${(secs / 3600).toFixed(0)} hours, ${skipped} files gone from their site -> ${path.relative(process.cwd(), OUT)}`);
})().catch(e => { console.error(e); process.exit(1); });
