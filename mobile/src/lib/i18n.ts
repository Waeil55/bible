import { churchAr, churchEn } from './i18n-church';
import { classroomAr, classroomEn } from './i18n-classroom';
import { homeAr, homeEn } from './i18n-home';
import { lookAr, lookEn } from './i18n-look';
import { playerAr, playerEn } from './i18n-player';
import { studyAr, studyEn } from './i18n-study';
import { ownerAr, ownerEn } from './i18n-owner';
import type { Lang } from './types';

const ar = {
  appName: 'الكتاب المقدس',
  bible: 'الكتاب المقدس', bibleTab: 'الكتاب', readings: 'القراءات', agpeya: 'الأجبية', ask: 'اسأل', more: 'المزيد',
  books: 'الأسفار', chapter: 'أصحاح', chapters: 'أصحاحات', ot: 'العهد القديم', nt: 'العهد الجديد', dc: 'الأسفار القانونية الثانية',
  prev: 'السابق', next: 'التالي', today: 'اليوم', loading: 'جارٍ التحميل…', retry: 'إعادة المحاولة', close: 'إغلاق', aiPicture: 'صورة بالذكاء الاصطناعي', anotherPicture: 'صورة أخرى', noPicture: 'بدون صورة', paintingPicture: 'جارٍ رسم الصورة…', pictureFailed: 'تعذّر رسم الصورة الآن. حاول مرة أخرى بعد قليل.', versesInPicture: 'الآيات في الصورة', fromVerse: 'من الآية', toVerse: 'إلى الآية', aboutPage: 'عن هذه الصفحة', askAboutPage: 'اسأل عن هذه الصفحة', pageQ1: 'اشرح لي ما في هذه الصفحة', pageQ2: 'لخّص لي هذه الصفحة', pageQ3: 'ما الدرس الروحي هنا؟', cancel: 'إلغاء', save: 'حفظ', delete: 'حذف', done: 'تم', ok: 'حسنًا',
  offlineError: 'تعذر التحميل. تحقق من الاتصال ثم أعد المحاولة.',
  // verse actions
  explanation: 'التفسير', explainVerse: 'تفسير هذه الآية', wholeChapter: 'تفسير الأصحاح كله', share: 'مشاركة', copy: 'نسخ', copied: 'تم النسخ',
  bookmark: 'علامة', bookmarked: 'محفوظة', highlight: 'تظليل', note: 'ملاحظة', notePh: 'اكتب ملاحظتك…', askVerse: 'اسأل عن هذه الآية', askVerseQ: 'اشرح لي الآية {v} من {b} {c}', listen: 'استمع', stop: 'إيقاف',
  noExplanation: 'لا يوجد تفسير منفصل لهذه الآية عند هذا الأب.', explainedWith: 'يشرح الأب هذه الآية مع الآيات {r}', arabicOnly: 'هذا التفسير منشور بالعربية فقط. النص العربي:', enNotMarked: 'النسخة الإنجليزية لا تفصل هذه الآية وحدها (تجدها في تفسير الأصحاح كله). النص العربي لهذه الآية:',
  bookIntro: 'مقدمة السفر', source: 'المصدر',
  // readings
  katameros: 'القراءات اليومية', synaxarium: 'السنكسار', copticEra: 'ش', approx: 'قراءات اليوم القبطي نفسه من سنة أخرى', noReadings: 'لا توجد قراءات لهذا اليوم.', noSaints: 'لا يوجد سنكسار لهذا اليوم.',
  // agpeya
  agpeyaSub: 'كتاب صلوات السواعي في الكنيسة القبطية الأرثوذكسية', nowHour: 'الصلاة المناسبة الآن', contents: 'المحتويات',
  // helper
  helperTitle: 'المساعد الكتابي', helperIntro: 'اسأل أي سؤال عن الكتاب المقدس. الإجابة من تفاسير الآباء المحفوظة في التطبيق، مع ذكر المرجع لكل نقطة، وتعمل بدون إنترنت.',
  askPh: 'اكتب سؤالك…', thinking: 'يبحث في التفاسير…', send: 'إرسال', newChat: 'محادثة جديدة',
  chips: ['ما معنى «أنا هو الكرمة الحقيقية»؟', 'كيف يشرح الآباء مثل الابن الضال؟', 'ما هي التطويبات في متى 5؟', 'لماذا قبل الله تقدمة هابيل؟'],
  // more
  search: 'البحث', saved: 'المحفوظات', plan: 'خطة القراءة', library: 'المكتبة', dictionary: 'قاموس الكتاب المقدس', settings: 'الإعدادات', profile: 'الملف الشخصي', about: 'عن التطبيق',
  // search
  searchPh: 'ابحث في الكتاب المقدس…', inBible: 'نص الكتاب', inExplanations: 'التفاسير', all: 'الكل', results: '{n|نتيجة|نتيجتان|نتائج|نتيجة}', noResults: 'لا توجد نتائج.', searchHint: 'اكتب كلمات (كلها لازم تظهر في الآية)، أو عبارة بين علامتي «».',
  // saved
  bookmarks: 'العلامات', highlights: 'التظليلات', notes: 'الملاحظات', nothingSaved: 'لا يوجد شيء محفوظ بعد. اضغط على آية لتضع علامة أو تظليلًا أو ملاحظة.',
  // plan
  planIntro: 'اختر خطة، وسيحسب التطبيق قراءة كل يوم من تاريخ البدء.', planYear: 'الكتاب المقدس في سنة', planAll: 'الكتاب المقدس كاملًا مع الأسفار القانونية الثانية في سنة',
  planNT: 'العهد الجديد في 90 يومًا', planGospels: 'الأناجيل في 30 يومًا', planPs: 'المزامير والأمثال في شهر', planSize: '{c|أصحاح|أصحاحان|أصحاحات|أصحاحًا} · {d|يوم|يومان|أيام|يومًا}', planTorah: 'أسفار موسى الخمسة في شهرين', planWisdom: 'أسفار الحكمة في 90 يومًا', planPaul: 'رسائل القديس بولس في 40 يومًا', planProphets: 'الأنبياء في 120 يومًا', days: 'يومًا',
  startDate: 'تاريخ البدء', progress: 'التقدم {p}%', readCount: '{r} من {n} أصحاحًا مقروءًا', behind: 'متأخر {n|يومًا|يومين|أيام|يومًا}', todayReading: 'قراءة اليوم', missed: 'أيام فاتتك', upcoming: 'الأيام التالية',
  dayOf: 'اليوم {d} من {n}', continueRead: 'تابع القراءة', allDays: 'كل أيام الخطة', planDone: 'أكملت الخطة! المجد لله.', restart: 'ابدأ من جديد', stopPlan: 'إنهاء الخطة',
  autoNote: 'يُعلَّم الأصحاح كمقروء تلقائيًا عندما تصل إلى آخره.', week: 'الأسبوع {w}', startToday: 'اليوم', startTomorrow: 'غدًا', notStarted: 'تبدأ الخطة يوم {d}.',
  // settings
  appLanguage: 'لغة التطبيق', language: 'اللغة', sameLang: 'لغة واحدة للتطبيق كله', sameLangHint: 'القراءة والتفسير والقوائم والإجابات باللغة نفسها. أطفئه لتختار لكل منها لغته.', readLanguage: 'لغة القراءة', theme: 'المظهر', thClassic: 'كلاسيكي', thLight: 'فاتح', thDark: 'داكن', thSystem: 'حسب الجهاز',
  textSize: 'حجم نص القراءة', appTextSize: 'حجم نص التطبيق كله', verseNumbers: 'أرقام الآيات', preferredPastor: 'الأب المفضل للتفسير', explanationLang: 'لغة التفسير',
  onboardingTitle: 'مرحبًا بك في Ask Holy Bible', onboardingSubtitle: 'اختر لغة التطبيق وخط القراءة وحجم النص. يمكنك تغييرها لاحقًا من الإعدادات.', setupFont: 'اختر خط القراءة', setupAppSize: 'حجم نص التطبيق', setupPreview: 'معاينة القراءة', setupContinue: 'ابدأ القراءة', setupSaveFailed: 'تعذر حفظ اختياراتك. تحقق من مساحة الجهاز ثم حاول مرة أخرى.',
  offline: 'القراءة بدون إنترنت', offlineSize: 'المحفوظ على الجهاز: {s}', downloadBible: 'تنزيل الكتاب المقدس كاملًا', downloading: 'جارٍ التنزيل {p}%', clearCache: 'مسح المحفوظ',
  // profile & auth
  signIn: 'تسجيل الدخول', signUp: 'إنشاء حساب', signOut: 'تسجيل الخروج', email: 'البريد الإلكتروني', password: 'كلمة المرور', name: 'الاسم', forgotPassword: 'نسيت كلمة المرور؟', verifySent: 'تم إنشاء الحساب. أرسلنا رسالة تأكيد إلى بريدك؛ إن لم تجدها فابحث في الرسائل غير المرغوب فيها.', verifyFailed: 'تم إنشاء الحساب، لكن تعذّر إرسال رسالة التأكيد:', resendVerify: 'إعادة إرسال رسالة التأكيد', notVerified: 'البريد لم يُؤكَّد بعد', resetSent: 'أرسلنا رسالة إلى بريدك لتعيين كلمة مرور جديدة.',
  guest: 'زائر', localProfile: 'ملفك محفوظ على هذا الجهاز.', cloudProfile: 'متزامن مع حسابك على كل أجهزتك.', cloudOff: 'كل ما تحفظه يبقى على هذا الهاتف.',
  checkEmail: 'تم إنشاء الحساب. افتح الرسالة في بريدك لتأكيده ثم سجّل الدخول.', yourStats: 'نشاطك', chaptersRead: 'أصحاحات مقروءة', versesSaved: 'آيات محفوظة', readingsOpened: 'قراءات يومية',
  recentChapters: 'آخر ما قرأت', recentReadings: 'آخر القراءات اليومية', preferences: 'التفضيلات', editProfile: 'تعديل الملف', syncNow: 'مزامنة الآن', synced: 'تمت المزامنة', joined: 'منذ {d}',
  // share
  shareVerse: 'مشاركة الآية', shareImage: 'مشاركة الصورة', saveToPhotos: 'حفظ في الصور', savedToPhotos: 'تم الحفظ في الصور', shareTo: 'شارك على', moreApps: 'تطبيقات أخرى', shareAppNotInstalled: 'تطبيق {app} غير مثبت.', sharePastePicture: 'نُسخت الصورة: الصقها في منشورك على {app}.', sharePickPicture: 'حُفظت الصورة في الصور: اخترها في {app}.', sharePickApp: 'اختر {app} من القائمة.', shareWordsCopied: 'نُسخ نص الآية: الصقه تحت الصورة في {app}.',
  // today
  greeting: 'سلام ونعمة', greetingName: 'سلام ونعمة يا {name}', verseOfDay: 'آية اليوم', read: 'اقرأ', explain: 'التفسير', streakDays: 'سلسلة القراءة: {n|يوم|يومان|أيام|يومًا}', noStreak: 'ابدأ سلسلة القراءة اليوم',
  choosePlan: 'اختر خطة قراءة', todaysReadings: 'قراءات اليوم', saintOfDay: 'سنكسار اليوم', carryOn: 'تابع الاستماع', listenNow: 'استمع الآن',
  // listen
  listenTab: 'استمع', media: 'الألحان والعظات', mediaSub: 'ألحان الكنيسة القبطية وعظات آبائها', tracks: '{n|مقطع|مقطعان|مقاطع|مقطعًا}', playAll: 'تشغيل الكل', shuffle: 'عشوائي',
  nowPlaying: 'يُشغَّل الآن', speed: 'السرعة', sleepTimer: 'إيقاف تلقائي', sleepOff: 'بدون', sleepEnd: 'نهاية المقطع', minutesN: '{n|دقيقة|دقيقتان|دقائق|دقيقة}',
  upNext: 'التالي', play: 'تشغيل', pause: 'إيقاف مؤقت',
  versions: 'الترجمات', versionsSub: 'اختر الكتاب المقدس الذي تقرؤه، ويمكنك أن تضيف ترجمة ثانية تظهر تحت كل آية. العربية والإنجليزية مع تفاسير الآباء؛ الترجمات الأخرى نصوص عامة أو مرخصة للنشر الحر.', withExplanations: 'مع التفاسير', withAudio: 'مع تسجيل صوتي',
  notInVersion: 'هذا السفر غير موجود في هذه الترجمة.', readInOwn: 'اقرأه بالعربية أو الإنجليزية', lineSpacing: 'تباعد الأسطر', keepAwake: 'إبقاء الشاشة مضاءة', readMode: 'وضع القراءة', exitReadMode: 'الخروج من وضع القراءة',
  autoScroll: 'تمرير تلقائي', slower: 'أبطأ', faster: 'أسرع', readerSettings: 'إعدادات القراءة',
  chats: 'المحادثات', recentChats: 'آخر المحادثات', allChats: 'كل المحادثات', noChats: 'لا توجد محادثات محفوظة بعد.', chatsNote: 'تُحفظ المحادثات على هذا الجهاز فقط.', deleteAllChats: 'حذف كل المحادثات', stopAnswer: 'إيقاف الإجابة', answerStopped: 'توقفت الإجابة.', answerCut: 'انقطع الاتصال قبل أن تكتمل الإجابة.',
  explainMore: 'اشرح أكثر', readPassage: 'اقرأ النص', tryAgain: 'حاول مرة أخرى',
  offlineSub: 'احفظ ما تريد على هذا الجهاز ليُفتح بدون إنترنت. ما فتحته من قبل محفوظ بالفعل.', wifiNote: 'يُفضَّل التنزيل عبر شبكة Wi-Fi.', offlineWeb: 'الحفظ للقراءة بدون إنترنت متاح في تطبيق الجوال.',
  packBible: 'الكتاب المقدس بالعربية والإنجليزية', packExplanations: 'تفاسير الآباء لكل الأسفار', packAgpeya: 'الأجبية', packSynaxarium: 'السنكسار لكل أيام السنة', packReadings: 'القراءات اليومية لسنة من اليوم', packTranslation: 'الترجمة: {name}',
  aboutMB: 'حوالي {n} ميجابايت', keptPct: 'محفوظ {p}%', download: 'تنزيل', stopDownload: 'إيقاف', removePack: 'حذف', allKept: 'محفوظ بالكامل', shareAll: 'مشاركة الكل', licence: 'الترخيص', cantPlay: 'تعذر تشغيل هذا التسجيل.', langCop: 'قبطي', langAr: 'عربي', langEn: 'إنجليزي',
  downloadApp: 'حمّل تطبيق Ask Holy Bible', cardStyle: 'شكل البطاقة', photoPermission: 'اسمح للتطبيق بحفظ الصور من الإعدادات.', instagramHint: 'اختر Instagram أو TikTok من قائمة المشاركة.',
  // library & dictionary
  libraryIntro: 'كتب كنسية من موقع الأنبا تكلا هيمانوت، وبالإنجليزية كتب الآباء وأكثر من 150 كتابًا كلاسيكيًا حر الحقوق.', filterPh: 'ابحث…', nChapters: '{n|فصل|فصلان|فصول|فصلًا}', openSource: 'المصدر الأصلي', entries: '{n|كلمة|كلمتان|كلمات|كلمة}', dictPh: 'ابحث عن كلمة…',
  // about
  aboutText: 'الكتاب المقدس بالعربية والإنجليزية مع تفاسير آباء الكنيسة القبطية الأرثوذكسية المصرية لكل أصحاح وآية، والقراءات اليومية (القطمارس) والسنكسار والأجبية ومكتبة كنسية وقاموس الكتاب المقدس. المساعد يجيب من التفاسير المحفوظة في التطبيق فقط ويذكر مصدر كل نقطة.',
  sources: 'المصادر', website: 'الموقع', version: 'الإصدار', notFound: 'هذه الصفحة غير موجودة.', goHome: 'الذهاب إلى الكتاب المقدس',
  // privacy, AI consent, account
  aiTitle: 'إجابات يكتبها الذكاء الاصطناعي',
  aiBody: 'لكتابة إجابة كاملة يُرسَل سؤالك والأصحاح الذي تقرؤه وهذه المحادثة إلى خادم المساعد، حيث يكتب مزوّد الذكاء الاصطناعي الذي اختاره مالك التطبيق الإجابة من التفاسير المحفوظة. لا يُرسَل اسمك ولا بريدك. إن لم تسمح، يجيب المساعد على الهاتف من التفاسير المحفوظة فقط. يمكنك تغيير ذلك من الإعدادات.',
  aiAllow: 'السماح', aiDeny: 'عدم السماح',
  aiNote: 'يُرسَل سؤالك إلى خادم المساعد ومزوّد الذكاء الاصطناعي الذي اختاره مالك التطبيق لكتابة إجابة كاملة. عند الإيقاف يجيب المساعد على الهاتف من التفاسير المحفوظة فقط.',
  privacy: 'سياسة الخصوصية', contact: 'تواصل معنا', support: 'المساعدة والدعم',
  deleteAccount: 'حذف الحساب', deleteAccountQ: 'هل تريد حذف حسابك وكل ما تمت مزامنته معه نهائيًا؟ ما هو محفوظ على هذا الهاتف يبقى.', accountDeleted: 'تم حذف الحساب.',
  aiWaitPainter: 'ينتظر رسامًا متاحًا…', pictureBusy: 'رسامو الصور بالذكاء الاصطناعي مشغولون الآن، فوضعنا لك صورة مسيحية. جرّب صورة بالذكاء الاصطناعي بعد قليل.',
  closePlayer: 'إغلاق المشغل', minimizePlayer: 'تصغير المشغل', expandPlayer: 'تكبير المشغل',
  stepSearch: 'يبحث عن الآيات…', stepRead: 'يقرأ ما كتبه الآباء…', stepWrite: 'يكتب الإجابة…', stepWake: 'يتصل بالمساعد… قد تستغرق الإجابة الأولى حتى دقيقة.', askNext: 'اسأل أيضًا', simpler: 'أبسط', simplerQ: 'اشرح لي الإجابة السابقة بكلمات أبسط.', inEnglish: 'بالإنجليزية', inArabic: 'بالعربية', toEnglishQ: 'اكتب الإجابة السابقة بالإنجليزية.', toArabicQ: 'اكتب الإجابة السابقة بالعربية.', answerStyle: 'أسلوب الإجابة', styleSimple: 'مبسّط', styleNormal: 'عادي', styleDeep: 'دراسة أعمق', searchChats: 'ابحث في المحادثات…', pin: 'تثبيت', unpin: 'إلغاء التثبيت', shareChat: 'مشاركة المحادثة', you: 'أنت', noChatFound: 'لا توجد محادثة بهذه الكلمات.', reflectVerse: 'تأمل وصلاة', reflectQ: 'اكتب لي تأملًا روحيًا قصيرًا في {b} {c}: {v} من تفسير الآباء، ثم صلاة قصيرة نابعة منها.', relatedVerses: 'آيات مرتبطة', compareFathers: 'خلاصة تفسير الآباء', compareQ: 'اجمع لي ما يقوله الآباء في تفسير {b} {c}: {v} في شرح واحد غني: معنى الآية، والنور الذي يضيفه كل منهم.', summarizeChapter: 'ملخص الأصحاح', summaryQ: 'لخّص لي {b} {c}: أحداثه وتعاليمه الرئيسية والآيات المفتاحية فيه، من تفسير الآباء.', quizChapter: 'اختبر نفسك', quizTitle: 'اختبار: {b} {c}', quizMaking: 'يكتب الأسئلة من نص الأصحاح…', quizScore: 'نتيجتك: {s} من {n}', quizNext: 'السؤال التالي', quizAgain: 'أسئلة جديدة', quizSeeScore: 'النتيجة', quizRight: 'إجابة صحيحة!', quizWrong: 'الإجابة الصحيحة:', quizOf: 'السؤال {i} من {n}', readVerse: 'اقرأ الآية', quizPerfect: 'ممتاز! أجبت عن كل الأسئلة إجابة صحيحة.', quizGood: 'أحسنت! راجع الآيات التي فاتتك.', quizTry: 'اقرأ الأصحاح مرة أخرى، ثم جرّب أسئلة جديدة.', needsAi: 'هذه الأداة تعمل بالذكاء الاصطناعي من خلال المساعد على الإنترنت. اسمح بذلك، أو حاول مرة أخرى بعد قليل.', noVersesFound: 'لم يُعثر على آيات. جرّب كلمات أخرى.', versesFor: 'آيات عن: {q}', relatedTo: 'آيات مرتبطة بـ {r}', byWords: 'بالكلمات', byMeaning: 'بالمعنى', meaningPh: 'صف ما تحتاجه… مثلًا: أنا خائف من المستقبل', meaningHint: 'اكتب موضوعًا أو شعورًا أو حاجة بكلماتك، فيجد لك المساعد الآيات التي تتكلم عنه.', reflectToday: 'تأمل', explainReadings: 'اشرح قراءات اليوم', readingsQ: 'اشرح لي قراءات اليوم (القطمارس): ماذا تقول كل قراءة، وما الرابط بينها، وما الرسالة الروحية لنا اليوم؟', saintsToday: 'عن قديسي اليوم', saintsQ: 'احكِ لي عن قديسي اليوم في السنكسار، وما الذي نتعلمه من سيرتهم.', askWord: 'اسأل عن هذه الكلمة', wordQ: 'اشرح لي «{w}» في الكتاب المقدس: معناها، وأين تأتي، ومعناها الروحي.', memorize: 'احفظ الآيات', memorizeHint: 'اختر آية من علاماتك، ثم أخفِ كلماتها شيئًا فشيئًا حتى تحفظها غيبًا.', hideMore: 'أخفِ كلمات أكثر', showAll: 'أظهر الكل', memLevel: 'المستوى {n} من 4', tapReveal: 'المس كلمة مخفية لتظهرها.', knowIt: 'حفظتها', noMemorize: 'ضع علامة على آيات (من قائمة الآية) لتحفظها هنا.', memorized: 'محفوظة', christianPicture: 'صورة مسيحية', newScene: 'صورة جديدة', aiWait: 'ينتظر دوره… حوالي {s} ثانية', aiWaitShort: 'يرسم الصورة الآن…', pictureHint: 'صورة مرسومة في التطبيق، أو صورة بالذكاء الاصطناعي تناسب الآية.', aiTools: 'أدوات الدراسة الذكية', toolsHint: 'أسئلة واختبارات وتأملات من الكتاب المقدس وتفسير الآباء.',
  ...churchAr,
  ...classroomAr,
  ...ownerAr,
  ...homeAr,
  ...studyAr,
  ...playerAr,
  ...lookAr,
};

type Strings = typeof ar;

const en: Strings = {
  appName: 'Ask Holy Bible',
  bible: 'Bible', bibleTab: 'Bible', readings: 'Readings', agpeya: 'Agpeya', ask: 'Ask', more: 'More',
  books: 'Books', chapter: 'Chapter', chapters: 'chapters', ot: 'Old Testament', nt: 'New Testament', dc: 'Deuterocanonical',
  prev: 'Previous', next: 'Next', today: 'Today', loading: 'Loading…', retry: 'Try again', close: 'Close', aiPicture: 'AI picture', anotherPicture: 'Another picture', noPicture: 'No picture', paintingPicture: 'Painting the picture…', pictureFailed: 'The picture could not be made now. Try again in a moment.', versesInPicture: 'Verses in the picture', fromVerse: 'From verse', toVerse: 'To verse', aboutPage: 'About this page', askAboutPage: 'Ask about this page', pageQ1: 'Explain what is on this page', pageQ2: 'Sum up this page for me', pageQ3: 'What is the spiritual lesson here?', cancel: 'Cancel', save: 'Save', delete: 'Delete', done: 'Done', ok: 'OK',
  offlineError: 'Could not load. Check the connection and try again.',
  explanation: 'Explanation', explainVerse: 'Explanation of this verse', wholeChapter: 'Whole chapter', share: 'Share', copy: 'Copy', copied: 'Copied',
  bookmark: 'Bookmark', bookmarked: 'Bookmarked', highlight: 'Highlight', note: 'Note', notePh: 'Write your note…', askVerse: 'Ask about this verse', askVerseQ: 'Explain verse {v} of {b} {c}', listen: 'Listen', stop: 'Stop',
  noExplanation: 'This pastor has no separate explanation of this verse.', explainedWith: 'The pastor explains this verse together with verses {r}', arabicOnly: "This pastor's explanation is published in Arabic only. The Arabic text:", enNotMarked: "The English edition does not mark this verse separately (it is in the explanation of the whole chapter). The pastor's Arabic text for this verse:",
  bookIntro: 'Book introduction', source: 'Source',
  katameros: 'Daily readings', synaxarium: 'Synaxarium', copticEra: 'A.M.', approx: 'Readings of the same Coptic day from another year', noReadings: 'No readings for this day.', noSaints: 'No Synaxarium for this day.',
  agpeyaSub: 'The Coptic Orthodox book of hours', nowHour: 'The prayer for this hour', contents: 'Contents',
  helperTitle: 'Bible Helper', helperIntro: "Ask anything about the Bible. Answers come from the pastors' explanations stored in the app, with a source for each point, and work offline.",
  askPh: 'Ask anything…', thinking: 'Searching the explanations…', send: 'Send', newChat: 'New chat',
  chips: ['What does "I am the true vine" mean?', 'How do the Fathers explain the prodigal son?', 'What are the Beatitudes in Matthew 5?', "Why did God accept Abel's offering?"],
  search: 'Search', saved: 'Saved', plan: 'Reading plan', library: 'Library', dictionary: 'Bible Dictionary', settings: 'Settings', profile: 'Profile', about: 'About',
  searchPh: 'Search the Bible…', inBible: 'Bible text', inExplanations: 'Explanations', all: 'All', results: '{n|result|results}', noResults: 'No results.', searchHint: 'Type words (all must appear in the verse), or a phrase in quotes.',
  bookmarks: 'Bookmarks', highlights: 'Highlights', notes: 'Notes', nothingSaved: 'Nothing saved yet. Tap a verse to bookmark, highlight or add a note.',
  planIntro: "Choose a plan; the app works out each day's reading from the start date.", planYear: 'The Bible in a year', planAll: 'The whole Bible with the deuterocanon in a year',
  planNT: 'The New Testament in 90 days', planGospels: 'The Gospels in 30 days', planPs: 'Psalms and Proverbs in a month', planSize: '{c|chapter|chapters} · {d|day|days}', planTorah: 'The five books of Moses in two months', planWisdom: 'The wisdom books in 90 days', planPaul: "St. Paul's epistles in 40 days", planProphets: 'The Prophets in 120 days', days: 'days',
  startDate: 'Start date', progress: 'Progress {p}%', readCount: '{r} of {n} chapters read', behind: '{n|day|days} behind', todayReading: "Today's reading", missed: 'Days you missed', upcoming: 'Next days',
  dayOf: 'Day {d} of {n}', continueRead: 'Continue reading', allDays: 'All days of the plan', planDone: 'Plan complete! Glory to God.', restart: 'Start again', stopPlan: 'End plan',
  autoNote: 'A chapter is ticked automatically when you reach its end.', week: 'Week {w}', startToday: 'Today', startTomorrow: 'Tomorrow', notStarted: 'The plan starts on {d}.',
  appLanguage: 'App language', language: 'Language', sameLang: 'One language for the whole app', sameLangHint: 'Reading, explanations, menus and answers in the same language. Turn it off to choose each one.', readLanguage: 'Reading language', theme: 'Theme', thClassic: 'Classic', thLight: 'Light', thDark: 'Dark', thSystem: 'Device',
  textSize: 'Bible reading text size', appTextSize: 'App text size', verseNumbers: 'Verse numbers', preferredPastor: 'Preferred pastor', explanationLang: 'Explanation language',
  onboardingTitle: 'Welcome to Ask Holy Bible', onboardingSubtitle: 'Choose your app language, reading font and text size. You can change them later in Settings.', setupFont: 'Choose a reading font', setupAppSize: 'App text size', setupPreview: 'Reading preview', setupContinue: 'Start reading', setupSaveFailed: 'Your choices could not be saved. Check your device storage and try again.',
  offline: 'Offline reading', offlineSize: 'Kept on this phone: {s}', downloadBible: 'Download the whole Bible', downloading: 'Downloading {p}%', clearCache: 'Clear what is kept',
  signIn: 'Sign in', signUp: 'Create account', signOut: 'Sign out', email: 'Email', password: 'Password', name: 'Name', forgotPassword: 'Forgot password?', verifySent: 'Account created. We sent a confirmation email; if you cannot find it, look in Spam.', verifyFailed: 'Account created, but the confirmation email could not be sent:', resendVerify: 'Resend confirmation email', notVerified: 'Email not confirmed yet', resetSent: 'We sent you an email to set a new password.',
  guest: 'Guest', localProfile: 'Your profile is kept on this phone.', cloudProfile: 'Synced with your account on all your devices.', cloudOff: 'Everything you save is kept on this phone.',
  checkEmail: 'Account created. Open the email we sent to confirm it, then sign in.', yourStats: 'Your activity', chaptersRead: 'Chapters read', versesSaved: 'Verses saved', readingsOpened: 'Daily readings',
  recentChapters: 'Recently read', recentReadings: 'Recent daily readings', preferences: 'Preferences', editProfile: 'Edit profile', syncNow: 'Sync now', synced: 'Synced', joined: 'Since {d}',
  shareVerse: 'Share verse', shareImage: 'Share picture', saveToPhotos: 'Save to Photos', savedToPhotos: 'Saved to Photos', shareTo: 'Share to', moreApps: 'More apps', shareAppNotInstalled: '{app} is not installed.', sharePastePicture: 'Picture copied: paste it into your {app} post.', sharePickPicture: 'Picture saved to Photos: pick it in {app}.', sharePickApp: 'Choose {app} in the list.', shareWordsCopied: 'The verse words are copied: paste them under the picture in {app}.',
  greeting: 'Grace and peace', greetingName: 'Grace and peace, {name}', verseOfDay: 'Verse of the day', read: 'Read', explain: 'Explanation', streakDays: '{n}-day reading streak', noStreak: 'Start a reading streak today',
  choosePlan: 'Choose a reading plan', todaysReadings: "Today's readings", saintOfDay: "Today's Synaxarium", carryOn: 'Carry on listening', listenNow: 'Listen now',
  listenTab: 'Listen', media: 'Hymns and sermons', mediaSub: 'Coptic Church hymns and sermons of her Fathers', tracks: '{n|track|tracks}', playAll: 'Play all', shuffle: 'Shuffle',
  nowPlaying: 'Now playing', speed: 'Speed', sleepTimer: 'Sleep timer', sleepOff: 'Off', sleepEnd: 'End of track', minutesN: '{n} min',
  upNext: 'Up next', play: 'Play', pause: 'Pause',
  versions: 'Translations', versionsSub: 'Choose the Bible you read, and if you like a second version to show under each verse. Arabic and English come with the Fathers’ explanations; the other translations are public-domain or openly licensed texts.', withExplanations: 'with explanations', withAudio: 'with audio',
  notInVersion: 'This book is not in this translation.', readInOwn: 'Read it in Arabic or English', lineSpacing: 'Line spacing', keepAwake: 'Keep the screen on', readMode: 'Read mode', exitReadMode: 'Leave read mode',
  autoScroll: 'Auto-scroll', slower: 'Slower', faster: 'Faster', readerSettings: 'Reading settings',
  chats: 'Conversations', recentChats: 'Recent conversations', allChats: 'All conversations', noChats: 'No saved conversations yet.', chatsNote: 'Conversations are kept on this device only.', deleteAllChats: 'Delete all conversations', stopAnswer: 'Stop the answer', answerStopped: 'The answer was stopped.', answerCut: 'The connection was lost before the answer was finished.',
  explainMore: 'Explain more', readPassage: 'Read the passage', tryAgain: 'Try again',
  offlineSub: 'Keep what you want on this device to open with no connection. Whatever you have opened before is kept already.', wifiNote: 'Downloading over Wi-Fi is best.', offlineWeb: 'Keeping texts for offline reading is available in the phone app.',
  packBible: 'The Bible in Arabic and English', packExplanations: 'The Fathers’ explanations of every book', packAgpeya: 'The Agpeya', packSynaxarium: 'The Synaxarium for every day of the year', packReadings: 'The daily readings for a year from today', packTranslation: 'Translation: {name}',
  aboutMB: 'about {n} MB', keptPct: '{p}% kept', download: 'Download', stopDownload: 'Stop', removePack: 'Remove', allKept: 'All kept', shareAll: 'Share all', licence: 'Licence', cantPlay: 'This recording could not be played.', langCop: 'Coptic', langAr: 'Arabic', langEn: 'English',
  downloadApp: 'Download Ask Holy Bible', cardStyle: 'Card style', photoPermission: 'Allow the app to save photos in Settings.', instagramHint: 'Choose Instagram or TikTok in the share menu.',
  libraryIntro: 'Church books from st-takla.org, the Church Fathers, and more than 150 classics free of copyright.', filterPh: 'Filter…', nChapters: '{n|chapter|chapters}', openSource: 'Original source', entries: '{n|entry|entries}', dictPh: 'Find a word…',
  aboutText: "The Holy Bible in Arabic and English with the explanations of Egyptian Coptic Orthodox pastors for every chapter and verse, the daily readings (Katameros), the Synaxarium, the Agpeya, a church library and a Bible dictionary. The helper answers only from the explanations stored in the app and names the source of every point.",
  sources: 'Sources', website: 'Website', version: 'Version', notFound: 'This page does not exist.', goHome: 'Go to the Bible',
  aiTitle: 'AI-written answers',
  aiBody: 'To write a full answer, your question, the chapter you are reading and this conversation are sent to the helper server, where the AI provider selected by the app owner writes the answer from the stored explanations. Your name and email are never sent. If you do not allow it, the helper answers on the phone from the stored explanations only. You can change this in Settings.',
  aiAllow: 'Allow', aiDeny: "Don't allow",
  aiNote: 'Your question goes to the helper server and the AI provider selected by the app owner to write a full answer. When off, the helper answers on the phone from the stored explanations only.',
  privacy: 'Privacy policy', contact: 'Contact us', support: 'Help and support',
  deleteAccount: 'Delete account', deleteAccountQ: 'Delete your account and everything synced to it for good? What is saved on this phone stays.', accountDeleted: 'Your account was deleted.',
  aiWaitPainter: 'Waiting for a free painter…', pictureBusy: 'The AI painters are busy right now, so here is a Christian picture. Try an AI picture again in a little while.',
  closePlayer: 'Close the player', minimizePlayer: 'Minimize the player', expandPlayer: 'Show the player',
  stepSearch: 'Finding the verses…', stepRead: 'Reading what the pastors wrote…', stepWrite: 'Writing the answer…', stepWake: 'Connecting to the helper… the first answer can take up to a minute.', askNext: 'Ask next', simpler: 'Simpler', simplerQ: 'Explain the answer above in simpler words.', inEnglish: 'In English', inArabic: 'In Arabic', toEnglishQ: 'Give the answer above in English.', toArabicQ: 'Give the answer above in Arabic.', answerStyle: 'Answer style', styleSimple: 'Simple', styleNormal: 'Normal', styleDeep: 'Deep study', searchChats: 'Search conversations…', pin: 'Pin', unpin: 'Unpin', shareChat: 'Share conversation', you: 'You', noChatFound: 'No conversation has these words.', reflectVerse: 'Reflect & pray', reflectQ: 'Write me a short spiritual reflection on {b} {c}:{v} from the Fathers’ explanation, then a short prayer that comes from it.', relatedVerses: 'Related verses', compareFathers: 'The Fathers’ insights', compareQ: 'Bring together what the pastors teach about {b} {c}:{v} into one rich explanation: its meaning, and the light each one adds.', summarizeChapter: 'Chapter summary', summaryQ: 'Summarize {b} {c}: its main events, teachings and key verses, from the Fathers’ explanation.', quizChapter: 'Quiz me', quizTitle: 'Quiz: {b} {c}', quizMaking: 'Writing questions from the chapter…', quizScore: 'Your score: {s} of {n}', quizNext: 'Next question', quizAgain: 'New questions', quizSeeScore: 'See score', quizRight: 'Correct!', quizWrong: 'The answer:', quizOf: 'Question {i} of {n}', readVerse: 'Read the verse', quizPerfect: 'Excellent! Every answer was right.', quizGood: 'Well done! Look again at the verses you missed.', quizTry: 'Read the chapter again, then try new questions.', needsAi: 'This tool uses the online helper’s AI. Allow it, or try again in a little while.', noVersesFound: 'No verses found. Try other words.', versesFor: 'Verses about: {q}', relatedTo: 'Related to {r}', byWords: 'By words', byMeaning: 'By meaning', meaningPh: 'Describe what you need… e.g. I am afraid of the future', meaningHint: 'Write a subject, a feeling or a need in your own words, and the helper finds the verses that speak to it.', reflectToday: 'Reflect', explainReadings: 'Explain today’s readings', readingsQ: 'Explain today’s readings (Katameros): what each reading says, how they connect, and the spiritual message for us today.', saintsToday: 'About today’s saints', saintsQ: 'Tell me about today’s saints in the Synaxarium and what we learn from their lives.', askWord: 'Ask about this word', wordQ: 'Explain “{w}” in the Bible: its meaning, where it appears, and its spiritual meaning.', memorize: 'Memorize verses', memorizeHint: 'Choose one of your bookmarked verses, then hide its words little by little until you know it by heart.', hideMore: 'Hide more words', showAll: 'Show all', memLevel: 'Level {n} of 4', tapReveal: 'Tap a hidden word to show it.', knowIt: 'I know it', noMemorize: 'Bookmark verses (from a verse’s menu) to memorize them here.', memorized: 'Memorized', christianPicture: 'Christian picture', newScene: 'New picture', aiWait: 'Waiting its turn… about {s} s', aiWaitShort: 'Painting the picture now…', pictureHint: 'A picture drawn in the app, or an AI picture for the verse.', aiTools: 'Smart study tools', toolsHint: 'Questions, quizzes and reflections from Scripture and the Fathers.',
  ...churchEn,
  ...classroomEn,
  ...ownerEn,
  ...homeEn,
  ...studyEn,
  ...playerEn,
  ...lookEn,
};

const STRINGS: Record<Lang, Strings> = { ar, en };
export type StringKey = { [K in keyof Strings]: Strings[K] extends string ? K : never }[keyof Strings];
/** Every text key (for the checks that both languages have every text). */
export const stringKeys = (Object.keys(ar) as (keyof Strings)[]).filter((k): k is StringKey => typeof ar[k] === 'string');

/**
 * A number with its noun in the right form. Arabic: {n|one|two|few|many}: 1 → "1 مقطع", 2 → "مقطعان" (the dual alone),
 * 3 to 10 → "3 مقاطع", 11 to 99 → "15 مقطعًا", 0 and 100 or more → "100 مقطع". English: {n|one|other}.
 */
export function counted(lang: Lang, n: number, forms: string[]): string {
  if (lang === 'en') return `${n} ${n === 1 ? forms[0] : forms[1] ?? forms[0]}`;
  const [one, two = one, few = one, many = one] = forms;
  const r = n % 100;
  if (n === 2) return two;
  if (n >= 3 && n <= 10) return `${n} ${few}`;
  if (r >= 11 && r <= 99 && n < 100) return `${n} ${many}`;
  return `${n} ${one}`;
}

export function t(lang: Lang, key: StringKey, vars?: Record<string, string | number>): string {
  let s = STRINGS[lang][key] as string;
  if (vars) {
    s = s.replace(/\{(\w+)\|([^}]+)\}/g, (all, k: string, f: string) => (k in vars ? counted(lang, Number(vars[k]), f.split('|')) : all));
    for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  }
  return s;
}
export const chips = (lang: Lang): string[] => STRINGS[lang].chips;
export const isRTL = (lang: Lang) => lang === 'ar';
