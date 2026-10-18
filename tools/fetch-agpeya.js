// Downloads the Agpeya (the Coptic Orthodox book of hours) in Arabic and English from st-takla.org
// and stores clean light HTML per hour in data/agpeya/<lang>.json. No AI involved.
//   node tools/fetch-agpeya.js
const fs = require('fs');
const path = require('path');
const { extract, fetchPage } = require('./crawl-commentary');

const OUT = path.join(__dirname, '..', 'data', 'agpeya');
const BASE = 'https://st-takla.org/Agpeya/';
// id, Arabic page, English page, Arabic title, English title
const HOURS = [
  ['prime', 'Agbeya_01_Prime_', 'Agbeya_01_Prime', 'صلاة باكر', 'Prime (First Hour)'],
  ['terce', 'Agbeya_03_Terce_', 'Agbeya_03_Terce', 'صلاة الساعة الثالثة', 'Terce (Third Hour)'],
  ['sext', 'Agbeya_06_Sext_', 'Agbeya_06_Sext', 'صلاة الساعة السادسة', 'Sext (Sixth Hour)'],
  ['none', 'Agbeya_09_None_', 'Agbeya_09_None', 'صلاة الساعة التاسعة', 'None (Ninth Hour)'],
  ['vespers', 'Agbeya_11_Vespers_', 'Agbeya_11_Vespers', 'صلاة الغروب (الساعة الحادية عشرة)', 'Vespers (Eleventh Hour)'],
  ['compline', 'Agbeya_12_Compline_', 'Agbeya_12_Compline', 'صلاة النوم (الساعة الثانية عشرة)', 'Compline (Twelfth Hour)'],
  ['veil', 'Agbeya_Viel_', 'Agbeya_Viel', 'صلاة الستار', 'The Veil'],
  ['midnight', 'Agbeya_Midnight_', 'Agbeya_Midnight', 'صلاة نصف الليل', 'Midnight Prayer'],
];

// Cut everything from the last paragraph end before `marker` (the site's navigation and footer).
function cutAt(html, marker) {
  const k = html.indexOf(marker);
  if (k < 0) return html;
  const end = html.lastIndexOf('</p>', k);
  return end > 0 ? html.slice(0, end + 4) : html.slice(0, k);
}
const plain = (h) => h.replace(/<br>/g, '\n').replace(/<\/(p|h3)>/g, '\n').replace(/<[^>]+>/g, '').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();

function cleanAr(html) {
  html = html.replace(/^\s*<h3>[\s\S]*?الأجبية[\s\S]*?<\/h3>/, '');           // series header
  const c = html.indexOf('محتويات');                                         // the page's own table of contents
  if (c >= 0) { const h = html.indexOf('<h3>', c); if (h > 0) html = html.slice(0, html.lastIndexOf('<', c)) + html.slice(h); }
  html = cutAt(html, 'الأجبية (كتاب السبع صلوات');
  return html.replace(/^\s*<h3>[^<]*<\/h3>/, '').trim();                      // the hour's own title (shown by the app)
}
function cleanEn(html) {
  html = html.replace(/^\s*<h3>[\s\S]*?Prayer Book[\s\S]*?<\/h3>/i, '');
  html = cutAt(html, '<b>Index</b>');
  html = html.replace(/^\s*<h3>[\s\S]*?<\/h3>/, '');                          // the hour's own title
  // section titles are written in capitals inside bold paragraphs: make them headings
  html = html.replace(/<p><b>\s*([^<a-z]{3,90}?)\s*<\/b>\s*(?:<\/p>)?/g, (m, t) => /[A-Z]{3}/.test(t) ? `<h3>${t.trim()}</h3>` : m);
  return html.trim();
}
function sections(html) {
  const out = [];
  for (const m of html.matchAll(/<h3>([\s\S]*?)<\/h3>/g)) { const title = m[1].replace(/<[^>]+>/g, '').trim(); if (title) out.push({ title, at: m.index }); }
  return out;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const lang of ['ar', 'en']) {
    const hours = [];
    for (const [id, arPage, enPage, arTitle, enTitle] of HOURS) {
      const url = BASE + (lang === 'ar' ? arPage : enPage) + '.html';
      const page = await fetchPage(url);
      const ex = page && extract(page);
      if (!ex) { console.log(`  ${lang} ${id}: not found`); continue; }
      const html = lang === 'ar' ? cleanAr(ex.html) : cleanEn(ex.html);
      hours.push({ id, title: lang === 'ar' ? arTitle : enTitle, source: url, html, text: plain(html), sections: sections(html) });
      console.log(`  ${lang} ${id}: ${plain(html).length} chars, ${sections(html).length} sections`);
    }
    fs.writeFileSync(path.join(OUT, `${lang}.json`), JSON.stringify({ lang, source: 'st-takla.org', fetched: new Date().toISOString(), hours }));
  }
  console.log('done');
})();
