// Downloads the app's web fonts into public/fonts and writes public/fonts/fonts.css,
// so the app needs no internet connection to look right. The reader picks the Arabic and English
// fonts in Settings (the list there is FONTS in public/app.js).
//   node tools/fetch-fonts.js
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', 'public', 'fonts');
const FAMILIES = [
  // Arabic
  'Amiri:ital,wght@0,400;0,700;1,400', 'Noto+Naskh+Arabic:wght@400;500;700', 'Scheherazade+New:wght@400;700', 'Lateef:wght@400;700',
  'Markazi+Text:wght@400;600', 'Noto+Kufi+Arabic:wght@400;600', 'Reem+Kufi:wght@400;600', 'Aref+Ruqaa:wght@400;700',
  'El+Messiri:wght@400;600', 'Tajawal:wght@400;700', 'Almarai:wght@400;700', 'Cairo:wght@400;600;700',
  // English
  'Crimson+Pro:ital,wght@0,400;0,500;0,600;1,400', 'EB+Garamond:ital,wght@0,400;0,600;1,400', 'Cormorant+Garamond:ital,wght@0,400;0,600;1,400',
  'Lora:ital,wght@0,400;0,600;1,400', 'Merriweather:ital,wght@0,400;0,700;1,400', 'Libre+Baskerville:ital,wght@0,400;0,700;1,400',
  'Source+Serif+4:ital,wght@0,400;0,600;1,400', 'Literata:ital,wght@0,400;0,600;1,400', 'Noto+Serif:ital,wght@0,400;0,700;1,400',
  'Inter:wght@400;600',
];
const KEEP = new Set(['arabic', 'latin', 'latin-ext']); // other alphabets (Cyrillic, Greek, Vietnamese...) are not needed
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  let css = '';
  for (const fam of FAMILIES) {
    const res = await fetch(`https://fonts.googleapis.com/css2?family=${fam}&display=swap`, { headers: { 'User-Agent': UA } });
    if (!res.ok) { console.log('  skipped', fam, res.status); continue; }
    const text = await res.text();
    // keep only the subsets the app uses
    css += text.split(/(?=\/\* [\w-]+ \*\/)/).filter(b => { const m = b.match(/^\/\* ([\w-]+) \*\//); return !m || KEEP.has(m[1]); }).join('');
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
  fs.writeFileSync(path.join(OUT, 'fonts.css'), css);
  console.log(`saved ${n} font files (${(bytes / 1e6).toFixed(1)} MB) to public/fonts`);
})();
