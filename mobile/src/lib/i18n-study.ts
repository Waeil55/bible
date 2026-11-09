// The texts of the Bible study pages, the second version under each verse, the free books and the daily reminder.
// Merged into lib/i18n.ts.

export const studyAr = {
  studyVerse: 'ادرس الآية', crossRefs: 'الشواهد', wordStudy: 'دراسة الكلمات', topics: 'مواضيع الكتاب', compareVersions: 'قارن الترجمات',
  stTabRefs: 'الشواهد', stTabWords: 'الكلمات', stTabTopics: 'المواضيع', stTabVersions: 'الترجمات',
  stNoRefs: 'لا توجد شواهد لهذه الآية.', stNoTopics: 'لا توجد مواضيع لهذه الآية.',
  stNotHere: 'الشواهد والكلمات والمواضيع متاحة لأسفار العهدين القديم والجديد. نصوص هذا السفر تجدها في الترجمات.',
  stWordsNote: 'الكلمات مربوطة بأصلها العبري واليوناني من خلال نص الملك جيمس الإنجليزي. اضغط أي كلمة.',
  stOutline: 'في هذا الأصحاح', stKjv: 'نص الملك جيمس', stHebrew: 'النص العبري', stGreek: 'النص اليوناني', stSeptuagint: 'الترجمة السبعينية',
  stPrevVerse: 'الآية السابقة', stNextVerse: 'الآية التالية', stAbout: 'مصادر هذه الأدوات كلها حرة الحقوق: شواهد «كنز معرفة الكتاب المقدس»، فهرس «نيف»، وقاموس «سترونج».',
  wdMeaning: 'المعنى', wdRenders: 'كيف تُرجمت', wdSeeAlso: 'كلمات قريبة', wdWhere: 'أين وردت ({n} مرة)', wdFirst: 'أول {n} موضع',
  wdEnglish: 'الشرح من قاموس سترونج (1890) باللغة الإنجليزية.', wdSearchPh: 'كلمة إنجليزية أو رقم مثل G26', wdHint: 'ابحث بكلمة من نص الملك جيمس مثل love، أو برقم سترونج مثل G26 أو H430.',
  wdNone: 'لا توجد كلمة بهذا الاسم.', wdPronounce: 'النطق',
  tpSearchPh: 'ابحث في المواضيع', tpFeatured: 'مواضيع مختارة', tpAll: 'كل المواضيع', tpNote: 'فهرس «نيف» الكامل، {n} موضوعًا، بالإنجليزية. والآيات تظهر بلغة قراءتك.',
  parallelVersion: 'ترجمة ثانية تحت كل آية', parallelNone: 'بدون ترجمة ثانية', parallelSub: 'اختر ترجمة تظهر تحت كل آية وأنت تقرأ.', parallelNotReading: 'الترجمة التي تقرؤها الآن ليست في هذه القائمة.',
  libFreeWhy: 'لماذا هو حر الحقوق: {w}', libFromScan: 'قُرئ هذا الكتاب آليًا من صور صفحاته القديمة، فقد تكون فيه أخطاء صغيرة.',
  timeline: 'الخط الزمني', tlIntro: 'من الخليقة إلى رؤيا يوحنا، ومع كل حدث آياته. التواريخ تقريبية ويختلف فيها الدارسون، خاصة الأقدم منها، وأقدمها محسوب من أرقام الكتاب نفسه، مثل الأربع مئة والثلاثين سنة في سفر الخروج.',
  tlTradition: 'من تقليد الكنيسة', tlHistory: 'من التاريخ', tlYours: 'أصحاحك على الخط الزمني', tlTap: 'اضغط أي حدث لتقرأ آياته.',
  rmTitle: 'تذكير يومي بالقراءة', rmSub: 'تنبيه على هذا الهاتف كل يوم في الوقت الذي تختاره.', rmBody: 'حان وقت كلمة الله اليوم.', rmDenied: 'اسمح للتطبيق بالتنبيهات من إعدادات الهاتف.', rmFailed: 'تعذر إعداد التذكير. حاول مرة أخرى من إعدادات الهاتف.',
};

export const studyEn: typeof studyAr = {
  studyVerse: 'Study this verse', crossRefs: 'Cross-references', wordStudy: 'Word study', topics: 'Bible topics', compareVersions: 'Compare versions',
  stTabRefs: 'References', stTabWords: 'Words', stTabTopics: 'Topics', stTabVersions: 'Versions',
  stNoRefs: 'No cross-references for this verse.', stNoTopics: 'No topics name this verse.',
  stNotHere: 'References, words and topics cover the books of the Old and New Testaments. This book can be read in other versions.',
  stWordsNote: 'Tap any word to see the Hebrew or Greek behind it.',
  stOutline: 'In this chapter', stKjv: 'King James Version', stHebrew: 'The Hebrew', stGreek: 'The Greek', stSeptuagint: 'The Septuagint',
  stPrevVerse: 'Previous verse', stNextVerse: 'Next verse', stAbout: "All of these tools come from public-domain sources: the Treasury of Scripture Knowledge, Nave's Topical Bible and Strong's dictionaries.",
  wdMeaning: 'Meaning', wdRenders: 'How it is translated', wdSeeAlso: 'Related words', wdWhere: 'Where it appears ({n} times)', wdFirst: 'The first {n} places',
  wdEnglish: "From Strong's dictionary (1890).", wdSearchPh: 'An English word, or a number like G26', wdHint: "Look up a word from the King James text, like love, or a Strong's number, like G26 or H430.",
  wdNone: 'No word found.', wdPronounce: 'Say it',
  tpSearchPh: 'Search the topics', tpFeatured: 'Start here', tpAll: 'All topics', tpNote: "Nave's Topical Bible: {n} topics.",
  parallelVersion: 'Second version under each verse', parallelNone: 'No second version', parallelSub: 'Choose a version to show under each verse as you read.', parallelNotReading: 'The version you are reading now is not in this list.',
  libFreeWhy: 'Why it is free: {w}', libFromScan: 'This book was read by machine from old page images, so it may have small errors.',
  timeline: 'Bible timeline', tlIntro: "From Creation to the Revelation of John, with the verses for every event. The dates are approximate and scholars differ, the more so the older they are; the earliest follow the Bible's own numbers, such as the 430 years in Exodus.",
  tlTradition: 'Church tradition', tlHistory: 'From history', tlYours: 'Your chapter on the timeline', tlTap: 'Tap any event to read its verses.',
  rmTitle: 'Daily reading reminder', rmSub: 'A notification on this phone every day, at the time you choose.', rmBody: "It's time for today's reading.", rmDenied: 'Allow notifications for this app in the phone’s settings.', rmFailed: 'The reminder could not be set. Try again in your phone settings.',
};
