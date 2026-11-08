// Colour arithmetic for the themes and the reader's own colours: reading a colour, how bright it is, the contrast of two
// colours (as WCAG counts it), mixing, and finding an accent or a fill that stays readable on any page colour.
export type RGB = [number, number, number];

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const RGBA = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i;

/** A colour as the app writes it: #rgb, #rrggbb, rgb(…) or rgba(…). */
export function parseColor(s: string): { rgb: RGB; a: number } | null {
  const v = (s || '').trim();
  if (HEX.test(v)) {
    let h = v.slice(1);
    if (h.length === 3) h = h.split('').map((x) => x + x).join('');
    const n = parseInt(h, 16);
    return { rgb: [n >> 16, (n >> 8) & 255, n & 255], a: 1 };
  }
  const m = RGBA.exec(v);
  if (!m) return null;
  const rgb = [m[1], m[2], m[3]].map((x) => Math.max(0, Math.min(255, Math.round(Number(x))))) as RGB;
  return { rgb, a: m[4] == null ? 1 : Math.max(0, Math.min(1, Number(m[4]))) };
}

/** A colour the reader can type or pick: #rgb or #rrggbb. */
export const isHex = (s: string) => HEX.test((s || '').trim());

/** #rrggbb, or '' when it is no colour. */
export function normalHex(s: string): string {
  const c = isHex(s) ? parseColor(s) : null;
  return c ? toHex(c.rgb) : '';
}

export const toHex = (rgb: RGB) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

const rgbOf = (s: string): RGB => parseColor(s)?.rgb ?? [0, 0, 0];

/** Relative luminance (0 black … 1 white). A translucent colour counts as opaque. */
export function luminance(s: string): number {
  const [r, g, b] = rgbOf(s).map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The contrast of two opaque colours, 1 … 21. 4.5 is enough for reading, 3 for large text and marks. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Between a (t = 0) and b (t = 1). */
export function mix(a: string, b: string, t: number): string {
  const x = rgbOf(a);
  const y = rgbOf(b);
  return toHex([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * t) as RGB);
}

/** A translucent colour laid on an opaque one: what the eye sees. */
export function over(fg: string, bg: string): string {
  const f = parseColor(fg);
  if (!f) return bg;
  return mix(bg, toHex(f.rgb), f.a);
}

export const rgba = (s: string, a: number) => {
  const [r, g, b] = rgbOf(s);
  return `rgba(${r}, ${g}, ${b}, ${Math.round(a * 1000) / 1000})`;
};

/** A page colour on which light text reads better than dark. */
export const isDark = (bg: string) => contrast(bg, '#ffffff') > contrast(bg, '#000000');

/**
 * `fg`, or the nearest colour to it that reaches `min` contrast on `bg`: moved step by step towards black on a light
 * page and towards white on a dark one, so it keeps as much of its hue as it can. (Every page colour reaches 4.5 with
 * black or white, so this always ends readable.) `also`: colours it has to read on as well (cards on the page).
 */
export function ensureContrast(fg: string, bg: string, min = 4.5, also: string[] = []): string {
  const solid = toHex(rgbOf(over(fg, bg)));
  const reads = (c: string) => [bg, ...also].every((b) => contrast(c, b) >= min);
  if (reads(solid)) return solid;
  const target = isDark(bg) ? '#ffffff' : '#000000';
  for (let t = 0.05; t < 1; t += 0.05) {
    const c = mix(solid, target, t);
    if (reads(c)) return c;
  }
  return target;
}

/**
 * A translucent fill of `colour` behind text (a highlight, the word being read): as strong as `prefer` when the text
 * still reads on it at `min`, else lighter until it does (never below `floor`, which every page passes at 4.5 when its
 * text did: the fill is then almost the page itself).
 */
export function fillFor(bg: string, text: string, colour: string, prefer: number, min = 4.5, floor = 0.1): string {
  // on a page where the text only just reads, a light fill under light text cannot: the colour is then deepened (or,
  // under dark text, paled) until it can, so a highlight stays a highlight of its colour
  const away = isDark(text) ? '#ffffff' : '#000000';
  for (const k of [0, 0.35, 0.6, 0.8]) {
    const tone = k ? mix(colour, away, k) : colour;
    for (let a = prefer; a > floor; a -= 0.03) {
      const f = rgba(tone, a);
      if (contrast(text, over(f, bg)) >= min) return f;
    }
  }
  return rgba(colour, floor);
}

/** A colour from hue (0–360), saturation and lightness (0–1): for the colour picker. */
export function hsl(h: number, s: number, l: number): string {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return toHex([f(0) * 255, f(8) * 255, f(4) * 255]);
}
