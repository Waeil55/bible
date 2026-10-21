// Measures the recordings too long for the browser to measure (`est` in data/audio.json: Rabbi Dan Be'eri's Hebrew
// books, one file per book, up to 4.5 hours) and keeps where each chapter and verse really is, in data/timings
// (the same files the app writes when it measures a recording itself; chapterAudio() prefers them to the estimate).
// The same measurement as the app's (public/pages.js, Sync: pausesOf, unitsFor, align): the reader's pauses, from the
// loudness of the recording at 8 kHz in 20 ms steps, matched to the verses of every chapter in the file. The decoding
// differs: ffmpeg (not a dependency of the app: pass its path) streams the file, so hours of sound are never held in
// memory. And after the whole file has given each chapter its place, each chapter is matched again on its own span,
// as the app matches a file of one chapter (a song read slower, or another recording session, keeps its own pace).
// Prints each chapter's start against the old estimate, and what looks doubtful (checks that need no listening).
//   node tools/measure-long-audio.js --ffmpeg <ffmpeg> [--dir <folder of the downloaded files>] [--dry] [Book ...]
// Without --dir (or a file missing there) the recording is read from its url.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { Readable } = require('stream');
const bible = require('../lib/bible');
const languages = require('../lib/languages');
const pages = require('../lib/pages');

const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const FFMPEG = arg('--ffmpeg') || process.env.FFMPEG || 'ffmpeg';
const DIR = arg('--dir');
const DRY = process.argv.includes('--dry');
const ONLY = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && !['--ffmpeg', '--dir'].includes(all[i - 1]));

const RATE = 8000, F = RATE * 0.02; // as the app: 8 kHz, loudness in 20 ms frames
const AUDIO = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'audio.json'), 'utf8'));

// ----- the recording's pauses (pausesOf in public/pages.js; the loudness is taken while ffmpeg decodes) -----
function loudness(src) {
  return new Promise((resolve, reject) => {
    const local = !/^https?:/.test(src);
    const p = spawn(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-i', local ? src : 'pipe:0', '-ac', '1', '-ar', String(RATE), '-f', 'f32le', 'pipe:1'], { stdio: [local ? 'ignore' : 'pipe', 'pipe', 'pipe'] });
    if (!local) fetch(src).then(r => { if (!r.ok) throw new Error(`${r.status} ${src}`); Readable.fromWeb(r.body).pipe(p.stdin).on('error', () => {}); }).catch(e => { p.kill(); reject(e); });
    const e = []; let s = 0, k = 0, samples = 0, rest = null, err = '';
    p.stdout.on('data', (b) => {
      if (rest) b = Buffer.concat([rest, b]);
      const n = b.length - (b.length % 4);
      for (let o = 0; o < n; o += 4) { const x = b.readFloatLE(o); s += x * x; if (++k === F) { e.push(Math.sqrt(s / F)); s = 0; k = 0; } }
      samples += n / 4; rest = n < b.length ? b.subarray(n) : null;
    });
    p.stderr.on('data', (d) => { err += d; });
    p.on('error', reject);
    p.on('close', (code) => (code ? reject(new Error(`ffmpeg ${code}: ${err.trim().slice(0, 300)}`)) : resolve({ e: Float32Array.from(e), dur: samples / RATE })));
  });
}
function pausesOf({ e, dur }) {
  const n = e.length;
  const sm = new Float32Array(n); for (let i = 0; i < n; i++) sm[i] = (e[Math.max(0, i - 1)] + e[i] + e[Math.min(n - 1, i + 1)]) / 3;
  const sorted = Float32Array.from(sm).sort(); const q = (p) => sorted[Math.floor(p * (n - 1))];
  const thr = q(0.08) + 0.22 * (q(0.65) - q(0.08));
  let T0 = 0, T1 = n - 1; while (T0 < n && sm[T0] < thr) T0++; while (T1 > T0 && sm[T1] < thr) T1--;
  const pauses = []; let st = -1;
  for (let i = T0; i <= T1; i++) {
    if (sm[i] < thr) { if (st < 0) st = i; }
    else if (st >= 0) { if (i - st >= 9) pauses.push([st * 0.02, i * 0.02]); st = -1; }
  }
  return { dur, T0: T0 * 0.02, T1: (T1 + 1) * 0.02, pauses };
}

// ----- matching: units (phrases; optional spoken headings) to the stretches of speech between pauses (align, as is) -----
function align(units, au) {
  const { T0, T1, pauses } = au; const M = pauses.length; const B = M + 2; const U = units.length;
  const tStart = (b) => (b === 0 ? T0 : pauses[b - 1][1]);
  const tEnd = (b) => (b === 0 ? T0 : b === M + 1 ? T1 : pauses[b - 1][0]);
  const plen = (b) => (b >= 1 && b <= M ? pauses[b - 1][1] - pauses[b - 1][0] : 0);
  const S = new Float64Array(B); for (let b = 1; b < B; b++) S[b] = S[b - 1] + (b <= M ? 0.15 + 1.6 * Math.max(0, plen(b) - 0.35) : 0); // a long pause inside a phrase is unlikely
  const ends = new Float64Array(B); for (let b = 0; b < B; b++) ends[b] = tEnd(b);
  const cumW = [0]; for (const u of units) cumW.push(cumW[cumW.length - 1] + u.wt);
  let rate = (T1 - T0) / cumW[U]; let path = null;
  const K = 16;
  for (let pass = 0; pass < 2; pass++) {
    const dp = new Float64Array((U + 1) * B).fill(Infinity); const bk = new Int32Array((U + 1) * B).fill(-1);
    dp[0] = 0;
    const band = Math.max(25, (pass ? 0.07 : 0.14) * (T1 - T0));
    let lo = 0;
    for (let u = 1; u <= U; u++) {
      const un = units[u - 1]; const exp = rate * un.wt; const row = u * B, prev = (u - 1) * B;
      if (un.opt) for (let b = 0; b < B; b++) if (dp[prev + b] + 0.4 < dp[row + b]) { dp[row + b] = dp[prev + b] + 0.4; bk[row + b] = -2 - b; }
      const E = T0 + (T1 - T0) * cumW[u] / cumW[U]; // where it should be (pauses included)
      while (lo < B - 1 && ends[lo] < E - band) lo++;
      for (let b = Math.max(1, lo); b < B && ends[b] <= E + band; b++) {
        const bcost = b === M + 1 ? 0 : un.strong ? 3 * Math.max(0, 0.6 - plen(b)) : 1.2 * Math.max(0, 0.28 - plen(b));
        for (let a = b - 1; a >= 0 && a >= b - K; a--) {
          const pd = dp[prev + a]; if (pd === Infinity) continue;
          const d = ends[b] - tStart(a); if (d < 0.08) continue;
          const r = Math.log(d / exp); const loose = un.opt || un.head;
          const c = pd + (loose ? 1 : 4) * r * r + (loose ? 0.05 * (b - 1 - a) : S[b - 1] - S[a]) + bcost;
          if (c < dp[row + b]) { dp[row + b] = c; bk[row + b] = a; }
        }
      }
    }
    if (dp[U * B + M + 1] === Infinity) return null;
    path = new Array(U); let b = M + 1;
    for (let u = U; u >= 1; u--) {
      const a = bk[u * B + b];
      if (a <= -2) { path[u - 1] = null; b = -2 - a; continue; }
      path[u - 1] = [tStart(a), tEnd(b)]; b = a;
    }
    let sd = 0, sw = 0; units.forEach((un, i) => { if (!un.opt && !un.head && path[i]) { sd += path[i][1] - path[i][0]; sw += un.wt; } });
    if (sw) rate = sd / sw;
  }
  return { path, rate };
}

// ----- what a recording holds: its chapters in order, each verse's phrases (unitsFor; these files have no LibriVox announcements) -----
const PUNCT = /[،,.:؛;!?؟…]["'»”’)\]]*$/;
const letters = (s) => (s.match(/[\p{L}\p{N}]/gu) || []).length;
function phrasesOf(text) {
  const words = String(text || '').match(/\S+/g) || [];
  const ph = []; let w0 = 0, wt = 0;
  words.forEach((w, i) => { wt += letters(w) + 1.5; if (PUNCT.test(w) || i === words.length - 1) { ph.push({ w0, w1: i + 1, wt: Math.max(2, wt) }); w0 = i + 1; wt = 0; } });
  return { words, ph: ph.length ? ph : [{ w0: 0, w1: 0, wt: 2 }] };
}
// a chapter's texts as the app's page reads them (chapterTexts): the app's verses, each in this language's text
function chapterTexts(lang, id) {
  const [b, c] = id.split('.'); const ch = (languages.book(lang, b) || { chapters: [] }).chapters[c - 1] || [];
  return bible.getChapter(b, Number(c)).verses.map((v, i) => ch[i] || '');
}
// a few Hebrew verses still hold their source's markup around a large, small or suspended letter
// ('l s="H8085"'שְׁמַ'seg type="x-large"'ע'seg''/l'): not read, so not weighed (the phrases stay the app's)
const unmarked = (s) => s.replace(/'[^'\u0590-\u05FF]*'/g, '');
// Rabbi Be'eri says no headings: no book name, no "chapter N", nothing at the end (each chapter's opening speech, up
// to the first long pause, fits its first verse). There an optional heading only lets the match take a chapter's
// first words for one, so chapters would start a few seconds late.
const NO_HEADINGS = [/\/TanakhAudioRecordingByRabbiDanBeeri-BookByBook\//];
function unitsFor(seg) {
  const parts = seg.group.map(id => ({ id, texts: chapterTexts(seg.lang, id) }));
  const heads = !NO_HEADINGS.some(rx => rx.test(seg.url));
  const units = []; const map = [];
  parts.forEach((p) => {
    if (heads) units.push({ opt: true, wt: 16 }); // a spoken heading may come first
    map.push(p.texts.map(t => {
      const { ph } = phrasesOf(t); const idx = []; const clean = phrasesOf(unmarked(t)).ph;
      if (clean.length === ph.length) ph.forEach((x, k) => { x.wt = clean[k].wt; });
      ph.forEach((x, k) => { idx.push(units.length); units.push({ wt: x.wt, strong: k === ph.length - 1 }); });
      return idx;
    }));
  });
  if (heads) units.push({ opt: true, wt: 20 }); // a closing word
  return { parts, units, map };
}

// ----- one file: measure, a timing per chapter, and what to check -----
const fmt = (s) => `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
// units u0..u1 matched again between where the match put them, as if that were a whole file (as the app matches a
// file of one chapter): at their own pace, not the book's
function rematch(units, au, path, u0, u1) {
  const a = path[u0][0], b = path[u1][1];
  const r = align(units.slice(u0, u1 + 1), { T0: a, T1: b, pauses: au.pauses.filter(p => p[0] > a && p[1] < b) });
  return r && r.path;
}
async function measureFile(seg) {
  const local = DIR && path.join(DIR, decodeURIComponent(seg.url.split('/').pop()));
  const src = local && fs.existsSync(local) ? local : seg.url;
  const t0 = Date.now();
  const au = pausesOf(await loudness(src));
  const { parts, units, map } = unitsFor(seg);
  const res = align(units, au); if (!res) throw new Error('no match');
  const { path: whole, rate } = res;
  // the whole file gives each chapter its place; then each chapter is matched again on its own span, at its own pace
  // (a song read slower, another recording session)
  const first = (pi) => map[pi][0][0], last = (pi) => map[pi][map[pi].length - 1].slice(-1)[0];
  const tpath = whole.slice();
  parts.forEach((p, pi) => { const r = rematch(units, au, whole, first(pi), last(pi)); if (r) r.forEach((x, k) => { tpath[first(pi) + k] = x; }); });
  const out = {};
  for (let pi = 0; pi < parts.length; pi++) {
    const ph = map[pi].map(idx => idx.map(u => tpath[u] || [0, 0]));
    const starts = ph.map(list => list[0][0]);
    out[parts[pi].id] = { start: Math.max(0, starts[0] - 0.25), end: ph[ph.length - 1].slice(-1)[0][1] + 0.35, starts, ph, url: seg.url, method: 'pauses-1' };
  }
  // Checks without listening. Every verse in order: its span, and its length against what its text predicts. Then the
  // pause between verses: a reader who stops longer at the end of a verse than inside one should show it at every
  // verse end the match chose (a short one there, or a verse-end-like pause inside a verse, is where it may be wrong).
  const verses = []; parts.forEach((p, pi) => map[pi].forEach((idx, v) => {
    const s = tpath[idx[0]], e = tpath[idx[idx.length - 1]]; const wt = idx.reduce((a, u) => a + units[u].wt, 0);
    verses.push({ id: `${p.id}:${v + 1}`, pi, v, s: s[0], e: e[1], ratio: (e[1] - s[0]) / (rate * wt) });
  }));
  for (let i = 0; i + 1 < verses.length; i++) verses[i].gap = verses[i + 1].s - verses[i].e;
  const G = median(verses.slice(0, -1).map(x => x.gap)); // the reader's usual pause between verses
  const shortEnds = verses.filter(x => x.gap != null && x.gap < 0.6 * G);
  const inner = []; let k = 0;
  for (const x of verses) { while (k < au.pauses.length && au.pauses[k][0] < x.e) { const p = au.pauses[k]; if (p[0] > x.s && p[1] - p[0] >= 0.75 * G) inner.push({ id: x.id, at: p[0], len: p[1] - p[0] }); k++; } }
  // how far verse starts moved when each chapter was matched on its own; and each chapter start against a match of
  // just the two chapters around it (a start that moves there is doubtful)
  const moved = verses.filter(x => Math.abs(x.s - whole[map[x.pi][x.v][0]][0]) > 0.3).length;
  const est = seg.group.map(id => { const [b, c] = id.split('.'); return AUDIO[seg.lang][b][c]; });
  const rows = parts.map((p, pi) => {
    const i = verses.findIndex(x => x.pi === pi); const t = out[p.id];
    const two = pi ? rematch(units, au, tpath, first(pi - 1), last(pi)) : null;
    return { id: p.id, start: verses[i].s, off: est[pi].start - t.start, pause: i ? verses[i - 1].gap : null, prev: i ? verses[i - 1].ratio : null, first: verses[i].ratio,
      two: two ? two[first(pi) - first(pi - 1)][0] - verses[i].s : null };
  });
  return { out, rows, au, rate, G, verses, shortEnds, inner, moved, secs: (Date.now() - t0) / 1000 };
}

module.exports = { loudness, pausesOf, align, unitsFor, chapterTexts, measureFile };

if (require.main === module) (async () => {
  const files = [];
  for (const [lang, books] of Object.entries(AUDIO)) {
    if (lang === 'agpeya' || lang === 'credits') continue;
    for (const [b, chs] of Object.entries(books)) {
      if (ONLY.length && !ONLY.includes(b)) continue;
      const first = Object.keys(chs).map(Number).sort((x, y) => x - y).find(c => chs[c].est);
      if (first) files.push(pages.chapterAudio(lang, b, first)); // its `group`: every chapter in the file, in order
    }
  }
  const seen = new Set();
  for (const seg of files) {
    if (seen.has(seg.url)) continue; seen.add(seg.url);
    let r; try { r = await measureFile(seg); } catch (e) { console.log(`${seg.group[0]}: ${e.message}`); continue; }
    if (!DRY) for (const [id, t] of Object.entries(r.out)) pages.saveTiming('bible', seg.lang, id, t);
    const offs = r.rows.map(x => Math.abs(x.off)); const vr = r.verses.map(x => x.ratio).sort((a, b) => a - b); const vq = (p) => vr[Math.floor(p * (vr.length - 1))].toFixed(2);
    console.log(`\n${seg.lang} ${seg.group[0].split('.')[0]}: ${seg.group.length} chapters, ${r.verses.length} verses, ${fmt(r.au.dur)}, ${r.au.pauses.length} pauses, ${r.secs.toFixed(0)} s; ` +
      `${(1 / r.rate).toFixed(1)} letters/s; verse length / predicted p10 ${vq(0.1)} p50 ${vq(0.5)} p90 ${vq(0.9)}; usual pause between verses ${r.G.toFixed(2)} s; ` +
      `old estimate off by median ${median(offs).toFixed(1)} s, max ${Math.max(...offs).toFixed(1)} s`);
    console.log(`  verse starts moved by matching each chapter on its own: ${r.moved}; chapter starts moved by matching two chapters: ${r.rows.filter(x => x.two != null && Math.abs(x.two) > 0.3).length}`);
    console.log(`  verse ends at a short pause: ${r.shortEnds.length}${r.shortEnds.length ? ' (' + r.shortEnds.slice(0, 12).map(x => `${x.id} ${x.gap.toFixed(2)}`).join(', ') + (r.shortEnds.length > 12 ? ', ...' : '') + ')' : ''}`);
    console.log(`  long pauses inside a verse: ${r.inner.length}${r.inner.length ? ' (' + r.inner.slice(0, 12).map(x => `${x.id} ${x.len.toFixed(2)}`).join(', ') + (r.inner.length > 12 ? ', ...' : '') + ')' : ''}`);
    for (const x of r.rows) {
      const odd = (x.pause != null && x.pause < 0.6 * r.G) || (x.prev != null && (x.prev < 0.6 || x.prev > 1.6)) || x.first < 0.6 || x.first > 1.6 || (x.two != null && Math.abs(x.two) > 0.3);
      console.log(`  ${x.id.padEnd(9)} ${fmt(x.start)}  old estimate ${(x.off >= 0 ? '+' : '') + x.off.toFixed(1)} s  after a ${x.pause == null ? '-' : x.pause.toFixed(2) + ' s'} pause` +
        `  verse length / predicted: last before ${x.prev == null ? '-' : x.prev.toFixed(2)}, first ${x.first.toFixed(2)}${x.two != null && Math.abs(x.two) > 0.3 ? `  two-chapter match: ${x.two > 0 ? '+' : ''}${x.two.toFixed(1)} s` : ''}${odd ? '  <- check' : ''}`);
    }
  }
})();
