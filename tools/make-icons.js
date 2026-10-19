// Makes the app icons in public/icons/ from tools/icon/holy-bible-source.png (the "HOLY BIBLE" tile on a light background).
// The tile's outline (straight sides + superellipse corners) is measured from the picture, everything outside it becomes
// transparent, and the inside is kept as it is. Run: node tools/make-icons.js
//   holy-bible-32/192/512.png         the tile on transparency (favicon, manifest "any")
//   holy-bible-180.png                apple-touch-icon: the tile on its own brown (iOS icons cannot be transparent)
//   holy-bible-maskable-512.png       the tile at 72% on brown, so its picture stays inside the maskable safe circle
//   splash/splash-WxH.png             iPhone/iPad launch screens, and their <link> tags in public/index.html
//   tools/icon/holy-bible-tile.png    the full-size cut-out
const fs = require('fs');
const path = require('path');
const png = require('./icon/png');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(__dirname, 'icon', 'holy-bible-source.png');
const OUT = path.join(ROOT, 'public', 'icons');

const src = png.decode(fs.readFileSync(SRC));
const { width: W, height: H, data: D } = src;
const lum = (x, y) => { const i = (y * W + x) * 4; return (D[i] + D[i + 1] + D[i + 2]) / 3; };
const T = 150; // halfway between the background (~248) and the tile's dark rim (~50)

// Sub-pixel distance from (x, y), stepping (dx, dy), to where the brightness drops through T.
function cross(x, y, dx, dy, max) {
  let prev = lum(x, y);
  for (let k = 1; k < max; k++) {
    const l = lum(x + dx * k, y + dy * k);
    if (l < T) return k - 1 + (prev - T) / (prev - l);
    prev = l;
  }
  return null;
}
const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length;

// 1. Rough box of the dark tile, then its four straight sides to a fraction of a pixel (pixel-centre coordinates).
let bx0 = W, bx1 = -1, by0 = H, by1 = -1;
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (lum(x, y) < T) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y); }
const span = (a, b) => { const r = []; for (let t = 0.35; t <= 0.65; t += 0.05) r.push(Math.round(a + (b - a) * t)); return r; };
const left = avg(span(by0, by1).map(y => bx0 - 10 + cross(bx0 - 10, y, 1, 0, 40)));
const right = avg(span(by0, by1).map(y => bx1 + 10 - cross(bx1 + 10, y, -1, 0, 40)));
const top = avg(span(bx0, bx1).map(x => by0 - 10 + cross(x, by0 - 10, 0, 1, 40)));
const bottom = avg(span(bx0, bx1).map(x => by1 + 10 - cross(x, by1 + 10, 0, -1, 40)));
const cx = (left + right) / 2, cy = (top + bottom) / 2, hw = (right - left) / 2, hh = (bottom - top) / 2;

// 2. Corner shape: the superellipse |a|^n + |b|^n = 1 of radius R that best fits the edge points of all four corners.
const pts = [];
for (const [ex, ey, sx, sy] of [[left, top, 1, 1], [right, top, -1, 1], [left, bottom, 1, -1], [right, bottom, -1, -1]]) {
  for (let v = 1; v < 160; v++) {
    const y = Math.round(ey + sy * v), x0 = Math.round(ex - sx * 6), c = cross(x0, y, sx, 0, 220);
    if (c != null) pts.push([(x0 + sx * c - ex) * sx, (y - ey) * sy]);
    const x = Math.round(ex + sx * v), y0 = Math.round(ey - sy * 6), d = cross(x, y0, 0, sy, 220);
    if (d != null) pts.push([(x - ex) * sx, (y0 + sy * d - ey) * sy]);
  }
}
const unit = (n, ca, sb) => 1 / Math.pow(Math.pow(ca, n) + Math.pow(sb, n), 1 / n); // superellipse radius at that angle
let fit = null;
for (let R = 40; R <= Math.min(hw, hh); R++) for (let n = 2; n <= 6.001; n += 0.05) {
  let e = 0, c = 0;
  for (const [u, v] of pts) {
    if (u >= R || v >= R) continue;
    const a = (R - u) / R, b = (R - v) / R, r = Math.hypot(a, b);
    e += ((r - unit(n, a / r, b / r)) * R) ** 2; c++;
  }
  if (c > pts.length / 4 && (!fit || e / c < fit.err)) fit = { R, n, err: e / c };
}
const { R, n: N } = fit;
console.log(`tile ${(right - left + 1).toFixed(1)}x${(bottom - top + 1).toFixed(1)} at ${left.toFixed(1)},${top.toFixed(1)}; corners R=${R} n=${N.toFixed(2)} (rms ${Math.sqrt(fit.err).toFixed(2)}px)`);

// Signed distance (pixels, positive inside) to the tile outline, and the unit direction pointing inwards.
function shape(x, y) {
  const ax = Math.abs(x - cx) - (hw - R), ay = Math.abs(y - cy) - (hh - R), sx = Math.sign(cx - x) || 1, sy = Math.sign(cy - y) || 1;
  if (ax > 0 && ay > 0) {
    const a = ax / R, b = ay / R, r = Math.hypot(a, b);
    return { d: (unit(N, a / r, b / r) - r) * R, nx: sx * a / r, ny: sy * b / r };
  }
  return ax > ay ? { d: R - ax, nx: sx, ny: 0 } : { d: R - ay, nx: 0, ny: sy };
}

// 3. Cut out: coverage from 4x4 samples (outline pulled in by half a pixel so no light edge survives); along the edge the
//    colour is taken from a little further in, so the partly covered pixels don't carry the white background with them.
const SHAVE = 0.5, CLEAN = 2.5;
const x0 = Math.floor(left) - 1, x1 = Math.ceil(right) + 1, y0 = Math.floor(top) - 1, y1 = Math.ceil(bottom) + 1;
const side = Math.max(x1 - x0, y1 - y0) + 1, ox = Math.floor((side - (x1 - x0 + 1)) / 2), oy = Math.floor((side - (y1 - y0 + 1)) / 2);
const tile = { width: side, height: side, data: Buffer.alloc(side * side * 4) };
const rim = [];
for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
  let cover = 0;
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (shape(x - 0.375 + i * 0.25, y - 0.375 + j * 0.25).d > SHAVE) cover++;
  if (!cover) continue;
  const s = shape(x, y);
  let sxp = x, syp = y;
  if (s.d < CLEAN) { sxp = Math.round(x + s.nx * (CLEAN - s.d)); syp = Math.round(y + s.ny * (CLEAN - s.d)); }
  const si = (syp * W + sxp) * 4, di = ((y - y0 + oy) * side + (x - x0 + ox)) * 4;
  D.copy(tile.data, di, si, si + 3);
  tile.data[di + 3] = Math.round(cover * 255 / 16);
  if (s.d > 4 && s.d < 9 && Math.abs(x - cx) > hw - R && Math.abs(y - cy) > hh - R) rim.push(si);
}
// The brown behind the opaque icons: the average colour just inside the tile's four corners.
const brown = [0, 1, 2].map(k => Math.round(avg(rim.map(i => D[i + k]))));
console.log(`background brown rgb(${brown.join(',')})`);

// 4. Resizing: separable Lanczos-3 on premultiplied colour.
const lanczos = (x) => x === 0 ? 1 : Math.abs(x) >= 3 ? 0 : 3 * Math.sin(Math.PI * x) * Math.sin(Math.PI * x / 3) / (Math.PI * Math.PI * x * x);
function resample1(f, w, h, nw, horizontal) {
  const len = horizontal ? w : h, other = horizontal ? h : w, scale = nw / len, k = Math.min(1, scale), sup = 3 / k;
  const out = new Float64Array((horizontal ? nw * h : w * nw) * 4);
  for (let o = 0; o < nw; o++) {
    const c = (o + 0.5) / scale - 0.5, ws = [];
    for (let j = Math.ceil(c - sup); j <= Math.floor(c + sup); j++) ws.push([Math.min(len - 1, Math.max(0, j)), lanczos((j - c) * k)]);
    const tot = ws.reduce((s, [, v]) => s + v, 0);
    for (let q = 0; q < other; q++) for (let ch = 0; ch < 4; ch++) {
      let acc = 0;
      for (const [j, v] of ws) acc += v * f[(horizontal ? q * w + j : j * w + q) * 4 + ch];
      out[(horizontal ? q * nw + o : o * w + q) * 4 + ch] = acc / tot;
    }
  }
  return out;
}
function resize(img, size) {
  const f = new Float64Array(img.width * img.height * 4);
  for (let i = 0; i < f.length; i += 4) { const a = img.data[i + 3] / 255; f[i] = img.data[i] * a; f[i + 1] = img.data[i + 1] * a; f[i + 2] = img.data[i + 2] * a; f[i + 3] = img.data[i + 3]; }
  const g = resample1(resample1(f, img.width, img.height, size, true), size, img.height, size, false);
  const data = Buffer.alloc(size * size * 4);
  for (let i = 0; i < g.length; i += 4) {
    const a = Math.min(255, Math.max(0, g[i + 3]));
    data[i + 3] = Math.round(a);
    for (let ch = 0; ch < 3; ch++) data[i + ch] = a ? Math.round(Math.min(255, Math.max(0, g[i + ch] * 255 / a))) : 0;
  }
  return { width: size, height: size, data };
}
// The picture (scaled to `inner`) centred on a w x h canvas of colour `bg`.
function onColour(w, h, inner, bg, pic = resize(tile, inner)) {
  const ox = Math.round((w - inner) / 2), oy = Math.round((h - inner) / 2), data = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) { data[i * 4] = bg[0]; data[i * 4 + 1] = bg[1]; data[i * 4 + 2] = bg[2]; data[i * 4 + 3] = 255; }
  for (let y = 0; y < inner; y++) for (let x = 0; x < inner; x++) {
    const s = (y * inner + x) * 4, d = ((y + oy) * w + x + ox) * 4, a = pic.data[s + 3] / 255;
    for (let ch = 0; ch < 3; ch++) data[d + ch] = Math.round(pic.data[s + ch] * a + bg[ch] * (1 - a));
  }
  return { width: w, height: h, data };
}
const onBrown = (size, inner) => onColour(size, size, inner, brown);

const write = (file, img) => { fs.writeFileSync(file, png.encode(img)); console.log(path.relative(ROOT, file), `${img.width}x${img.height}`, fs.statSync(file).size, 'bytes'); };
write(path.join(__dirname, 'icon', 'holy-bible-tile.png'), tile);
write(path.join(OUT, 'holy-bible-32.png'), resize(tile, 32));
write(path.join(OUT, 'holy-bible-192.png'), resize(tile, 192));
write(path.join(OUT, 'holy-bible-512.png'), resize(tile, 512));
write(path.join(OUT, 'holy-bible-180.png'), onBrown(180, 180));
write(path.join(OUT, 'holy-bible-maskable-512.png'), onBrown(512, Math.round(512 * 0.72)));

// 5. Launch screens for the home-screen app on iPhones and iPads (without them iOS opens it on a blank white screen):
//    the tile on the manifest's background colour, one picture per screen size, and their <link> tags in index.html.
//    [CSS width, CSS height, pixel ratio] in portrait; iPads also get landscape (an iPhone app stays in portrait).
const SCREENS = [
  [440, 956, 3], [402, 874, 3], [420, 912, 3], [430, 932, 3], [393, 852, 3], [428, 926, 3], [390, 844, 3], [375, 812, 3],
  [360, 780, 3], [414, 896, 3], [414, 896, 2], [414, 736, 3], [375, 667, 2], [320, 568, 2],
  [1032, 1376, 2], [1024, 1366, 2], [834, 1210, 2], [834, 1194, 2], [820, 1180, 2], [834, 1112, 2], [810, 1080, 2], [768, 1024, 2], [744, 1133, 2],
];
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'manifest.webmanifest'), 'utf8'));
const splashBg = manifest.background_color.match(/\w\w/g).map(h => parseInt(h, 16));
const SPLASH = path.join(OUT, 'splash');
fs.rmSync(SPLASH, { recursive: true, force: true }); fs.mkdirSync(SPLASH, { recursive: true });
const pics = {}, links = [];
for (const [cw, ch, dpr] of SCREENS) {
  for (const land of cw < 700 ? [false] : [false, true]) {
    const w = (land ? ch : cw) * dpr, h = (land ? cw : ch) * dpr, inner = Math.min(360, Math.round(Math.min(w, h) * 0.3)), name = `splash-${w}x${h}.png`;
    write(path.join(SPLASH, name), onColour(w, h, inner, splashBg, pics[inner] || (pics[inner] = resize(tile, inner))));
    links.push(`<link rel="apple-touch-startup-image" media="(device-width: ${cw}px) and (device-height: ${ch}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: ${land ? 'landscape' : 'portrait'})" href="icons/splash/${name}">`);
  }
}
const HTML = path.join(ROOT, 'public', 'index.html'), A0 = '<!-- launch screens (tools/make-icons.js) -->', A1 = '<!-- /launch screens -->';
const html = fs.readFileSync(HTML, 'utf8'), i0 = html.indexOf(A0), i1 = html.indexOf(A1);
if (i0 < 0 || i1 < i0) throw new Error(`index.html: no ${A0} ... ${A1} block`);
const eol = html.includes('\r\n') ? '\r\n' : '\n';
fs.writeFileSync(HTML, html.slice(0, i0 + A0.length) + eol + links.join(eol) + eol + html.slice(i1));
console.log(`index.html: ${links.length} launch screens`);
