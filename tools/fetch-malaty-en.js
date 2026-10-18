// Downloads Fr. Tadros Yacoub Malaty's English commentaries (PDF, hosted on Google Drive and listed by
// the Coptic Treasures Project) into sources/malaty-en-pdf/<BookId>.pdf. Resumable.
//   node tools/fetch-malaty-en.js            # all
//   node tools/fetch-malaty-en.js Gen John   # some
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'sources', 'malaty-en-pdf');
const ids = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'sources', 'malaty-en-drive.json'), 'utf8'));
delete ids._source;
const only = process.argv.slice(2);
fs.mkdirSync(OUT, { recursive: true });

async function download(id) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(`https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.subarray(0, 5).toString('latin1') !== '%PDF-') throw new Error('not a PDF (' + (r.headers.get('content-type') || '?') + ')');
      return buf;
    } catch (e) {
      if (i === 3) throw e;
      await new Promise(res => setTimeout(res, 2000 * (i + 1)));
    }
  }
}

(async () => {
  const list = Object.entries(ids).filter(([b]) => !only.length || only.includes(b));
  let cursor = 0;
  async function worker() {
    while (cursor < list.length) {
      const [book, id] = list[cursor++];
      const file = path.join(OUT, `${book}.pdf`);
      if (fs.existsSync(file) && fs.statSync(file).size > 10000) { console.log(`${book}: cached`); continue; }
      try {
        const buf = await download(id);
        fs.writeFileSync(file, buf);
        console.log(`${book}: ${(buf.length / 1e6).toFixed(1)} MB`);
      } catch (e) { console.log(`${book}: FAILED ${e.message}`); }
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  console.log('done');
})();
