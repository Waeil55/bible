// Downloads the church books Library from st-takla.org (Coptic Orthodox books in Arabic; H.H. Pope Shenouda III's
// English books and the Early Church Fathers in English) and stores clean light HTML per chapter:
//   data/library/<lang>/catalog.json            categories -> sections -> books (titles, authors)
//   data/library/<lang>/<book>/book.json        the book and its chapter titles
//   data/library/<lang>/<book>/<n>.json         one chapter { t, html, src }
// Each chapter keeps the address of its page on st-takla.org (the site asks that what is taken from it names it and
// links to the page). The raw pages are kept in data/library/.raw (not in git), so the books can be cleaned again
// without downloading anything: --offline. Resumable: pages already downloaded are not fetched again.
//   node tools/fetch-library.js                 # both languages
//   node tools/fetch-library.js --lang=ar --cat=shenouda
//   node tools/fetch-library.js --plan          # only list the books and their chapter counts
//   node tools/fetch-library.js --offline       # rebuild from the downloaded pages
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { fetchPage } = require('./crawl-commentary');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'library');
const RAW = path.join(OUT, '.raw');
const SITE = 'https://st-takla.org/';
const B = SITE + 'Full-Free-Coptic-Books/';
const args = process.argv.slice(2);
const opt = (k) => (args.find(a => a.startsWith(`--${k}=`)) || '').split('=')[1];
const LANGS = opt('lang') ? [opt('lang')] : ['ar', 'en'];
const ONLY_CAT = opt('cat');
const PLAN = args.includes('--plan'), OFFLINE = args.includes('--offline');
const GAP_MS = 300;          // at most one request starts every 0.3 s (the site is a church's own server)
const WORKERS = Number(opt('workers')) || 5;
const MAX_CHAPTERS = 600;
const TINY = 160;            // a page with less text than this (a heading page) is joined to the next one

// ---------- the books ----------
// kind 'list': a page listing books (sections from its h2/h3 headings); 'authors': a page listing authors' pages,
// each listing books; 'books': named book index pages; 'ecf': volumes of the Early Church Fathers (one book per work).
const SOURCES = {
  ar: [
    { cat: 'shenouda', title: 'كتب البابا شنوده الثالث', kind: 'shenouda', author: 'البابا شنوده الثالث',
      all: B + 'His-Holiness-Pope-Shenouda-III-Books-Online/Pope-Shenoda-Books-all.html',
      topics: ['01-Spiritual', '02-Service', '03-Bible', '04-Characters', '05-Creed', '06-Events', '07-Stories', '08-Figures', '09-Prayers']
        .map(t => B + `His-Holiness-Pope-Shenouda-III-Books-Online/Pope-Shenoda-Books-${t}.html`),
      // the list's "comparative theology" pamphlets only point to this book, which holds them
      extra: [[SITE + 'books/pope-sheounda-iii/new-heresies/index.html', 'بدع حديثة', 'لاهوتية وعقائدية']] },
    { cat: 'fathers', title: 'كتابات الآباء', kind: 'list', url: B + 'patristics.html', sectionIsAuthor: true },
    // one book per saint (the same sayings are also listed by subject on the site)
    { cat: 'sayings', title: 'أقوال الآباء', kind: 'list', url: B + 'FreeCopticBooks-015-Church-Fathers-Sayings/Akwal-Abaa2__00-index-01-by-Saint.html', section: '', authorFromTitle: /^أقوال\s+/ },
    { cat: 'bishops', title: 'كتب الآباء الأساقفة', kind: 'authors', authors: [
      [B + 'FreeCopticBooks-008-Anba-Metropolitan-Bishoy/Metroplit-Bishoy-Books_.html', 'الأنبا بيشوي مطران دمياط'],
      [B + 'FreeCopticBooks-006-His-Grace-Bishop-Makarios/Anba-Makarious-Books_.html', 'الأنبا مكاريوس الأسقف العام'],
      [SITE + 'books/anba-beniamin/index.html', 'الأنبا بنيامين أسقف المنوفية'],
      [B + 'FreeCopticBooks-009-Bishop-Moussa/Anba-Mousa-Books_.html', 'الأنبا موسى أسقف الشباب'],
      [B + 'FreeCopticBooks-010-Late-Bishop-Youannes/His-Grace-Anba-Yo2anas-Books_.html', 'الأنبا يوأنس أسقف الغربية'],
      [B + 'FreeCopticBooks-011-Late-Bishop-Bemen/His-Grace-Anba-Bemen-Books_.html', 'الأنبا بيمن أسقف ملوي'],
      [B + 'FreeCopticBooks-013-His-Grace-Bishop-Metaos/H-G-Anba-Meta2os-Books_.html', 'الأنبا متاؤس أسقف دير السريان'],
      [SITE + 'books/anba-raphael/index.html', 'الأنبا رافائيل الأسقف العام'],
      [SITE + 'books/anba-angelos/index.html', 'الأنبا أنجيلوس الأسقف العام'],
    ] },
    { cat: 'priests', title: 'كتب الآباء الكهنة والرهبان', kind: 'authors', authors: [
      [B + 'FreeCopticBooks-007-Father-Bishoy-Kamel/Fr-Bishoy-Kamel-Books_.html', 'القمص بيشوي كامل'],
      [B + 'FreeCopticBooks-020-Father-Tadros-Yaacoub-Malaty/Abouna-Tadrous-Yacoub-Malty-Books_.html', 'القمص تادرس يعقوب ملطي'],
      [B + 'FreeCopticBooks-018-Father-Athanasius-Fahmy-George/Abouna-Athanasios-Fahmi-George-Books_.html', 'القمص أثناسيوس فهمي جورج'],
      [SITE + 'books/fr-antonios-fekry/books.html', 'القمص أنطونيوس فكري'],
      [SITE + 'books/fr-morcos-dawoud/index.html', 'القمص مرقس داود'],
      [SITE + 'books/fr-angelos-almaqary/index.html', 'القمص أنجيلوس المقاري'],
      [SITE + 'books/fr-matthias-farid/index.html', 'القمص متياس فريد'],
      [B + 'FreeCopticBooks-023-Fr-Yoannes-St-Paul/Abouna-Youannes-El-Anba-Bola-Books_.html', 'القمص يوأنس الأنبا بولا'],
      [B + 'FreeCopticBooks-025-Father-Botrous-El-Baramousy/Fr-Botros-El-Baramosy--Books_.html', 'الراهب القس بطرس البرموسي'],
      [SITE + 'books/fr-dawood-lamey/index.html', 'القمص داود لمعي'],
    ] },
    { cat: 'scholars', title: 'كتب الأساتذة والباحثين', kind: 'authors', authors: [
      [SITE + 'books/habib-guirguis/books.html', 'القديس الأرشيدياكون حبيب جرجس'],
      [SITE + 'books/iris-habib-elmasry/index.html', 'المؤرخة إيريس حبيب المصري'],
      [B + 'FreeCopticBooks-030-Pauline-Todary/Researcher-Pauline-Todary-Books_.html', 'أ. بولين تودري'],
      // his page lists lists of his books by subject
      ...['patrology', 'hagiography', 'rites', 'feasts', 'spiritual', 'studies', 'sawiris'].map(p => [SITE + `books/youssef-habib/${p}.html`, 'أ. يوسف حبيب']),
      [SITE + 'books/maurice-tawadrous/index.html', 'د. موريس تاوضروس'],
      [SITE + 'books/noshy-abdel-shahid/index.html', 'د. نصحي عبد الشهيد'],
    ] },
    { cat: 'history', title: 'تاريخ الكنيسة', kind: 'books', books: [
      [SITE + 'Coptic-History/001-History-of-Christianity__Al-Tarikh-Al-Masi7i_index.html', 'التاريخ المسيحي', ''],
      [SITE + 'Coptic-History/002-The-Coptic-Orthodox-Councils__Al-Magame3-Al-Mokadasa-index-01.html', 'المجامع المقدسة', ''],
      [SITE + 'Coptic-History/003-Copts-During-the-Arabic-Islamic-Conquest-of-Egypt_index.html', 'الأقباط في عصر الحكم العربي', ''],
      [SITE + 'Coptic-History/004-CopticOrthodoxChurch-Second-Ten-Centuries_index.html', 'الكنيسة القبطية في الألف الثانية', ''],
    ] },
    // the site's encyclopedia of the Coptic rites, one book per part (Fr. Antonios Fekry's "seven sacraments" is under the priests)
    { cat: 'rites', title: 'الطقوس والأسرار', kind: 'list', url: SITE + 'Coptic-Faith-Creed-Dogma/Coptic-Rite-n-Ritual-Taks-Al-Kanisa/Orthodox-Rites-n-Rituals-000-index.html',
      match: /Orthodox-Rites-n-Rituals-000-index____/, section: '', author: '',
      extra: [[SITE + 'Coptic-Faith-Creed-Dogma/Coptic-Rite-n-Ritual-Taks-Al-Kanisa/11-Tasbeha-intro-B-Biniamein/Midnight-Praise-00-index.html', 'مقدمة في التسبحة']] },
    { cat: 'liturgy', title: 'كتب الكنيسة الطقسية', kind: 'books', books: [
      [SITE + 'Lyrics-Spiritual-Songs/Words-of-Coptic-Alhan-Tasbeha-Kodas/Arabic-Coptic-Liturgy-Lyrics/Arab-Copts-Mass-Book-000-index.html', 'الخولاجي المقدس', ''],
      [SITE + 'Lyrics-Spiritual-Songs/Words-of-Coptic-Alhan-Tasbeha-Kodas/Arabic-Coptic-04-Epsalmodia-Tasbeha/Arab-Copts-Tasbeha-Ebsalmodya-Book-000-index.html', 'الإبصلمودية (التسبحة)', ''],
      [SITE + 'Lyrics-Spiritual-Songs/Words-of-Coptic-Alhan-Tasbeha-Kodas/Arabic-Coptic-04-Epsalmodia-Tasbeha/03-Dallal-Shahr-Kiahk/Kiahk-Praises-000-index-00.html', 'دلال شهر كيهك', ''],
      [SITE + 'Lyrics-Spiritual-Songs/Words-of-Coptic-Alhan-Tasbeha-Kodas/Arabic-Coptic-05-Epsal-Epsalias/Epsalia-000-index-01.html', 'الإبصاليات السنوية', ''],
      [SITE + 'Lyrics-Spiritual-Songs/Words-of-Coptic-Alhan-Tasbeha-Kodas/Arabic-Coptic-02-Deacons-Service/ArabicDeaconService-00-index.html', 'خدمة الشماس', ''],
      [B + 'FreeCopticBooks-016-Church-Books/001-Dafnar/Coptic-Defnar-index.html', 'الدفنار', ''],
      [SITE + 'lyrics/ar/liturgy/holy-pascha/index.html', 'دلال أسبوع الآلام: طقس البصخة المقدسة', ''],
      [SITE + 'lyrics/ar/rituals/unction-sick/index.html', 'طقس صلاة القنديل: سر مسحة المرضى', ''],
    ] },
  ],
  en: [
    { cat: 'shenouda', title: 'H.H. Pope Shenouda III', kind: 'list', url: SITE + 'books/en/pope-shenouda-iii/index.html', author: 'H.H. Pope Shenouda III', section: '',
      extra: [[B + 'His-Holiness-Pope-Shenouda-III-Books-Online/05-Contemplations-On-The-Book-Of-Jonah-The-Prophet/En/Contemplations-Jonah-00-index.html', 'Contemplations on the Book of Jonah']] },
    { cat: 'ante-nicene', title: 'Ante-Nicene Fathers', kind: 'ecf', volumes: [
      ['001', 'The Apostolic Fathers, Justin Martyr, Irenaeus', { 'CLEMENT OF ROME': 'St. Clement of Rome', MATHETES: 'Mathetes', POLYCARP: 'St. Polycarp', IGNATIUS: 'St. Ignatius of Antioch', BARNABAS: 'Barnabas', PAPIAS: 'Papias', 'JUSTIN MARTYR': 'St. Justin Martyr', 'IRENÆUS': 'St. Irenaeus' }],
      ['002', 'Fathers of the Second Century', { 'THE PASTOR OF HERMAS': 'Hermas', TATIAN: 'Tatian', THEOPHILUS: 'St. Theophilus of Antioch', ATHENAGORAS: 'Athenagoras', 'CLEMENT OF ALEXANDRIA': 'St. Clement of Alexandria' }],
      ['006', 'Fathers of the Third Century', { split: [
        [/^Gregory Thaumaturgus$/, 'Gregory Thaumaturgus', 'St. Gregory the Wonderworker'],
        [/^Dionysius$/, 'Dionysius the Great', 'St. Dionysius of Alexandria'],
        [/^Julius Africanus$/, 'Julius Africanus', 'Julius Africanus'],
        [/^Anatolius and Minor Writers/, 'Anatolius and Minor Writers', 'Anatolius and others'],
        [/^Peter, Bishop of Alexandria/, 'St. Peter and St. Alexander of Alexandria', 'St. Peter of Alexandria'],
        [/^Methodius$/, 'Methodius', 'St. Methodius'],
        [/^Arnobius$/, null]] }],
      ['007', 'Fathers of the Third and Fourth Centuries', { Lactantius: 'Lactantius', Dionysius: 'St. Dionysius of Alexandria', 'The Teaching of the Twelve Apostles': 'The Didache', 'Constitutions of the Holy Apostles': 'Apostolic Constitutions', 'The Second Epistle of Clement': 'St. Clement of Rome', 'The Nicene Creed': 'The Council of Nicaea', 'Early Liturgies': 'Early Liturgies' }],
    ] },
    { cat: 'nicene', title: 'Nicene and Post-Nicene Fathers', kind: 'ecf', volumes: [
      ['204', 'St. Athanasius: Select Works and Letters', 'St. Athanasius'],
      ['207', 'St. Cyril of Jerusalem, St. Gregory Nazianzen', { 'The Catechetical Lectures of S. Cyril.': 'St. Cyril of Jerusalem', 'Select Orations of Saint Gregory Nazianzen.': 'St. Gregory the Theologian', 'Select Letters of Saint Gregory Nazianzen.': 'St. Gregory the Theologian' }],
      ['208', 'St. Basil the Great: Letters and Select Works', 'St. Basil the Great'],
      ['205', 'St. Gregory of Nyssa', 'St. Gregory of Nyssa'],
      ['109', 'St. John Chrysostom: On the Priesthood and other works', 'St. John Chrysostom'],
      ['211', 'St. John Cassian', { split: [
        [/^The Twelve Books on the Institutes/, 'The Institutes', 'St. John Cassian'],
        [/^The Conferences of John Cassian\. Part I\./, 'The Conferences, Part I (Conferences I–X)', 'St. John Cassian'],
        [/^The Conferences of John Cassian\. Part II\./, 'The Conferences, Part II (Conferences XI–XVII)', 'St. John Cassian'],
        [/^The Conferences of John Cassian\. Part III\./, 'The Conferences, Part III (Conferences XVIII–XXIV)', 'St. John Cassian'],
        [/^The Seven Books of John Cassian on the Incarnation/, 'On the Incarnation of the Lord, Against Nestorius', 'St. John Cassian'],
        [/^Indexes$/, null]] }],
      ['213', 'St. Ephrem the Syrian, Aphrahat', { 'Selections from the Hymns and Homilies of Ephraim the Syrian and from the Demonstrations of Aphrahat the Persian Sage.': 'St. Ephrem the Syrian' }],
      ['206', 'St. Jerome: Letters and Select Works', 'St. Jerome'],
      ['101', 'St. Augustine: The Confessions', { 'The Confessions': 'St. Augustine' }],
      ['201', 'Eusebius: Church History', { 'The Church History of Eusebius.': 'Eusebius of Caesarea' }],
    ] },
  ],
};
// front matter and indexes of the Fathers' volumes are not books
const ECF_SKIP = /^(title page|editorial preface|editor'?s preface|second title page|preface|translator'?s preface|prolegomena|contents|indexes|index of|subject indexes|introductory notice|genealogical tables|chronological table|works on analytical|dates of treatises|chief events|the confessions of st\. augustin: index|letters of st\. augustin: index)/i;

// ---------- fetching (polite, cached) ----------
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let nextAt = 0, fetched = 0;
const rawFile = (url) => path.join(RAW, crypto.createHash('md5').update(url).digest('hex') + '.html.gz');
const mem = new Map();
async function get(url) {
  if (mem.has(url)) return mem.get(url);
  const f = rawFile(url);
  let html = null;
  if (fs.existsSync(f)) html = zlib.gunzipSync(fs.readFileSync(f)).toString('utf8');
  else if (!OFFLINE) {
    const now = Date.now(); const wait = Math.max(0, nextAt - now); nextAt = Math.max(now, nextAt) + GAP_MS;
    await sleep(wait);
    try { html = await fetchPage(url); } catch (e) { console.log(`  ! ${url}: ${e.message}`); html = null; }
    fetched++;
    if (html) {
      // keep only the article (the site's menus are most of every page)
      const s = html.indexOf('id="bodytext"');
      const body = s >= 0 ? html.slice(s - 5) : html;
      fs.mkdirSync(RAW, { recursive: true });
      fs.writeFileSync(f, zlib.gzipSync(body)); html = body;
    }
  }
  if (mem.size > 400) mem.clear();
  mem.set(url, html);
  return html;
}
async function pool(items, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: WORKERS }, async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } }));
}

// ---------- reading the site's pages ----------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', hellip: '…', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', sect: '§', aelig: 'æ', AElig: 'Æ', oelig: 'œ', eacute: 'é', egrave: 'è', ecirc: 'ê', euml: 'ë', aacute: 'á', agrave: 'à', acirc: 'â', iuml: 'ï', icirc: 'î', ocirc: 'ô', uuml: 'ü', ccedil: 'ç', middot: '·', para: '¶', dagger: '†', times: '×', deg: '°', frac12: '½' };
// numeric references 128-159 are windows-1252 characters on these pages (&#146; is ’)
const CP1252 = { 128: '€', 130: '‚', 131: 'ƒ', 132: '„', 133: '…', 134: '†', 135: '‡', 136: 'ˆ', 137: '‰', 138: 'Š', 139: '‹', 140: 'Œ', 142: 'Ž', 145: '‘', 146: '’', 147: '“', 148: '”', 149: '•', 150: '–', 151: '—', 152: '˜', 153: '™', 154: 'š', 155: '›', 156: 'œ', 158: 'ž', 159: 'Ÿ' };
function decode(s) {
  return s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      if (code >= 128 && code <= 159) return CP1252[code] || '';
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : all;
    }
    return ENT[e] ?? ENT[e.toLowerCase()] ?? all;
  }).replace(/[\u0080-\u009f]/g, c => CP1252[c.charCodeAt(0)] || '');
}
// for chapter html: everything decoded except what would read as markup
const decodeHtml = (s) => decode(s.replace(/&(amp|lt|gt);|&#0*(38|60|62);|&#x0*(26|3c|3e);/gi, (m, n, d, x) => {
  const k = n ? n.toLowerCase() : d ? { 38: 'amp', 60: 'lt', 62: 'gt' }[d] : { 26: 'amp', '3c': 'lt', '3e': 'gt' }[x.toLowerCase()];
  return { amp: '\u0001', lt: '\u0002', gt: '\u0003' }[k];
})).replace(/\u0001/g, '&amp;').replace(/\u0002/g, '&lt;').replace(/\u0003/g, '&gt;');
const textOf = (h) => decode(h.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
// the article: from #bodytext to the site's footer (navigation table, page address, short link)
function article(html) {
  let s = html.indexOf('id="bodytext"'); if (s < 0) return null;
  let b = html.slice(html.indexOf('>', s) + 1);
  let end = b.length;
  for (const mk of ['<!-- footer', 'toccolours', 'table-footer', 'class="style-two"', 'تقصير الرابط', 'Short URL (link)']) {
    const k = b.indexOf(mk); if (k >= 0 && k < end) end = mk[0] === '<' ? k : Math.max(0, b.lastIndexOf('<', k));
  }
  for (const mk of ['toccolours', 'table-footer']) { const k = b.indexOf(mk); if (k >= 0 && k <= end) { const t = b.lastIndexOf('<table', k); if (t >= 0 && t < end) end = t; } }
  return b.slice(0, end).replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
}
function abs(href, base) {
  try { const u = new URL(decode(href).trim(), base); if (!/(^|\.)st-takla\.org$/.test(u.hostname)) return null; u.hash = ''; u.search = ''; u.protocol = 'https:'; u.hostname = 'st-takla.org'; return u.href; } catch { return null; }
}
const dirOf = (u) => u.slice(0, u.lastIndexOf('/') + 1);
const fileOf = (u) => u.slice(u.lastIndexOf('/') + 1);
// links of an article in order, each with the heading (h2-h4) it comes under
function links(art, base) {
  const out = []; let section = '';
  for (const m of art.matchAll(/<h([1-4])\b[^>]*>([\s\S]*?)<\/h\1>|<a\b[^>]*href\s*=\s*"([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)) {
    if (m[1]) { const t = textOf(m[2]).replace(/^[*\s]+|[:\s]+$/g, ''); if (t) section = t; continue; }
    const url = abs(m[3], base); const t = textOf(m[4]);
    if (url && t && /\.html?$/i.test(url)) out.push({ url, text: t, section });
  }
  return out;
}
const NOT_BOOK = /(Holy-Bible_?|FAQ-Questions-VS-Answers|Coptic-History\/000|Belief-00-index_|Feastes-&|English-Christian-Books|STS-Credits|Spiritual_Songs|Kotob-Keptya-index|Pope-Shenoda-Books|Akwal-Abaa2__00|Coptic-Service-Corner|Multimedia|Gallery|Pope-1_|Poems-of-Pope|patristics\.html|\/Agpeya|BibleSearch|pub_Bible-Interpretations|katamaros|\/Links\/|\/characters\/|\/places\/|Lyrics-Spiritual-Songs\/Spiritual|-Books_\.html|\/books\.html|\/books\/en\/ecf\/|\/P-1_\.html|comparative-theology-pamphlets|youssef-habib\/sawiris\.html|\/Saints\/|Online_Services|\/bible\/commentary\/|books-summary|f-b-meyer|[a-z0-9]_\.html$)/i;
const isBookLink = (u) => u.startsWith(SITE) && u !== SITE && !NOT_BOOK.test(u);

// The chapters of a book: links of its index page to pages in its folder or a folder below it, in order, keeping the
// folder most of them are in (a stray link to another book is left out). Index pages that are parts of the same book
// (in a folder below, or named like this index: "...-index-01", "...-index-02") are opened in place.
const common = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i; };
const isIndex = (u) => /index/i.test(fileOf(u));
async function chaptersOf(indexUrl, seen = new Set([indexUrl]), depth = 0) {
  const html = await get(indexUrl); const art = html && article(html);
  if (!art) return [];
  const base = dirOf(indexUrl);
  const cand = links(art, indexUrl).filter(l => l.url.startsWith(base) && !seen.has(l.url) && (isIndex(l.url) || !/^[\d\s.\-–]*$/.test(l.text)));
  const count = new Map();
  for (const l of cand) if (!isIndex(l.url)) count.set(dirOf(l.url), (count.get(dirOf(l.url)) || 0) + 1);
  const main = [...count].sort((a, b) => b[1] - a[1])[0]?.[0];
  const out = [];
  for (const l of cand) {
    if (seen.has(l.url)) continue;
    if (isIndex(l.url)) {
      const part = dirOf(l.url) !== base || common(fileOf(l.url), fileOf(indexUrl)) >= 10 || /^index/i.test(fileOf(l.url));
      if (part && depth < 2) { seen.add(l.url); out.push(...await chaptersOf(l.url, seen, depth + 1)); }
      continue;
    }
    if (dirOf(l.url) !== main) continue;
    seen.add(l.url);
    out.push({ t: l.text, url: l.url });
  }
  return out.slice(0, MAX_CHAPTERS);
}

// ---------- one chapter page -> light HTML ----------
function clean(html, title) {
  let b = article(html); if (b == null) return null;
  // the Fathers' pages: the volume / previous / next bar and the closing "Next:" link are centred blocks
  b = b.replace(/<center>(?:(?!<\/?center>)[\s\S])*?<\/center>/gi, m => /<a\b/i.test(m) && /(id="(prev|next)"|>\s*Next:|Early Church Fathers)/i.test(m) ? '' : m);
  // the page's own header (library, book name) ends with the chapter's title in <h1>
  const h1 = b.search(/<\/h1>/i);
  if (h1 >= 0 && h1 < 9000 && textOf(b.slice(0, h1)).length < 400) b = b.slice(h1 + 5);
  b = b.replace(/<a\b[^>]*\bid="(prev|next)"[^>]*>[\s\S]*?<\/a>/gi, '')
    .replace(/<table\b(?:(?!<\/?table\b)[\s\S])*?(?:toggle\(\)|hidethis|إظهار\/إخفاء)(?:(?!<\/?table\b)[\s\S])*?<\/table>/gi, '') // the page's own contents box
    .replace(/<(span|p|div)\b[^>]*class="[^"]*\b(hidable|hidden)\b[^"]*"[^>]*>[\s\S]*?<\/\1>/gi, '')   // printed-page numbers ("ص 7")
    .replace(/<p\b[^>]*class="caption"[^>]*>[\s\S]*?<\/p>/gi, '')
    .replace(/<(p|div|span)[^>]*>(?:(?!<\/?\1\b)[\s\S])*?St-Takla\.org\s*Image:[\s\S]*?<\/\1>/gi, '')
    .replace(/<img[^>]*>/gi, '');
  // footnotes of the Fathers: <a name=fn_N></a><a href=...#fr_N>page:N</a> <p class=endnote>…
  b = b.replace(/<a\s+name="fn_\d+"\s*><\/a>\s*<a\b[^>]*href="[^"]*#fr_\d+"[^>]*>[^<]*?(\d+)<\/a>/gi, ' ⟦fn$1⟧ ')
    .replace(/⟦fn(\d+)⟧\s*((?:<a\s+name="[^"]*"\s*><\/a>\s*)*)<p\b[^>]*class="endnote"[^>]*>/gi, '<p class="fn"><sup>$1</sup> ')
    .replace(/<p\b[^>]*class="endnote"[^>]*>/gi, '<p class="fn">')
    .replace(/⟦fn(\d+)⟧/g, '<sup>$1</sup>');
  let h = b
    .replace(/<(\/?)(strong|b)\b[^>]*>/gi, (m, c) => c ? '</b>' : '<b>')
    .replace(/<(\/?)(i|em)\b[^>]*>/gi, (m, c) => c ? '</i>' : '<i>')
    .replace(/<(\/?)h[1-6]\b[^>]*>/gi, (m, c) => c ? '</h3>' : '<h3>')
    .replace(/<(\/?)(li|blockquote)\b[^>]*>/gi, (m, c) => c ? '</p>' : '<p>')
    .replace(/<p\b(?![^>]*class="fn")[^>]*>/gi, '<p>')
    .replace(/<br\s*\/?>/gi, '<br>')
    .replace(/<\/?(?!(p|h3|b|i|br|sup)\b)[a-z][^>]*>/gi, '');
  h = decodeHtml(h)
    .replace(/📖/g, '')
    .replace(/[ \t\r\n]+/g, ' ')
    .replace(/<p( class="fn")?>\s*(<br>\s*)*<\/p>/g, '')
    .replace(/<h3>\s*<\/h3>/g, '')
    .replace(/(<br>\s*){2,}/g, '<br>')
    .replace(/\s+<\/(p|h3)>/g, '</$1>')
    .replace(/<(p|h3)>\s+/g, '<$1>')
    .replace(/<p>\s*(?=<p>)/g, '')
    .replace(/<(b|i)>\s*<\/\1>/g, '')
    .replace(/<p>(?:(?!<\/?p>|<h3>)[\s\S])*?(St-Takla\.org Image|صورة في موقع الأنبا تكلا)(?:(?!<\/?p>|<h3>)[\s\S])*?(?:<\/p>|(?=<p>|<h3>))/g, '')
    .replace(/<(p|h3)>[\d\s\-–—|.:]*<\/\1>/g, '')
    .replace(/<p>\s*<\/p>/g, '')
    .replace(/ +([،؛,;:.!?؟)\]»])/g, '$1').replace(/([(\[«]) +/g, '$1')
    .replace(/(<\/(p|h3)>)\s+(?=<(p|h3)\b)/g, '$1')
    .replace(/(\s*<(p|h3|b|i)( class="fn")?>)+\s*$/, '')
    .trim();
  // the site's own notes inside the text ("read more about this here on St-Takla.org…", "see other books of the author…")
  const SITE_AR = 'موقع (?:الأنبا|الانبا|أنبا|انبا|القديس) ?تكلا(?: ?هيمانوت)?';
  h = h.replace(new RegExp(`\\s*\\((?:[^()<]|<[^>]+>)*?${SITE_AR}(?:[^()<]|<[^>]+>)*?\\)`, 'g'), '')
    .replace(/\s*\((?:[^()<]|<[^>]+>)*?St-?Takla(?:\.org)?(?:[^()<]|<[^>]+>)*?\)/gi, '')
    .replace(/,?\s*(?:and |as )?we have discussed this (?:issue|subject|topic) before here on st-?takla\.org in other (?:pages|sections)/gi, '')
    .replace(/\s*(?:here )?(?:on|in|at) (?:the )?st-?takla\.org(?: website)?(?: in other (?:pages|sections))?/gi, '')
    .replace(new RegExp(`\\s*(?:أيضًا )?هنا (?:في |ب)${SITE_AR} في (?:أقسام|مواضِع|مواضع|قسم) [^.،<]*?(?:أخرى|الأخرى)`, 'g'), '')
    .replace(new RegExp(`\\s*(?:لهذه الصفحة )?(?:هنا )?(?:في |ب)${SITE_AR}`, 'g'), '')
    .replace(/<(p|h3)>(?:(?!<\/?\1>)[\s\S]){0,240}?(موقع الأنبا تكلا|St-?Takla\.org)(?:(?!<\/?\1>)[\s\S]){0,240}?<\/\1>/gi, '')
    .replace(/<p>\s*←[^<]{0,200}<\/p>/g, '');
  // a first line that only repeats the chapter's title
  const norm = (s) => s.replace(/[\d\s\-–—.:،,()«»"]+/g, '');
  const first = h.match(/^<(p|h3)>([\s\S]*?)<\/\1>/);
  if (first && title && norm(textOf(first[2])) && norm(textOf(first[2])) === norm(title)) h = h.slice(first[0].length).trim();
  // tags left open or closed across the cut
  h = h.replace(/^(\s*<\/(p|h3|b|i)>)+/, '');
  return balance(h);
}
// The pages often close a paragraph inside its bold (<p><b>…</p></b>), which a browser carries into the next paragraphs:
// every paragraph and heading gets its own bold / italic / sup tags closed, and those outside them are dropped.
function balance(h) {
  const out = []; let last = 0;
  const loose = (s) => s.replace(/<\/?(b|i|sup)>/g, '');
  for (const m of h.matchAll(/<(p|h3)( class="fn")?>([\s\S]*?)<\/\1>/g)) {
    out.push(loose(h.slice(last, m.index)));
    const open = [];
    let inner = m[3].replace(/<(\/?)(b|i|sup)>/g, (t, c, n) => {
      if (!c) { open.push(n); return t; }
      const k = open.lastIndexOf(n); if (k < 0) return '';
      return open.splice(k).reverse().map(x => `</${x}>`).join('');
    });
    inner += open.reverse().map(x => `</${x}>`).join('');
    out.push(`<${m[1]}${m[2] || ''}>${inner.replace(/<(b|i|sup)>\s*<\/\1>/g, '')}</${m[1]}>`);
    last = m.index + m[0].length;
  }
  out.push(loose(h.slice(last)));
  return out.join('').replace(/<(p|h3)( class="fn")?>\s*<\/\1>/g, '').trim();
}
const plain = (h) => decode(h.replace(/<br>/g, '\n').replace(/<\/(p|h3)>/g, '\n').replace(/<[^>]+>/g, '')).replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();

// ---------- planning: which books ----------
const bookId = (url) => {
  const p = new URL(url).pathname.replace(/\/(index[^/]*|[^/]*-0*index[^/]*|[^/]*_index[^/]*)\.html?$/i, '/').replace(/\.html?$/i, '');
  const slug = p.split('/').filter(Boolean).slice(-1)[0].toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'book';
  return slug + '-' + crypto.createHash('md5').update(url).digest('hex').slice(0, 5);
};
const cleanTitle = (t) => t.replace(/^\s*كتاب\s+/, '').replace(/\s+/g, ' ').trim();
async function plan(lang) {
  const out = []; // { cat, section, title, author, by, url, id, ecf? }
  const push = (b) => { if (!out.some(x => x.url === b.url && !b.ecf)) out.push({ ...b, id: b.id || bookId(b.url) }); };
  for (const src of SOURCES[lang]) {
    if (ONLY_CAT && !ONLY_CAT.split(',').includes(src.cat)) continue;
    const base = { cat: src.cat };
    if (src.kind === 'shenouda') {
      const topic = new Map();
      for (const t of src.topics) {
        const art = article(await get(t) || ''); if (!art) continue;
        const name = textOf((art.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || '').replace(/^مكتبة\s+(كتب\s+)?/, '').replace(/\s*(لقداسة\s+)?للبابا شنود[ةه] الثالث\s*$/, '').trim();
        for (const l of links(art, t)) if (isBookLink(l.url) && !topic.has(l.url)) topic.set(l.url, name);
      }
      const all = links(article(await get(src.all)), src.all).filter(l => isBookLink(l.url) && /[؀-ۿ]/.test(l.text));
      for (const l of all) push({ ...base, section: topic.get(l.url) || 'كتب أخرى', title: cleanTitle(l.text), author: src.author, by: '', url: l.url });
      for (const [url, title, section] of src.extra || []) push({ ...base, section, title, author: src.author, by: '', url });
    } else if (src.kind === 'list') {
      for (const l of links(article(await get(src.url)), src.url)) {
        if (!isBookLink(l.url) || l.url === src.url || src.match && !src.match.test(l.url)) continue;
        if (lang === 'ar' ? !/[؀-ۿ]/.test(l.text) : /[؀-ۿ]/.test(l.text)) continue;
        let title = l.text, by = '';
        const dash = title.lastIndexOf(' - '); if (dash > 0 && lang === 'ar') { by = title.slice(dash + 3).replace(/^(ترجمة|تعريب|إعداد)\s*:?\s*/, ''); title = title.slice(0, dash); }
        if (/^[\d\s.\-–]*$/.test(title)) continue;
        const author = src.sectionIsAuthor ? l.section.replace(/^\*\s*/, '') : src.authorFromTitle ? title.replace(src.authorFromTitle, '') : src.author;
        push({ ...base, section: src.section ?? l.section, title: cleanTitle(title), author, by: src.sectionIsAuthor ? by : '', url: l.url });
      }
      for (const [url, title] of src.extra || []) push({ ...base, section: src.section ?? '', title, author: src.author, by: '', url });
    } else if (src.kind === 'authors') {
      for (const [url, name] of src.authors) {
        const art = article(await get(url) || ''); if (!art) { console.log(`  ! no page: ${url}`); continue; }
        for (const l of links(art, url)) {
          if (!isBookLink(l.url) || l.url === url || dirOf(l.url) === dirOf(url) && !/index/i.test(fileOf(l.url))) continue;
          // not their Bible commentaries (in the app already), books they translated from other authors, or pages about them
          if (!/[؀-ۿ]/.test(l.text) || /تفاسير|تفسير|شرح سفر|تأليف|إدرشيم| - |الإنجليزية|^(نيافة|للمؤلف|هذه الصفحة|قداسة|القمص)/.test(l.text)) continue;
          push({ ...base, section: name, title: cleanTitle(l.text), author: name, by: '', url: l.url });
        }
      }
    } else if (src.kind === 'books') {
      for (const [url, title, author] of src.books) push({ ...base, section: '', title, author, by: '', url });
    } else if (src.kind === 'ecf') {
      for (const [vol, volTitle, authors, note] of src.volumes) {
        const url = `${SITE}books/en/ecf/${vol}/index.html`;
        const art = article(await get(url) || ''); if (!art) continue;
        // works: the volume's <h3> headings, each followed by its pages
        const pagesIn = (h) => links(h, url).filter(l => dirOf(l.url) === dirOf(url) && /\/\d+\.html$/.test(l.url)).map(l => ({ t: l.text, url: l.url }));
        if (authors && Array.isArray(authors.split)) {
          // a volume without a heading per work: a work starts at the page named like one of `split` (title null: stop)
          let cur = null, k = 0;
          for (const p of pagesIn(art)) {
            const s = authors.split.find(([re]) => re.test(p.t));
            if (s) {
              if (cur && cur.ecf.length) push(cur);
              k++; cur = s[1] ? { ...base, section: volTitle, title: s[1], author: s[2], by: '', url: `${url}#${k}`, id: `ecf${vol}-${String(k).padStart(2, '0')}`, ecf: [] } : null;
            }
            if (cur) cur.ecf.push(p);
          }
          if (cur && cur.ecf.length) push(cur);
          continue;
        }
        const parts = art.split(/<h3\b[^>]*>/i).slice(1);
        let k = 0;
        for (const part of parts) {
          const end = part.search(/<\/h3>/i); const name = textOf(part.slice(0, end)); k++;
          if (!name || ECF_SKIP.test(name)) continue;
          const author = typeof authors === 'string' ? authors : authors ? Object.entries(authors).find(([kk]) => name.toLowerCase().startsWith(kk.toLowerCase()))?.[1] : note;
          if (authors && typeof authors === 'object' && !author) continue; // a part of the volume not chosen
          const pages = pagesIn(part.slice(end));
          if (!pages.length) continue;
          // "CLEMENT OF ROME" -> "Clement of Rome"
          const title = (/[a-z]/.test(name) ? name : name.toLowerCase().replace(/(^|\s)(\S)/g, (m, s, c) => s + c.toUpperCase()).replace(/ (Of|The|And|To) /g, m => m.toLowerCase())).replace(/\.$/, '').replace(/\s+,/g, ',');
          push({ ...base, section: volTitle, title, author: author || '', by: '', url: `${url}#${k}`, id: `ecf${vol}-${String(k).padStart(2, '0')}`, ecf: pages });
        }
      }
    }
  }
  return out;
}

// ---------- download and build one book ----------
const taken = new Set(); // chapter pages already in a book
async function buildBook(lang, b) {
  const dir = path.join(OUT, lang, b.id);
  const pages = b.ecf || await chaptersOf(b.url);
  if (PLAN) return { ...b, pages: pages.length };
  // a book that is one page (no chapter links): the page itself
  const list = pages.length ? pages : [{ t: b.title, url: b.url }];
  const done = new Array(list.length);
  await pool(list, async (p, i) => { const h = await get(p.url); done[i] = h ? clean(h, p.t) : null; });
  // join heading-only pages to the page after them
  const chapters = []; let carry = '';
  list.forEach((p, i) => {
    const h = done[i]; if (h == null) return;
    const len = plain(h).length;
    if (len < TINY && i < list.length - 1) { carry += `<h3>${p.t.replace(/</g, '&lt;')}</h3>` + h; return; }
    if (!len && !carry) return;
    // a very long page (a whole treatise on one page) is read in parts of about 60,000 characters, cut between paragraphs
    const parts = []; let cur = '';
    for (const blk of (carry + h).split(/(?<=<\/(?:p|h3)>)/)) { cur += blk; if (len > 120000 && plain(cur).length > 60000) { parts.push(cur); cur = ''; } }
    if (cur.trim()) parts.push(cur);
    parts.forEach((x, k) => chapters.push({ t: parts.length > 1 ? `${p.t} (${k + 1}/${parts.length})` : p.t, html: x, src: p.url }));
    carry = '';
  });
  // a one-page book needs real text; a book whose pages are already in a book above (the same book listed twice) is left out
  if (!chapters.length || !pages.length && plain(chapters[0].html).length < 1500) return null;
  if (chapters.filter(c => taken.has(c.src)).length > chapters.length * 0.6) { console.log(`  = ${b.title}: the same pages as a book above`); return null; }
  chapters.forEach(c => taken.add(c.src));
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  chapters.forEach((c, i) => fs.writeFileSync(path.join(dir, `${i + 1}.json`), JSON.stringify(c)));
  const book = { id: b.id, t: b.title, a: b.author || '', by: b.by || '', cat: b.cat, sec: b.section || '', src: b.url.replace(/#\d+$/, ''),
    ch: chapters.map(c => ({ t: c.t, n: plain(c.html).length })) };
  fs.writeFileSync(path.join(dir, 'book.json'), JSON.stringify(book));
  return book;
}

module.exports = { clean, article, decode, decodeHtml, plain, chaptersOf, get };

if (require.main === module) (async () => {
  for (const lang of LANGS) {
    console.log(`\n== ${lang}`);
    const books = await plan(lang);
    console.log(`${books.length} books planned`);
    const made = [];
    let k = 0;
    for (const b of books) {
      k++;
      const r = await buildBook(lang, b).catch(e => { console.log(`  ! ${b.title}: ${e.message}`); return null; });
      if (PLAN) { console.log(`${String(k).padStart(3)} [${b.cat} / ${b.section}] ${b.title} — ${b.author}${b.by ? ' / ' + b.by : ''}: ${r.pages} pages  ${b.url}`); continue; }
      if (!r) { console.log(`  - ${b.title}: nothing found (${b.url})`); continue; }
      made.push(r);
      const chars = r.ch.reduce((a, c) => a + c.n, 0);
      console.log(`${String(k).padStart(3)}/${books.length} ${b.title}: ${r.ch.length} chapters, ${(chars / 1000).toFixed(0)}k chars (${fetched} fetched)`);
    }
    if (PLAN) continue;
    // the catalogue: categories in the order above, sections in order of first appearance, books in order
    const catFile = path.join(OUT, lang, 'catalog.json');
    const old = fs.existsSync(catFile) ? JSON.parse(fs.readFileSync(catFile, 'utf8')) : null;
    const byId = new Map(); // books kept from an earlier run of other categories
    if (old && ONLY_CAT) for (const c of old.categories) if (!ONLY_CAT.split(',').includes(c.id)) for (const s of c.sections) for (const id of s.books) { const f = path.join(OUT, lang, id, 'book.json'); if (fs.existsSync(f)) byId.set(id, JSON.parse(fs.readFileSync(f, 'utf8'))); }
    for (const r of made) byId.set(r.id, r);
    const cats = SOURCES[lang].map(src => {
      const sections = [];
      for (const r of [...byId.values()].filter(r => r.cat === src.cat)) {
        let s = sections.find(x => x.title === r.sec); if (!s) sections.push(s = { title: r.sec, books: [] });
        if (!s.books.includes(r.id)) s.books.push(r.id);
      }
      return { id: src.cat, title: src.title, sections };
    }).filter(c => c.sections.length);
    const meta = {};
    for (const r of byId.values()) meta[r.id] = { t: r.t, a: r.a, by: r.by, cat: r.cat, chapters: r.ch.length };
    fs.writeFileSync(catFile, JSON.stringify({ lang, source: 'st-takla.org', fetched: new Date().toISOString(), categories: cats, books: meta }));
    // remove books of earlier runs that are no longer in the catalogue
    for (const d of fs.readdirSync(path.join(OUT, lang), { withFileTypes: true })) if (d.isDirectory() && !meta[d.name]) fs.rmSync(path.join(OUT, lang, d.name), { recursive: true, force: true });
    console.log(`${lang}: ${Object.keys(meta).length} books in ${cats.length} categories`);
  }
  console.log(`done (${fetched} pages fetched)`);
})();
