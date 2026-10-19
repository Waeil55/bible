// Generates data/books.json : canonical 66 books + the 7 deuterocanonical books of the Coptic canon,
// with Arabic/English names and st-takla commentary paths (null when a pastor has no commentary).
const fs = require('fs');
const path = require('path');
const OT = 'Holy-Bible-Tafsir-01-Old-Testament';
const NT = 'Holy-Bible-Tafsir-02-New-Testament';
// [id, en, ar, malatyDir, malatyPrefix, (fekryDir, fekryPrefix when different)]
const ot = [
 ['Gen','Genesis','التكوين','01-Sefr-El-Takween','Tafseer-Sefr-El-Takwin'],
 ['Exod','Exodus','الخروج','02-Sefr-El-Khoroug','Tafseer-Sefr-El-Khroug'],
 ['Lev','Leviticus','اللاويين','03-Sefr-El-Lawyeen','Tafseer-Sefr-El-Lawieen'],
 ['Num','Numbers','العدد','04-Sefr-El-Adad','Tafseer-Sefr-El-3adad'],
 ['Deut','Deuteronomy','التثنية','05-Sefr-El-Tathneya','Tafseer-Sefr-El-Tathnia'],
 ['Josh','Joshua','يشوع','06-Sefr-Yashoue','Tafseer-Sefr-Yashou3'],
 ['Judg','Judges','القضاة','07-Sefr-El-Kodah','Tafseer-Sefr-El-Kodah'],
 ['Ruth','Ruth','راعوث','08-Sefr-Raouth','Tafseer-Sefr-Ra3outh'],
 ['1Sam','1 Samuel','صموئيل الأول','09-Sefr-Samoil-El-Awal','Tafseer-Sefr-Samuel-El-Awal'],
 ['2Sam','2 Samuel','صموئيل الثاني','10-Sefr-Samoel-El-Thany','Tafseer-Sefr-Samo2il-El-Thani'],
 ['1Kgs','1 Kings','الملوك الأول','11-Sefr-Molook-El-Awal','Tafseer-Sefr-Moluk-El-2awal'],
 ['2Kgs','2 Kings','الملوك الثاني','12-Sefr-Molouk-El-Thani','Tafseer-Sefr-Molouk-El-Thany'],
 ['1Chr','1 Chronicles','أخبار الأيام الأول','13-Sefr-Akhbar-El-Ayam-El-Awal','Tafseer-Sefr-Akhbar-El-Ayam-El-Awal'],
 ['2Chr','2 Chronicles','أخبار الأيام الثاني','14-Sefr-Akhbaar-Al-Aiam-El-Thane','Tafseer-Sefr-A5bar-AlAyam-Al-Thany'],
 ['Ezra','Ezra','عزرا','15-Sefr-Ezra','Tafseer-Sefr-Ezra'],
 ['Neh','Nehemiah','نحميا','16-Sefr-Nahamia','Tafseer-Sefr-Nehemiah'],
 ['Esth','Esther','أستير','19-Sefr-Astir','Tafseer-Sefr-Esteer'],
 ['Job','Job','أيوب','20-Sefr-Ayoub','Tafseer-Sefr-Ayoob'],
 ['Ps','Psalms','المزامير','21-Sefr-El-Mazameer','Tafseer-Sefr-El-Mazamir'],
 ['Prov','Proverbs','الأمثال','22-Sefr-El-Amthal','Tafseer-Sefr-El-Amthal'],
 ['Eccl','Ecclesiastes','الجامعة','23-Sefr-El-Gamaa','Tafseer-Sefr-El-Gam3a'],
 ['Song','Song of Songs','نشيد الأنشاد','24-Seft-Nashid-El-Anshad','Tafseer-Sefr-Nasheed-El-Anasheed'],
 ['Isa','Isaiah','إشعياء','27-Sefr-Asheia','Tafseer-Sefr-Ash3eia2'],
 ['Jer','Jeremiah','إرميا','28-Sefr-Armia','Tafseer-Sefr-Armya'],
 ['Lam','Lamentations','مراثي إرميا','29-Sefr-Marathy-Ermia','Tafseer-Sefr-Marathi-Jermia'],
 ['Ezek','Ezekiel','حزقيال','31-Sefr-Hazkyal','Tafseer-Sefr-Hazkial'],
 ['Dan','Daniel','دانيال','32-Sefr-Danial','Tafseer-Sefr-Daniel'],
 ['Hos','Hosea','هوشع','33-Sefr-Hoshae','Tafseer-Sefr-Hosha3'],
 ['Joel','Joel','يوئيل','34-Sefr-Youil','Tafseer-Sefr-Yo2il'],
 ['Amos','Amos','عاموس','35-Sefr-Amos','Tafseer-Sefr-3amoos'],
 ['Obad','Obadiah','عوبديا','36-Sefr-Obedia','Tafseer-Sefr-Obedya'],
 ['Jonah','Jonah','يونان','37-Sefr-Younan','Tafseer-Sefr-Yonan'],
 ['Mic','Micah','ميخا','38-Sefr-Mikha','Tafseer-Sefr-Mikha'],
 ['Nah','Nahum','ناحوم','39-Sefr-Nahoum','Tafseer-Sefr-Nahoom'],
 ['Hab','Habakkuk','حبقوق','40-Sefr-Habkouk','Tafseer-Sefr-Habakouk'],
 ['Zeph','Zephaniah','صفنيا','41-Sefr-Safania','Tafseer-Sefr-Safanya'],
 ['Hag','Haggai','حجي','42-Sefr-Hegy','Tafseer-Sefr-Heggi'],
 ['Zech','Zechariah','زكريا','43-Sefr-Zakarya','Tafseer-Sefr-Zakaria'],
 ['Mal','Malachi','ملاخي','44-Sefr-Malakhi','Tafseer-Sefr-Malakhy'],
];
const nt = [
 ['Matt','Matthew','متى','01-Engeel-Matta','Tafseer-Engil-Mata'],
 ['Mark','Mark','مرقس','02-Engil-Morkos','Tafseer-Engeel-Markos'],
 ['Luke','Luke','لوقا','03-Enjil-Loka','Tafseer-Angil-Luca'],
 ['John','John','يوحنا','04-Enjeel-Youhanna','Tafseer-Engeel-Yohanna'],
 ['Acts','Acts','أعمال الرسل','05-Sefr-A3mal-El-Rosol','Tafseer-Sefr-Aamal-Al-Rosul'],
 ['Rom','Romans','رومية','06-Resalet-Romya','Tafseer-Resalat-Romia'],
 ['1Cor','1 Corinthians','كورنثوس الأولى','07-Resalet-Coronthos-1','Tafseer-Resalat-Koronthos-1'],
 ['2Cor','2 Corinthians','كورنثوس الثانية','08-Resalet-Corenthis-2','Tafseer-Resalat-Koronthians-2'],
 ['Gal','Galatians','غلاطية','09-Resalet-Ghalatya','Tafseer-Resalat-Ghalatia'],
 ['Eph','Ephesians','أفسس','10-Resalet-Afasos','Tafseer-Resalat-Afacoc'],
 ['Phil','Philippians','فيلبي','11-Resalet-Filebby','Tafseer-Resalat-Fileppy'],
 ['Col','Colossians','كولوسي','12-Resalet-Kolosy','Tafseer-Resalat-Colosy'],
 ['1Thess','1 Thessalonians','تسالونيكي الأولى','13-Resalet-Tasaloniky-1','Tafseer-Resalat-Tasaloneeky-1'],
 ['2Thess','2 Thessalonians','تسالونيكي الثانية','14-Resalet-Tasaloneeky-2','Tafseer-Resalat-Tasaloneekie-2'],
 ['1Tim','1 Timothy','تيموثاوس الأولى','15-Resalet-Timothawos-1','Tafseer-Resalat-Timothawes-1'],
 ['2Tim','2 Timothy','تيموثاوس الثانية','16-Resalet-Temothawos-2','Tafseer-Resalat-Temothawes-2'],
 ['Titus','Titus','تيطس','17-Resalet-Titas','Tafseer-Resalat-Titus'],
 ['Phlm','Philemon','فليمون','18-Resalet-Felimoun','Tafseer-Resalat-Felimoon'],
 ['Heb','Hebrews','العبرانيين','19-Resalet-3ebranieen','Tafseer-Resalat-Al-Ebranyeen'],
 ['Jas','James','يعقوب','20-Resalet-Ya3koub','Tafseer-Resalat-Yaakoub'],
 ['1Pet','1 Peter','بطرس الأولى','21-Resalet-Botros-1','Tafseer-Resalat-Potros-1'],
 ['2Pet','2 Peter','بطرس الثانية','22-Resalet-Botrous-2','Tafseer-Resalat-Potrous-2'],
 ['1John','1 John','يوحنا الأولى','23-Resalat-Youhanna-Al-Oula','Tafsir-Resalat-Youhana-I','23-Resalet-Youhanna-1','Tafseer-Resalat-You7anna-1'],
 ['2John','2 John','يوحنا الثانية','24-Risalat-Yohana-Al-Thania','Tafseer-John-II','24-Resalet-Youhana-2','Tafseer-Resalat-Yo7ana-2'],
 ['3John','3 John','يوحنا الثالثة','25-Risalat-Uohana-El-Thaletha','Tafseer-John-III','25-Resalet-Yohanna-3','Tafseer-Resalat-Yo7ana-3'],
 ['Jude','Jude','يهوذا','26-Resalet-Yahooza','Tafseer-Resalat-Yahoza'],
 ['Rev','Revelation','رؤيا يوحنا','27-Sefr-El-Ro2ya','Tafseer-Sefr-Roia-Youhanna-El-Lahouty'],
];
// Deuterocanonical books (testament "DC"). Fr. Malaty has no commentary on Baruch and Maccabees: null.
// [id, en, ar, malatyDir, malatyPrefix, fekryDir, fekryPrefix]
const dc = [
 ['Tob','Tobit','طوبيا','17-Sefr-Tobit','Tafseer-Sefr-Tobia','17-Sefr-Tobit','Tafseer-Sefr-Tobia'],
 ['Jdt','Judith','يهوديت','18-Sefr-Yahodet','Tafseer-Sefr-Yahodit','18-Sefr-Yahodet','Tafseer-Sefr-Yahodit'],
 ['Wis','Wisdom of Solomon','الحكمة','25-Sefr-El-Hekma','Tafseer-Sefr-El-Hekmet-Solaiman','25-Sefr-El-Hekma','Tafseer-Sefr-El-Hekmet-Solaiman'],
 ['Sir','Sirach (Ecclesiasticus)','يشوع بن سيراخ','26-Sefr-Yashoue-Ebn-Sirakh','Tafseer-Sefr-Yasho3-Ibn-Sira5','26-Sefr-Yashoue-Ebn-Sirakh','Tafseer-Sefr-Yasho3-Ibn-Sira5'],
 ['Bar','Baruch','باروخ',null,null,'30-Sefr-Baroukh','Tafseer-Sefr-Barookh'],
 ['1Macc','1 Maccabees','المكابيين الأول',null,null,'45-Sefr-Makabyeen-El-Awal','Tafseer-Sefr-El-Makabyein-El-Awal'],
 ['2Macc','2 Maccabees','المكابيين الثاني',null,null,'46-Sefr-Makabieen-El-Thany','Tafseer-Sefr-El-Makabiein-El-Thani'],
];
const base = 'https://st-takla.org/pub_Bible-Interpretations/';
// Church Encyclopedia (St. Mark Church, Heliopolis): /bible/commentary/ar/<ot|nt>/church-encyclopedia/<slug>/
// It has no volumes (yet) on Isaiah, Daniel, the minor prophets and Maccabees.
const ENC = {
  Gen: 'genesis', Exod: 'exodus', Lev: 'leviticus', Num: 'numbers', Deut: 'deuteronomy', Josh: 'joshua', Judg: 'judges', Ruth: 'ruth',
  '1Sam': 'samuel1', '2Sam': 'samuel2', '1Kgs': 'kings1', '2Kgs': 'kings2', '1Chr': 'chronicles1', '2Chr': 'chronicles2', Ezra: 'ezra',
  Neh: 'nehemiah', Esth: 'esther', Job: 'job', Ps: 'psalms', Prov: 'proverbs', Eccl: 'ecclesiastes', Song: 'songs', Jer: 'jeremiah',
  Lam: 'lamentations', Ezek: 'ezekiel', Tob: 'tobit', Jdt: 'judith', Wis: 'wisdom', Sir: 'sirach', Bar: 'baruch',
  Matt: 'matthew', Mark: 'mark', Luke: 'luke', John: 'john', Acts: 'acts', Rom: 'romans', '1Cor': 'corinthians1', '2Cor': 'corinthians2',
  Gal: 'galatians', Eph: 'ephesians', Phil: 'philippians', Col: 'colossians', '1Thess': 'thessalonians1', '2Thess': 'thessalonians2',
  '1Tim': 'timothy1', '2Tim': 'timothy2', Titus: 'titus', Phlm: 'philemon', Heb: 'hebrews', Jas: 'james', '1Pet': 'peter1', '2Pet': 'peter2',
  '1John': 'john1', '2John': 'john2', '3John': 'john3', Jude: 'jude', Rev: 'apocalypse',
};
// H.G. Bishop Makarios and Fr. Yoannes Anba Bola explain some deuterocanonical books (same page layout as the two pastors).
const MAKARIOS = { Tob: '17-Sefr-Tobit/Tafseer-Sefr-Tobia', Jdt: '18-Sefr-Yahodet/Tafseer-Sefr-Yahodit', '1Macc': '45-Sefr-Makabyeen-El-Awal/Tafseer-Sefr-El-Makabyein-El-Awal', '2Macc': '46-Sefr-Makabieen-El-Thany/Tafseer-Sefr-El-Makabiein-El-Thani' };
const YOANNES = { Tob: '17-Sefr-Tobit/Tafseer-Sefr-Tobia', Bar: '30-Sefr-Baroukh/Tafseer-Sefr-Barookh' };
// Fr. Dawood Lamey and Fr. Youhanna Fayez Zakhary (Church Encyclopedia layout: /bible/commentary/ar/nt/<pastor>/<book>/chapter-NN.html).
const LAMEY = { Acts: 'acts-of-the-apostles', Jas: 'james' };
const FAYEZ = { Jas: 'james', '1Pet': 'peter1', Jude: 'jude', Phlm: 'philemon' };
const NT_SITE = 'https://st-takla.org/bible/commentary/ar/nt/';
const read = f => JSON.parse(fs.readFileSync(path.join(__dirname, '../data/bible', f), 'utf8').replace(/^\uFEFF/, ''));
// Index-aligned: books 0-65 come from ar_svd.json, the deuterocanon follows at 66+ (see lib/bible.js).
const ar = [...read('ar_svd.json'), ...read('ar_deutero.json')];
const books = [];
let i = 0;
for (const [testament, list, seg] of [['OT', ot, OT], ['NT', nt, NT], ['DC', dc, OT]]) {
  for (const b of list) {
    const [id, en, arName, dir, prefix, fDir, fPrefix] = b;
    books.push({
      id, en, ar: arName, testament, index: i,
      chapters: ar[i].chapters.length,
      sources: {
        malaty: dir ? `${base}${seg}/Father-Tadros-Yacoub-Malaty/${dir}/${prefix}` : null,
        fekry: (fDir || dir) ? `${base}${seg}/Father-Antonious-Fekry/${fDir || dir}/${fPrefix || prefix}` : null,
        encyclopedia: ENC[id] ? `https://st-takla.org/bible/commentary/ar/${testament === 'NT' ? 'nt' : 'ot'}/church-encyclopedia/${ENC[id]}/` : null,
        makarios: MAKARIOS[id] ? `${base}${OT}/H-G-Bishop-Makarious/${MAKARIOS[id]}` : null,
        yoannes: YOANNES[id] ? `${base}${OT}/Father-Youannes-St-Paul/${YOANNES[id]}` : null,
        lamey: LAMEY[id] ? `${NT_SITE}fr-dawood-lamey/${LAMEY[id]}/` : null,
        fayez: FAYEZ[id] ? `${NT_SITE}fr-youhanna-fayez/${FAYEZ[id]}/` : null,
      },
    });
    i++;
  }
}
fs.writeFileSync(path.join(__dirname, '../data/books.json'), JSON.stringify(books, null, 1));
console.log('wrote', books.length, 'books');
