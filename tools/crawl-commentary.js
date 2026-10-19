// Crawls the Arabic chapter-by-chapter commentaries of the pastors in AUTHORS (Fr. Tadros Yacoub Malaty,
// Fr. Antonious Fekry, ...) from st-takla.org and stores clean text + light HTML per chapter in
//   data/commentary/ar/<author>/<BookId>/<chapter>.json   (chapter 0 = book introduction)
// Resumable: existing files are skipped. Usage:
//   node tools/crawl-commentary.js            # everything
//   node tools/crawl-commentary.js Gen Matt   # only these books
//   node tools/crawl-commentary.js --author=fekry
//   node tools/crawl-commentary.js --force     # re-download everything
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'commentary', 'ar');
const books = require(path.join(ROOT, 'data', 'books.json'));
const bible = require(path.join(ROOT, 'lib', 'bible'));
const { quoteIndex } = require('./verse-quotes');
const AUTHORS = {
  malaty: 'القمص تادرس يعقوب ملطي', fekry: 'القمص أنطونيوس فكري',
  encyclopedia: 'الموسوعة الكنسية لتفسير الكتاب المقدس - كنيسة مارمرقس بمصر الجديدة',
  makarios: 'الأنبا مكاريوس الأسقف العام', yoannes: 'القمص يوأنس الأنبا بولا',
  lamey: 'القمص داود لمعي', fayez: 'القمص يوحنا فايز زخاري',
};
// Page layout: the pastors' series (<prefix>__01-Chapter-NN.html) or the site's newer one (<dir>/chapter-NN.html:
// the Church Encyclopedia, Fr. Dawood Lamey, Fr. Youhanna Fayez).
const LAYOUTS = {
  series: {
    index: p => `${p}__00-index.html`, intro: p => `${p}__00-introduction.html`, hasIntro: /__00-introduction\.html/,
    chapterLink: /href="([^"\/]*__01-Chapter-(\d+)(?:-(\d+))?\.html)"/g,
    guess: (p, ch) => `${p}__01-Chapter-${String(ch).padStart(2, '0')}.html`,
  },
  encyclopedia: {
    index: p => `${p}index.html`, intro: p => `${p}introduction.html`, hasIntro: /href="introduction\.html"/,
    chapterLink: /href="(chapter-(\d+)(?:-(\d+))?\.html)"/g,
    guess: (p, ch, n) => `${p}chapter-${String(ch).padStart(n > 99 ? 3 : 2, '0')}.html`,
  },
};
const layoutOf = author => (['encyclopedia', 'lamey', 'fayez'].includes(author) ? LAYOUTS.encyclopedia : LAYOUTS.series);

const args = process.argv.slice(2);
const onlyAuthor = (args.find(a => a.startsWith('--author=')) || '').split('=')[1];
const onlyBooks = args.filter(a => !a.startsWith('--'));
const FORCE = args.includes('--force'); // re-download chapters that already exist (e.g. to add the verse index)
const CONCURRENCY = 4;
const DELAY_MS = 150;
const STUB_CHARS = 600;  // a chapter page shorter than this is treated as a pointer page
const MAX_LINKED = 8;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AgapeBibleApp/1.0 (personal study use)';

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function fetchPage(url, tries = 4) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA }, redirect: 'follow' });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const buf = Buffer.from(await res.arrayBuffer());
      const head = buf.subarray(0, 4000).toString('latin1');
      const m = head.match(/charset=["']?([\w-]+)/i);
      const charset = (m ? m[1] : 'utf-8').toLowerCase();
      try { return new TextDecoder(charset).decode(buf); } catch { return buf.toString('utf8'); }
    } catch (e) {
      if (i === tries - 1) throw e;
      await sleep(1000 * (i + 1));
    }
  }
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', hellip: '…', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”' };
function decodeEntities(s) {
  return s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : all;
    }
    return ENT[e.toLowerCase()] ?? all;
  });
}

// Pull the commentary body out of a st-takla page and convert to (a) plain text, (b) light HTML.
function extract(html) {
  let start = html.indexOf('id="bodytext"');
  if (start >= 0) start = html.indexOf('>', start) + 1;
  else if ((start = html.indexOf('<h2')) < 0) return null; // a few pages lack the article div: it starts at its first heading
  let body = html.slice(start);
  // End of article: the "chapter index" footer (preceded by a decorative divider image).
  let end = body.length;
  for (const mk of ['تفاسير أصحاحات', 'تفاسير أصحاح', '<div id="footer', 'class="footer']) {
    const k = body.indexOf(mk, 200); if (k > 0 && k < end) end = k;
  }
  const div = body.lastIndexOf('St-Takla-org--divider.png', end);
  if (div > 0 && end - div < 800) end = body.lastIndexOf('<', div);
  body = body.slice(0, end);
  // Remove the collapsible chapter index table and scripts/styles.
  body = body.replace(/<table[^>]*id="AutoNumber3"[\s\S]*?<\/table>/gi, '')
             .replace(/<script[\s\S]*?<\/script>/gi, '')
             .replace(/<style[\s\S]*?<\/style>/gi, '')
             .replace(/<!--[\s\S]*?-->/g, '');
  // Remove the "jump to verse" navigation block.
  body = body.replace(/<[^>]+>[^<]*اذهب مباشرةً لتفسير الآية[\s\S]*?(?=<(p|h[1-6]|div|table)\b)/i, '');
  // Drop image captions (St-Takla.org Image: ... صورة في موقع الأنبا تكلا ...)
  // (innermost element only: starting from an outer wrapper div would drop the whole article)
  body = body.replace(/<(p|div|span)[^>]*>(?:(?!<\/?\1\b)[\s\S])*?St-Takla\.org Image:[\s\S]*?<\/\1>/gi, '');
  body = body.replace(/<img[^>]*>/gi, '');
  // Links inside the article: some chapter pages only point to where the chapter is explained.
  const links = [...body.matchAll(/<a\b[^>]*href="([^"#]+)/gi)].map(m => m[1]);
  // Verse anchors (<a name="12">) mark where the explanation of each verse begins: keep them as markers.
  body = body.replace(/<a\b[^>]*\bname="(\d{1,3})"[^>]*>/gi, (m, n) => ` ⟦${n}⟧ `);

  // Light HTML: keep block structure and emphasis only.
  let light = body
    .replace(/<\/?(span|font|u|i|em|a|center|table|tbody|tr|td|th|small|big|sup|sub)\b[^>]*>/gi, m => /^<\/?(sup)/i.test(m) ? m : '')
    .replace(/<(\/?)h[1-6]\b[^>]*>/gi, (m, c) => c ? '</h3>' : '<h3>')
    .replace(/<(\/?)(strong)\b[^>]*>/gi, (m, c) => c ? '</b>' : '<b>')
    .replace(/<b\b[^>]*>/gi, '<b>')
    .replace(/<(\/?)(div|li|ol|ul|blockquote)\b[^>]*>/gi, (m, c, t) => (t.toLowerCase() === 'li') ? (c ? '</p>' : '<p>') : '')
    .replace(/<p\b[^>]*>/gi, '<p>')
    .replace(/<br\s*\/?>/gi, '<br>')
    .replace(/<\/?(?!(p|h3|b|br|sup)\b)[a-z][^>]*>/gi, '');
  light = decodeEntities(light)
    .replace(/[ \t\r]+/g, ' ')
    .replace(/\s*\n\s*/g, ' ')
    .replace(/<p>\s*(<br>\s*)*<\/p>/g, '')
    .replace(/<h3>\s*<\/h3>/g, '')
    .replace(/(<br>\s*){2,}/g, '<br>')
    .replace(/\s+<\/p>/g, '</p>')
    .replace(/<p>\s+/g, '<p>')
    .replace(/<p>\s*(?=<p>)/g, '')
    .replace(/<p>(<b>)?\s*(<\/b>)?\s*<\/p>/g, '')
    // image captions, "jump to verse" navigation and bare number lists
    .replace(/<p>(?:(?!<\/?p>|<h3>)[\s\S])*?(St-Takla\.org Image|صورة في موقع الأنبا تكلا)(?:(?!<\/?p>|<h3>)[\s\S])*?(?:<\/p>|(?=<p>|<h3>))/g, '')
    .replace(/<p>[^<]*اذهب مباشرةً[^<]*<\/p>/g, '')
    .replace(/<(p|h3)>[\d\s\-–—|.]+<\/\1>/g, '')
    .replace(/<p>\s*<\/p>/g, '')
    .trim();
  // Drop the series header headings (publisher line, series name, bare "تفسير"/"شرح").
  light = light.replace(/^(\s*<h3>[^<]*<\/h3>)+/, m => m.replace(/<h3>([^<]*)<\/h3>/g, (h, t) => /القمص|سلسلة|الموسوعة الكنسية|^\s*(شرح|تفسير) الكتاب المقدس\s*-|^\s*(تفسير|شرح)\s*$|^\s*شرح لكل آية\s*$/.test(t) ? '' : h));
  // Turn verse markers into an index: each entry says "from this offset in html, the explanation of
  // these verses begins" (the offset is the start of the paragraph or heading holding the marker).
  const verseIndex = [];
  {
    let out = '', last = 0;
    for (const m of light.matchAll(/(?:\s*⟦\d{1,3}⟧\s*)+/g)) {
      out += light.slice(last, m.index) + ' ';
      last = m.index + m[0].length;
      const vs = [...new Set([...m[0].matchAll(/⟦(\d{1,3})⟧/g)].map(x => +x[1]))];
      const at = Math.max(out.lastIndexOf('<p>'), out.lastIndexOf('<h3>'), 0);
      const prev = verseIndex[verseIndex.length - 1];
      if (prev && prev.at === at) { for (const v of vs) if (!prev.v.includes(v)) prev.v.push(v); }
      else verseIndex.push({ at, v: vs });
    }
    light = out + light.slice(last); // no further edits to light after this point, so offsets stay valid
  }
  // Plain text is derived from the cleaned light HTML so both stay consistent.
  const text = light
    .replace(/<br>/g, '\n')
    .replace(/<\/(p|h3)>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/[ \t\r]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
  return { text, html: light, links, verseIndex };
}

function titleOf(html) {
  const m = html.match(/<title>([^<]*)<\/title>/i);
  return m ? decodeEntities(m[1]).split('|')[0].trim() : '';
}

async function crawlBook(author, book) {
  const prefix = book.sources[author];
  if (!prefix) { console.log(`[${author}] ${book.id}: no commentary by this author (skipped)`); return; }
  const dir = path.join(OUT, author, book.id);
  fs.mkdirSync(dir, { recursive: true });
  const layout = layoutOf(author);
  const indexUrl = layout.index(prefix);
  const indexHtml = await fetchPage(indexUrl);
  if (!indexHtml) { console.log(`[${author}] ${book.id}: no index page`); return; }
  const dirUrl = prefix.slice(0, prefix.lastIndexOf('/') + 1);
  // chapter -> list of page urls (a chapter may be split into parts, e.g. Psalm 119-01 … 119-22)
  const pages = new Map();
  for (const m of indexHtml.matchAll(layout.chapterLink)) {
    const ch = parseInt(m[2], 10);
    if (!pages.has(ch)) pages.set(ch, new Set());
    pages.get(ch).add(dirUrl + m[1]);
  }
  // Chapters the index does not link may still exist at the standard address: try them.
  for (let ch = 1; ch <= book.chapters; ch++) if (!pages.has(ch)) pages.set(ch, new Set([layout.guess(prefix, ch, book.chapters)]));
  const jobs = [];
  if (layout.hasIntro.test(indexHtml)) jobs.push({ ch: 0, urls: [layout.intro(prefix)] });
  for (const [ch, set] of pages) jobs.push({ ch, urls: [...set].sort() });
  jobs.sort((a, b) => a.ch - b.ch);
  let done = 0, skipped = 0;
  let cursor = 0;
  async function worker() {
    while (cursor < jobs.length) {
      const job = jobs[cursor++];
      const file = path.join(dir, `${job.ch}.json`);
      if (!FORCE && fs.existsSync(file)) { skipped++; continue; }
      try {
        const parts = [];
        let title = '';
        for (const url of job.urls) {
          const html = await fetchPage(url);
          if (!html) { if (job.urls.length > 1 || !/[Cc]hapter-\d+\.html$/.test(url)) console.log(`  404 ${url}`); continue; }
          const ex = extract(html);
          if (!ex || ex.text.length < 80) { console.log(`  empty ${url}`); continue; }
          if (!title) title = titleOf(html);
          parts.push({ url, ...ex });
        }
        if (!parts.length) continue;
        // A short chapter page that only links to where the chapter is explained (e.g. Fr. Fekry's
        // Gospel chapters during Passion Week, or Mark verses explained in his Matthew): fetch those pages too.
        const linked = [];
        if (parts.reduce((n, p) => n + p.text.length, 0) < STUB_CHARS) {
          const seen = new Set(job.urls);
          for (const p of [...parts]) for (const href of p.links) {
            const u = new URL(href, p.url).href;
            if (seen.has(u) || linked.length >= MAX_LINKED) continue;
            seen.add(u);
            // (not this book's own pages: an introduction linking its chapters is not a pointer page)
            if (!u.includes('/pub_Bible-Interpretations/') || !u.endsWith('.html') || u.startsWith(prefix) || /__00-index\.html$/.test(u)) continue;
            const html = await fetchPage(u);
            const ex = html && extract(html);
            if (!ex || ex.text.length < 80) continue;
            parts.push({ url: u, ...ex });
            linked.push(u);
            await sleep(DELAY_MS);
          }
        }
        // verse index over the joined html (only the chapter's own pages: linked pages belong to other chapters)
        const verseIndex = [];
        let offset = 0;
        parts.forEach((p, k) => {
          if (!linked.includes(p.url)) for (const e of p.verseIndex || []) verseIndex.push({ at: e.at + offset, v: e.v });
          offset += p.html.length + (k < parts.length - 1 ? 1 : 0);
        });
        const rec = {
          book: book.id, chapter: job.ch, author, authorName: AUTHORS[author], title,
          source: parts[0].url, sources: parts.map(p => p.url), parts: parts.length, fetched: new Date().toISOString(),
          text: parts.map(p => p.text).join('\n\n'), html: parts.map(p => p.html).join('\n'),
        };
        // pages without verse anchors (e.g. Fr. Dawood Lamey's Acts 12): the verses their headings quote or name
        if (job.ch > 0 && !verseIndex.length && bible.getChapter(book.id, job.ch)) {
          const first = book.ar.split(' ')[0];
          const names = [book.ar, first, first.slice(0, 2)].map(n => '\\d?\\s*' + n);
          verseIndex.push(...quoteIndex(rec.html, bible.getChapter(book.id, job.ch).verses.map(v => v.ar), { chapter: job.ch, bookNames: names }));
        }
        if (job.ch > 0 && verseIndex.length) rec.verseIndex = verseIndex;
        if (linked.length) rec.linked = linked;
        fs.writeFileSync(file, JSON.stringify(rec));
        done++;
      } catch (e) {
        console.log(`  FAIL ${job.urls.join(' ')}: ${e.message}`);
      }
      await sleep(DELAY_MS);
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  console.log(`[${author}] ${book.id}: ${jobs.length} pages (${done} new, ${skipped} cached)`);
}

// Topical series that explain Bible chapters outside the book-by-book layout.
const EXTRA = [
  { id: 'Passion', author: 'fekry', chapters: 11, sources: { fekry: 'https://st-takla.org/pub_Bible-Interpretations/Holy-Bible-Tafsir-02-New-Testament/Father-Antonious-Fekry/00-2-The-Passion-n-Resurrection/Alaam-El-Masi7-Wal-Kyama' } },
];

module.exports = { extract, fetchPage };

if (require.main === module) (async () => {
  const authors = onlyAuthor ? [onlyAuthor] : Object.keys(AUTHORS);
  const list = onlyBooks.length ? books.filter(b => onlyBooks.includes(b.id)) : books;
  const t0 = Date.now();
  for (const author of authors) {
    for (const book of list) {
      try { await crawlBook(author, book); } catch (e) { console.log(`[${author}] ${book.id}: ERROR ${e.message}`); }
    }
    for (const x of EXTRA) {
      if (x.author !== author || (onlyBooks.length && !onlyBooks.includes(x.id))) continue;
      try { await crawlBook(author, x); } catch (e) { console.log(`[${author}] ${x.id}: ERROR ${e.message}`); }
    }
  }
  console.log('finished in', Math.round((Date.now() - t0) / 1000), 's');
})();
