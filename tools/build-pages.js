const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'dist-web');

function copyDir(from, to) {
  if (!fs.existsSync(from)) return;
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, e.name), b = path.join(to, e.name);
    if (e.isDirectory()) copyDir(a, b); else fs.copyFileSync(a, b);
  }
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

copyDir(path.join(ROOT, 'public'), OUT);
copyDir(path.join(ROOT, 'assets'), path.join(OUT, 'assets'));
fs.writeFileSync(path.join(OUT, '_redirects'), '/api/* https://agape-bible.onrender.com/api/:splat 200\n');

console.log('dist-web built successfully for Cloudflare Pages.');
