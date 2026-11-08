// askholybible.com (Cloudflare Pages, direct upload): npm run build:pages -> dist-web/
// - /    the site for computers: the static build (tools/build-static.js) with the browser shim static-api.js, which
//        answers the computed /api/* calls in the browser (the day's readings and Synaxarium, search, verses, …), but
//        without the data files (700 MB, more files than Pages takes): functions/api/[[path]].js fetches each one from
//        the Render site and sends /api/ask to the helper. A phone, a tablet or a narrow window is sent to /m/.
// - /m/  the app for phones and tablets: the iOS and Android app itself (mobile/) built for the web, nothing taken from
//        the computer site; functions/m/[[path]].js opens its screens by their addresses.
//   then: npx wrangler pages deploy dist-web --project-name=askholybible --branch=main
const fs = require('fs');
const path = require('path');
const { execFileSync, execSync } = require('child_process');
const png = require('./icon/png');
const { shellHead } = require('./web-shell');
const { registerScript, appWorker } = require('./app-worker');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'dist-web');
const MOBILE = path.join(ROOT, 'mobile');

execFileSync(process.execPath, [path.join(__dirname, 'build-static.js'), OUT], { stdio: 'inherit', env: { ...process.env, SITE_ONLY: '1', STATIC_BASE: '/', MOBILE_APP: '/m/' } });
// (a fallback, should the Pages Function be missing: the data files straight from the Render site)
fs.writeFileSync(path.join(OUT, '_redirects'), '/api/* https://agape-bible.onrender.com/api/:splat 200\n');
fs.rmSync(path.join(OUT, '.nojekyll'), { force: true });

// the app, with the Bible Helper's modules as the app bundles them
execFileSync(process.execPath, [path.join(MOBILE, 'scripts', 'build-engine.js')], { cwd: MOBILE, stdio: 'inherit' });
execSync(`npx expo export --platform web --output-dir "${path.join(OUT, 'm')}"`, { cwd: MOBILE, stdio: 'inherit', env: { ...process.env, EXPO_WEB_BASE: '/m' } });
if (!fs.existsSync(path.join(OUT, 'm', 'index.html'))) throw new Error('the app for phones was not built (dist-web/m/index.html)');
// (mobile/public/_redirects is for hosting the app on its own; here functions/m/[[path]].js does that job)
fs.rmSync(path.join(OUT, 'm', '_redirects'), { force: true });
outOfNodeModules(path.join(OUT, 'm'), '/m/');
appShell(path.join(OUT, 'm'), '/m/');
// last: the worker keeps the app's files as they are now
const worker = appWorker(path.join(OUT, 'm'), '/m/');
console.log(`offline worker ${worker.version}: keeps the app's ${worker.files} files`);

console.log('dist-web built successfully for Cloudflare Pages.');

// The export keeps the fonts and pictures that come from packages under assets/node_modules/, and wrangler never uploads
// a node_modules folder: the app went live without its fonts (Amiri, Crimson Pro, the icons). They move to
// assets/modules/, and the bundle's addresses of them with them.
// The check at the end runs on every build: an app built where node_modules is a link to another folder (a junction)
// puts them under assets/<that folder's path>/node_modules/ instead, and that build must stop here too.
function outOfNodeModules(dir, base) {
  const from = path.join(dir, 'assets', 'node_modules');
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  if (fs.existsSync(from)) {
    fs.renameSync(from, path.join(dir, 'assets', 'modules'));
    for (const f of walk(dir).filter(f => /\.(js|html|json)$/.test(f))) {
      const s = fs.readFileSync(f, 'utf8');
      if (s.includes(`${base}assets/node_modules/`)) fs.writeFileSync(f, s.split(`${base}assets/node_modules/`).join(`${base}assets/modules/`));
    }
  }
  const left = walk(dir).filter(f => path.relative(dir, f).includes('node_modules') || (/\.js$/.test(f) && /assets\/[^"']*node_modules\//.test(fs.readFileSync(f, 'utf8'))));
  if (left.length) throw new Error(`still under node_modules (Pages will not upload them): ${left.slice(0, 5).join(', ')}${left.length > 5 ? ` and ${left.length - 5} more` : ''}`);
}

// What the iPhone app has around it, for the web: its launch screen (expo-splash-screen's picture and colours in
// app.json) while the app loads, its icon on the home screen, and opening full screen from there.
function appShell(dir, base) {
  const expo = require(path.join(MOBILE, 'app.json')).expo;
  const splash = expo.plugins.find(p => Array.isArray(p) && p[0] === 'expo-splash-screen')[1];
  const light = splash.backgroundColor;
  const img = (f) => png.decode(fs.readFileSync(path.join(MOBILE, 'assets', 'images', f)));
  fs.mkdirSync(path.join(dir, 'icons'), { recursive: true });
  const icon = img('icon.png');
  for (const s of [180, 192, 512]) fs.writeFileSync(path.join(dir, 'icons', `icon-${s}.png`), png.encode(shrink(icon, s)));
  fs.writeFileSync(path.join(dir, 'icons', 'splash.png'), png.encode(shrink(img('splash-icon.png'), splash.imageWidth * 2)));
  fs.writeFileSync(path.join(dir, 'manifest.webmanifest'), JSON.stringify({
    name: expo.name, short_name: expo.name, start_url: base, scope: base, display: 'standalone',
    background_color: light, theme_color: light,
    icons: [192, 512].map(s => ({ src: `${base}icons/icon-${s}.png`, sizes: `${s}x${s}`, type: 'image/png' })),
  }, null, 1));

  const file = path.join(dir, 'index.html');
  let html = fs.readFileSync(file, 'utf8');
  const viewport = 'content="width=device-width, initial-scale=1, shrink-to-fit=no"';
  if (!html.includes(viewport) || !html.includes('<div id="root"></div>')) throw new Error('the app page changed: see appShell in tools/build-pages.js');
  html = html.replace(viewport, 'content="width=device-width, initial-scale=1, viewport-fit=cover"').replace('</head>', `${shellHead({ base, title: expo.name, launchWidth: splash.imageWidth })}
</head>`).replace('<div id="root"></div>', `<div id="root"></div>
<div id="launch"></div>
<script>
// the launch screen stays until the app shows its first words
(function () {
  var launch = document.getElementById('launch'), root = document.getElementById('root');
  function done() { if (!launch.parentNode) return; watch.disconnect(); launch.style.opacity = '0'; setTimeout(function () { launch.remove(); }, 300); }
  var watch = new MutationObserver(function () { if (root.innerText.trim()) done(); });
  watch.observe(root, { childList: true, subtree: true, characterData: true });
  setTimeout(done, 20000);
})();
</script>
${registerScript(base)}`);
  fs.writeFileSync(file, html);
}

// area-average downscale with premultiplied alpha (no dark fringes at transparent edges)
function shrink(src, size) {
  const out = Buffer.alloc(size * size * 4), k = src.width / size;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0, a = 0, n = 0;
    for (let j = Math.floor(y * k); j < Math.min(src.height, Math.ceil((y + 1) * k)); j++) {
      for (let i = Math.floor(x * k); i < Math.min(src.width, Math.ceil((x + 1) * k)); i++) {
        const p = (j * src.width + i) * 4, al = src.data[p + 3] / 255;
        r += src.data[p] * al; g += src.data[p + 1] * al; b += src.data[p + 2] * al; a += al; n++;
      }
    }
    const o = (y * size + x) * 4;
    out[o] = a ? Math.round(r / a) : 0; out[o + 1] = a ? Math.round(g / a) : 0; out[o + 2] = a ? Math.round(b / a) : 0; out[o + 3] = Math.round((a / n) * 255);
  }
  return { width: size, height: size, data: out };
}

