// The site for askholybible.com (Cloudflare Pages, direct upload): npm run build:pages -> dist-web/
// The same site as the static build (tools/build-static.js): index.html with the browser shim static-api.js, which
// answers the computed /api/* calls in the browser (the day's readings and Synaxarium, search, verses, …) from the
// data files, the shim itself and sw.js; but without the data files (700 MB, more files than Pages takes):
// functions/api/[[path]].js fetches each one from the Render site, and sends /api/ask to the helper.
//   then: npx wrangler pages deploy dist-web --project-name=askholybible --branch=main
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'dist-web');

execFileSync(process.execPath, [path.join(__dirname, 'build-static.js'), OUT], { stdio: 'inherit', env: { ...process.env, SITE_ONLY: '1', STATIC_BASE: '/' } });
// (a fallback, should the Pages Function be missing: the data files straight from the Render site)
fs.writeFileSync(path.join(OUT, '_redirects'), '/api/* https://agape-bible.onrender.com/api/:splat 200\n');
fs.rmSync(path.join(OUT, '.nojekyll'), { force: true });

console.log('dist-web built successfully for Cloudflare Pages.');
