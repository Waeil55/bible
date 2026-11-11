// The Coptic language as the Church uses it, as one Library book in Arabic and in English:
//   1. the alphabet: each letter, its name and how it is read in church today
//   2. the responses of the services: the Coptic words, how to read them in Arabic letters, and what they mean
//   3. short prayers: the sign of the cross, the Trisagion, the Lord's Prayer
// The Coptic texts are the Church's own ancient liturgy and Scripture (no copyright). The readings in Arabic letters and
// the explanations are written for this app. It writes data/library/{ar,en}/coptic-language/ and adds a "Coptic
// language" heading to each language's Library catalog; run it again after tools/fetch-library.js or
// tools/fetch-free-library.js, which rewrite the catalogs.
//   node tools/build-coptic-book.js
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const ID = 'coptic-language';
const CAT = 'coptic-language';

// [capital, small, name in Arabic, name in English, sound in Arabic letters, sound in English]
const LETTERS = [
  ['Ⲁ', 'ⲁ', 'ألفا', 'Alpha', 'ا (آ)', 'a, as in "father"'],
  ['Ⲃ', 'ⲃ', 'فيتا', 'Vita', 'ڤ، وأحيانًا ب', 'v; b in some words'],
  ['Ⲅ', 'ⲅ', 'غمّا', 'Gamma', 'غ، وج قبل إ وي', 'gh; g before e and i'],
  ['Ⲇ', 'ⲇ', 'دلتا', 'Delta', 'ذ، ود في الأسماء', 'th as in "this"; d in names'],
  ['Ⲉ', 'ⲉ', 'إي', 'Ei', 'إ (كسرة)', 'e, as in "bed"'],
  ['Ⲋ', 'ⲋ', 'سو', 'Sou', 'للعدد 6 فقط', 'only the number 6'],
  ['Ⲍ', 'ⲍ', 'زيتا', 'Zita', 'ز', 'z'],
  ['Ⲏ', 'ⲏ', 'إيتا', 'Ita', 'ي (إي)', 'ee, as in "see"'],
  ['Ⲑ', 'ⲑ', 'ثيتا', 'Thita', 'ث', 'th, as in "thin"'],
  ['Ⲓ', 'ⲓ', 'يوطا', 'Yota', 'ي', 'i or y'],
  ['Ⲕ', 'ⲕ', 'كابا', 'Kappa', 'ك', 'k'],
  ['Ⲗ', 'ⲗ', 'لولا', 'Laula', 'ل', 'l'],
  ['Ⲙ', 'ⲙ', 'مي', 'Mi', 'م', 'm'],
  ['Ⲛ', 'ⲛ', 'ني', 'Ni', 'ن', 'n'],
  ['Ⲝ', 'ⲝ', 'إكسي', 'Exi', 'كس', 'x (ks)'],
  ['Ⲟ', 'ⲟ', 'أو', 'O', 'و (أو قصيرة)', 'o, short'],
  ['Ⲡ', 'ⲡ', 'بي', 'Pi', 'ب', 'p'],
  ['Ⲣ', 'ⲣ', 'رو', 'Ro', 'ر', 'r'],
  ['Ⲥ', 'ⲥ', 'سيما', 'Sima', 'س', 's'],
  ['Ⲧ', 'ⲧ', 'تاف', 'Taf', 'ت', 't'],
  ['Ⲩ', 'ⲩ', 'إبسيلون', 'Epsilon', 'ي، وف بعد أ وإ', 'i; v after a and e'],
  ['Ⲫ', 'ⲫ', 'في', 'Phi', 'ف', 'f (ph)'],
  ['Ⲭ', 'ⲭ', 'كي', 'Khi', 'ك، وش قبل إ وي', 'k; sh before e and i'],
  ['Ⲯ', 'ⲯ', 'إبسي', 'Epsi', 'بس', 'ps'],
  ['Ⲱ', 'ⲱ', 'أو', 'O', 'و (أو طويلة)', 'o, long'],
  ['Ϣ', 'ϣ', 'شاي', 'Shai', 'ش', 'sh'],
  ['Ϥ', 'ϥ', 'فاي', 'Fai', 'ف', 'f'],
  ['Ϧ', 'ϧ', 'خاي', 'Khai', 'خ', 'kh'],
  ['Ϩ', 'ϩ', 'هوري', 'Hori', 'هـ', 'h'],
  ['Ϫ', 'ϫ', 'جنجا', 'Janja', 'ج', 'j'],
  ['Ϭ', 'ϭ', 'تشيما', 'Chima', 'تش', 'ch'],
  ['Ϯ', 'ϯ', 'تي', 'Ti', 'تي', 'ti'],
];

// [who says it, Coptic, read in Arabic letters, meaning in Arabic, meaning in English, said by in English]
const RESPONSES = [
  ['الشماس', 'Ⲉ̀ⲡⲓ ⲡ̀ⲣⲟⲥⲉⲩⲭⲏ ⲥ̀ⲧⲁⲑⲏⲧⲉ', 'إبي إبروس إفكي إستاثيتي', 'قفوا للصلاة', 'Stand up for prayer', 'The deacon'],
  ['الشعب', 'Ⲕⲩⲣⲓⲉ ⲉ̀ⲗⲉⲏ̀ⲥⲟⲛ', 'كيرياليسون', 'يا رب ارحم', 'Lord, have mercy', 'The people'],
  ['الكاهن', 'Ⲓⲣⲏⲛⲏ ⲡⲁⲥⲓ', 'إيريني باسي', 'السلام لجميعكم', 'Peace be to all', 'The priest'],
  ['الشعب', 'Ⲕⲉ ⲧⲱ ⲡ̀ⲛⲉⲩⲙⲁⲧⲓ ⲥⲟⲩ', 'كي تو إبنيفماتي سو', 'ولروحك أيضًا', 'And with your spirit', 'The people'],
  ['الكاهن', 'Ⲡ̀ⲟ̄ⲥ̄ ⲛⲉⲙⲱⲧⲉⲛ', 'إبتشويس نيم ماتين', 'الرب مع جميعكم', 'The Lord be with you all', 'The priest'],
  ['الشعب', 'Ⲛⲉⲙ ⲡⲉⲕⲡ̀ⲛⲉⲩⲙⲁ', 'نيم بيك إبنيفما', 'ومع روحك أيضًا', 'And with your spirit', 'The people'],
  ['الشماس', 'Ⲡ̀ⲣⲟⲥⲉⲩⲝⲁⲥⲑⲉ', 'إبروس إفكساستي', 'صلّوا', 'Pray', 'The deacon'],
  ['الشعب', 'Ⲁ̀ⲙⲏⲛ', 'آمين', 'آمين (حقًا، ليكن)', 'Amen (truly, so be it)', 'The people'],
  ['الشعب', 'Ⲁⲗⲗⲏⲗⲟⲩⲓⲁ', 'الليلويا', 'هللويا: سبّحوا الرب', 'Alleluia: praise the Lord', 'The people'],
  ['الجميع', 'Ⲇⲟⲝⲁ Ⲡⲁⲧⲣⲓ ⲕⲉ Ⲩⲓⲱ ⲕⲉ ⲁ̀ⲅⲓⲱ Ⲡ̀ⲛⲉⲩⲙⲁⲧⲓ', 'ذوكصا باتري كي إيو كي آجيو إبنيفماتي', 'المجد للآب والابن والروح القدس', 'Glory to the Father and the Son and the Holy Spirit', 'Everyone'],
  ['الجميع', 'Ⲕⲉ ⲛⲩⲛ ⲕⲉ ⲁ̀ⲓ ⲕⲉ ⲓⲥ ⲧⲟⲩⲥ ⲉⲱ̀ⲛⲁⲥ ⲧⲱⲛ ⲉⲱ̀ⲛⲱⲛ ⲁ̀ⲙⲏⲛ', 'كي نين كي آ إي كي إيس توس إي أوناس تون إي أونون آمين', 'الآن وكل أوان وإلى دهر الدهور، آمين', 'Now and ever and unto the ages of ages, amen', 'Everyone'],
  ['في عيد القيامة', 'Ⲡⲓⲭ̀ⲣⲓⲥⲧⲟⲥ ⲁϥⲧⲱⲛϥ', 'بي إخريستوس آفتونف', 'المسيح قام', 'Christ is risen', 'At Easter'],
  ['والجواب', 'Ⲁ̀ⲗⲏⲑⲱⲥ ⲁϥⲧⲱⲛϥ', 'أليثوس آفتونف', 'بالحقيقة قام', 'Truly He is risen', 'And the answer'],
  ['في تمجيد العذراء', 'Ⲭⲉⲣⲉ ⲛⲉ Ⲙⲁⲣⲓⲁ', 'شيري ني ماريا', 'السلام لكِ يا مريم', 'Hail to you, Mary', 'In praise of the Virgin'],
];

const PRAYERS = [
  {
    ar: 'رشم الصليب', en: 'The sign of the cross',
    cop: 'Ϧⲉⲛ ⲫ̀ⲣⲁⲛ ⲙ̀Ⲫⲓⲱⲧ ⲛⲉⲙ Ⲡ̀ϣⲏⲣⲓ ⲛⲉⲙ Ⲡⲓⲡ̀ⲛⲉⲩⲙⲁ ⲉⲑⲟⲩⲁⲃ: ⲟⲩⲛⲟⲩϯ ⲛ̀ⲟⲩⲱⲧ: ⲁ̀ⲙⲏⲛ.',
    read: 'خين إفران إم إفيوت نيم إبشيري نيم بي إبنيفما إثؤواب: أو نوتي إن أووت: آمين.',
    mAr: 'باسم الآب والابن والروح القدس، إله واحد، آمين.',
    mEn: 'In the name of the Father and the Son and the Holy Spirit, one God. Amen.',
  },
  {
    ar: 'تسبحة الثلاث تقديسات', en: 'The Trisagion',
    cop: 'Ⲁ̀ⲅⲓⲟⲥ ⲟ̀ Ⲑⲉⲟⲥ: ⲁ̀ⲅⲓⲟⲥ Ⲓⲥⲭⲩⲣⲟⲥ: ⲁ̀ⲅⲓⲟⲥ Ⲁ̀ⲑⲁⲛⲁⲧⲟⲥ: ⲉ̀ⲗⲉⲏ̀ⲥⲟⲛ ⲏ̀ⲙⲁⲥ.',
    read: 'آجيوس أوثيؤس: آجيوس إيسشيروس: آجيوس أثاناتوس: إليسون إيماس.',
    mAr: 'قدوس الله، قدوس القوي، قدوس الذي لا يموت، ارحمنا.',
    mEn: 'Holy God, Holy Mighty, Holy Immortal, have mercy on us.',
  },
  {
    ar: 'الصلاة الربانية', en: "The Lord's Prayer",
    cop: 'Ⲡⲉⲛⲓⲱⲧ ⲉⲧϧⲉⲛ ⲛⲓⲫⲏⲟⲩⲓ̀: ⲙⲁⲣⲉϥⲧⲟⲩⲃⲟ ⲛ̀ϫⲉ ⲡⲉⲕⲣⲁⲛ: ⲙⲁⲣⲉⲥⲓ̀ ⲛ̀ϫⲉ ⲧⲉⲕⲙⲉⲧⲟⲩⲣⲟ: ⲡⲉⲧⲉϩⲛⲁⲕ ⲙⲁⲣⲉϥϣⲱⲡⲓ: ⲙ̀ⲫ̀ⲣⲏϯ ϧⲉⲛ ⲧ̀ⲫⲉ ⲛⲉⲙ ϩⲓϫⲉⲛ ⲡⲓⲕⲁϩⲓ. Ⲡⲉⲛⲱⲓⲕ ⲛ̀ⲧⲉ ⲣⲁⲥϯ ⲙⲏⲓϥ ⲛⲁⲛ ⲙ̀ⲫⲟⲟⲩ: ⲟⲩⲟϩ ⲭⲁ ⲛⲏⲉⲧⲉⲣⲟⲛ ⲛⲁⲛ ⲉ̀ⲃⲟⲗ: ⲙ̀ⲫ̀ⲣⲏϯ ϩⲱⲛ ⲉⲧⲉⲛⲭⲱ ⲉ̀ⲃⲟⲗ ⲛ̀ⲛⲏⲉⲧⲉ ⲟⲩⲟⲛ ⲛ̀ⲧⲁⲛ ⲉ̀ⲣⲱⲟⲩ. Ⲟⲩⲟϩ ⲙ̀ⲡⲉⲣⲉⲛⲧⲉⲛ ⲉ̀ϧⲟⲩⲛ ⲉ̀ⲡⲓⲣⲁⲥⲙⲟⲥ: ⲁⲗⲗⲁ ⲛⲁϩⲙⲉⲛ ⲉ̀ⲃⲟⲗ ϩⲁ ⲡⲓⲡⲉⲧϩⲱⲟⲩ: ϧⲉⲛ Ⲡⲓⲭ̀ⲣⲓⲥⲧⲟⲥ Ⲓⲏ̄ⲥ̄ Ⲡⲉⲛϭⲟⲓⲥ: ϫⲉ ⲑⲱⲕ ⲧⲉ ϯⲙⲉⲧⲟⲩⲣⲟ ⲛⲉⲙ ϯϫⲟⲙ ⲛⲉⲙ ⲡⲓⲱ̀ⲟⲩ ϣⲁ ⲉ̀ⲛⲉϩ. Ⲁ̀ⲙⲏⲛ.',
    read: 'بيناوت إت خين ني فيوئي: ماريف طوفو إنجي بيك ران: ماريس إي إنجي تيك ميت أورو: بيتيه ناك ماريف شوبي: إم إفريتي خين إتفي نيم هيجين بي كاهي. بين أويك إنتي راستي ميف نان إم فوؤو: أووه كانيتيرون نان إيفول: إم إفريتي هون إتين كو إيفول إن ني إتي أوؤن إنتان إيروؤو. أووه إمبيرينتين إيخون إي بيراسموس: آللا ناهمين إيفول ها بي بيتهوؤو: خين بي إخريستوس إيسوس بين تشويس: جي ثوك تي تي ميت أورو نيم تي جوم نيم بي أو أوو شا إينيه. آمين.',
    mAr: 'أبانا الذي في السماوات، ليتقدس اسمك، ليأتِ ملكوتك، لتكن مشيئتك، كما في السماء كذلك على الأرض. خبزنا الذي للغد أعطنا اليوم، واغفر لنا ذنوبنا كما نغفر نحن أيضًا للمذنبين إلينا، ولا تدخلنا في تجربة، لكن نجنا من الشرير، بالمسيح يسوع ربنا، لأن لك الملك والقوة والمجد إلى الأبد. آمين.',
    mEn: "Our Father who art in heaven, hallowed be Thy name. Thy kingdom come. Thy will be done on earth as it is in heaven. Give us this day our daily bread, and forgive us our trespasses as we forgive those who trespass against us. And lead us not into temptation, but deliver us from the evil one, in Christ Jesus our Lord, for Thine is the kingdom, the power and the glory forever. Amen.",
  },
];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const p = (s) => `<p>${s}</p>`;
const h = (s) => `<h3>${esc(s)}</h3>`;

const TEXT = {
  ar: {
    title: 'اللغة القبطية في الكنيسة',
    author: 'الأبجدية والمردات والصلوات',
    category: 'اللغة القبطية',
    note: 'نطق الحروف كما يُقرأ في الكنائس القبطية اليوم. النصوص القبطية من ليتورجيا الكنيسة القديمة والكتاب المقدس.',
    intro: 'القبطية هي آخر مراحل اللغة المصرية القديمة، مكتوبة بحروف يونانية وسبعة حروف أُخذت من الديموطيقية. تصلي بها الكنيسة القبطية الأرثوذكسية مع العربية في القداس والتسبحة والأجبية، باللهجة البحيرية.',
    ch: ['الأبجدية القبطية', 'مردات الشعب في الصلوات', 'صلوات قصيرة'],
    letter: (l) => p(`<b>${l[0]} ${l[1]}</b> — ${esc(l[2])}: ${esc(l[4])}`),
    response: (r) => p(`<b>${esc(r[0])}:</b> ${esc(r[1])}<br>${esc(r[2])}<br>${esc(r[3])}`),
    prayer: (x) => h(x.ar) + p(esc(x.cop)) + p(`<b>النطق:</b> ${esc(x.read)}`) + p(`<b>المعنى:</b> ${esc(x.mAr)}`),
    marks: 'العلامة الصغيرة فوق الحرف (الجنكيم) تعني أن الحرف يُنطق مقطعًا وحده، مثل ⲉ̀ فتُقرأ «إ». والخط فوق الكلمة يعني أنها مختصرة، مثل Ⲓⲏ̄ⲥ̄ أي «يسوع» و Ⲡ̀ⲟ̄ⲥ̄ أي «الرب».',
    respIntro: 'لكل مرد: النص القبطي، ثم نطقه بالحروف العربية، ثم معناه.',
  },
  en: {
    title: 'The Coptic Language in Church',
    author: 'The alphabet, the responses and short prayers',
    category: 'The Coptic language',
    note: 'The letters are read as in Coptic churches today. The Coptic texts are the Church’s ancient liturgy and Scripture.',
    intro: 'Coptic is the last stage of the ancient Egyptian language, written in Greek letters with seven more taken from Demotic. The Coptic Orthodox Church prays in it, alongside Arabic and the local language, in the Liturgy, the Psalmody and the Agpeya, in its Bohairic dialect.',
    ch: ['The Coptic alphabet', 'The people’s responses in the services', 'Short prayers'],
    letter: (l) => p(`<b>${l[0]} ${l[1]}</b> — ${esc(l[3])}: ${esc(l[5])}`),
    response: (r) => p(`<b>${esc(r[5])}:</b> ${esc(r[1])}<br>${esc(r[4])}`),
    prayer: (x) => h(x.en) + p(esc(x.cop)) + p(`<b>Meaning:</b> ${esc(x.mEn)}`),
    marks: 'The small stroke over a letter (the jinkim) means the letter is said as a syllable by itself: ⲉ̀ is read "e". A line over a word means it is shortened: Ⲓⲏ̄ⲥ̄ is "Jesus" and Ⲡ̀ⲟ̄ⲥ̄ is "the Lord".',
    respIntro: 'Each response: who says it, the Coptic words, then what they mean.',
  },
};

function build(lang) {
  const T = TEXT[lang];
  const chapters = [
    { t: T.ch[0], html: p(esc(T.intro)) + LETTERS.map(T.letter).join('') + p(esc(T.marks)) },
    { t: T.ch[1], html: p(esc(T.respIntro)) + RESPONSES.map(T.response).join('') },
    { t: T.ch[2], html: PRAYERS.map(T.prayer).join('') },
  ];
  const dir = path.join(ROOT, 'data', 'library', lang, ID);
  fs.mkdirSync(dir, { recursive: true });
  chapters.forEach((c, i) => fs.writeFileSync(path.join(dir, `${i + 1}.json`), JSON.stringify({ t: c.t, html: c.html, src: '' })));
  const book = { id: ID, t: T.title, a: T.author, by: '', cat: CAT, sec: '', src: '', pd: 'The Church’s liturgy and Scripture; readings and notes written for this app', ch: chapters.map(c => ({ t: c.t, n: c.html.length })) };
  fs.writeFileSync(path.join(dir, 'book.json'), JSON.stringify(book));

  const f = path.join(ROOT, 'data', 'library', lang, 'catalog.json');
  const cat = JSON.parse(fs.readFileSync(f, 'utf8'));
  cat.categories = cat.categories.filter(k => k.id !== CAT);
  // first in the list: a reader looking for the Church's language finds it at the top
  cat.categories.unshift({ id: CAT, title: T.category, note: T.note, sections: [{ title: '', books: [ID] }] });
  cat.books[ID] = { t: T.title, a: T.author, by: '', cat: CAT, chapters: chapters.length };
  fs.writeFileSync(f, JSON.stringify(cat));
  console.log(`${lang}: ${chapters.length} chapters, ${LETTERS.length} letters, ${RESPONSES.length} responses, ${PRAYERS.length} prayers`);
}

if (require.main === module) for (const lang of ['ar', 'en']) build(lang);
module.exports = { LETTERS, RESPONSES, PRAYERS };
