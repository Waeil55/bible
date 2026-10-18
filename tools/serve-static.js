// Preview the static build the way GitHub Pages serves it: node tools/serve-static.js [dir] [port] [base]
// (defaults: dist, 4173, /bible/). No /api routes: the app must run on the files alone.
const http = require('http');
const fs = require('fs');
const path = require('path');

const DIR = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist'));
const PORT = Number(process.argv[3] || process.env.PORT || 4173);
const BASE = process.argv[4] || '/bible/';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };

http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (u === BASE.slice(0, -1)) { res.writeHead(301, { Location: BASE }); return res.end(); }
  let f = u.startsWith(BASE) ? path.join(DIR, u.slice(BASE.length)) : null;
  if (f && !f.startsWith(DIR)) f = null;
  if (f && fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!f || !fs.existsSync(f)) {
    res.writeHead(404, { 'Content-Type': TYPES['.html'] });
    return res.end(fs.existsSync(path.join(DIR, '404.html')) ? fs.readFileSync(path.join(DIR, '404.html')) : 'not found');
  }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
}).listen(PORT, () => console.log(`static site: http://localhost:${PORT}${BASE}`));
