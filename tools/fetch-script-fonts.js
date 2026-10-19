// Downloads the fonts for the Bible's other alphabets (Coptic, Hebrew, polytonic Greek, Cyrillic, Vietnamese) into
// public/fonts and writes public/fonts/scripts.css, so those texts look right with no internet connection.
// Chinese, Japanese, Korean, Thai, Devanagari and Tamil use the phone's own fonts (theirs are far too large to carry);
// Persian and Urdu use the reader's Arabic font. All fonts here are Google Fonts (SIL Open Font License).
//   node tools/fetch-script-fonts.js
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', 'public', 'fonts');
// family, and the alphabets (Google Fonts subsets) to keep from it
const FAMILIES = [
  ['Noto+Sans+Coptic', ['coptic']],
  ['Noto+Serif+Hebrew:wght@400;600', ['hebrew']],
  ['Noto+Serif:wght@400;700', ['greek', 'greek-ext', 'cyrillic', 'cyrillic-ext', 'vietnamese']],
];
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  let css = '';
  for (const [fam, keep] of FAMILIES) {
    const res = await fetch(`https://fonts.googleapis.com/css2?family=${fam}&display=swap`, { headers: { 'User-Agent': UA } });
    if (!res.ok) { console.log('  skipped', fam, res.status); continue; }
    const text = await res.text();
    css += text.split(/(?=\/\* [\w-]+ \*\/)/).filter(b => { const m = b.match(/^\/\* ([\w-]+) \*\//); return m && keep.includes(m[1]); }).join('');
  }
  const urls = [...new Set([...css.matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g)].map(m => m[1]))];
  let n = 0, bytes = 0;
  for (const u of urls) {
    const name = u.split('/').slice(-2).join('-').replace(/[^\w.-]/g, '_');
    const file = path.join(OUT, name);
    if (!fs.existsSync(file)) fs.writeFileSync(file, Buffer.from(await (await fetch(u)).arrayBuffer()));
    bytes += fs.statSync(file).size;
    css = css.split(u).join(name);
    n++;
  }
  fs.writeFileSync(path.join(OUT, 'scripts.css'), css);
  console.log(`saved ${n} font files (${(bytes / 1e6).toFixed(2)} MB) and public/fonts/scripts.css`);
})();
