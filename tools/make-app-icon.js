// The phone app's icons without the dark rim and rounded corners that were drawn into the picture: iOS and Android
// round an icon themselves, so drawn corners showed as black corners around the rounded icon.
//   mobile/assets/images/icon.png                    the tile, enlarged a little so its rim and frame line fall outside
//                                                    the square, and its four corners filled with the brown just
//                                                    inside them: brown to every edge, the book and the words whole
//   mobile/assets/images/android-icon-background.png a brown like the tile's, without the book (Android lays its own
//                                                    foreground, android-icon-foreground.png, over it)
// From tools/icon/app-icon-rounded.png (the icon as first drawn, 1024 x 1024). Run: node tools/make-app-icon.js
'use strict';
const fs = require('fs');
const path = require('path');
const png = require('./icon/png');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(__dirname, 'icon', 'app-icon-rounded.png');
const IMG = path.join(ROOT, 'mobile', 'assets', 'images');

const src = png.decode(fs.readFileSync(SRC));
const { width: W, height: H, data: D } = src;
if (W !== 1024 || H !== 1024) throw new Error('expected a 1024 x 1024 icon');

// Measured on the drawing: the dark corners end about 8 px in, the light frame line runs about 20 px in, the brown
// starts about 30 px in, and the inside's corners curve with a radius of about 196 px.
const CROP = 34; // what is cut off each side (the rim and the frame line), the rest enlarged to the full square
const INSET = 31;
const RADIUS = 196;
const scale = W / (W - 2 * CROP);

/** The drawing's colour at (x, y), between its pixels. */
function sample(x, y, c) {
  x = Math.min(W - 1, Math.max(0, x)); y = Math.min(H - 1, Math.max(0, y));
  const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(W - 1, x0 + 1), y1 = Math.min(H - 1, y0 + 1);
  const fx = x - x0, fy = y - y0;
  const v = (xx, yy) => D[(yy * W + xx) * 4 + c];
  return (v(x0, y0) * (1 - fx) + v(x1, y0) * fx) * (1 - fy) + (v(x0, y1) * (1 - fx) + v(x1, y1) * fx) * fy;
}

const out = Buffer.alloc(W * H * 4);
const lo = INSET + RADIUS, hi = W - 1 - INSET - RADIUS; // the centres of the inside's corner curves
for (let Y = 0; Y < H; Y++) {
  for (let X = 0; X < W; X++) {
    let x = CROP + (X + 0.5) / scale - 0.5;
    let y = CROP + (Y + 0.5) / scale - 0.5;
    // in a corner, beyond the inside's curve (the rim, the frame line, the dark corner): the brown just inside the
    // curve, along the line from the curve's centre
    if ((x < lo || x > hi) && (y < lo || y > hi)) {
      const cx = x < lo ? lo : hi, cy = y < lo ? lo : hi;
      const d = Math.hypot(x - cx, y - cy);
      if (d > RADIUS - 6) {
        const k = (RADIUS - 14) / d;
        x = cx + (x - cx) * k;
        y = cy + (y - cy) * k;
      }
    }
    const i = (Y * W + X) * 4;
    for (let c = 0; c < 3; c++) out[i + c] = Math.round(sample(x, y, c));
    out[i + 3] = 255;
  }
}
fs.writeFileSync(path.join(IMG, 'icon.png'), png.encode({ width: W, height: H, data: out }));

// Android's background layer: the tile's brown, lighter at the top and darker below, with no book
const bg = Buffer.alloc(W * H * 4);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const t = y / (H - 1);
    const r = Math.hypot(x - W / 2, y - H * 0.42) / (W * 0.75);
    const shade = 1 - 0.28 * Math.min(1, r);
    const i = (y * W + x) * 4;
    bg[i] = Math.round((118 - 40 * t) * shade);
    bg[i + 1] = Math.round((62 - 24 * t) * shade);
    bg[i + 2] = Math.round((30 - 12 * t) * shade);
    bg[i + 3] = 255;
  }
}
fs.writeFileSync(path.join(IMG, 'android-icon-background.png'), png.encode({ width: W, height: H, data: bg }));
console.log('wrote icon.png and android-icon-background.png');
