// Reading a question for the Bible Helper: its language, the kind of answer it asks for (who / how many / why …),
// the Bible places and books it names, and its words in the forms they take in the texts. Also the matching of those
// words in a text (Arabic: the word's core found inside the text's words, with their prefixes and endings;
// English: words that begin with the word's stem), and a few lists of words that say the same thing in the Bible
// and in the Fathers ("tomb" / "sepulchre", "Holy Spirit" / "Holy Ghost", "صام" / "صوم").
const { books } = require('./bible');
const { findRefs, AR_ABBR, EN_ABBR } = require('./refs');

const isAr = (s) => /[؀-ۿ]/.test(String(s || ''));
// Arabic without diacritics and with one form of alef / ya / ta marbuta / hamza seats; English in lower case
const normAr = (s) => s.replace(/[ً-ٰٟـۖ-ۭ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
const norm = (s) => normAr(String(s || '').toLowerCase()).replace(/[’‘`ʼ]/g, "'");
// the text as words, for matching: " word word … " (spaces at both ends, punctuation gone)
const flat = (s) => ' ' + norm(s).replace(/[^\p{L}\p{N}']+/gu, ' ').replace(/'s\b/g, '').trim() + ' ';

// ---------- word forms ----------
function enStem(w) {
  w = w.replace(/'s?$/, '');
  if (w.length <= 3) return w;
  // ("died", "lies": "die", "lie"; "denied", "cries": "deny", "cry")
  if (/i(es|ed)$/.test(w)) return w.length <= 4 ? w.slice(0, -1) : w.slice(0, -3) + 'y';
  if (/sses$/.test(w)) return w.slice(0, -2);
  if (w.length > 5 && /ing$/.test(w)) w = w.slice(0, -3);
  else if (w.length > 4 && /eth$/.test(w)) w = w.slice(0, -3); // KJV: "believeth"
  else if (w.length > 4 && /est$/.test(w) && !/(east|west|rest|test|nest|feast|priest|beast|guest|chest|harvest|forest)$/.test(w)) w = w.slice(0, -3);
  else if (w.length > 4 && /ed$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 4 && /(ch|sh|x|z|ss)es$/.test(w)) w = w.slice(0, -2);
  else if (/[^su]s$/.test(w)) w = w.slice(0, -1);
  if (w.length > 4 && /e$/.test(w)) w = w.slice(0, -1);
  if (w.length > 4 && /([bdgmnprt])\1$/.test(w)) w = w.slice(0, -1); // "betrayed" -> "betray", "planned" -> "plan"
  return w;
}
const AR_PRE = ['وبال', 'وكال', 'فبال', 'وال', 'بال', 'كال', 'فال', 'لل', 'ولل', 'ال', 'وب', 'ول', 'فل', 'و', 'ف', 'ب', 'ل', 'ك'];
const AR_SUF = ['هما', 'كما', 'تما', 'تين', 'هم', 'هن', 'كم', 'كن', 'نا', 'ها', 'ني', 'ون', 'ين', 'ان', 'ات', 'وا', 'تم', 'يه', 'ه', 'ي', 'ك', 'ت', 'ا'];
// the core of an Arabic word: without the article, the joined letters before it, and one ending
function arCore(w) {
  for (const p of AR_PRE) if (w.startsWith(p) && w.length - p.length >= 3) { w = w.slice(p.length); break; }
  for (const s of AR_SUF) if (w.endsWith(s) && w.length - s.length >= 3) { w = w.slice(0, -s.length); break; }
  return w;
}

// ---------- words that say the same thing ----------
// Each line: forms of one word or idea as the KJV / Van Dyke and the Fathers write it. A question's word matches a
// text holding any form of its line. Phrases are matched whole.
const SAME_EN = [
  'jesus|=christ|son of man|~the lord|~our lord', 'tomb|sepulchre|sepulcher|grave|buried|burial', 'first|=beginning', 'live|lived|liveth|all the days', 'day|days', 'wilderness|desert', 'born|birth|bare|brought forth', 'baptize|baptise|baptism|baptized|baptised',
  'betray|betrayed|betrayeth|traitor', 'deny|denied|denieth|disown', 'fast|fasting|fasted|fasts', 'wednesday|fourth day', 'friday|preparation|sixth day',
  'disciple|apostle|the twelve', 'eucharist|communion|lord\'s supper|body and blood|holy mysteries|the mysteries', 'theotokos|mother of god|god-bearer|bearer of god|birth-giver of god',
  'trinity|triune|three persons|holy trinity|father, son and holy spirit', 'incarnation|incarnate|became flesh|was made flesh|became man', 'resurrection|rose again|risen|rise again',
  'crucify|crucified|crucifixion|the cross', 'holy spirit|holy ghost', 'blasphemy|blaspheme|blasphemeth|blasphemies', 'miracle|sign|wonder',
  'write|wrote|written|writer|author', 'intercede|intercession|intercessions|pray for|prayers of', 'saint|saints', 'infant|infants|child|children|little ones',
  'kill|killed|slew|slain|smote', 'brother|brethren', 'mother|bare him|bore him', 'king|reigned', 'flood|deluge', 'lion|lions',
  'fruit|fruits', 'virgin|mary|theotokos', 'agpeya|hours|canonical hours|prayer of the hours', 'meaning|means|interpreted|signifies|which is',
  'father|begat|begot',
  // verbs whose past is another word ("wept" is not "weep" + an ending; not "found", "left": other words begin so)
  'weep|wept|weeping', 'die|died|dieth', 'give|gave|given|giveth', 'take|took|taken|taketh', 'see|saw|seen', 'go|went|gone|goeth',
  'come|came|cometh', 'speak|spake|spoke|spoken|speaketh', 'eat|ate|eaten|eateth', 'know|knew|known|knoweth', 'fall|fell|fallen',
  'choose|chose|chosen', 'sell|sold', 'buy|bought', 'flee|fled', 'lead|led', 'hide|hid|hidden', 'fight|fought', 'hear|heard|heareth',
  'tell|told', 'build|built|builded', 'send|sent', 'feed|fed', 'stand|stood', 'throw|threw|thrown|cast', 'seek|sought', 'sit|sat',
  'sing|sang|sung', 'sleep|slept', 'forgive|forgave|forgiven', 'swear|sware|sworn', 'smite|smitten', 'begin|began|begun',
  'drink|drank|drunk', 'break|brake|broke|broken', 'fly|flew', 'grow|grew|grown', 'draw|drew|drawn', 'bring|brought', 'catch|caught',
  'meet|met', 'keep|kept', 'lose|lost', 'hold|held', 'run|ran', 'shake|shook|shaken',
  // what one receives the other gives ("Moses received the tables": "he gave unto Moses … two tables")
  'receive|received|receiveth|gave|given',
];
const SAME_AR = [
  'المسيح|يسوع|الرب يسوع|السيد المسيح|ابن الانسان|المخلص|~الرب', 'قبر|القبر|المقبره|قبور|دفن|مدفون', 'اول|=بدايه|الاولي|اولي', 'عاش|كل ايام', 'يوم|يوما|ايام|الايام|نهار|نهارا', 'البريه|القفر|البراري', 'صام|صوم|صيام|يصوم|نصوم|صاموا|صائم', 'تلاميذ|تلميذ|التلاميذ|الرسل|رسل|الاثني عشر|الاثنا عشر',
  'انكر|ينكر|تنكر|انكار|نكر|ينكرني|تنكرني', 'عمد|معموديه|عماد|تعميد|يعمد|تعمد|اعتمد|نعمد|العماد', 'معجزه|معجزات|ايه|ايات|عجيبه',
  'تجسد|تانس|صار جسدا|التجسد', 'ثالوث|الثالوث|ثالوثي|اقانيم|اقنوم', 'والده الاله|ثيوطوكوس|ثيؤطوكوس|ام الله|ام النور',
  'اجبيه|الاجبيه|السواعي|صلوات السواعي|صلوات الساعات|الساعات', 'صلاه|صلوات|يصلي|نصلي|صلي|يصلون|نصليها', 'افخارستيا|التناول|سر الشكر|جسد الرب|الجسد والدم|القربان|جسده ودمه',
  'الاربعاء|يوم الاربعاء', 'الجمعه|يوم الجمعه', 'كتب|كاتب|كتبها|كتابه|الكاتب|كاتبها|كتبت', 'ولد|ميلاد|مولد|ولاده|يولد|ولادته',
  'اسلم|يسلم|يسلمه|يسلمني|سلمه|خان|خيانه|مسلمه', 'الروح القدس|روح القدس|روح الله', 'شفاعه|يشفع|تشفع|شفيع|الشفاعه|شفاعات|يتشفع',
  'صليب|الصليب|صلب|مصلوب|صلبوه|يصلب', 'قيامه|قام|قيام|القيامه|يقوم', 'الاطفال|الطفل|اطفال|طفل|الصغار|الاولاد|اولاد',
  'قتل|قتله|يقتل|ضرب|صرع', 'اخ|اخو|اخي|اخوه|اخاه', 'ام|امه|والده', 'ملك|ملوك|ملكا|يملك', 'طوفان|الطوفان', 'اسد|اسود|الاسود|جب الاسود',
  'ثمر|ثمار|اثمار', 'سبط|اسباط|الاسباط', 'نرسم|يرسم|نرشم|يرشم|رشم|برشم|ارشم',
  'علامه الصليب|رشم الصليب|نرشم الصليب|يرشم الصليب|برشم الصليب|نرسم الصليب|رسم الصليب', 'تاه|تاهوا|التيه|يتيهون', 'معني|معناه|تفسيره|يعني|ترجمته|الذي تفسيره', 'انجيل|بشاره|البشاره|الانجيل',
];

// ---------- the words of a question that carry its subject ----------
const STOP_EN = new Set(`the a an and or of to in on at by for with from as is are was were be been being it its this that these those he she they them his her their we our you your i me my not no but if then so than too very can could would should will shall do does did done have has had which who whom whose what when where why how all any each few more most other some such only own same also into about over under again further here there
  please word name tell explain explanation meaning mean means meant say says said teach teaches taught think thinks believe believes according bible scripture church orthodox coptic copts copt christians christian fathers fr pastor pastors abouna many much long old`.split(/\s+/));
const STOP_AR = new Set(normAr(`في من على إلى الى عن أن ان إن هو هي هذا هذه هذان هؤلاء الذي التي الذين اللذين كان كانت ما لا لم لن قد كل مع بعد قبل حتى ثم أو او و بل إذ اذ إذا اذا لكن له لها لهم لنا لك لكم به بها بهم بنا ذلك تلك عند غير بين كما أي اي أيضا ايضا فقط هنا هناك أما اما إما إلا الا ليس ليست نحن أنا انا أنت انت هم هن تم كيف لماذا ماذا متى أين اين هل ولا فلا ولم فلم إنه انه إنها انها إنهم انهم فإن فان وإن وان لأن لان لأنه لانه كانوا كنت يكون تكون نكون جدا حيث بينما إذن اذن ذات ذو ايها أيها يا كم عدد مين ايه إيه ليه فين امتى
  اشرح شرح تفسير فسر معنى يعني يقول يقولون قال تقول الآباء الاباء الكنيسة الأصحاح الاصحاح اصحاح الآية الاية آية القمص الأب ابونا أبونا تادرس ملطي فكري أنطونيوس انطونيوس السيد سفر رسالة الرسالة نحن كلمة اسم
  عندما حينما حين وعندما`).split(/\s+/));
// "السيد المسيح" is one name; the word "السيد" alone adds nothing to the search
const keep = (w, L) => (L === 'ar' ? !STOP_AR.has(w) && w.length >= 2 : !STOP_EN.has(w) && w.length >= 3 && !/^\d+$/.test(w));

// A term: { w: the word as asked, alts: [forms to look for], phrase: bool }. Words of one "same" line join into one term.
function sameLines(L) {
  const k = 'same' + L;
  if (!sameLines[k]) sameLines[k] = (L === 'ar' ? SAME_AR : SAME_EN).map(line => line.split('|').map(x => norm(x)));
  return sameLines[k];
}
// the question as words (term.at counts in these)
// ("father" is a word of the question, "the father of John the Baptist", not a pastor's title, "Father Tadros")
const qflat = (question) => flat(String(question).replace(/\b(?:Father|Fr\.?|Abouna)\s+([A-Z][a-z]+)/g, (m, n) => (/^(Almighty|And|Son|God|Who|Which|Of|In|Is|Was)$/.test(n) ? m : ' ' + n)));
function termsOf(question, L) {
  const q = qflat(question);
  const out = []; const used = new Set();
  // phrases of a "same" line first ("holy spirit", "son of man", "الروح القدس")
  for (const line of sameLines(L)) {
    const hit = line.find(f => f.includes(' ') && q.includes(' ' + f + ' '));
    if (hit) { out.push({ w: hit, alts: line, line: true, at: q.trim().split(' ').indexOf(hit.split(' ')[0]) }); hit.split(' ').forEach(x => used.add(x)); }
  }
  q.trim().split(' ').forEach((raw, at) => {
    if (!raw || used.has(raw) || !keep(raw, L)) return;
    const core = L === 'ar' ? arCore(raw) : enStem(raw);
    if (L === 'ar' ? STOP_AR.has(core) : STOP_EN.has(core)) return;
    const line = sameLines(L).find(l => l.some(f => { f = f.replace(/^[=~]/, ''); return !f.includes(' ') && (f === raw || (L === 'ar' ? arCore(f) === core : enStem(f) === core)); }));
    if (out.some(t => t.w === raw || (line && t.alts === line))) return;
    out.push({ w: raw, alts: line ? line : [raw], line: !!line, at });
    used.add(raw);
  });
  return out.sort((x, y) => x.at - y.at);
}

// Does a flattened text (flat()) hold a term?  Arabic: the core of a form inside a word; English: a word starting with
// the stem of a form (short stems whole); phrases as they are.
const reCache = new Map();
function formRe(f, L) {
  const k = L + f; let re = reCache.get(k);
  if (re) return re;
  if (f[0] === '=') re = new RegExp(L === 'ar' ? ` (?:و|ف|ب|ل|ال|وال|بال|لل)?${esc(f.slice(1))} ` : ` ${esc(f.slice(1))}s? `, 'u');
  else if (L === 'ar') {
    if (f.includes(' ')) re = new RegExp(' ' + f.split(' ').map(x => `[^ ]*${esc(arCore(x))}[^ ]*`).join(' '), 'u');
    else { const c = arCore(f); re = new RegExp(c.length <= 2 ? ` (?:و|ف|ب|ل|ال|وال|بال|لل)?${esc(c)} ` : esc(c), 'u'); }
  // (a phrase's words may take another in between: "the fourth and sixth days" holds "fourth day")
  } else if (f.includes(' ')) re = new RegExp(' ' + f.split(' ').map(x => esc(x)).join(' (?:(?:and|or) [^ ]+ )?') + '(?:s|es)? ', 'u');
  else { const s = enStem(f); re = new RegExp(s.length <= 3 ? ` ${esc(s)}(?:s|es|ed|ing|e|eth)? ` : /e$/.test(s) ? ` (?:${esc(s)}|${esc(s.slice(0, -1))}(?:ing|ed) )` : OUR.test(s) ? ` ${esc(s).replace(OUR, 'ou?r')}` : ` ${esc(s)}`, 'u'); }
  if (reCache.size > 5000) reCache.clear();
  reCache.set(k, re); return re;
}
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// the King James Bible's spelling and the explanations' ("labour" / "labor", "honour" / "honor", "Saviour" / "Savior")
const OUR = /(?<=^.{3,})ou?r$/;
// A form written "~…" is how the Fathers name it, not the Bible ("the Lord" for Christ): bible = true leaves it out.
const forms = (term, bible) => term.alts.filter(f => !(bible && f[0] === '~')).map(f => f.replace(/^~/, ''));
const holds = (flatText, term, L, bible = false) => forms(term, bible).some(f => formRe(f, L).test(flatText));

// ---------- numbers, names, causes ----------
const NUM_EN = /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|score|threescore|fourscore|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|twelfth|\d+)\b/;
const NUM_AR = / (?:و|ف|ب|ل|ال|وال|بال|لل)?(واحد|احد|اثنا|اثني|اثنين|اثنان|اثنتي|اثنتا|ثلاث|ثلاثه|ثلاثين|ثلاثون|اربع|اربعه|اربعين|اربعون|خمس|خمسه|خمسين|خمسون|ست|سته|ستين|ستون|سبع|سبعه|سبعين|سبعون|ثماني|ثمانيه|ثمان|ثمانين|ثمانون|تسع|تسعه|تسعين|تسعون|عشر|عشره|عشرين|عشرون|ميه|مايه|ميتين|ميتي|ميات|الف|الفا|الفين|الوف|ربوه|ربوات|ثاني|ثالث|رابع|خامس|سادس|سابع|ثامن|تاسع|عاشر|\d+)(?:ا|ه)? /;
const hasNumber = (flatText, L) => (L === 'ar' ? NUM_AR : NUM_EN).test(flatText);
// (a reason is also said as what a deed shows: "a testimony to His deep feelings", "to reveal His love", "ليعلن …")
const CAUSE_EN = /\b(because|on account of|for this reason|therefore|since|so that|in order to|in order that|that is why|the reason|reason (is|was|for)|purpose|the cause|signif|symbol|in remembrance|in memory|commemorat|to (show|reveal|declare|manifest|teach|confirm|prove)|testimony|testif|an expression of|expresses|conveys|out of (his |her |their )?(love|compassion|pity|mercy)|for (our|the) sake|for our salvation)/i;
const CAUSE_AR = /(لان|لانه|لانها|لانهم|لكي|لاجل|من اجل|بسبب|السبب|سبب|غايه|هدف|حتي|اذ ان|ذلك ان|رمز|اشاره|اشار|تذكار|ذكري|يشير|تشير|ليعلن|ليظهر|ليؤكد|ليكشف|ليعلم|اعلانا|اظهارا|تعبيرا|شهاده|يعلن|يكشف)/;
const hasCause = (text, L) => (L === 'ar' ? CAUSE_AR.test(norm(text)) : CAUSE_EN.test(text));
// English: capitalised words that are not the first of the sentence and not in the question (the names an answer gives)
const COMMON_CAPS = new Set('I O God Lord LORD Christ Jesus Father Son Holy Ghost Spirit Master Then And But For Now When Which Who He His Him Thou Thee Thy Ye The A In It That This There These Behold Verily Amen Saviour Savior St Saint Church Christians Christian'.split(' '));
function newNames(text, question) {
  const q = new Set((question.match(/[A-Z][a-z]+/g) || []).map(w => w.toLowerCase()));
  const out = new Set();
  const words = String(text).replace(/^[^A-Za-z]*[A-Za-z]+/, '').match(/[A-Z][a-z]+/g) || [];
  for (const w of words) if (!COMMON_CAPS.has(w) && !q.has(w.toLowerCase()) && !q.has(enStem(w.toLowerCase()))) out.add(w);
  return [...out];
}

// ---------- the kind of answer asked for ----------
function whOf(question, L) {
  const q = ' ' + norm(question).replace(/[؟?!.,،:;«»"“”()]/g, ' ').replace(/\s+/g, ' ') + ' ';
  if (L === 'ar') {
    if (/ كم (كان )?عمر | ابن كم | عمره | كم سنه كان /.test(q)) return 'howold';
    if (/ كم /.test(q) || / عدد /.test(q)) return 'howmany';
    if (/^ (من|مين) /.test(q) || / من (هو|هي|هم|الذي|التي|الذين|كان|كانت) /.test(q)) return 'who';
    if (/ (اين|فين) /.test(q)) return 'where';
    if (/^ (متي|امتي) (?!\d)/.test(q) || / في اي (سنه|وقت|يوم) /.test(q)) return 'when';
    if (/ (لماذا|ليه|لما|لم) /.test(q) || / ما (السبب|سبب|الحكمه) /.test(q)) return 'why';
    if (/ (اشرح|فسر|تفسير|معني|يعني|المقصود) /.test(q)) return 'explain';
    if (/^ (ما|ماذا|ايه|اي|ما هو|ما هي) /.test(q) || / (ايه|اي) /.test(q)) return 'what';
    if (/^ هل /.test(q)) return 'yesno';
    return null;
  }
  if (/\bhow old\b|\bwhat age\b|\bat what age\b/.test(q)) return 'howold';
  if (/\bhow (many|much|long)\b/.test(q)) return 'howmany';
  if (/^ (who|whom|whose) /.test(q) || / who (was|is|were|did|wrote|killed|baptized|baptised|betrayed|denied) /.test(q)) return 'who';
  if (/^ where | where (was|is|did|were) /.test(q)) return 'where';
  if (/^ (when|in what year|on what day) /.test(q)) return 'when';
  if (/^ why | why (do|does|did|is|are|was) | what is the reason | for what reason /.test(q)) return 'why';
  if (/ (explain|meaning|mean|means|interpret|interpretation|signify) /.test(q)) return 'explain';
  if (/^ (what|which) /.test(q)) return 'what';
  if (/^ (is|are|was|were|do|does|did|can|should) /.test(q)) return 'yesno';
  return null;
}

// ---------- books and chapters named in a question ----------
// Book names written out (no two-letter abbreviations: in a question "في" or "هو" are words, not books)
const BOOK_NAMES = (() => {
  const out = [];
  for (const b of books) {
    const ar = new Set((AR_ABBR[b.id] || []).filter(n => !/\d/.test(n) && n.replace(/\s/g, '').length >= 4).concat(b.ar ? [b.ar] : []));
    const en = new Set((EN_ABBR[b.id] || []).filter(n => !/^\d/.test(n) && n.length >= 4).concat([b.en]));
    for (const n of ar) out.push({ id: b.id, n: norm(n), L: 'ar' });
    for (const n of en) out.push({ id: b.id, n: norm(n), L: 'en' });
    // numbered books: "1 Corinthians", "First Corinthians", "كورنثوس الأولى" (already in the lists)
    if (/^\d/.test(b.en)) {
      const [d, rest] = [b.en[0], b.en.slice(2)];
      const word = { 1: 'first', 2: 'second', 3: 'third' }[d];
      out.push({ id: b.id, n: norm(`${d} ${rest}`), L: 'en' }, { id: b.id, n: norm(`${word} ${rest}`), L: 'en' });
    }
  }
  // extra names: "رؤيا يوحنا" is in the lists; "the Apocalypse", "Acts of the Apostles", "the Psalms"
  out.push({ id: 'Acts', n: 'acts of the apostles', L: 'en' }, { id: 'Rev', n: 'apocalypse', L: 'en' }, { id: 'Song', n: 'song of solomon', L: 'en' },
    { id: 'Acts', n: normAr('أعمال الرسل'), L: 'ar' }, { id: 'Rev', n: normAr('سفر الرؤيا'), L: 'ar' }, { id: 'Rev', n: normAr('رؤيا يوحنا اللاهوتي'), L: 'ar' });
  return out.sort((a, b) => b.n.length - a.n.length);
})();
// The book a question names without a chapter ("Who wrote Hebrews?", "كاتب سفر أعمال الرسل"). Arabic names that are
// also common words ("عدد", "أعمال", "أمثال", "الحكمة") count only after "سفر" / "رسالة" / "إنجيل" / "كتاب".
const AR_COMMON_BOOK = new Set(['عدد', 'اعمال', 'امثال', 'حكمه', 'حكمه سليمان', 'جامعه', 'خروج', 'قضاه', 'تكوين', 'مراثي', 'نشيد', 'رويا', 'ملوك', 'لاويين', 'تثنيه', 'اخبار الايام']);
function bookNamed(question, L) {
  const q = flat(question);
  for (const b of BOOK_NAMES) {
    if (b.L !== L) continue;
    if (L === 'en') { if (q.includes(' ' + b.n + ' ')) return b.id; continue; }
    const bare = b.n.replace(/^ال/, '');
    const m = new RegExp(`( [^ ]+)? (?:و|ب|ل|ف)?(?:ال)?${esc(bare)} `).exec(q);
    if (!m) continue;
    if (AR_COMMON_BOOK.has(bare) && !/ (سفر|رساله|الرساله|انجيل|كتاب|لسفر|بسفر)$/.test(m[1] || '')) continue;
    return b.id;
  }
  return null;
}
// Arabic ordinals ("الأصحاح الخامس عشر") and English ones ("the fifteenth chapter")
const AR_ORD = ['الاول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر'];
const AR_TENS = { 'العشرين': 20, 'العشرون': 20, 'الثلاثين': 30, 'الثلاثون': 30, 'الاربعين': 40, 'الاربعون': 40, 'الخمسين': 50, 'الخمسون': 50 };
function arOrdinal(s) {
  const t = s.trim().split(/\s+/);
  const unit = (w) => { const i = AR_ORD.indexOf(w === 'الحادي' ? 'الاول' : w); return i >= 0 ? i + 1 : 0; };
  if (t[0] in AR_TENS) return AR_TENS[t[0]];
  const u = unit(t[0]); if (!u) return 0;
  if (t[1] === 'عشر') return u === 10 ? 0 : 10 + u;
  if (t[1] && t[1].startsWith('و') && (t[1].slice(1) in AR_TENS)) return AR_TENS[t[1].slice(1)] + u;
  return u === 10 && t[0] === 'العاشر' ? 10 : u;
}
const EN_ORD = 'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth'.split(' ');
// Chapters named as "chapter 15 of Luke", "Luke chapter 15", "الأصحاح الخامس عشر من إنجيل لوقا", "لوقا الأصحاح 15"
function chapterNamed(question, L) {
  const q = norm(question).replace(/[؟?!.,،:;«»"“”()]/g, ' ').replace(/\s+/g, ' ');
  const valid = (id, c) => { const b = books.find(x => x.id === id); return b && c >= 1 && c <= b.chapters ? { book: id, chapter: c, verse: null } : null; };
  if (L === 'ar') {
    const m = q.match(/(?:الاصحاح|اصحاح|الاصحاح رقم|الفصل)\s+(\d{1,3}|[^\s]+(?:\s(?:عشر|و[^\s]+))?)\s+(?:من\s+)?(.*)$/);
    if (m) {
      const c = /^\d+$/.test(m[1]) ? Number(m[1]) : arOrdinal(m[1]);
      const id = c && bookNamed(' ' + m[2] + ' ', 'ar');
      if (id) return valid(id, c);
    }
    const m2 = q.match(/^(.*?)\s(?:الاصحاح|اصحاح)\s+(\d{1,3}|[^\s]+(?:\s(?:عشر|و[^\s]+))?)/);
    if (m2) { const c = /^\d+$/.test(m2[2]) ? Number(m2[2]) : arOrdinal(m2[2]); const id = c && bookNamed(' ' + m2[1] + ' ', 'ar'); if (id) return valid(id, c); }
    return null;
  }
  let m = q.match(/\bchapter (\d{1,3}) (?:of|in) (?:the )?(?:book of |gospel of |epistle to (?:the )?|letter to (?:the )?)?(.+)$/);
  if (m) { const id = bookNamed(' ' + m[2] + ' ', 'en'); if (id) return valid(id, Number(m[1])); }
  m = q.match(new RegExp(`\\b(${EN_ORD.join('|')}) chapter (?:of|in) (?:the )?(?:book of |gospel of |epistle to (?:the )?|letter to (?:the )?)?(.+)$`));
  if (m) { const id = bookNamed(' ' + m[2] + ' ', 'en'); if (id) return valid(id, EN_ORD.indexOf(m[1]) + 1); }
  m = q.match(/^(.*?)\bchapter (\d{1,3})\b/);
  if (m) { const id = bookNamed(' ' + m[1] + ' ', 'en'); if (id) return valid(id, Number(m[2])); }
  return null;
}

// ---------- where a term is in a text (for words that stand together: "first king" is not "first year … king") ----------
function wordHolds(tok, f, L) {
  if (f[0] === '=') { f = f.slice(1); return tok === f || tok === f + 's' || (L === 'ar' && tok.replace(/^(و|ف|ب|ل|ال|وال|بال|لل)/, '') === f); }
  if (L === 'ar') { const c = arCore(f); return c.length <= 2 ? tok === c || arCore(tok) === c : tok.includes(c); }
  // (a short word's "e" goes before "-ing" / "-ed": "face" is in "facing", "faced")
  const s = enStem(f); return s.length <= 3 ? tok === s || enStem(tok) === s : tok.startsWith(s) || (/e$/.test(s) && (tok === s.slice(0, -1) + 'ing' || tok === s.slice(0, -1) + 'ed')) || (OUR.test(s) && tok.replace(/our/, 'or').startsWith(s.replace(OUR, 'or')));
}
// the places (word numbers) in toks (flat(text) split) where the term starts
function positions(toks, term, L, bible = false) {
  const out = [];
  for (const f of forms(term, bible)) {
    const ws = f.split(' ');
    for (let i = 0; i + ws.length <= toks.length; i++) {
      // (an English phrase's words may take another in between: "fourth and sixth days")
      let j = i, ok = true;
      for (let k = 0; ok && k < ws.length; k++, j++) {
        if (k && L === 'en' && /^(and|or)$/.test(toks[j] || '') && !wordHolds(toks[j], ws[k], L)) j += 2;
        ok = j < toks.length && wordHolds(toks[j], ws[k], L);
      }
      if (ok) out.push(i);
    }
  }
  return out;
}

// ---------- whose: "Sarah his wife", "Abraham's wife", "سارة امرأته" ----------
// The question asks "the wife of Abraham"; the text says it with a word that stands for Abraham: "his" before the
// question's word ("Abraham buried Sarah his wife", "As for Sarai thy wife" said to Abraham), or the Arabic ending on it
// ("امرأته", "ابنه"). That word is Abraham's: the name before it, past the one it stands by ("Sarah his wife": not
// Sarah). a.nameTok (set by lib/answer.js) says which words are names. Returns, for each term, the places of those words
// when they are the term's (Abraham's), and the set of all such places.
const POSS_EN = /^(his|her|their|thy|thine)$/;
const POSS_AR = /^(ه|ها|هم|هما|ك|كم)$/;
function owned(toks, a, pos) {
  const extra = a.terms.map(() => []); const at = new Set();
  if (!a.nameTok || a.terms.length < 2) return { extra, at };
  const isTerm = (w) => a.terms.some(t => forms(t).some(f => !f.includes(' ') && wordHolds(w, f, a.L)));
  const owner = (i) => {
    for (let j = i - 1; j >= 0 && j >= i - 12; j--) { if (j === i - 1 && a.nameTok(toks[j])) continue; if (a.nameTok(toks[j])) return j; }
    return -1;
  };
  const give = (i) => {
    const j = owner(i); if (j < 0) return;
    a.terms.forEach((t, k) => { if (pos[k].length && pos[k][0] >= 0 && forms(t).some(f => !f.includes(' ') && wordHolds(toks[j], f, a.L))) { extra[k].push(i); at.add(i); } });
  };
  if (a.L === 'en') { toks.forEach((w, i) => { if (POSS_EN.test(w) && toks[i + 1] && isTerm(toks[i + 1])) give(i); }); return { extra, at }; }
  // Arabic: a form of the question's word with "his" / "her" / "your" joined to it ("امراه" -> "امراته", "ابن" -> "ابنه")
  a.terms.forEach((t, k) => {
    for (const p of pos[k]) {
      if (p < 0) continue;
      const w = toks[p].replace(/^(و|ف|ب|ل)(?=...)/, '');
      if (forms(t).some(f => !f.includes(' ') && [f, f.replace(/ه$/, 'ت')].some(b => w.startsWith(b) && w !== f && POSS_AR.test(w.slice(b.length))))) give(p);
    }
  });
  return { extra, at };
}
// The question's pairs "R of X" (English: "the wife of Abraham", "the father of John"): the text may put X first
// ("Abraham's wife", "his wife"); and another name right after "R of" is another's R ("Milcah, the wife of Nahor,
// Abraham's brother"). Per term: 'of' when it stands to the next one as R to X, 's' as X to R ("Moses' brother").
const genCache = new WeakMap();
function genitives(a) {
  let g = genCache.get(a.terms);
  if (g) return g;
  const q = qflat(a.question).trim().split(' ');
  const raw = norm(a.question).replace(/[’‘`ʼ]/g, "'");
  g = a.terms.map((t, i) => {
    const u = a.terms[i + 1]; if (!u || a.L !== 'en' || t.at == null || u.at == null) return false;
    const b = q.slice(t.at + t.w.split(' ').length, u.at).join(' ');
    if (b === 'of' || b === 'of the') return 'of';
    return !b && !t.w.includes(' ') && new RegExp(`\\b${esc(t.w.replace(/'$/, ''))}'s? ${esc(u.w.split(' ')[0])}\\b`).test(raw) ? 's' : false;
  });
  genCache.set(a.terms, g);
  return g;
}
// How much of the question a text holds: { cov (0-1, rarer words weigh more), n (terms found), near (pairs of the
// question's neighbouring words found within three words of each other, in order) }. Terms carry their weight in .idf.
// implied: terms the text is about without naming them (the dictionary entry's own name: they stand by every other
// word); nearby: terms named only in the text's neighbourhood (the verses before: they count, but stand nowhere).
function cover(text, a, implied = [], bible = false, nearby = []) {
  const toks = flat(text).trim().split(' ');
  let got = 0, all = 0, n = 0; const pos = [];
  for (const t of a.terms) {
    const w = t.idf || 1; all += w;
    const p = implied.includes(t) ? [-1] : nearby.includes(t) ? [-2] : positions(toks, t, a.L, bible);
    pos.push(p);
    if (p.length) { got += w; n++; }
  }
  // ("his wife" said of Abraham stands where "Abraham" does)
  const own = owned(toks, a, pos);
  own.extra.forEach((e, k) => { if (e.length) pos[k] = pos[k].concat(e).sort((x, y) => x - y); });
  let near = 0;
  // as close as in the question, give or take a word (and the number that answers "how many" / "how old" may stand
  // between them: "Moses was an hundred and twenty years old when he died", "وكان موسى ابن مئة وعشرين سنة حين مات")
  const room = a.wh === 'howmany' || a.wh === 'howold' ? 4 : 0;
  const gap2 = (i, j) => Math.max(1, (a.terms[j].at ?? 1) - (a.terms[i].at ?? 0)) + 1 + room;
  const gap = (i) => gap2(i, i + 1);
  // term i at x and term j at y stand together as in the question: in its order, close; "the wife of Abraham" also as
  // "Abraham's wife" / "his wife" (X right before R; not "David his father": that is David), but not as "the wife of
  // Nahor, Abraham's brother" (another name after "of")
  const gen = genitives(a);
  const asked = (w) => a.terms.some(t => forms(t).some(f => !f.includes(' ') && wordHolds(w, f, a.L)));
  const another = (x, y) => !!a.nameTok && toks.slice(x + 1, y).some(w => a.nameTok(w) && !asked(w));
  const link = (i, j, x, y) => {
    const g = j === i + 1 && gen[i] === 'of';
    if (y > x && y - x <= gap2(i, j)) return !(g && another(x, y));
    return y >= 0 && ((g && x - y === 1) || (j === i + 1 && x === y && own.at.has(x)));
  };
  for (let i = 0; i + 1 < a.terms.length; i++) {
    const p1 = pos[i], p2 = pos[i + 1];
    // what the text is about without naming it (the dictionary entry's own name) stands by every word of the question
    // the text holds: "His father, Zacharias" in the entry on John the Baptist
    const at = (p) => p.length && p[0] !== -2;
    if ((p1[0] === -1 && at(p2)) || (p2[0] === -1 && at(p1))) { near++; continue; }
    // ("he", named in the verse before: half)
    if ((p1[0] === -2 && p2.length) || (p2[0] === -2 && p1.length)) { near += 0.5; continue; }
    // two words side by side in the question may stand the other way round ("Moses' brother": "the brother of Moses"); so
    // may the thing counted ("how many days did it rain": "it rained forty days")
    const flex = a.unit && (a.terms[i] === a.unit || a.terms[i + 1] === a.unit);
    const both = gap(i) - room <= 2 || flex;
    if (p1.some(x => x >= 0 && p2.some(y => link(i, i + 1, x, y) || (both && y >= 0 && x > y && x - y <= (flex ? gap(i) : 3))))) near++;
  }
  // the whole question's words in one run, in its order ("Saul the first king of Israel"): where that run is
  // (the words the text holds; those it is about stand anywhere)
  let chain = null;
  const real = a.terms.map((t, i) => i).filter(i => pos[i][0] !== -1);
  if (real.some(i => pos[i][0] === -2)) real.length = 0;
  if (a.terms.length >= 2 && near === a.terms.length - 1 && real.length) {
    for (const s of pos[real[0]]) {
      let x = s, lo = s, hi = s, ok = true;
      for (let k = 1; ok && k < real.length; k++) { const y = pos[real[k]].find(p => link(real[k - 1], real[k], x, p)); if (y == null) ok = false; else { x = y; lo = Math.min(lo, y); hi = Math.max(hi, y); } }
      if (ok) { chain = [lo, hi]; break; }
    }
  }
  return { cov: all ? got / all : 0, n, near, chain, toks, found: pos.map(p => p.length > 0) };
}

// The clause of each word of flat(text) (a comma, colon, semicolon or full stop starts the next): "Then when Jesus came,
// he found that he had lain in the grave four days" - "four days" is not said of Jesus. null when they do not line up.
function clauses(text) {
  const out = [];
  String(text).split(/[,;:.!?،؛؟]+/).forEach((part, i) => { const f = flat(part).trim(); if (f) for (const _ of f.split(' ')) out.push(i); });
  return out.length === flat(text).trim().split(' ').length ? out : null;
}

// ---------- numbers written in words ("nine hundred sixty and nine", "تسع مئة وتسعا وستين", "the third day") ----------
const EN_NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, score: 20, threescore: 60, fourscore: 80, hundred: 100, thousand: 1000,
  third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, twelfth: 12, fortieth: 40 };
const AR_NUM = { واحد: 1, اثنان: 2, اثنين: 2, اثنا: 2, اثني: 2, اثنتي: 2, اثنتا: 2, اثنتين: 2, اثنتان: 2, ثلاث: 3, ثلاثه: 3, اربع: 4, اربعه: 4, خمس: 5, خمسه: 5, ست: 6, سته: 6, سبع: 7, سبعه: 7, ثمان: 8, ثماني: 8, ثمانيه: 8, تسع: 9, تسعه: 9, عشر: 10, عشره: 10,
  عشرين: 20, عشرون: 20, ثلاثين: 30, ثلاثون: 30, اربعين: 40, اربعون: 40, خمسين: 50, خمسون: 50, ستين: 60, ستون: 60, سبعين: 70, سبعون: 70, ثمانين: 80, ثمانون: 80, تسعين: 90, تسعون: 90, ميه: 100, مايه: 100, ميتين: 200, ميتي: 200, ميتان: 200, الف: 1000, الفا: 1000, الفين: 2000,
  ثالث: 3, رابع: 4, خامس: 5, سادس: 6, سابع: 7, ثامن: 8, تاسع: 9, عاشر: 10 };
function numWord(tok, L) {
  if (/^\d+$/.test(tok)) return Number(tok);
  if (L === 'en') return EN_NUM[tok] || 0;
  for (const t of [tok, tok.replace(/^(و|ف|ب|ل)/, ''), tok.replace(/^(ال|وال|بال|لل)/, '')]) {
    if (AR_NUM[t]) return AR_NUM[t];
    const s = t.replace(/(ا|ه)$/, ''); if (AR_NUM[s]) return AR_NUM[s];
  }
  return 0;
}
// the numbers in a list of words: [{ value, at }] ("an hundred" = 100, "اثني عشر" = 12)
function numbersIn(toks, L) {
  const out = [];
  for (let i = 0; i < toks.length; i++) {
    let v = numWord(toks[i], L); if (!v) continue;
    const at = i; let total = 0, cur = 0;
    const take = (x) => { if (x === 100) cur = (cur || 1) * 100; else if (x === 1000) { total += (cur || 1) * 1000; cur = 0; } else cur += x; };
    take(v);
    while (i + 1 < toks.length) {
      const nx = toks[i + 1] === 'and' && i + 2 < toks.length ? 2 : 1;
      const w = numWord(toks[i + nx], L); if (!w) break;
      take(w); i += nx;
    }
    out.push({ value: total + cur, at, end: i });
  }
  return out;
}

// Everything the answer needs to know about a question.
function read(question, { book, chapter, verse, lang } = {}) {
  const L = lang === 'en' || lang === 'ar' ? lang : isAr(question) ? 'ar' : 'en';
  const refs = findRefs(question);
  const named = chapterNamed(question, L);
  if (named && !refs.some(r => r.book === named.book && r.chapter === named.chapter)) refs.unshift(named);
  const wh = whOf(question, L);
  let terms = termsOf(question, L);
  // "how old" asks with the word for age ("كم كان عمر موسى", "at what age"): it is the question's word, as "old" is,
  // not a word the answer must hold (the Bible says "Moses was an hundred and twenty years old", "ابن مئة وعشرين سنة")
  if (wh === 'howold') terms = terms.filter(t => !(L === 'ar' ? /^(عمر|سن|سنه)$/.test(arCore(t.w)) : /^(age|aged)$/.test(t.w)));
  // "why is the Virgin called Theotokos?", "لماذا تسمى …": the reason for a name is said without "called" ("since Christ
  // is God, the Virgin is the Mother of God")
  if (wh === 'why') terms = terms.filter(t => !(L === 'ar' ? /^(تسمي|يسمي|نسمي|سميت|تدعي|يدعي|ندعو|ندعوها|ندعوه|دعيت|تلقب|يلقب|نلقب|لقبت)$/.test(t.w) : /^(called|named|titled)$/.test(t.w) || (t.w === 'call' && /\bwhy (do|does|did) (we|you|they|christians|copts|the church|orthodox)\b/i.test(question))));
  return { question, L, wh, refs, book: bookNamed(question, L), terms, ctx: { book, chapter, verse } };
}

module.exports = { read, norm, normAr, flat, isAr, enStem, arCore, termsOf, holds, positions, owned, genitives, cover, clauses, numbersIn, hasNumber, hasCause, newNames, whOf, bookNamed, chapterNamed, arOrdinal, esc, BOOK_NAMES };
