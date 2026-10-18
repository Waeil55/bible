// Scripture reference detection in free text (Arabic and English), e.g. "تك 3: 15", "Genesis 3", "1 Cor 13".
const { books } = require('./bible');

const AR_ABBR = {
  Gen: ['تك', 'تكوين', 'التكوين'], Exod: ['خر', 'خروج', 'الخروج'], Lev: ['لا', 'لاويين', 'اللاويين'], Num: ['عد', 'عدد', 'العدد'],
  Deut: ['تث', 'تثنية', 'التثنية'], Josh: ['يش', 'يشوع'], Judg: ['قض', 'قضاة', 'القضاة'], Ruth: ['را', 'راعوث'],
  '1Sam': ['1صم', '1 صم', 'صموئيل الأول', 'صموئيل الاول'], '2Sam': ['2صم', '2 صم', 'صموئيل الثاني'],
  '1Kgs': ['1مل', '1 مل', 'الملوك الأول', 'الملوك الاول', 'ملوك الأول'], '2Kgs': ['2مل', '2 مل', 'الملوك الثاني', 'ملوك الثاني'],
  '1Chr': ['1أخ', '1 أخ', '1اخ', 'أخبار الأيام الأول', 'اخبار الايام الاول'], '2Chr': ['2أخ', '2 أخ', '2اخ', 'أخبار الأيام الثاني', 'اخبار الايام الثاني'],
  Ezra: ['عز', 'عزرا'], Neh: ['نح', 'نحميا'], Esth: ['أس', 'اس', 'أستير', 'استير'], Job: ['أي', 'اي', 'أيوب', 'ايوب'],
  Ps: ['مز', 'مزمور', 'مزامير', 'المزامير', 'المزمور'], Prov: ['أم', 'ام', 'أمثال', 'امثال', 'الأمثال', 'الامثال'],
  Eccl: ['جا', 'جامعة', 'الجامعة'], Song: ['نش', 'نشيد', 'نشيد الأنشاد', 'نشيد الانشاد'], Isa: ['إش', 'اش', 'إشعياء', 'اشعياء'],
  Jer: ['إر', 'ار', 'إرميا', 'ارميا'], Lam: ['مرا', 'مراثي', 'مراثي إرميا', 'مراثي ارميا'], Ezek: ['حز', 'حزقيال'], Dan: ['دا', 'دانيال'],
  Hos: ['هو', 'هوشع'], Joel: ['يؤ', 'يوئيل'], Amos: ['عا', 'عاموس'], Obad: ['عو', 'عوبديا'], Jonah: ['يون', 'يونان'], Mic: ['مي', 'ميخا'],
  Nah: ['نا', 'ناحوم'], Hab: ['حب', 'حبقوق'], Zeph: ['صف', 'صفنيا'], Hag: ['حج', 'حجي'], Zech: ['زك', 'زكريا'], Mal: ['ملا', 'ملاخي'],
  Matt: ['مت', 'متى', 'إنجيل متى', 'انجيل متى'], Mark: ['مر', 'مرقس', 'إنجيل مرقس'], Luke: ['لو', 'لوقا', 'إنجيل لوقا'], John: ['يو', 'يوحنا', 'إنجيل يوحنا'],
  Acts: ['أع', 'اع', 'أعمال', 'اعمال', 'أعمال الرسل', 'اعمال الرسل'], Rom: ['رو', 'رومية', 'روما'], '1Cor': ['1كو', '1 كو', 'كورنثوس الأولى', 'كورنثوس الاولى'],
  '2Cor': ['2كو', '2 كو', 'كورنثوس الثانية'], Gal: ['غل', 'غلاطية'], Eph: ['أف', 'اف', 'أفسس', 'افسس'], Phil: ['في', 'فيلبي'], Col: ['كو', 'كولوسي'],
  '1Thess': ['1تس', '1 تس', 'تسالونيكي الأولى', 'تسالونيكي الاولى'], '2Thess': ['2تس', '2 تس', 'تسالونيكي الثانية'],
  '1Tim': ['1تي', '1 تي', 'تيموثاوس الأولى', 'تيموثاوس الاولى'], '2Tim': ['2تي', '2 تي', 'تيموثاوس الثانية'], Titus: ['تي', 'تيطس'],
  Phlm: ['فل', 'فليمون'], Heb: ['عب', 'عبرانيين', 'العبرانيين'], Jas: ['يع', 'يعقوب'], '1Pet': ['1بط', '1 بط', 'بطرس الأولى', 'بطرس الاولى'],
  '2Pet': ['2بط', '2 بط', 'بطرس الثانية'], '1John': ['1يو', '1 يو', 'يوحنا الأولى', 'يوحنا الاولى'], '2John': ['2يو', '2 يو', 'يوحنا الثانية'],
  '3John': ['3يو', '3 يو', 'يوحنا الثالثة'], Jude: ['يه', 'يهوذا'], Rev: ['رؤ', 'رؤيا', 'الرؤيا', 'رؤيا يوحنا'],
  // deuterocanon
  Tob: ['طو', 'طوبيا', 'طوبيت'], Jdt: ['يهو', 'يهوديت'], Wis: ['حك', 'الحكمة', 'حكمة', 'حكمة سليمان'], Sir: ['سي', 'سيراخ', 'ابن سيراخ', 'يشوع بن سيراخ', 'بن سيراخ'],
  Bar: ['با', 'باروخ'], '1Macc': ['1مك', '1 مك', 'المكابيين الأول', 'المكابيين الاول', 'مكابيين الأول'], '2Macc': ['2مك', '2 مك', 'المكابيين الثاني', 'مكابيين الثاني'],
};
const EN_ABBR = {
  Gen: ['gen', 'genesis'], Exod: ['ex', 'exo', 'exod', 'exodus'], Lev: ['lev', 'leviticus'], Num: ['num', 'numbers'], Deut: ['deut', 'dt', 'deuteronomy'],
  Josh: ['josh', 'joshua'], Judg: ['judg', 'jdg', 'judges'], Ruth: ['ruth'], '1Sam': ['1 sam', '1sam', '1 samuel'], '2Sam': ['2 sam', '2sam', '2 samuel'],
  '1Kgs': ['1 kgs', '1kgs', '1 kings'], '2Kgs': ['2 kgs', '2kgs', '2 kings'], '1Chr': ['1 chr', '1chr', '1 chronicles'], '2Chr': ['2 chr', '2chr', '2 chronicles'],
  Ezra: ['ezra'], Neh: ['neh', 'nehemiah'], Esth: ['esth', 'esther'], Job: ['job'], Ps: ['ps', 'psa', 'psalm', 'psalms'], Prov: ['prov', 'pr', 'proverbs'],
  Eccl: ['eccl', 'ecc', 'ecclesiastes'], Song: ['song', 'song of songs', 'song of solomon', 'sos'], Isa: ['isa', 'isaiah'], Jer: ['jer', 'jeremiah'],
  Lam: ['lam', 'lamentations'], Ezek: ['ezek', 'eze', 'ezekiel'], Dan: ['dan', 'daniel'], Hos: ['hos', 'hosea'], Joel: ['joel'], Amos: ['amos'],
  Obad: ['obad', 'obadiah'], Jonah: ['jonah', 'jon'], Mic: ['mic', 'micah'], Nah: ['nah', 'nahum'], Hab: ['hab', 'habakkuk'], Zeph: ['zeph', 'zephaniah'],
  Hag: ['hag', 'haggai'], Zech: ['zech', 'zechariah'], Mal: ['mal', 'malachi'], Matt: ['matt', 'mt', 'matthew'], Mark: ['mark', 'mk'], Luke: ['luke', 'lk'],
  John: ['john', 'jn'], Acts: ['acts'], Rom: ['rom', 'romans'], '1Cor': ['1 cor', '1cor', '1 corinthians'], '2Cor': ['2 cor', '2cor', '2 corinthians'],
  Gal: ['gal', 'galatians'], Eph: ['eph', 'ephesians'], Phil: ['phil', 'php', 'philippians'], Col: ['col', 'colossians'],
  '1Thess': ['1 thess', '1thess', '1 thessalonians'], '2Thess': ['2 thess', '2thess', '2 thessalonians'], '1Tim': ['1 tim', '1tim', '1 timothy'],
  '2Tim': ['2 tim', '2tim', '2 timothy'], Titus: ['titus', 'tit'], Phlm: ['phlm', 'philemon'], Heb: ['heb', 'hebrews'], Jas: ['jas', 'james'],
  '1Pet': ['1 pet', '1pet', '1 peter'], '2Pet': ['2 pet', '2pet', '2 peter'], '1John': ['1 john', '1john', '1 jn'], '2John': ['2 john', '2john', '2 jn'],
  '3John': ['3 john', '3john', '3 jn'], Jude: ['jude'], Rev: ['rev', 'revelation', 'apocalypse'],
  // deuterocanon
  Tob: ['tob', 'tobit', 'tobias'], Jdt: ['jdt', 'judith'], Wis: ['wis', 'wisdom', 'wisdom of solomon'], Sir: ['sir', 'sirach', 'ecclesiasticus', 'ecclus'],
  Bar: ['bar', 'baruch'], '1Macc': ['1 macc', '1macc', '1 mac', '1 maccabees'], '2Macc': ['2 macc', '2macc', '2 mac', '2 maccabees'],
};

function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
// longest names first so "1 John" beats "John"
const patterns = [];
for (const b of books) {
  const names = [...(AR_ABBR[b.id] || []), ...(EN_ABBR[b.id] || [])].sort((a, c) => c.length - a.length);
  patterns.push({ id: b.id, re: new RegExp(`(?:^|[\\s(\\[،,;:])(${names.map(esc).join('|')})\\.?\\s*(\\d{1,3})(?:\\s*[:：]\\s*(\\d{1,3}))?`, 'giu') });
}

// Returns [{book, chapter, verse}] found in the text, de-duplicated.
function findRefs(text) {
  const out = []; const seen = new Set();
  for (const p of patterns) {
    for (const m of text.matchAll(p.re)) {
      const chapter = Number(m[2]);
      const b = books.find(x => x.id === p.id);
      if (!b || chapter < 1 || chapter > b.chapters) continue;
      const key = `${p.id}:${chapter}`;
      if (seen.has(key)) continue; seen.add(key);
      out.push({ book: p.id, chapter, verse: m[3] ? Number(m[3]) : null });
    }
  }
  return out;
}

module.exports = { findRefs, AR_ABBR, EN_ABBR };
