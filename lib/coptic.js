// Coptic (Alexandrian) calendar: converting civil (Gregorian) dates to Coptic dates and back.
// The Coptic year has 12 months of 30 days and a 13th short month (the Nasie) of 5 days, 6 when (year % 4 === 3).
const EPOCH = 1825030; // Julian day number of 1 Tout, year 1 of the Martyrs (29 Aug 284, Julian)

const MONTHS = {
  ar: ['توت', 'بابة', 'هاتور', 'كيهك', 'طوبة', 'أمشير', 'برمهات', 'برمودة', 'بشنس', 'بؤونة', 'أبيب', 'مسرى', 'النسيء'],
  en: ['Tout', 'Babah', 'Hatour', 'Kiahk', 'Toubah', 'Amshir', 'Baramhat', 'Baramoudah', 'Bashans', 'Paonah', 'Abib', 'Mesra', 'Nasie'],
};

// Gregorian <-> Julian day number (integer, noon-based)
function gregToJdn(y, m, d) {
  const a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}
function jdnToGreg(j) {
  const a = j + 32044, b = Math.floor((4 * a + 3) / 146097), c = a - Math.floor(146097 * b / 4);
  const d = Math.floor((4 * c + 3) / 1461), e = c - Math.floor(1461 * d / 4), m = Math.floor((5 * e + 2) / 153);
  return { y: 100 * b + d - 4800 + Math.floor(m / 10), m: m + 3 - 12 * Math.floor(m / 10), d: e - Math.floor((153 * m + 2) / 5) + 1 };
}
const copticToJdn = (y, m, d) => EPOCH + 365 * (y - 1) + Math.floor(y / 4) + 30 * (m - 1) + d - 1;
function jdnToCoptic(j) {
  const y = Math.floor((4 * (j - EPOCH) + 1463) / 1461);
  const m = Math.floor((j - copticToJdn(y, 1, 1)) / 30) + 1;
  return { y, m, d: j - copticToJdn(y, m, 1) + 1 };
}

const pad = (n) => String(n).padStart(2, '0');
const iso = ({ y, m, d }) => `${y}-${pad(m)}-${pad(d)}`;
function parseIso(s) {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(s || ''));
  return m ? { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) } : null;
}
const toCoptic = (g) => jdnToCoptic(gregToJdn(g.y, g.m, g.d));
const fromCoptic = (c) => jdnToGreg(copticToJdn(c.y, c.m, c.d));
const addDays = (g, n) => jdnToGreg(gregToJdn(g.y, g.m, g.d) + n);
const weekday = (g) => (gregToJdn(g.y, g.m, g.d) + 1) % 7; // 0 = Sunday
const monthDays = (y, m) => (m < 13 ? 30 : (y % 4 === 3 ? 6 : 5));
const key = (c) => `${c.m}-${c.d}`; // a Coptic day of the year, e.g. "2-8" = 8 Babah

module.exports = { MONTHS, toCoptic, fromCoptic, addDays, weekday, monthDays, iso, parseIso, key, gregToJdn };
