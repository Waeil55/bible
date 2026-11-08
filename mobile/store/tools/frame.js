// Store pictures from the raw screenshots (shoot.js): a caption above each screen, on the app's brown and gold.
//   node frame.js <rawDir> <outDir> <device> <lang>      device: iphone | ipad | android
// Also: node frame.js --graphics <outDir>   the Google Play icon (512 x 512) and feature graphic (1024 x 500).
// Needs puppeteer-core (npm i --no-save puppeteer-core@24) and Microsoft Edge or Chrome.
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const BROWSER = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => fs.existsSync(p));
const MOBILE = path.join(__dirname, '..', '..');
const FONTS = 'file:///' + path.join(MOBILE, '..', 'public', 'fonts', 'fonts.css').replace(/\\/g, '/');
const ICON = 'file:///' + path.join(MOBILE, 'assets', 'images', 'icon.png').replace(/\\/g, '/');

const SIZES = { iphone: [1320, 2868], ipad: [2064, 2752], android: [1080, 1920] };
const CAPTIONS = {
  '01-today': { en: ['Every day with the Church', 'The verse of the day, the readings and the Synaxarium'], ar: ['كل يوم مع الكنيسة', 'آية اليوم والقراءات والسنكسار'] },
  '02-bible': { en: ['The Holy Bible', 'In 30 languages, with Arabic and English'], ar: ['الكتاب المقدس', 'بثلاثين لغة، مع العربية والإنجليزية'] },
  '03-explanation': { en: ['Every verse explained', 'By the Fathers of the Coptic Orthodox Church'], ar: ['تفسير كل آية', 'من آباء الكنيسة القبطية الأرثوذكسية'] },
  '04-study': { en: ['Study every verse', 'Cross-references, Hebrew and Greek words, topics'], ar: ['ادرس كل آية', 'شواهد ومعاني الكلمات العبرية واليونانية وموضوعات'] },
  '05-ask': { en: ['Ask the Bible Helper', 'Answers from the explanations, with their sources'], ar: ['اسأل مساعد الكتاب المقدس', 'إجابات من التفاسير مع مصادرها'] },
  '06-library': { en: ['A free library', 'Church books and 159 classics free of copyright'], ar: ['مكتبة مجانية', 'كتب كنسية، و159 كتابًا كلاسيكيًا بالإنجليزية بلا حقوق نشر'] },
  '07-listen': { en: ['Hymns and sermons', 'They keep playing while you read'], ar: ['ألحان وعظات', 'تستمر في التشغيل وأنت تقرأ'] },
  '08-agpeya': { en: ['The Agpeya', 'The prayer for every hour'], ar: ['الأجبية', 'صلاة كل ساعة'] },
  '09-readings': { en: ['The daily readings', 'The Katameros, by the Coptic calendar'], ar: ['قراءات اليوم', 'القطمارس بحسب التقويم القبطي'] },
  '10-share': { en: ['Share a verse', 'As a beautiful picture'], ar: ['شارك آية', 'في صورة جميلة'] },
};
// Google Play takes 8 phone pictures at most
const ANDROID_MAX = 8;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const fileUrl = (p) => 'file:///' + path.resolve(p).replace(/\\/g, '/');

function framed(shot, [W, H], lang, device) {
  const ar = lang === 'ar';
  const top = device === 'ipad' ? 380 : device === 'android' ? 270 : 400;
  const sh = H - top - Math.round(H * 0.025);
  const sw = Math.round((sh * W) / H);
  const [title, sub] = CAPTIONS[path.basename(shot, '.png')][lang];
  const k = W / 1320;
  return `<!doctype html><html dir="${ar ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><link rel="stylesheet" href="${FONTS}"><style>
html, body { margin: 0; width: ${W}px; height: ${H}px; overflow: hidden; }
body { background: radial-gradient(120% 80% at 50% 0%, #a0521f 0%, #7a2e12 45%, #2b1d0e 100%); font-family: ${ar ? "'Cairo', 'Noto Naskh Arabic'" : "'Crimson Pro', Georgia"}, serif; color: #f3e7cf; }
.cap { position: absolute; top: 0; left: 0; right: 0; height: ${top}px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 0 ${Math.round(70 * k)}px; }
h1 { margin: 0; font-size: ${Math.round((ar ? 92 : 104) * Math.min(k, 1.3))}px; line-height: 1.12; font-weight: ${ar ? 800 : 600}; }
p { margin: ${Math.round(14 * k)}px 0 0; font-size: ${Math.round((ar ? 46 : 52) * Math.min(k, 1.3))}px; color: #e9c77b; font-family: ${ar ? "'Cairo'" : "'Cairo'"}, sans-serif; font-weight: 600; }
img { position: absolute; top: ${top}px; left: ${Math.round((W - sw) / 2)}px; width: ${sw}px; height: ${sh}px; border-radius: ${Math.round(sw * 0.075)}px; box-shadow: 0 ${Math.round(30 * k)}px ${Math.round(90 * k)}px rgba(0,0,0,.45); outline: ${Math.round(10 * k)}px solid rgba(255,240,210,.12); }
</style></head><body><div class="cap"><h1>${esc(title)}</h1><p>${esc(sub)}</p></div><img src="${fileUrl(shot)}"></body></html>`;
}

const featureGraphic = () => `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${FONTS}"><style>
html, body { margin: 0; width: 1024px; height: 500px; overflow: hidden; }
body { background: linear-gradient(120deg, #2b1d0e 0%, #7a2e12 55%, #b8892b 100%); display: flex; align-items: center; gap: 56px; padding: 0 70px; box-sizing: border-box; color: #f3e7cf; }
img { width: 300px; height: 300px; border-radius: 66px; box-shadow: 0 24px 60px rgba(0,0,0,.5); }
h1 { margin: 0; font: 600 82px/1 'Crimson Pro', Georgia, serif; }
h2 { margin: 10px 0 0; font: 700 64px/1.2 'Amiri', serif; color: #e9c77b; direction: rtl; text-align: left; }
p { margin: 18px 0 0; font: 600 26px/1.4 'Cairo', sans-serif; color: #f3e7cf; opacity: .92; }
</style></head><body><img src="${ICON}"><div><h1>Agape Bible</h1><h2>الكتاب المقدس</h2><p>Explanations · Readings · Agpeya<br>Hymns · Bible Helper</p></div></body></html>`;

async function render(browser, html, [W, H], out) {
  const tmp = path.join(path.dirname(out), `.${path.basename(out)}.html`);
  fs.writeFileSync(tmp, html);
  const page = await browser.newPage();
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
  await page.goto(fileUrl(tmp), { waitUntil: 'networkidle0' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: out, omitBackground: false });
  await page.close();
  fs.unlinkSync(tmp);
  console.log('  wrote', out);
}

(async () => {
  const args = process.argv.slice(2);
  const browser = await puppeteer.launch({ executablePath: BROWSER, headless: true, args: ['--allow-file-access-from-files'] });
  if (args[0] === '--graphics') {
    const out = args[1];
    fs.mkdirSync(out, { recursive: true });
    await render(browser, featureGraphic(), [1024, 500], path.join(out, 'feature-graphic.png'));
    await render(browser, `<!doctype html><html><body style="margin:0"><img src="${ICON}" style="width:512px;height:512px;display:block"></body></html>`, [512, 512], path.join(out, 'play-icon-512.png'));
  } else {
    const [rawDir, outDir, device, lang] = args;
    fs.mkdirSync(outDir, { recursive: true });
    const shots = fs.readdirSync(rawDir).filter((n) => n.endsWith('.png') && CAPTIONS[n.slice(0, -4)]).sort();
    for (const f of device === 'android' ? shots.slice(0, ANDROID_MAX) : shots) {
      await render(browser, framed(path.join(rawDir, f), SIZES[device], lang, device), SIZES[device], path.join(outDir, f));
    }
  }
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
