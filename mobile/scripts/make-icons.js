// Makes the phone app's icons from the website's "HOLY BIBLE" tile (tools/icon/holy-bible-tile.png, made by
// tools/make-icons.js), with the same dependency-free PNG reader/writer. Run: node scripts/make-icons.js
//   assets/images/icon.png                     1024, the tile on brown (iOS icons cannot be transparent)
//   assets/images/android-icon-foreground.png  1024, the tile at 62% on transparency (adaptive icon safe zone)
//   assets/images/android-icon-background.png  1024, brown
//   assets/images/android-icon-monochrome.png  1024, the tile's shape in white (Android 13 themed icons)
//   assets/images/splash-icon.png              1024, the tile on transparency
//   assets/images/favicon.png                  48
//   assets/images/logo.png                     256, the tile on transparency (share card, profile)
// The tile is 439 px, so the 1024 px pictures are enlarged; a larger artwork can replace it later.
const fs = require('fs');
const path = require('path');
const png = require('../../tools/icon/png');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'assets', 'images');
const tile = png.decode(fs.readFileSync(path.join(__dirname, '..', '..', 'tools', 'icon', 'holy-bible-tile.png')));
const BROWN = [0x2b, 0x1d, 0x0e];

// bilinear resample with premultiplied alpha (no dark fringes at the transparent edge)
function resize(img, size) {
  const out = Buffer.alloc(size * size * 4);
  const sx = img.width / size, sy = img.height / size;
  const px = (x, y) => { const i = (Math.min(img.height - 1, Math.max(0, y)) * img.width + Math.min(img.width - 1, Math.max(0, x))) * 4; return img.data.subarray(i, i + 4); };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // area-average when shrinking, bilinear when enlarging
      const fx = (x + 0.5) * sx - 0.5, fy = (y + 0.5) * sy - 0.5;
      const reach = Math.max(1, Math.ceil(Math.max(sx, sy)));
      let r = 0, g = 0, b = 0, a = 0, wsum = 0;
      for (let j = Math.floor(fy) - reach + 1; j <= Math.floor(fy) + reach; j++) {
        for (let i = Math.floor(fx) - reach + 1; i <= Math.floor(fx) + reach; i++) {
          const w = Math.max(0, 1 - Math.abs(i - fx) / Math.max(1, sx)) * Math.max(0, 1 - Math.abs(j - fy) / Math.max(1, sy));
          if (!w) continue;
          const p = px(i, j); const al = p[3] / 255;
          r += p[0] * al * w; g += p[1] * al * w; b += p[2] * al * w; a += al * w; wsum += w;
        }
      }
      const o = (y * size + x) * 4;
      const A = wsum ? a / wsum : 0;
      out[o] = A ? Math.round(r / a) : 0; out[o + 1] = A ? Math.round(g / a) : 0; out[o + 2] = A ? Math.round(b / a) : 0; out[o + 3] = Math.round(A * 255);
    }
  }
  return { width: size, height: size, data: out };
}

function canvas(size, rgb, alpha = 255) {
  const data = Buffer.alloc(size * size * 4);
  for (let i = 0; i < size * size; i++) { data[i * 4] = rgb[0]; data[i * 4 + 1] = rgb[1]; data[i * 4 + 2] = rgb[2]; data[i * 4 + 3] = alpha; }
  return { width: size, height: size, data };
}

function place(base, pic, mono = false) {
  const off = Math.round((base.width - pic.width) / 2);
  for (let y = 0; y < pic.height; y++) for (let x = 0; x < pic.width; x++) {
    const s = (y * pic.width + x) * 4, d = ((y + off) * base.width + (x + off)) * 4;
    // monochrome (themed icon): only the tile's bright parts (book, cross, halo, title) become the white shape
    const lum = (pic.data[s] + pic.data[s + 1] + pic.data[s + 2]) / 3;
    const a = (pic.data[s + 3] / 255) * (mono ? Math.min(1, Math.max(0, (lum - 120) / 90)) : 1);
    for (let k = 0; k < 3; k++) base.data[d + k] = Math.round((mono ? 255 : pic.data[s + k]) * a + base.data[d + k] * (1 - a) * (base.data[d + 3] / 255));
    base.data[d + 3] = Math.round(255 * (a + (base.data[d + 3] / 255) * (1 - a)));
  }
  return base;
}

const write = (name, img) => { const f = path.join(OUT, name); fs.writeFileSync(f, png.encode(img)); console.log(name, `${img.width}x${img.height}`, fs.statSync(f).size, 'bytes'); };

write('icon.png', place(canvas(1024, BROWN), resize(tile, 1024)));
write('android-icon-foreground.png', place(canvas(1024, [0, 0, 0], 0), resize(tile, Math.round(1024 * 0.62))));
write('android-icon-background.png', canvas(1024, BROWN));
write('android-icon-monochrome.png', place(canvas(1024, [0, 0, 0], 0), resize(tile, Math.round(1024 * 0.62)), true));
write('splash-icon.png', place(canvas(1024, [0, 0, 0], 0), resize(tile, 1024)));
write('favicon.png', resize(tile, 48));
write('logo.png', resize(tile, 256));
