/* Agape Bible - the other pages: daily readings (Katameros), Synaxarium, Agpeya, search, saved verses (bookmarks, highlights, notes), reading plan, settings.
   Uses the reader's internals from app.js (window.App). */
(() => {
  const A = window.App; if (!A) return;
  const { $, $$, esc, state } = A;
  const L = () => A.uiLang();

  const I18N = {
    ar: {
      menu: 'القائمة', bible: 'الكتاب المقدس', agpeya: 'الأجبية', search: 'البحث', saved: 'المحفوظات', plan: 'خطة القراءة', settings: 'الإعدادات',
      agpeyaSub: 'كتاب صلوات السواعي في الكنيسة القبطية الأرثوذكسية', nowHour: 'الصلاة المناسبة الآن', contents: 'المحتويات', hours: 'الصلوات',
      searchPh: 'ابحث في الكتاب المقدس أو التفاسير…', inBible: 'نص الكتاب المقدس', inExplain: 'التفاسير', all: 'الكل', ot: 'العهد القديم', nt: 'العهد الجديد', dc: 'القانونية الثانية',
      results: '{n} نتيجة', more: 'تعرض أول {n}', noResults: 'لا توجد نتائج.', searchHint: 'اكتب كلمات (كلها لازم تظهر في الآية)، أو عبارة بين علامتي «» أو "".',
      bookmarks: 'العلامات', highlights: 'التظليل', notes: 'الملاحظات', nothingSaved: 'لا يوجد شيء محفوظ بعد. اضغط على آية لتضع علامة أو تظليلًا أو ملاحظة.', remove: 'حذف', open: 'افتح',
      noteTitle: 'ملاحظة على {ref}', notePh: 'اكتب ملاحظتك…', saveBtn: 'حفظ', cancel: 'إلغاء', deleteNote: 'حذف الملاحظة',
      planIntro: 'اختر خطة، وسيحسب التطبيق قراءة كل يوم من تاريخ البدء.', planYear: 'الكتاب المقدس في سنة', planNT: 'العهد الجديد في 90 يومًا', planPs: 'المزامير والأمثال في شهر', planGospels: 'الأناجيل في 30 يومًا',
      startPlan: 'ابدأ الخطة', stopPlan: 'إنهاء الخطة', day: 'اليوم {d} من {n}', today: 'قراءة اليوم', done: 'تمت', progress: 'التقدم: {p}%', upcoming: 'الأيام التالية', behind: 'متأخر {n} يوم',
      planAll: 'الكتاب المقدس كاملًا مع الأسفار القانونية الثانية في سنة', startDate: 'تاريخ البدء', allDays: 'كل أيام الخطة', missed: 'أيام فاتتك',
      planDone: 'أكملت الخطة! المجد لله.', restart: 'ابدأ من جديد', readCount: '{r} من {n} أصحاحًا مقروءًا', continueRead: 'تابع القراءة',
      autoNote: 'يُعلَّم الأصحاح كمقروء تلقائيًا عندما تصل إلى آخره. علامة اليوم تعلّم كل أصحاحاته.', week: 'الأسبوع {w}', chapters: 'أصحاحًا', days: 'يومًا', notStarted: 'تبدأ الخطة يوم {d}.',
      sText: 'النص والخط', sArFont: 'الخط العربي', sEnFont: 'الخط الإنجليزي', sSize: 'حجم النص', sLine: 'تباعد الأسطر', sNums: 'أرقام الآيات', sLang: 'لغة التطبيق', sBibleLang: 'لغة الكتاب المقدس', pd: 'ملكية عامة', sBibles: 'نصوص الكتاب المقدس',
      sLook: 'المظهر', sTheme: 'السمة', thParch: 'كلاسيكي (رق)', thLight: 'فاتح', thNight: 'داكن', thAuto: 'تلقائي حسب الوقت', sBg: 'صورة الخلفية',
      sVoice: 'الصوت', sRate: 'سرعة التسجيل', sMic: 'تكلّم أثناء الاستماع', sNext: 'الانتقال للأصحاح التالي تلقائيًا', sTest: 'اختبر الصوت', sVoices: 'التسجيلات', recordings: 'الكتاب المقدس بالعربية والأجبية: تسجيلات موقع الأنبا تكلا هيمانوت. الكتاب المقدس بالإنجليزية: تسجيلات LibriVox بصوت Michael Armenta.',
      sScroll: 'سرعة «أقرأ»', sExplain: 'التفاسير', sAuthor: 'الأب المفضل', sExLang: 'لغة التفسير', sHelper: 'المساعد', sEngine: 'محرك الإجابات', builtin: 'مدمج (يعمل بدون إنترنت)',
      sData: 'البيانات', export: 'تصدير المحفوظات', import: 'استيراد المحفوظات', reset: 'إعادة الإعدادات الافتراضية', resetDone: 'تمت إعادة الإعدادات.', imported: 'تم الاستيراد.',
      sAbout: 'عن التطبيق', about: 'نص الكتاب المقدس: ترجمة فاندايك العربية وترجمة الملك جيمس. التفاسير والأجبية من موقع الأنبا تكلا هيمانوت (st-takla.org). كل التفاسير محفوظة في التطبيق.',
      on: 'تشغيل', off: 'إيقاف', voiceTest: 'في البدء كان الكلمة، والكلمة كان عند الله.', noVoiceName: 'لا يوجد',
      readings: 'القراءات اليومية', library: 'المكتبة', synax: 'السنكسار', prevDay: 'اليوم السابق', nextDay: 'اليوم التالي', todayBtn: 'اليوم', copticEra: 'ش', pickDate: 'اختر التاريخ',
      openInBible: 'افتح في الكتاب المقدس', daySynax: 'سنكسار هذا اليوم', dayReadings: 'قراءات هذا اليوم', noReadings: 'لا توجد قراءات محفوظة لهذا اليوم.',
      approxNote: 'قراءات اليوم القبطي نفسه من سنة أخرى ({d}).', noSynax: 'لا توجد سيرة محفوظة لهذا اليوم.', month: 'الشهر', dayN: 'اليوم', chapterN: 'الأصحاح {n}',
      pastors: 'اسأل الكتاب', allPastors: 'كل الآباء', askPh: 'اكتب سؤالك…', send: 'إرسال', newChat: 'سؤال جديد', introShort: 'المقدمة', listen: 'استمع',
      history: 'الأسئلة السابقة', noHistory: 'لا توجد أسئلة سابقة بعد.', clearHistory: 'مسح الكل', clearAsk: 'هل تريد مسح كل الأسئلة السابقة؟', histSearch: 'ابحث في الأسئلة…', hToday: 'اليوم', hYesterday: 'أمس', stop: 'إيقاف',
      recordDay: 'سجّل قراءة هذا اليوم', reRecord: 'إعادة التسجيل', del: 'حذف', recHave: 'مسجّلة', recNext: 'التالي', recPause: 'إيقاف مؤقت', recResume: 'متابعة', recFinish: 'إنهاء',
      recSave: 'حفظ', recDiscard: 'إلغاء', recSaving: 'جارٍ الحفظ…', recSaved: 'تم حفظ التسجيل.', recNoMic: 'لا يمكن استخدام الميكروفون.', recInsecure: 'التسجيل غير متاح هنا: افتح التطبيق من نفس الجهاز أو عبر https.', recDelAsk: 'حذف تسجيل هذا اليوم؟',
      sNav: 'التنقل في الهاتف', navFloat: 'شريط عائم', navMenu: 'قائمة جانبية', helper: 'المساعد', media: 'الألحان والعظات',
    },
    en: {
      menu: 'Menu', bible: 'Holy Bible', agpeya: 'Agpeya', search: 'Search', saved: 'Saved', plan: 'Reading plan', settings: 'Settings',
      agpeyaSub: 'The Coptic Orthodox book of hours', nowHour: 'The prayer for this hour', contents: 'Contents', hours: 'Prayers',
      searchPh: 'Search the Bible or the explanations…', inBible: 'Bible text', inExplain: 'Explanations', all: 'All', ot: 'Old Testament', nt: 'New Testament', dc: 'Deuterocanon',
      results: '{n} results', more: 'showing the first {n}', noResults: 'No results.', searchHint: 'Type words (all must appear in the verse), or a phrase in "quotes".',
      bookmarks: 'Bookmarks', highlights: 'Highlights', notes: 'Notes', nothingSaved: 'Nothing saved yet. Tap a verse to bookmark, highlight or add a note.', remove: 'Remove', open: 'Open',
      noteTitle: 'Note on {ref}', notePh: 'Write your note…', saveBtn: 'Save', cancel: 'Cancel', deleteNote: 'Delete note',
      planIntro: 'Choose a plan; the app works out each day\'s reading from the start date.', planYear: 'The Bible in a year', planNT: 'The New Testament in 90 days', planPs: 'Psalms and Proverbs in a month', planGospels: 'The Gospels in 30 days',
      startPlan: 'Start plan', stopPlan: 'End plan', day: 'Day {d} of {n}', today: 'Today\'s reading', done: 'Done', progress: 'Progress: {p}%', upcoming: 'Next days', behind: '{n} days behind',
      planAll: 'The whole Bible with the deuterocanon in a year', startDate: 'Start date', allDays: 'All days of the plan', missed: 'Days you missed',
      planDone: 'Plan complete! Glory to God.', restart: 'Start again', readCount: '{r} of {n} chapters read', continueRead: 'Continue reading',
      autoNote: 'A chapter is ticked automatically when you reach its end. Ticking a day marks all its chapters.', week: 'Week {w}', chapters: 'chapters', days: 'days', notStarted: 'The plan starts on {d}.',
      sText: 'Text and fonts', sArFont: 'Arabic font', sEnFont: 'English font', sSize: 'Text size', sLine: 'Line spacing', sNums: 'Verse numbers', sLang: 'App language', sBibleLang: 'Bible language', pd: 'Public domain', sBibles: 'Bible texts',
      sLook: 'Appearance', sTheme: 'Theme', thParch: 'Classic (parchment)', thLight: 'Light', thNight: 'Dark', thAuto: 'Automatic by time', sBg: 'Background picture',
      sVoice: 'Voice', sRate: 'Recording speed', sMic: 'Talk while listening', sNext: 'Go on to the next chapter by itself', sTest: 'Test the voice', sVoices: 'Recordings', recordings: 'Arabic Bible and Agpeya: St-Takla.org recordings. English Bible: LibriVox, read by Michael Armenta.',
      sScroll: '"I read" speed', sExplain: 'Explanations', sAuthor: 'Preferred pastor', sExLang: 'Explanation language', sHelper: 'Helper', sEngine: 'Answer engine', builtin: 'Built-in (works offline)',
      sData: 'Data', export: 'Export saved items', import: 'Import saved items', reset: 'Reset settings', resetDone: 'Settings reset.', imported: 'Imported.',
      sAbout: 'About', about: 'Bible text: Arabic Van Dyke and King James Version. Explanations and the Agpeya from St-Takla.org. All explanations are stored in the app.',
      on: 'On', off: 'Off', voiceTest: 'In the beginning was the Word, and the Word was with God.', noVoiceName: 'none',
      readings: 'Daily readings', library: 'Library', synax: 'Synaxarium', prevDay: 'Previous day', nextDay: 'Next day', todayBtn: 'Today', copticEra: 'A.M.', pickDate: 'Choose a date',
      openInBible: 'Open in the Bible', daySynax: 'This day\'s Synaxarium', dayReadings: 'This day\'s readings', noReadings: 'No readings are stored for this day.',
      approxNote: 'Readings of the same Coptic day in another year ({d}).', noSynax: 'Nothing is stored for this day.', month: 'Month', dayN: 'Day', chapterN: 'Chapter {n}',
      pastors: 'Ask Bible', allPastors: 'All pastors', askPh: 'Write your question…', send: 'Send', newChat: 'New question', introShort: 'introduction', listen: 'Listen',
      history: 'Previous questions', noHistory: 'No previous questions yet.', clearHistory: 'Clear all', clearAsk: 'Clear all previous questions?', histSearch: 'Search the questions…', hToday: 'Today', hYesterday: 'Yesterday', stop: 'Stop',
      recordDay: 'Record this day', reRecord: 'Record again', del: 'Delete', recHave: 'Recorded', recNext: 'Next', recPause: 'Pause', recResume: 'Resume', recFinish: 'Finish',
      recSave: 'Save', recDiscard: 'Discard', recSaving: 'Saving…', recSaved: 'Recording saved.', recNoMic: 'The microphone cannot be used.', recInsecure: 'Recording is not available here: open the app on this device or over https.', recDelAsk: 'Delete this day\'s recording?',
      sNav: 'Phone navigation', navFloat: 'Floating bar', navMenu: 'Slide menu', helper: 'Helper', media: 'Hymns & Sermons',
    },
  };
  const tt = (k, vars) => { let s = I18N[L()][k] ?? k; if (vars) for (const [a, b] of Object.entries(vars)) s = s.replace('{' + a + '}', b); return s; };

  // ---------- settings (stored per browser) ----------
  const FONTS = {
    ar: [['Amiri', 'أميري'], ['Noto Naskh Arabic', 'نوتو نسخ'], ['Scheherazade New', 'شهرزاد'], ['Lateef', 'لطيف'], ['Markazi Text', 'مركزي'], ['Aref Ruqaa', 'عارف رقعة'],
      ['Reem Kufi', 'ريم كوفي'], ['Noto Kufi Arabic', 'نوتو كوفي'], ['El Messiri', 'المسيري'], ['Cairo', 'القاهرة'], ['Tajawal', 'تجوال'], ['Almarai', 'المراعي']],
    en: [['Crimson Pro'], ['EB Garamond'], ['Cormorant Garamond'], ['Lora'], ['Merriweather'], ['Libre Baskerville'], ['Source Serif 4'], ['Literata'], ['Noto Serif'], ['Inter']],
  };
  const DEFAULTS = { fontAr: 'Noto Naskh Arabic', fontEn: 'Crimson Pro', lineAr: 1.85, lineEn: 1.62, nums: true, theme: 'manual', bg: true, nav: 'float', flow: 'para' };
  const load = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch { return { ...d }; } };
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const set = load('agape-settings', DEFAULTS);
  const saveSet = () => store('agape-settings', set);
  function applySettings() {
    const r = document.documentElement.style;
    r.setProperty('--font-bible-ar', `"${set.fontAr}", "Noto Naskh Arabic", "Amiri", serif`); // the Bible's own Arabic font; headings, explanations, Agpeya and the rest keep Amiri
    r.setProperty('--font-en', `"${set.fontEn}", "Crimson Pro", Georgia, serif`);
    r.setProperty('--lh-ar', set.lineAr); r.setProperty('--lh-en', set.lineEn);
    document.body.classList.toggle('no-nums', !set.nums);
    document.body.classList.toggle('no-bgpic', !set.bg);
    document.body.classList.toggle('nav-float', set.nav !== 'menu'); document.body.classList.toggle('nav-menu', set.nav === 'menu');
    document.body.classList.toggle('flow-para', set.flow !== 'verse');
    $$('#flowSeg button').forEach(b => b.classList.toggle('active', b.dataset.flow === (set.flow === 'verse' ? 'verse' : 'para')));
    if (set.theme === 'auto') { const h = new Date().getHours(); const night = h >= 19 || h < 6; if (state.night !== night) { state.night = night; A.save(); A.applyUi(); } }
  }
  applySettings();
  $$('#flowSeg button').forEach(b => b.onclick = () => { set.flow = b.dataset.flow; saveSet(); applySettings(); });
  setInterval(() => { if (set.theme === 'auto') applySettings(); }, 10 * 60 * 1000);

  // ---------- saved verses: bookmarks, highlights, notes ----------
  const marks = load('agape-marks', {});
  const saveMarks = () => store('agape-marks', marks);
  const keyOf = (b, c, v) => `${b}:${c}:${v}`;
  const refName = (b, c, v) => { const bk = A.bookOf(b); return `${bk ? bk[L()] : b} ${c}:${v}`; };
  function verseText(n) { const d = A.chapterData; const vs = d && d.verses[n - 1]; if (!vs) return null; const t = { ar: vs.ar, en: vs.en }; if (vs.tx) t[A.readLang()] = vs.tx; return t; }
  // a language's direction (Arabic, Hebrew, Persian, Urdu: right to left)
  const dirOf = (code) => (code === 'ar' ? 'rtl' : (A.langInfo(code) || {}).dir || 'ltr');
  function mark(n, patch) {
    const k = keyOf(state.book, state.chapter, n);
    const m = { ...(marks[k] || {}), ...patch, t: Date.now() };
    if (!m.text) m.text = verseText(n);
    if (!m.bm && !m.hl && !m.note) delete marks[k]; else marks[k] = m;
    saveMarks(); paintVerse(n); renderPopMarks();
  }
  function paintVerse(n) {
    const el = $('#v' + n); if (!el) return;
    const m = marks[keyOf(state.book, state.chapter, n)] || {};
    el.classList.remove('hl-gold', 'hl-green', 'hl-blue', 'hl-rose');
    if (m.hl) el.classList.add('hl-' + m.hl);
    el.classList.toggle('bm', !!m.bm);
    let note = $('.note-ico', el);
    if (m.note && !note) { note = document.createElement('button'); note.className = 'note-ico'; note.textContent = '✎'; note.title = m.note; note.onclick = (e) => { e.stopPropagation(); editNote(n); }; el.appendChild(note); }
    if (!m.note && note) note.remove();
    if (note) note.title = m.note;
  }
  A.hooks.chapter.push((d) => d.verses.forEach(v => paintVerse(v.n)));
  function renderPopMarks() {
    const n = state.verse; if (!n) return;
    const m = marks[keyOf(state.book, state.chapter, n)] || {};
    $('#popMark').textContent = m.bm ? '★' : '☆';
    $('#popMark').classList.toggle('on', !!m.bm);
    $$('#popColors .hl-dot').forEach(b => b.classList.toggle('on', (b.dataset.hl || '') === (m.hl || '') && !!m.hl));
  }
  new MutationObserver(() => { if (!$('#versePop').classList.contains('hidden')) renderPopMarks(); }).observe($('#versePop'), { attributes: true, attributeFilter: ['class'] });
  $('#popMark').onclick = (e) => { e.stopPropagation(); const n = state.verse; if (!n) return; const m = marks[keyOf(state.book, state.chapter, n)] || {}; mark(n, { bm: !m.bm }); };
  $$('#popColors .hl-dot').forEach(b => b.onclick = (e) => { e.stopPropagation(); if (state.verse) mark(state.verse, { hl: b.dataset.hl || null }); });
  $('#popNote').onclick = (e) => { e.stopPropagation(); if (state.verse) { const n = state.verse; A.hidePop(); editNote(n); } };

  // a small dialog (notes, confirmations)
  function dialog({ title, body, actions }) {
    $('#dialogTitle').textContent = title; $('#dialogBody').innerHTML = ''; $('#dialogBody').append(body);
    const act = $('#dialogActions'); act.innerHTML = '';
    for (const a of actions) { const b = document.createElement('button'); b.textContent = a.label; b.className = a.primary ? 'primary' : (a.danger ? 'danger' : ''); b.onclick = () => { if (a.run() !== false) closeDialog(); }; act.appendChild(b); }
    $('#dialog').classList.remove('hidden'); $('#dialog').setAttribute('dir', L() === 'ar' ? 'rtl' : 'ltr');
    setTimeout(() => { const f = $('#dialogBody textarea, #dialogBody input'); f && f.focus(); }, 50);
  }
  const closeDialog = () => $('#dialog').classList.add('hidden');
  $('#dialog').onclick = (e) => { if (e.target.id === 'dialog') closeDialog(); };
  function editNote(n) {
    const k = keyOf(state.book, state.chapter, n); const m = marks[k] || {};
    const ta = document.createElement('textarea'); ta.rows = 6; ta.value = m.note || ''; ta.placeholder = tt('notePh'); ta.className = 'note-ta';
    ta.setAttribute('dir', /[؀-ۿ]/.test(ta.value) || L() === 'ar' ? 'rtl' : 'ltr');
    const acts = [{ label: tt('saveBtn'), primary: true, run: () => mark(n, { note: ta.value.trim() || null }) }, { label: tt('cancel'), run: () => {} }];
    if (m.note) acts.push({ label: tt('deleteNote'), danger: true, run: () => mark(n, { note: null }) });
    dialog({ title: tt('noteTitle', { ref: refName(state.book, state.chapter, n) }), body: ta, actions: acts });
  }

  // ---------- page frame: menu, pages over the reader ----------
  const PAGES = ['bible', 'readings', 'media', 'library', 'synax', 'pastors', 'agpeya', 'search', 'saved', 'plan', 'settings'];
  const ICONS = { bible: '✝', readings: '📖', synax: '🕯', pastors: '✠', helper: '💬', agpeya: '☦', media: '♫', library: '📚', search: '⌕', saved: '★', plan: '🗓', settings: '⚙' };
  let current = 'bible';
  // pages kept in their own files (dictionary.js, library.js): Pages.add(id, { title?: { ar, en }, icon?, render(opts), back(), before? })
  // render gets { fromMore, opened } when the page is opened (plus show()'s own options), { relang } when the language changes
  const EXTRA = {};
  function renderDrawer() {
    const items = [...PAGES.slice(0, 1), 'helper', ...PAGES.slice(1)];
    $('#drawerItems').innerHTML = `<div class="drawer-head"><span class="cross">✝</span> <b>Ask Holy Bible</b></div>` + items.map(p => `<button class="drawer-item${p === current ? ' active' : ''}" data-page="${p}"><span class="di-ico">${ICONS[p]}</span>${EXTRA[p] && EXTRA[p].title ? EXTRA[p].title[L()] : tt(p)}</button>`).join('');
    $$('#drawerItems .drawer-item').forEach(b => b.onclick = () => { closeDrawer(); if (b.dataset.page === 'helper') { show('bible'); A.openPanel('ask'); } else show(b.dataset.page); });
  }
  const openDrawer = () => { renderDrawer(); $('#drawer').setAttribute('dir', L() === 'ar' ? 'rtl' : 'ltr'); document.body.classList.add('drawer-open'); $('#drawer').setAttribute('aria-hidden', 'false'); };
  const closeDrawer = () => { document.body.classList.remove('drawer-open'); $('#drawer').setAttribute('aria-hidden', 'true'); };
  $('#menuBtn').onclick = () => (document.body.classList.contains('drawer-open') ? closeDrawer() : openDrawer());
  $('#drawerShade').onclick = closeDrawer;
  // back: an Agpeya hour goes back to the list of hours; a page opened from "More" goes back to "More"
  $('#pvBack').onclick = () => { if (EXTRA[current] && EXTRA[current].back && EXTRA[current].back()) return; if (current === 'agpeya' && agp.hour) { agp.hour = null; renderAgpeya(); } else if (current === 'pastors' && pst.view === 'history') { pst.view = 'chat'; renderPastors(); } else if (fromMore) show(backTo); else show('bible'); };
  let fromMore = false, backTo = 'more'; // a page opened from More (or from Home: opts.from) goes back there
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeDrawer(); closeDialog(); } });

  function show(page, opts = {}) {
    // what is heard (a chapter, an Agpeya hour, the readings, a hymn or sermon) goes on from page to page: the page
    // it came from becomes its owner, and the bar and the lock screen follow it; "I read" stops
    if (A.play.mode === 'read') A.stopModes();
    else if (A.play.mode === 'listen' && !A.play.owner && page !== current) { A.play.owner = current; A.play.ownerTitle = current === 'bible' ? '' : $('#pvTitle').textContent; }
    if (A.play.owner === page && page !== 'media') A.play.owner = null; // back on its own page
    if (srec.mode !== 'idle' && page !== 'synax') recCancel(); // leaving the page ends a recording in progress
    current = page; A.views.current = page;
    fromMore = !!opts.sub; backTo = opts.from || 'more';
    const isBible = page === 'bible';
    $('#pageView').classList.toggle('hidden', isBible);
    document.body.classList.toggle('in-page', !isBible);
    document.body.classList.toggle('sub-page', fromMore);
    document.body.dataset.page = page;
    if (window.Pages && window.Pages.onshow) window.Pages.onshow(page);
    if (isBible) return;
    A.closePanel(); A.hidePop();
    $('#pvTools').innerHTML = '';
    $('#pvBody').scrollTop = 0;
    (RENDER[page] || EXTRA[page].render)({ ...opts, fromMore, opened: true });
  }
  // "More": every page that has no tab of its own, as an iOS list
  const TABS = ['home', 'bible', 'agpeya', 'pastors', 'search'];
  function renderMore() {
    head(A.t('tabMore'));
    const rows = PAGES.filter(p => !TABS.includes(p)).map(p => `<button class="ios-row" data-page="${p}"><span><span class="di-ico">${ICONS[p] || '•'}</span> ${EXTRA[p] && EXTRA[p].title ? EXTRA[p].title[L()] : tt(p)}</span><span class="chev">›</span></button>`).join('');
    $('#pvBody').innerHTML = `<div class="pv-inner"><div class="ios-group">${rows}</div></div>`;
    $$('#pvBody .ios-row').forEach(b => b.onclick = () => show(b.dataset.page, { sub: true }));
  }
  // a page shows in the reading language; switching it redraws the page
  const RENDER = { more: renderMore, readings: renderReadings, synax: renderSynax, pastors: renderPastors, agpeya: renderAgpeya, search: renderSearch, saved: renderSaved, plan: renderPlan, settings: renderSettings, media: () => window.Media.render() };
  const relang = () => { if (current !== 'bible') (RENDER[current] || EXTRA[current].render)({ relang: true, fromMore }); renderDrawer(); };
  $$('#langSeg button').forEach(b => b.addEventListener('click', relang));
  function head(title) { $('#pvTitle').textContent = title; $('#pageView').setAttribute('dir', L() === 'ar' ? 'rtl' : 'ltr'); }
  async function goVerse(book, chapter, verse) {
    show('bible');
    await A.loadChapter(book, chapter);
    if (verse) { const el = $('#v' + verse); if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 2200); } }
  }

  // ---------- Agpeya ----------
  const agp = { hour: null, data: null, block: 0 };
  const HOUR_TIME = { prime: [6, 9], terce: [9, 12], sext: [12, 15], none: [15, 17], vespers: [17, 18], compline: [18, 21], veil: [21, 24], midnight: [0, 6] };
  const nowHour = () => { const h = new Date().getHours(); return Object.keys(HOUR_TIME).find(k => h >= HOUR_TIME[k][0] && h < HOUR_TIME[k][1]) || 'prime'; };
  async function renderAgpeya() {
    head(tt('agpeya'));
    document.body.classList.toggle('sub-page', !!agp.hour || fromMore); // an hour has a back button to the list
    const body = $('#pvBody');
    if (!agp.hour) {
      const list = await (await fetch(`/api/agpeya/${L()}`)).json();
      const now = nowHour();
      body.innerHTML = `<div class="pv-inner"><p class="pv-sub">${tt('agpeyaSub')}</p>`
        + `<div class="hour-grid">${list.map(h => `<button class="hour-card${h.id === now ? ' now' : ''}" data-id="${h.id}"><b>${esc(h.title)}</b>${h.id === now ? `<span class="badge">${tt('nowHour')}</span>` : ''}<small>${h.sections.length} · ${esc(h.sections.slice(0, 3).join('، '))}…</small></button>`).join('')}</div></div>`;
      $$('.hour-card', body).forEach(c => c.onclick = () => openHour(c.dataset.id));
      $('#pvTools').innerHTML = listenBtn(); bindListen();
      return;
    }
    const lang = L();
    if (!agp.data || agp.data.lang !== lang || agp.data.id !== agp.hour) agp.data = { ...(await (await fetch(`/api/agpeya/${lang}/${agp.hour}`)).json()), lang };
    const d = agp.data;
    head(d.title);
    $('#pvTools').innerHTML = listenBtn();
    const agSel = `<select id="agToc" class="select" aria-label="${tt('contents')}"><option value="">${tt('contents')}</option>${d.sections.map((s, i) => `<option value="${i}">${esc(s.title)}</option>`).join('')}</select>`;
    body.innerHTML = `<div class="pg-pickers">${agSel}</div><article class="agpeya-text" dir="${lang === 'ar' ? 'rtl' : 'ltr'}" lang="${lang}">${d.html}<p class="srcline"><a href="${d.source}" target="_blank" rel="noopener">St-Takla.org</a></p></article>`;
    bindListen();
    $('#agToc').onchange = (e) => { const i = Number(e.target.value); const h = $$('.agpeya-text h3', body)[i]; if (h) h.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    body.scrollTop = 0; agp.block = 0;
  }
  function openHour(id) { agp.hour = id; renderAgpeya(); }
  // "I read" / "I listen" on the Agpeya
  const agBlocks = () => $$('#pvBody .agpeya-text p, #pvBody .agpeya-text h3').filter(el => !el.classList.contains('srcline') && el.textContent.trim().length > 1);
  function firstVisible(blocks) { const top = $('#pvBody').getBoundingClientRect().top; const i = blocks.findIndex(b => b.getBoundingClientRect().bottom > top + 10); return Math.max(0, i); }
  // The hour's human recording (Arabic, St-Takla.org); the part being prayed is followed on the page.
  let agCum = null;
  function markBlock(i) {
    const blocks = agBlocks(); const el = blocks[i]; if (!el || el.classList.contains('speaking')) return;
    agp.block = i; $$('#pvBody .speaking').forEach(x => x.classList.remove('speaking')); el.classList.add('speaking'); el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  async function agListen() {
    if (!agp.hour) { agp.hour = nowHour(); await renderAgpeya(); }
    const lang = L(); const id = agp.hour;
    const info = await (await fetch(`/api/agpeya-audio/${lang}/${id}`)).json().catch(() => null);
    if (A.play.mode !== 'listen' || agp.hour !== id) return;
    if (!info) { A.play.playing = false; A.play.none = true; A.renderBar(); return; }
    const blocks = agBlocks(); if (!blocks.length) return;
    const w = blocks.map(b => b.textContent.length + 10); const tot = w.reduce((a, b) => a + b, 0); let acc = 0;
    agCum = w.map(x => (acc += x) / tot);
    const from = firstVisible(blocks);
    markBlock(from);
    // what is read, so the recording can be followed section by section and word by word (see "Following the recordings")
    info.texts = blocks.map(b => b.textContent); info.cum = agCum;
    A.S.Player.play(info, {
      ontime: (f) => { const i = agCum.findIndex(c => f < c); markBlock(i < 0 ? blocks.length - 1 : i); },
      onend: () => { $$('#pvBody .speaking').forEach(x => x.classList.remove('speaking')); A.stopModes(); },
      onwait: (wt) => { A.play.wait = wt; A.renderBar(); },
      onerror: () => { A.play.playing = false; A.renderBar(); },
    }, from > 0 ? agCum[from - 1] : 0);
  }
  A.views.api.agpeya = {
    scroller: () => $('#pvBody'),
    listen: () => agListen(),
    step: (d) => { if (!agCum || !A.S.Player.active) return; const i = Math.min(agCum.length - 1, Math.max(0, agp.block + d)); A.S.Player.seekFrac(i > 0 ? agCum[i - 1] : 0); markBlock(i); },
    text: () => { const el = agBlocks()[agp.block]; return el ? el.textContent : ''; },
  };
  for (const p of ['search', 'saved', 'plan', 'settings', 'more']) A.views.api[p] = { scroller: () => $('#pvBody'), listen: () => A.stopModes(), step: () => {} };

  // ---------- Daily readings (Coptic Katameros) and the Synaxarium ----------
  const isoToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const civilDate = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString(L() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const copticDate = (c) => `${c.d} ${c.month}${c.y ? ` ${c.y} ${tt('copticEra')}` : ''}`;
  const arrows = () => (L() === 'ar' ? ['›', '‹'] : ['‹', '›']); // previous, next
  const kat = { date: null, data: null, block: 0 };
  async function renderReadings() {
    head(tt('readings'));
    const lang = L(); const date = kat.date || isoToday();
    if (!kat.data || kat.data.lang !== lang || kat.data.date !== date) kat.data = { ...(await (await fetch(`/api/katameros/${lang}?date=${date}`)).json()), lang };
    const d = kat.data; const [pa, na] = arrows();
    const toc = []; let html = ''; let lastHead = -1;
    d.items.forEach((x, i) => {
      if (x.k === 'h') { html += x.l === 1 ? `<h3 class="kt-svc" id="kt${i}">${esc(x.t)}</h3>` : `<h4 class="kt-title" id="kt${i}">${esc(x.t)}</h4>`; toc.push([i, (x.l === 1 ? '' : '· ') + x.t]); lastHead = i; return; }
      if (x.k === 'n') { html += `<p class="kt-note">${esc(x.t)}</p>`; return; }
      if (x.k === 'p') { html += `<p>${esc(x.t)}</p>`; return; }
      // a reading without its own heading (Holy Week) gets its own line in the contents
      if (!d.items.slice(lastHead + 1, i).every(y => y.k === 'n') || lastHead < 0) toc.push([i, '· ' + x.ref]);
      const many = new Set(x.verses.map(v => v[0])).size > 1; let ch = null;
      const vs = x.verses.map(([c, v, t]) => { const lab = many && c !== ch ? `<span class="kt-ch">${tt('chapterN', { n: c })}</span>` : ''; ch = c; return `${lab}<p class="kt-v" data-c="${c}" data-v="${v}"><sup>${v}</sup><span class="say">${esc(t)}</span></p>`; }).join('');
      html += `<section class="kt-reading" id="kt${i}"><button class="kt-ref" data-i="${i}" ${x.book ? '' : 'disabled'} title="${tt('openInBible')}"><span class="say">${esc(x.ref)}</span>${x.book ? '<span class="kt-go" aria-hidden="true">↗</span>' : ''}</button><div class="kt-verses">${vs}</div></section>`;
    });
    $('#pvTools').innerHTML = listenBtn();
    const ktSel = toc.length ? `<select id="ktToc" class="select" aria-label="${tt('contents')}"><option value="">${tt('contents')}</option>${toc.map(([i, t]) => `<option value="${i}">${esc(t)}</option>`).join('')}</select>` : '';
    bindListen();
    $('#pvBody').innerHTML = `<div class="pv-inner kt-page"><div class="kt-datebar"><button class="ghost kt-nav" data-go="${d.prev}" title="${tt('prevDay')}">${pa}</button>`
      + `<div class="kt-dates"><b>${esc(civilDate(d.date))}</b><span>${esc(copticDate(d.coptic))}</span></div><button class="ghost kt-nav" data-go="${d.next}" title="${tt('nextDay')}">${na}</button></div>`
      + `<div class="kt-pick"><input type="date" id="ktDate" value="${d.date}" aria-label="${tt('pickDate')}">${d.date !== isoToday() ? `<button class="ghost" id="ktToday">${tt('todayBtn')}</button>` : ''}${ktSel}</div>`
      + `<article class="kt-body" dir="${lang === 'ar' ? 'rtl' : 'ltr'}" lang="${lang}">${d.title ? `<h2 class="kt-day">${esc(d.title)}</h2>` : ''}`
      + (d.approx ? `<p class="pv-sub kt-approx">${tt('approxNote', { d: civilDate(d.approx) })}</p>` : '')
      + (d.items.length ? html : `<p class="pv-sub">${tt('noReadings')}</p>`) + `</article>`
      + `<p class="kt-more"><button class="ghost" id="ktSynax">${ICONS.synax} ${tt('daySynax')}</button></p>`
      + `<p class="srcline"><a href="https://st-takla.org/zJ/index.php/ar-readings-katamares" target="_blank" rel="noopener">St-Takla.org</a></p></div>`;
    const body = $('#pvBody'); body.scrollTop = 0; kat.block = 0;
    $$('.kt-nav', body).forEach(b => b.onclick = () => { kat.date = b.dataset.go; renderReadings(); });
    $('#ktDate').onchange = (e) => { if (e.target.value) { kat.date = e.target.value; renderReadings(); } };
    if ($('#ktToday')) $('#ktToday').onclick = () => { kat.date = null; renderReadings(); };
    $('#ktSynax').onclick = () => { syn.m = d.coptic.m; syn.d = d.coptic.d; syn.date = d.date; show('synax'); };
    if ($('#ktToc')) $('#ktToc').onchange = (e) => { const el = $('#kt' + e.target.value); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    $$('.kt-ref', body).forEach(b => b.onclick = () => openReading(d.items[Number(b.dataset.i)]));
  }
  // a reading opens its chapter in the reader, with the reading's verses lit
  async function openReading(x) {
    if (!x || !x.book || !A.bookOf(x.book)) return;
    await goVerse(x.book, x.c || 1, x.v);
    for (const [c, v] of x.verses) if (c === x.c && v !== x.v) { const el = $('#v' + v); if (el) { el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 2200); } }
  }

  const syn = { m: null, d: null, date: null, data: null, block: 0 };
  async function renderSynax() {
    head(tt('synax'));
    const lang = L();
    const q = syn.m ? `m=${syn.m}&d=${syn.d}&date=${syn.date || isoToday()}` : `date=${isoToday()}`;
    if (!syn.data || syn.data.lang !== lang || syn.data.q !== q) syn.data = { ...(await (await fetch(`/api/synaxarium/${lang}?${q}`)).json()), lang, q };
    const s = syn.data; const [pa, na] = arrows();
    syn.m = s.coptic.m; syn.d = s.coptic.d;
    const days = s.coptic.m === 13 ? 6 : 30;
    const synSel = `<select id="synM" class="select" aria-label="${tt('month')}">${s.months.map((n, k) => `<option value="${k + 1}" ${k + 1 === s.coptic.m ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`
      + `<select id="synD" class="select" aria-label="${tt('dayN')}">${Array.from({ length: days }, (_, k) => `<option value="${k + 1}" ${k + 1 === s.coptic.d ? 'selected' : ''}>${k + 1}</option>`).join('')}</select>`;
    $('#pvBody').innerHTML = `<div class="pv-inner kt-page"><div class="kt-datebar"><button class="ghost kt-nav" data-m="${s.prev.m}" data-d="${s.prev.d}" title="${tt('prevDay')}">${pa}</button>`
      + `<div class="kt-dates"><b>${esc(copticDate(s.coptic))}</b>${s.date ? `<span>${esc(civilDate(s.date))}</span>` : ''}</div><button class="ghost kt-nav" data-m="${s.next.m}" data-d="${s.next.d}" title="${tt('nextDay')}">${na}</button></div>`
      + `<div class="kt-pick">${synSel}${s.date === isoToday() ? '' : `<button class="ghost" id="synToday">${tt('todayBtn')}</button>`}</div>`
      + `<div id="synRec" class="syn-rec"></div>`
      + `<article class="kt-body syn-body" dir="${lang === 'ar' ? 'rtl' : 'ltr'}" lang="${lang}">`
      // (the source's own heading often names the wrong day, e.g. "day 9" on 11 Babah; the date above and the intro are right)
      + (s.heading && lang !== 'ar' ? `<h2 class="kt-day">${esc(s.heading)}</h2>` : '') + (s.intro ? `<p class="kt-note">${esc(s.intro)}</p>` : '')
      + (s.saints.length > 1 ? `<nav class="syn-toc">${s.saints.map((x, i) => `<button data-i="${i}">${esc(x.title)}</button>`).join('')}</nav>` : '')
      + (s.saints.length ? s.saints.map((x, i) => `<section class="syn-saint" id="syn${i}"><h3>${esc(x.title)}</h3>${x.paras.map(p => `<p>${esc(p)}</p>`).join('')}${x.end ? `<p class="kt-note">${esc(x.end)}</p>` : ''}</section>`).join('') : `<p class="pv-sub">${tt('noSynax')}</p>`)
      + `</article>` + (s.date ? `<p class="kt-more"><button class="ghost" id="synReadings">${ICONS.readings} ${tt('dayReadings')}</button></p>` : '')
      + `<p class="srcline"><a href="https://st-takla.org/zJ/index.php/ar-synaxarium" target="_blank" rel="noopener">St-Takla.org</a></p></div>`;
    const body = $('#pvBody'); body.scrollTop = 0; syn.block = 0;
    $('#pvTools').innerHTML = listenBtn(); bindListen();
    loadRec(lang, s.coptic.m, s.coptic.d);
    const go = (m, d) => { if (srec.mode !== 'idle') return; syn.m = m; syn.d = d; renderSynax(); }; // not while recording
    $$('.kt-nav', body).forEach(b => b.onclick = () => go(Number(b.dataset.m), Number(b.dataset.d)));
    $('#synM').onchange = (e) => go(Number(e.target.value), Math.min(syn.d, Number(e.target.value) === 13 ? 6 : 30));
    $('#synD').onchange = (e) => go(syn.m, Number(e.target.value));
    if ($('#synToday')) $('#synToday').onclick = () => { syn.m = syn.d = syn.date = null; renderSynax(); };
    if ($('#synReadings')) $('#synReadings').onclick = () => { kat.date = s.date; show('readings'); };
    $$('.syn-toc button', body).forEach(b => b.onclick = () => { const el = $('#syn' + b.dataset.i); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  }

  // "I listen" on the daily readings: each reading is played from the human recording of its chapter - the part of the
  // recording its verses take, by the length of their text. The Synaxarium has no recordings.
  const getJson = (u) => fetch(u).then(r => r.json()).catch(() => null);
  const runsOf = (x) => { const runs = []; for (const [c, v] of x.verses) { const r = runs[runs.length - 1]; if (r && r.c === c && v === r.to + 1) r.to = v; else runs.push({ c, from: v, to: v }); } return runs; };
  const markEl = (el) => { $$('#pvBody .speaking').forEach(x => x.classList.remove('speaking')); if (el) { el.classList.add('speaking'); el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } };
  let ktGen = 0;
  async function ktListen(at) {
    const gen = ++ktGen; const lang = L();
    if (!kat.data || !$('#pvBody .kt-body')) await renderReadings();
    const d = kat.data; const queue = [];
    d.items.forEach((x, i) => { if (x.k === 'r' && x.book) for (const r of runsOf(x)) queue.push({ i, book: x.book, ...r }); });
    let k = at != null ? at : Math.max(0, queue.findIndex(q => { const el = $('#kt' + q.i); return el && el.getBoundingClientRect().bottom > $('#pvBody').getBoundingClientRect().top + 10; }));
    let played = false;
    const live = () => gen === ktGen && A.play.mode === 'listen';
    const next = async () => {
      if (!live()) return;
      if (k >= queue.length) { markEl(null); if (played) A.stopModes(); else { A.play.playing = false; A.play.none = true; A.renderBar(); } return; }
      const q = queue[k]; kat.block = k;
      const [info, ch] = await Promise.all([getJson(`/api/audio/${lang}/${q.book}/${q.c}`), getJson(`/api/chapter/${q.book}/${q.c}`)]);
      if (!live()) return;
      if (!info || !ch || !ch.verses) { k++; return next(); } // a chapter without a recording is passed over
      const w = ch.verses.map(v => (lang === 'ar' ? v.ar : v.en || '').length + 14);
      const tot = w.reduce((a, b) => a + b, 0) || 1; let acc = 0; const cum = w.map(x => (acc += x) / tot);
      const f0 = q.from > 1 ? cum[q.from - 2] || 0 : 0, f1 = cum[Math.min(q.to, cum.length) - 1] || 1;
      const verseEl = (v) => $(`#kt${q.i} .kt-v[data-c="${q.c}"][data-v="${v}"]`);
      markEl(verseEl(q.from)); played = true; let shown = q.from;
      const done = () => { if (!live() || kat.block !== k) return; k++; next(); };
      A.S.Player.play(info, {
        ontime: (f) => { if (f >= f1) { A.S.Player.stop(); done(); return; } const v = cum.findIndex(c => f < c) + 1; if (v && v !== shown && v >= q.from && v <= q.to) { shown = v; markEl(verseEl(v)); } },
        onend: done, onerror: done,
        onwait: (wt) => { A.play.wait = wt; A.renderBar(); },
      }, f0);
    };
    next();
  }
  A.views.api.readings = {
    scroller: () => $('#pvBody'),
    listen: () => ktListen(),
    step: (dd) => { if (A.play.mode === 'listen') ktListen(Math.max(0, kat.block + dd)); },
    text: () => { const el = $('#pvBody .speaking'); return el ? el.textContent : ''; },
  };
  // ---------- Synaxarium recordings made in the app ----------
  // A reader records the day aloud from the page itself: the paragraph to read is lit and "Next" moves on, marking when
  // each paragraph starts, so "I listen" later lights the same paragraph. One recording per Coptic day and language,
  // kept on the server (data/recordings/synaxarium).
  const MIC_ICO = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>';
  const srec = { mode: 'idle', info: null, key: '', rec: null, stream: null, chunks: [], marks: [], cur: 0, t0: 0, acc: 0, timer: null, blob: null, url: null, mime: '' };
  const synBlocks = () => $$('#pvBody .syn-body .kt-day, #pvBody .syn-body > .kt-note, #pvBody .syn-saint h3, #pvBody .syn-saint p');
  const mmss = (s) => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const recPath = () => `/api/synaxarium-audio/${L()}/${syn.m}/${syn.d}`;
  async function loadRec(lang, m, d) {
    const key = `${lang}:${m}-${d}`; srec.key = key;
    const info = await getJson(`/api/synaxarium-audio/${lang}/${m}/${d}`);
    if (srec.key !== key) return;
    srec.info = info; paintRec();
  }
  const elapsed = () => srec.acc + (srec.mode === 'rec' ? (performance.now() - srec.t0) / 1000 : 0);
  function lightBlock(i, scroll = true) {
    $$('#pvBody .rec-cur').forEach(x => x.classList.remove('rec-cur'));
    const el = synBlocks()[i]; if (!el) return;
    el.classList.add('rec-cur'); if (scroll) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function paintRec() {
    const box = $('#synRec'); if (!box) return;
    const has = !!synBlocks().length;
    let bar = $('#recBar');
    if (srec.mode === 'idle') {
      if (bar) bar.remove();
      box.innerHTML = !has ? '' : srec.info
        ? `<div class="syn-rec-row"><span class="syn-rec-have"><i></i>${tt('recHave')} · ${mmss(srec.info.duration)}</span><button class="ghost" id="recAgain">${tt('reRecord')}</button><button class="ghost syn-rec-del" id="recDel">${tt('del')}</button></div>`
        : `<button class="syn-rec-btn" id="recStart">${MIC_ICO}<span>${tt('recordDay')}</span></button>`;
      if ($('#recStart')) $('#recStart').onclick = recStart;
      if ($('#recAgain')) $('#recAgain').onclick = recStart;
      if ($('#recDel')) $('#recDel').onclick = () => dialog({ title: tt('del'), body: document.createTextNode(tt('recDelAsk')), actions: [
        { label: tt('del'), danger: true, run: async () => { await fetch(recPath(), { method: 'DELETE' }); srec.info = null; paintRec(); } }, { label: tt('cancel'), run: () => {} }] });
      return;
    }
    box.innerHTML = '';
    if (!bar) { bar = document.createElement('div'); bar.id = 'recBar'; bar.className = 'rec-bar'; $('#pageView').appendChild(bar); }
    bar.setAttribute('dir', L() === 'ar' ? 'rtl' : 'ltr');
    if (srec.mode === 'review') {
      bar.innerHTML = `<audio controls src="${srec.url}" preload="metadata"></audio><div class="rec-acts"><button class="primary" id="recSave">${tt('recSave')}</button><button class="ghost" id="recRedo">${tt('reRecord')}</button><button class="ghost" id="recDiscard">${tt('recDiscard')}</button></div>`;
      $('#recSave').onclick = recSave; $('#recRedo').onclick = () => { recDrop(); recStart(); }; $('#recDiscard').onclick = () => { recDrop(); paintRec(); };
      return;
    }
    const paused = srec.mode === 'paused';
    bar.innerHTML = `<span class="rec-dot${paused ? ' paused' : ''}"></span><span class="rec-time" id="recTime">${mmss(elapsed())}</span>`
      + `<button class="primary rec-next" id="recNext">${tt('recNext')} <span aria-hidden="true">↓</span></button>`
      + `<button class="pv-icon" id="recPause" title="${paused ? tt('recResume') : tt('recPause')}" aria-label="${paused ? tt('recResume') : tt('recPause')}">${paused ? '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M7 4.5v15l13-7.5z" fill="currentColor"/></svg>' : '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z" fill="currentColor"/></svg>'}</button>`
      + `<button class="ghost" id="recFinish">${tt('recFinish')}</button><button class="pv-icon" id="recCancel" title="${tt('cancel')}" aria-label="${tt('cancel')}">×</button>`;
    $('#recNext').onclick = recNext; $('#recPause').onclick = recPause; $('#recFinish').onclick = recFinish; $('#recCancel').onclick = recCancel;
  }
  async function recStart() {
    if (!navigator.mediaDevices || !window.MediaRecorder) { A.toast(tt('recInsecure')); return; }
    if (A.play.mode) A.stopModes();
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch { A.toast(tt('recNoMic')); return; }
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported(t)) || '';
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    Object.assign(srec, { stream, rec, chunks: [], marks: [{ i: 0, t: 0 }], cur: 0, acc: 0, t0: performance.now(), mode: 'rec', mime: rec.mimeType || mime || 'audio/webm' });
    rec.ondataavailable = (e) => { if (e.data && e.data.size) srec.chunks.push(e.data); };
    rec.start(1000);
    srec.timer = setInterval(() => { const t = $('#recTime'); if (t) t.textContent = mmss(elapsed()); }, 500);
    $('#pvBody').scrollTop = 0; lightBlock(0); paintRec();
  }
  function recNext() {
    if (srec.mode === 'idle' || srec.mode === 'review') return;
    const n = synBlocks().length; if (srec.cur >= n - 1) return;
    srec.cur++; srec.marks.push({ i: srec.cur, t: Math.round(elapsed() * 10) / 10 }); lightBlock(srec.cur);
  }
  function recPause() {
    if (srec.mode === 'rec') { srec.acc = elapsed(); srec.mode = 'paused'; srec.rec.pause(); }
    else if (srec.mode === 'paused') { srec.t0 = performance.now(); srec.mode = 'rec'; srec.rec.resume(); }
    paintRec();
  }
  function stopStream() { clearInterval(srec.timer); if (srec.stream) srec.stream.getTracks().forEach(t => t.stop()); srec.stream = null; }
  function recFinish() {
    if (!srec.rec) return;
    srec.acc = elapsed(); srec.mode = 'review';
    srec.rec.onstop = () => {
      stopStream();
      srec.blob = new Blob(srec.chunks, { type: srec.mime.split(';')[0] });
      srec.url = URL.createObjectURL(srec.blob); paintRec();
    };
    srec.rec.stop();
  }
  function recDrop() { if (srec.url) URL.revokeObjectURL(srec.url); Object.assign(srec, { blob: null, url: null, chunks: [], rec: null, mode: 'idle' }); $$('#pvBody .rec-cur').forEach(x => x.classList.remove('rec-cur')); }
  function recCancel() { if (srec.rec && srec.rec.state !== 'inactive') { srec.rec.onstop = null; try { srec.rec.stop(); } catch {} } stopStream(); recDrop(); paintRec(); }
  async function recSave() {
    const b = $('#recSave'); if (!b || !srec.blob) return;
    b.disabled = true; b.textContent = tt('recSaving');
    try {
      const q = `?duration=${srec.acc.toFixed(2)}&marks=${encodeURIComponent(JSON.stringify(srec.marks))}`;
      const res = await fetch(recPath() + q, { method: 'PUT', headers: { 'Content-Type': srec.blob.type || 'audio/webm' }, body: srec.blob });
      const j = await res.json(); if (!res.ok) throw new Error(j.error || res.status);
      recDrop(); srec.info = j; paintRec(); A.toast(tt('recSaved'));
    } catch (e) { b.disabled = false; b.textContent = tt('recSave'); A.toast('⚠ ' + e.message); }
  }
  document.addEventListener('keydown', (e) => {
    if (current !== 'synax' || (srec.mode !== 'rec' && srec.mode !== 'paused') || e.target.closest('input, textarea, select')) return;
    if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); recNext(); }
  });

  // "I listen" on the Synaxarium: the day's recording, lighting the paragraph being read (by the marks, or by text length)
  function blockAt(sec, info, blocks) {
    const marks = (info.marks || []).filter(x => x.i < blocks.length);
    if (marks.length > 1) { let i = 0; for (const x of marks) if (x.t <= sec) i = x.i; return i; }
    const w = blocks.map(b => b.textContent.length + 10); const tot = w.reduce((a, b) => a + b, 0) || 1; let acc = 0;
    const f = info.duration ? sec / info.duration : 0; const k = w.findIndex(x => (acc += x) / tot > f); return k < 0 ? blocks.length - 1 : k;
  }
  function timeOf(i, info, blocks) {
    const marks = (info.marks || []).filter(x => x.i < blocks.length);
    if (marks.length > 1) { const m = [...marks].reverse().find(x => x.i <= i); return m ? m.t : 0; }
    const w = blocks.map(b => b.textContent.length + 10); const tot = w.reduce((a, b) => a + b, 0) || 1;
    return info.duration * w.slice(0, i).reduce((a, b) => a + b, 0) / tot;
  }
  async function synListen(atBlock) {
    if (srec.mode !== 'idle') { A.stopModes(); return; }
    const info = await getJson(recPath());
    if (A.play.mode !== 'listen') return;
    if (!info || !info.duration) { A.play.playing = false; A.play.none = true; A.renderBar(); return; }
    srec.info = info;
    const blocks = synBlocks(); if (!blocks.length) return;
    const from = atBlock != null ? Math.min(blocks.length - 1, Math.max(0, atBlock)) : firstVisible(blocks);
    syn.block = from; markEl(blocks[from]);
    A.S.Player.play({ url: info.url, start: 0, end: info.duration }, {
      ontime: (f, sec) => { const i = blockAt(sec, info, blocks); if (i !== syn.block) { syn.block = i; markEl(blocks[i]); } },
      onend: () => { markEl(null); A.stopModes(); },
      onwait: (wt) => { A.play.wait = wt; A.renderBar(); },
      onerror: () => { A.play.playing = false; A.renderBar(); },
    }, timeOf(from, info, blocks) / info.duration);
  }
  A.views.api.synax = {
    scroller: () => $('#pvBody'),
    listen: () => synListen(),
    step: (dd) => { if (A.play.mode === 'listen' && srec.info) { const blocks = synBlocks(); const i = Math.max(0, Math.min(blocks.length - 1, syn.block + dd)); syn.block = i; markEl(blocks[i]); A.S.Player.seekFrac(timeOf(i, srec.info, blocks) / srec.info.duration); } },
    text: () => { const el = $('#pvBody .speaking'); return el ? el.textContent : ''; },
  };

  // ---------- a listen button in a page's header (the Bible tab's "I listen" is not shown on the other pages) ----------
  const LISTEN_ICO = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4.5" height="6.5" rx="1.6"/><rect x="16.5" y="14" width="4.5" height="6.5" rx="1.6"/></svg>';
  const listenOn = () => $('#iListenBtn').getAttribute('aria-pressed') === 'true';
  const listenBtn = () => `<button class="pv-listen${listenOn() ? ' on' : ''}" id="pvListen" title="${tt('listen')}" aria-label="${tt('listen')}" aria-pressed="${listenOn()}">${LISTEN_ICO}</button>`;
  function bindListen() { const b = $('#pvListen'); if (b) b.onclick = () => $('#iListenBtn').click(); }
  new MutationObserver(() => { const b = $('#pvListen'); if (!b) return; const on = listenOn(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); })
    .observe($('#iListenBtn'), { attributes: true, attributeFilter: ['aria-pressed'] });

  // ---------- Ask the pastors: questions answered from the pastors' stored explanations ----------
  // Conversations are kept on this device (newest first) and can be opened again from the history.
  const pst = { author: '', msgs: [], history: [], busy: false, ctl: null, id: null, view: 'chat', q: '' };
  const EXAMPLES = {
    ar: ['ما معنى «أنا هو الكرمة الحقيقية»؟', 'كيف يشرح الآباء مثل الابن الضال؟', 'ما هي التطويبات في متى 5؟'],
    en: ['What does "I am the true vine" mean?', 'How is the parable of the prodigal son explained?', 'What are the Beatitudes in Matthew 5?'],
  };
  const ICO = {
    history: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3 4.5v4h4"/><path d="M12 7.5V12l3 2"/></svg>',
    compose: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h8"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  };
  const HKEY = 'agape-ask-history';
  const loadHist = () => { try { const h = JSON.parse(localStorage.getItem(HKEY) || '[]'); return Array.isArray(h) ? h : []; } catch { return []; } };
  const saveHist = (h) => { try { localStorage.setItem(HKEY, JSON.stringify(h.slice(0, 80))); } catch {} };
  function keepConversation() {
    const msgs = pst.msgs.filter(m => !m.busy && !m.err).map(m => ({ role: m.role, text: m.text, sources: m.sources || undefined }));
    if (!msgs.some(m => m.role === 'bot')) return;
    const h = loadHist().filter(c => c.id !== pst.id);
    pst.id = pst.id || String(Date.now());
    h.unshift({ id: pst.id, t: Date.now(), author: pst.author, msgs });
    saveHist(h);
  }
  const qCount = (n) => (L() === 'ar' ? (n === 1 ? 'سؤال واحد' : n === 2 ? 'سؤالان' : n <= 10 ? `${n} أسئلة` : `${n} سؤالًا`) : (n === 1 ? '1 question' : `${n} questions`));
  function histDay(t) {
    const d = new Date(t); const today = new Date(); today.setHours(0, 0, 0, 0);
    const diff = Math.round((today - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
    if (diff === 0) return tt('hToday'); if (diff === 1) return tt('hYesterday');
    return d.toLocaleDateString(L() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  }
  async function ssePost(url, body, on, signal) {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
    if (!res.ok || !res.body) throw new Error('HTTP ' + res.status);
    const rd = res.body.getReader(); const dec = new TextDecoder(); let buf = '';
    for (;;) {
      const { value, done } = await rd.read(); if (done) break;
      buf += dec.decode(value, { stream: true }); let k;
      while ((k = buf.indexOf('\n\n')) >= 0) { const line = buf.slice(0, k); buf = buf.slice(k + 2); if (line.startsWith('data: ')) on(JSON.parse(line.slice(6))); }
    }
  }
  // a pastor's explanation, or (kind) a verse, a Bible dictionary entry, a chapter of a church book
  const srcLabel = (s) => {
    const bk = A.bookOf(s.book);
    if (s.kind === 'bible') return `${bk ? bk[L()] : s.book} ${s.chapter}${s.verse ? ':' + s.verse : ''}`;
    if (s.kind === 'dict') return String(s.title || '').split('|')[0].trim();
    if (s.kind === 'library') return [s.by, s.title].filter(Boolean).join(' · ');
    const a = A.authors[s.author]; return `${a ? a[L()] : s.author} · ${bk ? bk[L()] : s.book} ${s.chapter === 0 ? tt('introShort') : s.chapter}`;
  };
  const srcShown = (s) => (s.kind === 'dict' || s.kind === 'library' ? !!srcLabel(s) : !!A.bookOf(s.book));
  function msgHtml(m, i) {
    // the language most of it is written in: an English answer may quote an Arabic name or word
    const ar = (m.text.match(/[؀-ۿ]/g) || []).length, la = (m.text.match(/[A-Za-z]/g) || []).length;
    const dir = ar || la ? (ar > la ? 'rtl' : 'ltr') : (L() === 'ar' ? 'rtl' : 'ltr');
    if (m.role === 'user') return `<div class="pst-msg user" dir="${dir}">${esc(m.text)}</div>`;
    const srcs = (m.sources || []).map((s, k) => (srcShown(s) ? `<button class="pst-src" data-m="${i}" data-k="${k}">${esc(srcLabel(s))}</button>` : '')).join('');
    // while it is being written, a blinking caret follows the last word
    const withCaret = (h) => { const k = h.search(/(<\/[a-z0-9]+>\s*)+$/i); return k < 0 ? h + '<span class="pst-caret"></span>' : h.slice(0, k) + '<span class="pst-caret"></span>' + h.slice(k); };
    const body = m.err ? '⚠ ' + esc(m.text) : !m.text ? '<span class="pst-dots"><i></i><i></i><i></i></span>' : m.busy ? withCaret(A.md(m.text)) : A.md(m.text);
    return `<div class="pst-msg bot${m.err ? ' err' : ''}${m.busy ? ' streaming' : ''}" dir="${dir}">${body}${srcs && !m.busy ? `<div class="pst-srcs">${srcs}</div>` : ''}</div>`;
  }
  // repaint only the answer being written; keep the view at the bottom if the reader is there
  function paintLast() {
    const box = $('#pstChat'); const el = box && box.lastElementChild; const i = pst.msgs.length - 1;
    if (!el || !el.classList.contains('bot')) { paintChat(); return; }
    const sc = $('#pvBody'); const atEnd = sc.scrollHeight - sc.scrollTop - sc.clientHeight < 80;
    el.outerHTML = msgHtml(pst.msgs[i], i);
    if (atEnd) sc.scrollTop = sc.scrollHeight;
  }
  function pstTools() {
    const t = $('#pvTools'); if (!t) return;
    const hist = loadHist().length;
    t.innerHTML = (hist || pst.view === 'history' ? `<button class="pv-icon${pst.view === 'history' ? ' on' : ''}" id="pstHist" title="${tt('history')}" aria-label="${tt('history')}" aria-pressed="${pst.view === 'history'}">${ICO.history}</button>` : '')
      + (pst.msgs.length || pst.view === 'history' ? `<button class="pv-icon" id="pstNew" title="${tt('newChat')}" aria-label="${tt('newChat')}">${ICO.compose}</button>` : '');
    if ($('#pstHist')) $('#pstHist').onclick = () => { pst.view = pst.view === 'history' ? 'chat' : 'history'; renderPastors(); };
    if ($('#pstNew')) $('#pstNew').onclick = () => newConversation();
  }
  function newConversation() {
    if (pst.ctl) pst.ctl.abort();
    pst.msgs = []; pst.history = []; pst.busy = false; pst.id = null; pst.view = 'chat';
    renderPastors(); setTimeout(() => { const ta = $('#pstQ'); ta && ta.focus(); }, 50);
  }
  function paintChat() {
    const box = $('#pstChat'); if (!box) return;
    box.innerHTML = pst.msgs.length ? pst.msgs.map(msgHtml).join('')
      : `<div class="pst-empty"><div class="pst-cross">✠</div>${EXAMPLES[L()].map(q => `<button class="pst-ex">${esc(q)}</button>`).join('')}</div>`;
    $$('.pst-ex', box).forEach(b => b.onclick = () => sendPst(b.textContent));
    $$('.pst-src', box).forEach(b => b.onclick = async () => {
      const s = pst.msgs[Number(b.dataset.m)].sources[Number(b.dataset.k)];
      if (s.kind === 'bible') return goVerse(s.book, s.chapter || 1, s.verse);
      if (s.kind === 'dict') return show('dictionary', { entry: s.id });
      if (s.kind === 'library') return show('library');
      await goVerse(s.book, s.chapter || 1); state.author = s.author; A.save(); A.openPanel('explain');
    });
    pstTools();
    $('#pvBody').scrollTop = $('#pvBody').scrollHeight;
  }
  function renderHistory() {
    const lang = L(); const all = loadHist();
    const q = pst.q.trim().toLowerCase();
    const list = q ? all.filter(c => c.msgs.some(m => m.role === 'user' && m.text.toLowerCase().includes(q))) : all;
    let html = ''; let last = '';
    for (const c of list) {
      const day = histDay(c.t); if (day !== last) { html += (last ? '</div>' : '') + `<h4 class="ios-head">${esc(day)}</h4><div class="ios-group pst-hgroup">`; last = day; }
      const first = (c.msgs.find(m => m.role === 'user') || {}).text || '';
      const n = c.msgs.filter(m => m.role === 'user').length;
      const who = c.author && A.authors[c.author] ? A.authors[c.author][lang] : tt('allPastors');
      html += `<div class="pst-hrow"><button class="pst-hopen" data-id="${c.id}"><span class="q" dir="auto">${esc(first)}</span><small>${esc(who)} · ${qCount(n)}</small></button>`
        + `<button class="pst-hdel" data-id="${c.id}" title="${tt('remove')}" aria-label="${tt('remove')}">×</button></div>`;
    }
    if (last) html += '</div>';
    $('#pvBody').innerHTML = `<div class="pv-inner pst-hist" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">`
      + (all.length ? `<input type="search" id="pstHq" class="pst-hq" placeholder="${tt('histSearch')}" value="${esc(pst.q)}" autocomplete="off">` : '')
      + (html || `<p class="pv-sub pst-none">${all.length ? tt('noResults') : tt('noHistory')}</p>`)
      + (all.length ? `<p class="pst-clear"><button class="ghost" id="pstClear">${tt('clearHistory')}</button></p>` : '') + `</div>`;
    pstTools();
    const hq = $('#pstHq');
    if (hq) hq.oninput = () => { pst.q = hq.value; const pos = hq.selectionStart; renderHistory(); const n = $('#pstHq'); n.focus(); n.setSelectionRange(pos, pos); };
    $$('.pst-hopen').forEach(b => b.onclick = () => {
      const c = loadHist().find(x => x.id === b.dataset.id); if (!c) return;
      if (pst.ctl) pst.ctl.abort();
      pst.id = c.id; pst.author = c.author || ''; pst.msgs = c.msgs.map(m => ({ ...m })); pst.busy = false; pst.view = 'chat';
      pst.history = []; for (const m of c.msgs) pst.history.push({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text });
      renderPastors();
    });
    $$('.pst-hdel').forEach(b => b.onclick = () => { saveHist(loadHist().filter(c => c.id !== b.dataset.id)); if (pst.id === b.dataset.id) pst.id = null; renderHistory(); });
    if ($('#pstClear')) $('#pstClear').onclick = () => dialog({ title: tt('clearHistory'), body: document.createTextNode(tt('clearAsk')), actions: [
      { label: tt('clearHistory'), danger: true, run: () => { saveHist([]); pst.id = null; pst.q = ''; renderHistory(); } }, { label: tt('cancel'), run: () => {} }] });
  }
  function renderPastors() {
    head(pst.view === 'history' ? tt('history') : tt('pastors'));
    if (pst.view === 'history') { renderHistory(); return; }
    const lang = L();
    const chips = [['', tt('allPastors')], ...Object.entries(A.authors).map(([id, a]) => [id, a[lang]])];
    $('#pvBody').innerHTML = `<div class="pv-inner pst-page" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">`
      + `<div class="pst-authors">${chips.map(([id, n]) => `<button data-a="${id}" class="${id === pst.author ? 'active' : ''}">${esc(n)}</button>`).join('')}</div>`
      + `<div id="pstChat" class="pst-chat"></div>`
      + `<form id="pstForm" class="pst-form"><textarea id="pstQ" rows="1" placeholder="${tt('askPh')}" dir="auto"></textarea><button class="primary" type="submit" id="pstSend"></button></form></div>`;
    $$('.pst-authors button').forEach(b => b.onclick = () => { pst.author = b.dataset.a; $$('.pst-authors button').forEach(x => x.classList.toggle('active', x === b)); });
    const act = $('.pst-authors button.active'); if (act) act.scrollIntoView({ block: 'nearest', inline: 'center' });
    const ta = $('#pstQ');
    const fit = () => { ta.style.height = 'auto'; ta.style.height = Math.min(160, ta.scrollHeight) + 'px'; sendState(); };
    ta.oninput = fit;
    ta.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!pst.busy) $('#pstForm').requestSubmit(); } };
    // while an answer is being written the button stops it
    $('#pstForm').onsubmit = (e) => { e.preventDefault(); if (pst.busy) { pst.stop && pst.stop(); return; } const q = ta.value.trim(); if (!q) return; ta.value = ''; fit(); sendPst(q); };
    paintChat(); fit();
  }
  const SEND_ICO = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/></svg>';
  const STOP_ICO = '<svg viewBox="0 0 24 24" width="16" height="16"><rect x="5" y="5" width="14" height="14" rx="3" fill="currentColor"/></svg>';
  function sendState() {
    const b = $('#pstSend'); const ta = $('#pstQ'); if (!b || !ta) return;
    b.innerHTML = pst.busy ? STOP_ICO : SEND_ICO; b.classList.toggle('stop', pst.busy);
    b.setAttribute('aria-label', pst.busy ? tt('stop') : tt('send')); b.title = pst.busy ? tt('stop') : tt('send');
    b.disabled = !pst.busy && !ta.value.trim();
  }
  async function sendPst(q) {
    if (pst.busy) return;
    pst.busy = true; pst.ctl = new AbortController();
    const isAr = /[؀-ۿ]/.test(q);
    pst.msgs.push({ role: 'user', text: q });
    const bot = { role: 'bot', text: '', full: '', busy: true, sources: [] }; pst.msgs.push(bot);
    paintChat(); sendState();
    // typing at a reading pace: about 80 letters a second (a timer, so it goes on in a background tab);
    // only a large backlog (a fast AI engine) is written faster
    let ended = false;
    pst.stop = () => { if (pst.ctl) pst.ctl.abort(); bot.full = bot.text; ended = true; };
    const tick = () => {
      if (!pst.msgs.includes(bot)) return; // another conversation was opened
      const left = bot.full.length - bot.text.length;
      if (left > 0) { bot.text = bot.full.slice(0, bot.text.length + (left > 1500 ? Math.ceil(left / 300) : 2)); if (current === 'pastors' && pst.view === 'chat') paintLast(); }
      if (left > 0 || !ended) { setTimeout(tick, 25); return; }
      bot.busy = false; pst.busy = false; pst.stop = null; delete bot.full;
      if (!bot.text) bot.text = '…';
      keepConversation();
      if (current === 'pastors' && pst.view === 'chat') { paintChat(); sendState(); }
    };
    setTimeout(tick, 16);
    try {
      await ssePost('/api/ask', { question: q, lang: isAr ? 'ar' : 'en', author: pst.author || undefined, history: pst.history.slice(-8) }, (ev) => {
        if (ev.type === 'delta') bot.full += ev.text;
        else if (ev.type === 'done') { bot.sources = ev.sources || []; }
        else if (ev.type === 'error') throw new Error(ev.message);
      }, pst.ctl.signal);
      pst.history.push({ role: 'user', content: q }, { role: 'assistant', content: bot.full });
    } catch (e) { if (e.name !== 'AbortError') { bot.err = true; bot.text = bot.full = e.message; } }
    finally { ended = true; pst.ctl = null; }
  }
  A.views.api.pastors = { scroller: () => $('#pvBody'), listen: () => { A.play.playing = false; A.play.none = true; A.renderBar(); }, step: () => {}, text: () => '' };
  // ---------- phone navigation: the floating tab bar, or a slide-in menu opened by a floating button ----------
  const fab = document.createElement('button');
  fab.id = 'navFab'; fab.className = 'nav-fab'; fab.setAttribute('aria-label', 'Menu');
  fab.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
  fab.onclick = () => (document.body.classList.contains('drawer-open') ? closeDrawer() : openDrawer());
  document.body.appendChild(fab);

  // ---------- Search ----------
  const srch = { q: '', scope: 'bible', t: '' };
  function renderSearch() {
    head(tt('search'));
    const body = $('#pvBody');
    body.innerHTML = `<div class="pv-inner"><form id="srchForm" class="srch-form"><input id="srchQ" type="search" placeholder="${tt('searchPh')}" value="${esc(srch.q)}" autocomplete="off"><button class="primary" type="submit">⌕</button></form>`
      + `<div class="srch-opts"><div class="seg small" id="srchScope"><button data-s="bible">${tt('inBible')}</button><button data-s="explain">${tt('inExplain')}</button></div>`
      + `<div class="seg small" id="srchT"><button data-t="">${tt('all')}</button><button data-t="OT">${tt('ot')}</button><button data-t="NT">${tt('nt')}</button><button data-t="DC">${tt('dc')}</button></div></div>`
      + `<p class="pv-sub" id="srchInfo">${tt('searchHint')}</p><div id="srchRes" class="srch-res"></div></div>`;
    const sync = () => { $$('#srchScope button').forEach(b => b.classList.toggle('active', b.dataset.s === srch.scope)); $$('#srchT button').forEach(b => b.classList.toggle('active', b.dataset.t === srch.t)); $('#srchT').classList.toggle('hidden', srch.scope !== 'bible'); };
    $$('#srchScope button').forEach(b => b.onclick = () => { srch.scope = b.dataset.s; sync(); run(); });
    $$('#srchT button').forEach(b => b.onclick = () => { srch.t = b.dataset.t; sync(); run(); });
    $('#srchForm').onsubmit = (e) => { e.preventDefault(); srch.q = $('#srchQ').value.trim(); run(); };
    sync(); setTimeout(() => $('#srchQ').focus(), 50);
    if (srch.q) run();
  }
  const mark1 = (text, q) => { let h = esc(text); for (const w of q.replace(/["«»]/g, ' ').split(/\s+/).filter(x => x.length > 1)) { try { h = h.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), m => `<mark>${m}</mark>`); } catch {} } return h; };
  async function run() {
    const q = srch.q; const res = $('#srchRes'); if (!q) { res.innerHTML = ''; return; }
    res.innerHTML = '<p class="pv-sub">…</p>';
    if (srch.scope === 'bible') {
      const r = await (await fetch(`/api/bible-search?q=${encodeURIComponent(q)}&lang=${encodeURIComponent(A.readLang())}&t=${srch.t}&limit=300`)).json();
      $('#srchInfo').textContent = r.total ? tt('results', { n: r.total }) + (r.total > r.results.length ? ' · ' + tt('more', { n: r.results.length }) : '') : tt('noResults');
      res.innerHTML = r.results.map(x => `<button class="srch-item" data-b="${x.book}" data-c="${x.chapter}" data-v="${x.verse}" dir="${dirOf(r.lang)}"><span class="ref" dir="${L() === 'ar' ? 'rtl' : 'ltr'}">${esc(refName(x.book, x.chapter, x.verse))}</span><span class="txt" lang="${r.lang}">${mark1(x.text, q)}</span></button>`).join('');
      $$('.srch-item', res).forEach(b => b.onclick = () => goVerse(b.dataset.b, Number(b.dataset.c), Number(b.dataset.v)));
    } else {
      const r = await (await fetch(`/api/search?q=${encodeURIComponent(q)}&limit=30`)).json();
      $('#srchInfo').textContent = r.length ? tt('results', { n: r.length }) : tt('noResults');
      res.innerHTML = r.map(x => { const bk = A.bookOf(x.book); const name = bk ? bk[L()] : x.book; return `<button class="srch-item" data-b="${x.book}" data-c="${x.chapter}" data-a="${x.author}"><span class="ref">${esc((A.authors[x.author] || {})[L()] || x.author)}</span><span class="txt">${esc(name)} ${x.chapter === 0 ? '' : x.chapter}</span></button>`; }).join('');
      $$('.srch-item', res).forEach(b => b.onclick = async () => { if (!A.bookOf(b.dataset.b)) return; await goVerse(b.dataset.b, Number(b.dataset.c) || 1); state.author = b.dataset.a; A.save(); A.openPanel('explain'); });
    }
  }

  // ---------- Saved ----------
  function renderSaved() {
    head(tt('saved'));
    const all = Object.entries(marks).map(([k, m]) => { const [b, c, v] = k.split(':'); return { k, b, c: Number(c), v: Number(v), ...m }; }).sort((a, b) => b.t - a.t);
    const lang = L(), rl = A.readLang();
    const txtOf = (x) => { const t = x.text || {}; const l = t[rl] ? rl : t[lang] ? lang : null; return l ? `<div class="txt" lang="${l}" dir="${dirOf(l)}">${esc(t[l])}</div>` : '<div class="txt"></div>'; };
    const item = (x, extra) => `<div class="saved-item ${x.hl ? 'hl-' + x.hl : ''}"><button class="ref" data-k="${x.k}">${esc(refName(x.b, x.c, x.v))}</button>${txtOf(x)}${extra || ''}<button class="rm" data-k="${x.k}" data-what="${extra === undefined ? '' : ''}" title="${tt('remove')}">×</button></div>`;
    const sec = (title, list, kind) => list.length ? `<h3>${title} <small>(${list.length})</small></h3>` + list.map(x => item(x, kind === 'note' ? `<div class="note-txt" dir="auto">✎ ${esc(x.note)}</div>` : '')).join('').replace(/data-what=""/g, `data-what="${kind}"`) : '';
    const html = sec(tt('bookmarks'), all.filter(x => x.bm), 'bm') + sec(tt('notes'), all.filter(x => x.note), 'note') + sec(tt('highlights'), all.filter(x => x.hl), 'hl');
    $('#pvBody').innerHTML = `<div class="pv-inner saved">${html || `<p class="pv-sub">${tt('nothingSaved')}</p>`}</div>`;
    $$('#pvBody .ref').forEach(b => b.onclick = () => { const [bk, c, v] = b.dataset.k.split(':'); goVerse(bk, Number(c), Number(v)); });
    $$('#pvBody .rm').forEach(b => b.onclick = () => { const m = marks[b.dataset.k]; if (!m) return; const w = b.dataset.what; if (w === 'bm') m.bm = false; if (w === 'note') m.note = null; if (w === 'hl') m.hl = null; if (!m.bm && !m.note && !m.hl) delete marks[b.dataset.k]; saveMarks(); renderSaved(); });
  }

  // ---------- Reading plan ----------
  // plan: { id, start (date string), done: { dayIndex: true }, read: { 'Gen:1': true } }
  const plan = load('agape-plan', { id: null, start: null, done: {}, read: {} });
  if (!plan.read) plan.read = {};
  const savePlan = () => store('agape-plan', plan);
  // books are in canonical order in state.books; testament OT / NT / DC (deuterocanon)
  const PLAN_BOOKS = {
    year: (b) => b.testament === 'OT' || b.testament === 'NT',
    all: (b) => true,
    nt: (b) => b.testament === 'NT',
    gospels: (b) => ['Matt', 'Mark', 'Luke', 'John'].includes(b.id),
    ps: (b) => ['Ps', 'Prov'].includes(b.id),
  };
  const PLAN_DAYS = { year: 365, all: 365, nt: 90, gospels: 30, ps: 31 };
  const PLAN_NAME = { year: 'planYear', all: 'planAll', nt: 'planNT', gospels: 'planGospels', ps: 'planPs' };
  function planChapters(id) {
    const books = state.books.filter(PLAN_BOOKS[id] || (() => false));
    // the deuterocanon sits after the Old Testament in the "whole Bible" plan
    if (id === 'all') books.sort((a, b) => ({ OT: 0, DC: 1, NT: 2 }[a.testament] - { OT: 0, DC: 1, NT: 2 }[b.testament]));
    const out = []; for (const b of books) for (let c = 1; c <= b.chapters; c++) out.push([b.id, c]); return out;
  }
  function planDays(id) {
    const ch = planChapters(id); const n = PLAN_DAYS[id]; const days = [];
    for (let d = 0; d < n; d++) days.push(ch.slice(Math.round(d * ch.length / n), Math.round((d + 1) * ch.length / n)));
    return days;
  }
  const dayStart = (s) => { const d = new Date(s); d.setHours(0, 0, 0, 0); return d; };
  const dateOf = (i) => { const d = dayStart(plan.start); d.setDate(d.getDate() + i); return d; };
  const fmtDate = (d, long) => d.toLocaleDateString(L() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', long ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' } : { weekday: 'short', day: 'numeric', month: 'short' });
  const isoDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const chKey = (b, c) => `${b}:${c}`;
  const dayDone = (days, i) => !!plan.done[i] || (days[i].length > 0 && days[i].every(([b, c]) => plan.read[chKey(b, c)]));
  // a chapter of the plan counts as read when the reader reaches its last verse
  let planWatch = null;
  A.hooks.chapter.push((d) => {
    if (!plan.id || !d || !d.book) return;
    const key = chKey(d.book.id, d.chapter);
    const inPlan = planChapters(plan.id).some(([b, c]) => chKey(b, c) === key);
    const reader = $('#reader');
    if (planWatch) reader.removeEventListener('scroll', planWatch);
    planWatch = null;
    if (!inPlan || plan.read[key]) return;
    planWatch = () => {
      const last = $(`#v${d.verses.length}`);
      if (!last || state.book !== d.book.id || state.chapter !== d.chapter) return;
      if (last.getBoundingClientRect().top < reader.getBoundingClientRect().bottom - 40) {
        plan.read[key] = true; savePlan(); reader.removeEventListener('scroll', planWatch); planWatch = null;
      }
    };
    reader.addEventListener('scroll', planWatch, { passive: true });
    setTimeout(() => planWatch && planWatch(), 600); // a short chapter may fit on the screen
  });
  const dayLabel = (list) => { if (!list.length) return ''; const groups = []; for (const [b, c] of list) { const g = groups[groups.length - 1]; if (g && g.b === b && g.to === c - 1) g.to = c; else groups.push({ b, from: c, to: c }); }
    return groups.map(g => `${A.bookOf(g.b)[L()]} ${g.from}${g.to > g.from ? '–' + g.to : ''}`).join('، '); };
  let planShowAll = false;
  function renderPlan() {
    head(tt('plan'));
    const body = $('#pvBody');
    if (!plan.id) {
      const today = isoDate(new Date());
      body.innerHTML = `<div class="pv-inner"><p class="pv-sub">${tt('planIntro')}</p>`
        + `<div class="ios-group"><label class="ios-row"><span>${tt('startDate')}</span><input type="date" id="planStartIn" value="${today}"></label></div>`
        + `<div class="hour-grid">${['year', 'all', 'nt', 'gospels', 'ps'].map(id => `<button class="hour-card" data-plan="${id}"><b>${tt(PLAN_NAME[id])}</b><small>${planChapters(id).length} ${tt('chapters')} · ${PLAN_DAYS[id]} ${tt('days')}</small></button>`).join('')}</div></div>`;
      $$('[data-plan]', body).forEach(b => b.onclick = () => {
        const s = $('#planStartIn').value;
        plan.id = b.dataset.plan; plan.start = (s ? new Date(s + 'T00:00:00') : new Date()).toDateString(); plan.done = {}; plan.read = {};
        savePlan(); planShowAll = false; renderPlan();
      });
      return;
    }
    const days = planDays(plan.id); const n = days.length;
    const raw = Math.floor((dayStart(new Date()) - dayStart(plan.start)) / 864e5);
    const today = Math.max(0, Math.min(n - 1, raw));
    const total = days.reduce((a, d) => a + d.length, 0);
    const readCh = days.flat().filter(([b, c], k) => plan.read[chKey(b, c)]).length;
    const doneDays = days.map((_, i) => dayDone(days, i));
    const doneCount = doneDays.filter(Boolean).length; const pct = Math.round(100 * doneCount / n);
    const missed = Array.from({ length: Math.min(raw, n) }, (_, i) => i).filter(i => !doneDays[i]);
    const finished = doneCount === n;
    const chapBtn = ([b, c]) => `<button data-b="${b}" data-c="${c}" class="${plan.read[chKey(b, c)] ? 'read' : ''}">${plan.read[chKey(b, c)] ? '✓ ' : ''}${esc(A.bookOf(b)[L()])} ${c}</button>`;
    const dayRow = (i, big) => `<div class="plan-day${doneDays[i] ? ' done' : ''}${big ? ' today' : ''}" id="pd${i}"><label><input type="checkbox" data-d="${i}" ${doneDays[i] ? 'checked' : ''}> <span>${tt('day', { d: i + 1, n })} · <small>${fmtDate(dateOf(i))}</small></span></label><div class="plan-links">${days[i].map(chapBtn).join('')}</div></div>`;
    // the first unread chapter, from the earliest unfinished day
    const firstUnread = (() => { for (let i = 0; i < n; i++) if (!doneDays[i]) { const ch = days[i].find(([b, c]) => !plan.read[chKey(b, c)]); if (ch) return ch; } return null; })();
    let html = `<div class="pv-inner"><h3>${tt(PLAN_NAME[plan.id])}</h3>`
      + `<p class="pv-sub">${tt('startDate')}: ${fmtDate(dayStart(plan.start), true)}</p>`
      + `<div class="progress"><div style="width:${pct}%"></div></div><p class="pv-sub">${tt('progress', { p: pct })} · ${tt('readCount', { r: readCh, n: total })}${missed.length ? ' · ' + tt('behind', { n: missed.length }) : ''}</p>`;
    if (finished) html += `<div class="plan-day today"><b>${tt('planDone')}</b></div>`;
    else {
      if (raw < 0) html += `<p class="pv-sub">${tt('notStarted', { d: fmtDate(dayStart(plan.start), true) })}</p>`;
      if (firstUnread) html += `<p><button class="cta" id="planContinue">${tt('continueRead')}: ${esc(A.bookOf(firstUnread[0])[L()])} ${firstUnread[1]}</button></p>`;
      html += `<h3>${tt('today')}</h3>${dayRow(today, true)}`;
      if (missed.length && !(missed.length === 1 && missed[0] === today)) html += `<h3>${tt('missed')}</h3>` + missed.filter(i => i !== today).slice(-7).map(i => dayRow(i)).join('');
      if (today < n - 1) html += `<h3>${tt('upcoming')}</h3>${Array.from({ length: Math.min(5, n - today - 1) }, (_, k) => dayRow(today + 1 + k)).join('')}`;
    }
    html += `<p class="pv-sub">${tt('autoNote')}</p>`;
    html += `<p><button class="ghost" id="planAllBtn">${tt('allDays')} (${n}) ${planShowAll ? '▴' : '▾'}</button></p>`;
    if (planShowAll) for (let w = 0; w * 7 < n; w++) html += `<h4>${tt('week', { w: w + 1 })}</h4>` + Array.from({ length: Math.min(7, n - w * 7) }, (_, k) => dayRow(w * 7 + k, w * 7 + k === today && !finished)).join('');
    html += `<div class="ios-group"><label class="ios-row"><span>${tt('startDate')}</span><input type="date" id="planStartEdit" value="${isoDate(dayStart(plan.start))}"></label></div>`;
    html += `<p>${finished ? `<button class="cta" id="planRestart">${tt('restart')}</button> ` : ''}<button class="ghost" id="planStop">${tt('stopPlan')}</button></p></div>`;
    body.innerHTML = html;
    $$('input[data-d]', body).forEach(cb => cb.onchange = () => {
      const i = Number(cb.dataset.d);
      // ticking a day marks all its chapters read; unticking clears them
      if (cb.checked) { plan.done[i] = true; for (const [b, c] of days[i]) plan.read[chKey(b, c)] = true; }
      else { delete plan.done[i]; for (const [b, c] of days[i]) delete plan.read[chKey(b, c)]; }
      savePlan(); renderPlan();
    });
    $$('.plan-links button', body).forEach(b => b.onclick = () => goVerse(b.dataset.b, Number(b.dataset.c)));
    const cont = $('#planContinue'); if (cont) cont.onclick = () => goVerse(firstUnread[0], firstUnread[1]);
    $('#planAllBtn').onclick = () => { planShowAll = !planShowAll; renderPlan(); if (planShowAll) { const t = $('#pd' + today); if (t) t.scrollIntoView({ block: 'center' }); } };
    $('#planStartEdit').onchange = (e) => { if (!e.target.value) return; plan.start = new Date(e.target.value + 'T00:00:00').toDateString(); savePlan(); renderPlan(); };
    const rs = $('#planRestart'); if (rs) rs.onclick = () => { plan.start = new Date().toDateString(); plan.done = {}; plan.read = {}; savePlan(); renderPlan(); };
    $('#planStop').onclick = () => { plan.id = null; plan.done = {}; plan.read = {}; savePlan(); renderPlan(); };
  }

  // ---------- Settings ----------
  function renderSettings() {
    head(tt('settings'));
    const lang = L(); const p = A.play;
    const fontCards = (which) => FONTS[which].map(([f, ar]) => `<button class="font-card${set[which === 'ar' ? 'fontAr' : 'fontEn'] === f ? ' active' : ''}" data-which="${which}" data-font="${esc(f)}"><span class="sample" style="font-family:'${f}'" dir="${which === 'ar' ? 'rtl' : 'ltr'}">${which === 'ar' ? 'في البدء كان الكلمة' : 'In the beginning was the Word'}</span><small>${esc(which === 'ar' && lang === 'ar' && ar ? ar : f)}</small></button>`).join('');
    const seg = (id, opts, val) => `<div class="seg small" id="${id}">${opts.map(([v, l]) => `<button data-v="${v}" class="${String(v) === String(val) ? 'active' : ''}">${l}</button>`).join('')}</div>`;
    const range = (id, min, max, step, val, fmt) => `<div class="range"><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"><output id="${id}Out">${fmt(val)}</output></div>`;
    const row = (label, ctl) => `<div class="set-row"><span class="set-label">${label}</span><div class="set-ctl">${ctl}</div></div>`;
    const eng = (state.config && state.config.engine) || { engine: 'builtin' };
    $('#pvBody').innerHTML = `<div class="pv-inner settings">
      <section><h3>${tt('sText')}</h3>
        ${row(tt('sLang'), seg('setLang', [['ar', 'عربي'], ['en', 'English']], state.lang))}
        ${row(tt('sBibleLang'), `<select class="select" id="setBibleLang">${state.langs.map(l => `<option value="${esc(l.code)}" ${A.readLang() === l.code ? 'selected' : ''}>${esc(A.langName(l))}</option>`).join('')}</select>`)}
        ${row(tt('sSize'), range('setSize', 0.9, 2.2, 0.05, state.fs, v => Math.round(v * 100 / 1.25) + '%'))}
        ${row(tt('sLine') + ' (ع)', range('setLineAr', 1.4, 2.6, 0.05, set.lineAr, v => Number(v).toFixed(2)))}
        ${row(tt('sLine') + ' (En)', range('setLineEn', 1.3, 2.4, 0.05, set.lineEn, v => Number(v).toFixed(2)))}
        ${row(tt('sNums'), seg('setNums', [[1, tt('on')], [0, tt('off')]], set.nums ? 1 : 0))}
        ${row(A.t('flow'), seg('setFlow', [['para', A.t('flowPara')], ['verse', A.t('flowVerse')]], set.flow === 'verse' ? 'verse' : 'para'))}
        <h4>${tt('sArFont')}</h4><div class="font-grid">${fontCards('ar')}</div>
        <h4>${tt('sEnFont')}</h4><div class="font-grid">${fontCards('en')}</div>
      </section>
      <section><h3>${tt('sLook')}</h3>
        ${row(tt('sTheme'), seg('setTheme', [['day', tt('thParch')], ['light', tt('thLight')], ['night', tt('thNight')], ['auto', tt('thAuto')]], set.theme === 'auto' ? 'auto' : (state.night ? 'night' : state.light ? 'light' : 'day')))}
        ${row(tt('sBg'), seg('setBg', [[1, tt('on')], [0, tt('off')]], set.bg ? 1 : 0))}
        ${row(tt('sNav'), seg('setNav', [['float', tt('navFloat')], ['menu', tt('navMenu')]], set.nav === 'menu' ? 'menu' : 'float'))}
      </section>
      <section><h3>${tt('sVoice')}</h3>
        ${row(tt('sRate'), range('setRate', 0.5, 2, 0.1, p.rate, v => Number(v).toFixed(1) + '×'))}
        ${row(tt('sScroll'), range('setScroll', 6, 150, 2, p.scroll, v => (v / 30).toFixed(1) + '×'))}
        ${row(tt('sMic'), seg('setMic', [[1, tt('on')], [0, tt('off')]], p.mic ? 1 : 0))}
        ${row(tt('sNext'), seg('setNext', [[1, tt('on')], [0, tt('off')]], p.autoNext ? 1 : 0))}
        ${row(tt('sVoices'), `<span class="muted">${tt('recordings')}</span>`)}
      </section>
      <section><h3>${tt('sExplain')}</h3>
        ${row(tt('sAuthor'), `<select class="select" id="setAuthor">${Object.entries(A.authors).map(([id, a]) => `<option value="${id}" ${state.author === id ? 'selected' : ''}>${esc(a[lang])}</option>`).join('')}</select>`)}
        ${row(tt('sExLang'), seg('setExLang', [['ar', 'عربي'], ['en', 'English']], state.exLang))}
        ${row(tt('sEngine'), `<span class="muted">${eng.engine === 'builtin' ? tt('builtin') : esc(eng.label || eng.engine)}</span>`)}
      </section>
      <section><h3>${tt('sData')}</h3>
        <p><button class="ghost" id="setExport">⤓ ${tt('export')}</button> <label class="ghost file-btn">⤒ ${tt('import')}<input type="file" id="setImport" accept="application/json" hidden></label> <button class="ghost" id="setReset">${tt('reset')}</button></p>
      </section>
      <section><h3>${tt('sAbout')}</h3><p class="muted">${tt('about')}</p>
        <h4>${tt('sBibles')}</h4><ul class="bible-srcs">${state.langs.filter(l => l.code !== 'ar' && l.code !== 'en').map(l => `<li><b>${esc(A.langName(l))}</b> <a href="${esc((l.sources || [])[0] || '#')}" target="_blank" rel="noopener" >${esc(l.ed ? l.ed[L()] : l.title)}</a> <small>${/^public domain/i.test(l.licence) ? tt('pd') : `<bdi dir="ltr">${esc(L() === 'ar' ? l.licence.replace(/\s*\(.*\)$/, '') : l.licence)}</bdi>`}</small></li>`).join('')}</ul></section>
    </div>`;
    const segBind = (id, fn) => $$(`#${id} button`).forEach(b => b.onclick = () => { $$(`#${id} button`).forEach(x => x.classList.toggle('active', x === b)); fn(b.dataset.v); });
    const rangeBind = (id, fn, fmt) => { const r = $('#' + id); r.oninput = () => { $('#' + id + 'Out').textContent = fmt(r.value); fn(Number(r.value)); }; };
    segBind('setLang', v => { $(`#langSeg button[data-lang="${v}"]`).click(); });
    $('#setBibleLang').onchange = (e) => A.setText(e.target.value);
    rangeBind('setSize', v => { state.fs = v; A.save(); A.applyUi(); }, v => Math.round(v * 100 / 1.25) + '%');
    rangeBind('setLineAr', v => { set.lineAr = v; saveSet(); applySettings(); }, v => Number(v).toFixed(2));
    rangeBind('setLineEn', v => { set.lineEn = v; saveSet(); applySettings(); }, v => Number(v).toFixed(2));
    segBind('setNums', v => { set.nums = v === '1'; saveSet(); applySettings(); });
    segBind('setFlow', v => { set.flow = v; saveSet(); applySettings(); });
    $$('.font-card').forEach(c => c.onclick = () => { if (c.dataset.which === 'ar') set.fontAr = c.dataset.font; else set.fontEn = c.dataset.font; saveSet(); applySettings(); $$(`.font-card[data-which="${c.dataset.which}"]`).forEach(x => x.classList.toggle('active', x === c)); });
    segBind('setTheme', v => { set.theme = v === 'auto' ? 'auto' : 'manual'; if (v !== 'auto') A.setTheme(v === 'night' ? 'dark' : v === 'light' ? 'light' : 'classic'); saveSet(); applySettings(); });
    segBind('setBg', v => { set.bg = v === '1'; saveSet(); applySettings(); });
    segBind('setNav', v => { set.nav = v; saveSet(); applySettings(); });
    rangeBind('setRate', v => { p.rate = v; A.S.Player.setRate(v); A.savePrefs(); A.renderBar(); }, v => Number(v).toFixed(1) + '×');
    rangeBind('setScroll', v => { p.scroll = v; A.S.AutoScroll.speed = v; A.savePrefs(); A.renderBar(); }, v => (v / 30).toFixed(1) + '×');
    segBind('setMic', v => { p.mic = v === '1'; A.savePrefs(); A.renderBar(); });
    segBind('setNext', v => { p.autoNext = v === '1'; A.savePrefs(); });
    $('#setAuthor').onchange = (e) => { state.author = e.target.value; A.save(); };
    segBind('setExLang', v => { state.exLang = v; A.save(); });
    $('#setExport').onclick = () => {
      const blob = new Blob([JSON.stringify({ app: 'agape-bible', exported: new Date().toISOString(), marks, plan }, null, 1)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'agape-bible-saved.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
    $('#setImport').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try { const d = JSON.parse(await f.text()); Object.assign(marks, d.marks || {}); saveMarks(); if (d.plan && d.plan.id) { Object.assign(plan, d.plan); savePlan(); } A.toast(tt('imported')); } catch (err) { A.toast('⚠ ' + err.message); }
    };
    $('#setReset').onclick = () => { Object.assign(set, DEFAULTS); saveSet(); state.fs = 1.25; A.save(); p.rate = 1; A.S.Player.setRate(1); p.scroll = 30; p.mic = false; p.autoNext = true; A.savePrefs(); A.applyUi(); applySettings(); renderSettings(); A.toast(tt('resetDone')); };
  }

  // ---------- SoundCloud recordings ----------
  // Some chapters (Fr. Barsoum Ishak's Arabic Wisdom, Sirach, 1 Maccabees) exist only on SoundCloud, whose tracks play only
  // in SoundCloud's own player. The app's Player hands such a recording ({ sc }) to that small player, which shows above the
  // play bar while it plays; every other recording plays as before.
  (() => {
    const P = A.S && A.S.Player; if (!P) return;
    const base = {}; for (const k of ['play', 'pause', 'resume', 'stop', 'seekFrac', 'frac', 'skip']) base[k] = P[k].bind(P);
    const baseGet = (k) => Object.getOwnPropertyDescriptor(P, k).get;
    const was = { playing: baseGet('playing'), active: baseGet('active') };
    let api = null, box = null, w = null, cur = null, gen = 0;
    const loadApi = () => api || (api = new Promise((ok, no) => {
      const s = document.createElement('script'); s.src = 'https://w.soundcloud.com/player/api.js';
      s.onload = () => ok(window.SC); s.onerror = () => { api = null; no(new Error('SoundCloud')); }; document.head.appendChild(s);
    }));
    const OPTS = { auto_play: true, visual: false, show_artwork: false, show_comments: false, show_teaser: false, hide_related: true, show_reposts: false, color: '#8a3a16' };
    const show = (on) => { if (box) box.classList.toggle('on', on); };
    const sync = () => { if (cur && A.play.mode === 'listen') { A.play.playing = cur.playing; A.renderBar(); } };
    function end(kind, err) { const c = cur; if (!c) return; cur = null; show(false); if (kind === 'end') c.h.onend && c.h.onend(); else c.h.onerror && c.h.onerror(err || new Error('SoundCloud')); }
    async function open(url) {
      const SC = await loadApi();
      if (w) { await new Promise(r => w.load(url, { ...OPTS, callback: r })); return; }
      box = document.createElement('div'); box.className = 'sc-dock';
      const q = Object.entries(OPTS).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
      box.innerHTML = `<iframe title="SoundCloud" allow="autoplay" scrolling="no" frameborder="no" src="https://w.soundcloud.com/player/?url=${encodeURIComponent(url)}&${q}"></iframe>`;
      document.body.appendChild(box);
      w = SC.Widget($('iframe', box));
      await new Promise(r => w.bind(SC.Widget.Events.READY, r));
      const E = SC.Widget.Events;
      w.bind(E.PLAY_PROGRESS, (e) => {
        const c = cur; if (!c) return;
        c.pos = e.currentPosition;
        if (!c.dur) { w.getDuration(d => { if (cur === c) c.dur = d; }); return; }
        if (!c.seeked) { c.seeked = true; if (c.from > 0) { w.seekTo(c.from * c.dur); return; } }
        c.h.ontime && c.h.ontime(c.pos / c.dur, c.pos / 1000);
      });
      w.bind(E.PLAY, () => { if (cur) { cur.playing = true; cur.h.onwait && cur.h.onwait(false); sync(); } });
      // paused from SoundCloud's own button too; SoundCloud also pauses just before it finishes, so a finish wins
      w.bind(E.PAUSE, () => { const c = cur; if (!c) return; c.playing = false; setTimeout(() => { if (cur === c && !c.playing) sync(); }, 500); });
      w.bind(E.FINISH, () => end('end'));
      w.bind(E.ERROR, () => end('error'));
    }
    P.play = function (seg, h = {}, from = 0) {
      if (!seg || !seg.sc) { if (cur) { gen++; cur = null; show(false); if (w) w.pause(); } return base.play(seg, h, from); }
      base.stop();
      const my = ++gen; cur = { seg, h, from, dur: 0, pos: 0, playing: false, seeked: false };
      h.onwait && h.onwait(true); show(true);
      open(seg.sc).then(() => { if (my !== gen || !cur) return; show(true); w.play(); }).catch((e) => { if (my === gen) end('error', e); });
    };
    P.pause = () => (cur ? (w && w.pause()) : base.pause());
    P.resume = () => (cur ? (w && w.play()) : base.resume());
    P.stop = () => { if (cur) { gen++; cur = null; show(false); if (w) w.pause(); } base.stop(); };
    P.seekFrac = (f) => (cur ? (cur.dur && w && w.seekTo(Math.min(1, Math.max(0, f)) * cur.dur)) : base.seekFrac(f));
    P.frac = () => (cur ? (cur.dur ? cur.pos / cur.dur : 0) : base.frac());
    P.skip = (sec) => (cur ? (w && w.seekTo(Math.max(0, cur.pos + sec * 1000))) : base.skip(sec));
    Object.defineProperty(P, 'playing', { configurable: true, get() { return cur ? cur.playing : was.playing.call(P); } });
    Object.defineProperty(P, 'active', { configurable: true, get() { return cur ? true : was.active.call(P); } });
  })();

  // ---------- Following the recordings: where each verse, phrase and word is really spoken ----------
  // Most recordings come already timed word by word (tools/timings/align.py, method "align-1", in the recording's info).
  // Otherwise, the first time a recording plays, the app measures it: it finds the reader's pauses and matches them to the ends
  // of the text's phrases (punctuation) and verses, so every verse and phrase gets its real start and end. The result is
  // kept on the server (/api/timing) for every later play. With it the Player:
  //  - plays a chapter from where it really starts (several English chapters share one file),
  //  - turns the real position into the position the page expects, so the lit verse / section is the one being read,
  //  - lights the word being read inside it.
  // A page tells the Player what it shows through the recording it plays: { kind, lang, id, group } (from the server)
  // and, for sections that are not Bible verses, seg.texts and seg.cum (the shares of the recording the page uses).
  const Sync = (() => {
    const P = A.S && A.S.Player; if (!P) return null;
    const inner = { play: P.play, stop: P.stop, seekFrac: P.seekFrac };
    const PUNCT = /[،,.:؛;!?؟…]["'»”’)\]]*$/;
    const letters = (s) => (s.match(/[\p{L}\p{N}]/gu) || []).length;
    // a text -> its words and phrases (a phrase ends at punctuation), each phrase { w0, w1, wt }
    function phrasesOf(text) {
      const words = String(text || '').match(/\S+/g) || [];
      const ph = []; let w0 = 0, wt = 0;
      words.forEach((w, i) => { wt += letters(w) + 1.5; if (PUNCT.test(w) || i === words.length - 1) { ph.push({ w0, w1: i + 1, wt: Math.max(2, wt) }); w0 = i + 1; wt = 0; } });
      return { words, ph: ph.length ? ph : [{ w0: 0, w1: 0, wt: 2 }] };
    }

    // ----- the recording's pauses (decoded by the browser at 8 kHz, loudness in 20 ms steps) -----
    async function pausesOf(url) {
      const res = await fetch('/api/audio-proxy?u=' + encodeURIComponent(url));
      if (!res.ok) throw new Error('audio ' + res.status);
      const ab = await new OfflineAudioContext(1, 8000, 8000).decodeAudioData(await res.arrayBuffer());
      const x = ab.getChannelData(0); lastAudio = { url, x }; const F = Math.round(ab.sampleRate * 0.02); const n = Math.floor(x.length / F);
      const e = new Float32Array(n);
      for (let i = 0; i < n; i++) { let s = 0; for (let k = i * F, z = k + F; k < z; k++) s += x[k] * x[k]; e[i] = Math.sqrt(s / F); }
      const sm = new Float32Array(n); for (let i = 0; i < n; i++) sm[i] = (e[Math.max(0, i - 1)] + e[i] + e[Math.min(n - 1, i + 1)]) / 3;
      const sorted = Array.from(sm).sort((a, b) => a - b); const q = (p) => sorted[Math.floor(p * (n - 1))];
      const thr = q(0.08) + 0.22 * (q(0.65) - q(0.08));
      let T0 = 0, T1 = n - 1; while (T0 < n && sm[T0] < thr) T0++; while (T1 > T0 && sm[T1] < thr) T1--;
      const pauses = []; let st = -1;
      for (let i = T0; i <= T1; i++) {
        if (sm[i] < thr) { if (st < 0) st = i; }
        else if (st >= 0) { if (i - st >= 9) pauses.push([st * 0.02, i * 0.02]); st = -1; }
      }
      return { dur: ab.duration, T0: T0 * 0.02, T1: (T1 + 1) * 0.02, pauses };
    }

    // ----- matching: units (phrases; optional spoken headings) to the stretches of speech between pauses -----
    function align(units, au) {
      const { T0, T1, pauses } = au; const M = pauses.length; const B = M + 2; const U = units.length;
      const tStart = (b) => (b === 0 ? T0 : pauses[b - 1][1]);
      const tEnd = (b) => (b === 0 ? T0 : b === M + 1 ? T1 : pauses[b - 1][0]);
      const plen = (b) => (b >= 1 && b <= M ? pauses[b - 1][1] - pauses[b - 1][0] : 0);
      const S = new Float64Array(B); for (let b = 1; b < B; b++) S[b] = S[b - 1] + (b <= M ? 0.15 + 1.6 * Math.max(0, plen(b) - 0.35) : 0); // a long pause inside a phrase is unlikely
      const ends = new Float64Array(B); for (let b = 0; b < B; b++) ends[b] = tEnd(b);
      const cumW = [0]; for (const u of units) cumW.push(cumW[cumW.length - 1] + u.wt);
      let rate = (T1 - T0) / cumW[U]; let path = null;
      const K = 16;
      for (let pass = 0; pass < 2; pass++) {
        const dp = new Float64Array((U + 1) * B).fill(Infinity); const bk = new Int32Array((U + 1) * B).fill(-1);
        dp[0] = 0;
        const band = Math.max(25, (pass ? 0.07 : 0.14) * (T1 - T0));
        let lo = 0;
        for (let u = 1; u <= U; u++) {
          const un = units[u - 1]; const exp = rate * un.wt; const row = u * B, prev = (u - 1) * B;
          if (un.opt) for (let b = 0; b < B; b++) if (dp[prev + b] + 0.4 < dp[row + b]) { dp[row + b] = dp[prev + b] + 0.4; bk[row + b] = -2 - b; }
          const E = T0 + (T1 - T0) * cumW[u] / cumW[U]; // where it should be (pauses included)
          while (lo < B - 1 && ends[lo] < E - band) lo++;
          for (let b = Math.max(1, lo); b < B && ends[b] <= E + band; b++) {
            const bcost = b === M + 1 ? 0 : un.strong ? 3 * Math.max(0, 0.6 - plen(b)) : 1.2 * Math.max(0, 0.28 - plen(b));
            for (let a = b - 1; a >= 0 && a >= b - K; a--) {
              const pd = dp[prev + a]; if (pd === Infinity) continue;
              const d = ends[b] - tStart(a); if (d < 0.08) continue;
              const r = Math.log(d / exp); const loose = un.opt || un.head; // spoken headings and announcements: their own sentences and pauses are unknown
              const c = pd + (loose ? 1 : 4) * r * r + (loose ? 0.05 * (b - 1 - a) : S[b - 1] - S[a]) + bcost;
              if (c < dp[row + b]) { dp[row + b] = c; bk[row + b] = a; }
            }
          }
        }
        if (dp[U * B + M + 1] === Infinity) return null;
        // the units' [start, end] (null for a heading the reader did not say)
        path = new Array(U); let b = M + 1;
        for (let u = U; u >= 1; u--) {
          const a = bk[u * B + b];
          if (a <= -2) { path[u - 1] = null; b = -2 - a; continue; }
          path[u - 1] = [tStart(a), tEnd(b)]; b = a;
        }
        let sd = 0, sw = 0; units.forEach((un, i) => { if (!un.opt && !un.head && path[i]) { sd += path[i][1] - path[i][0]; sw += un.wt; } });
        if (sw) rate = sd / sw;
      }
      return path;
    }

    // ----- what a recording holds: the chapters (or sections) in it, in order -----
    const chapterCache = {};
    const chapterTexts = async (lang, id) => {
      const [b, c] = id.split('.'); const k = lang + ':' + id;
      // another language: its book's text (the app's verse numbering, so verse n is the page's verse n)
      if (!chapterCache[k]) chapterCache[k] = lang === 'ar' || lang === 'en'
        ? fetch(`/api/chapter/${b}/${c}`).then(r => r.json()).then(d => d.verses.map(v => (lang === 'ar' ? v.ar : v.en) || ''))
        : fetch(`/api/chapter/${b}/${c}`).then(r => r.json()).then(async d => { const tx = await fetch(`/api/text/${lang}/${b}`).then(r => (r.ok ? r.json() : null)); const ch = (tx && tx.chapters[c - 1]) || []; return d.verses.map((v, i) => ch[i] || ''); });
      return chapterCache[k];
    };
    async function unitsFor(seg) {
      const parts = []; // [{ id, texts }]
      if (seg.kind === 'bible') for (const id of seg.group || [seg.id]) parts.push({ id, texts: await chapterTexts(seg.lang, id) });
      else parts.push({ id: seg.id, texts: seg.texts || [] });
      const libri = seg.kind === 'bible' && ((seg.lang === 'en' && /archive.org/.test(seg.url)) || !!seg.lv); // LibriVox: announcements
      const units = []; const map = []; // map: per part, per unit text, its phrase unit indexes
      parts.forEach((p, pi) => {
        // a spoken heading may come first ("الأصحاح الثالث"); LibriVox files always open with an announcement and say
        // "Chapter N" before each chapter, so there it is not optional
        units.push(libri ? { wt: pi === 0 ? 170 : 14, strong: true, head: true } : { opt: true, wt: 16 });
        map.push(p.texts.map(t => {
          const { ph } = phrasesOf(t); const idx = [];
          ph.forEach((x, k) => { idx.push(units.length); units.push({ wt: x.wt, strong: k === ph.length - 1 }); });
          return idx;
        }));
      });
      units.push(libri ? { wt: 60, head: true } : { opt: true, wt: 20 }); // a closing announcement ("End of chapter …")
      return { parts, units, map };
    }
    // measure a recording and keep the result for every part of it
    const measuring = {};
    function measure(seg) {
      const key = seg.lang + ':' + seg.url;
      if (!measuring[key]) measuring[key] = (async () => {
        const [{ parts, units, map }, au] = await Promise.all([unitsFor(seg), pausesOf(seg.url)]);
        const path = align(units, au); if (!path) throw new Error('no match');
        const out = {};
        for (let pi = 0; pi < parts.length; pi++) {
          const ph = map[pi].map(idx => idx.map(u => path[u] || [0, 0]));
          const starts = ph.map(list => list[0][0]);
          const t = { start: Math.max(0, starts[0] - 0.25), end: ph[ph.length - 1].slice(-1)[0][1] + 0.35, starts, ph, url: seg.url, method: 'pauses-1' };
          out[parts[pi].id] = t;
          fetch(`/api/timing/${seg.kind}/${seg.lang}/${parts[pi].id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(t) }).catch(() => {});
        }
        return out;
      })().catch((e) => { delete measuring[key]; throw e; });
      return measuring[key];
    }

    // ----- playing: real position <-> the position the page expects -----
    let cur = null; let gen = 0; let ticker = null;
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const textCum = (texts) => { const w = texts.map(t => t.length + 14); const tot = w.reduce((a, b) => a + b, 0) || 1; let acc = 0; return w.map(x => (acc += x) / tot); };
    function unitAt(t, p) { let k = 0; while (k + 1 < t.starts.length && t.starts[k + 1] <= p) k++; return k; }
    const unitEnd = (t, k) => (k + 1 < t.starts.length ? t.starts[k + 1] : t.end);
    function toPage(c, p) { // real seconds -> the page's share of the recording
      const t = c.t; const k = unitAt(t, p); const s = t.starts[k], e = unitEnd(t, k);
      const c0 = k ? c.cum[k - 1] : 0; return c0 + clamp((p - s) / Math.max(0.05, e - s), 0, 1) * (c.cum[k] - c0);
    }
    function toReal(c, f) { // the page's share -> real seconds
      const t = c.t; let k = 0; while (k < c.cum.length - 1 && c.cum[k] <= f) k++;
      const c0 = k ? c.cum[k - 1] : 0; const u = clamp((f - c0) / Math.max(1e-6, c.cum[k] - c0), 0, 1);
      return t.starts[k] + u * (unitEnd(t, k) - t.starts[k]);
    }
    const realFrac = (seg, p) => clamp((p - (seg.start || 0)) / Math.max(0.05, (seg.end || P.el.duration || 1) - (seg.start || 0)), 0, 1);
    // every word already timed: recognised here (asr-1) or measured offline for every recording (align-1, tools/timings/align.py)
    const exact = (t) => !!t && (t.method === 'asr-1' || t.method === 'align-1') && !!t.wd;

    // ----- the word being read -----
    function wordify(el) {
      if (!el || el.dataset.words) return el;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement.closest('.n, sup, button, .note-ico') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
      const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
      for (const n of nodes) {
        const parts = n.nodeValue.split(/(\s+)/); if (parts.length < 2 && !parts[0].trim()) continue;
        const frag = document.createDocumentFragment();
        for (const s of parts) { if (!s) continue; if (/^\s+$/.test(s)) frag.appendChild(document.createTextNode(s)); else { const w = document.createElement('span'); w.className = 'w'; w.textContent = s; frag.appendChild(w); } }
        n.parentNode.replaceChild(frag, n);
      }
      el.dataset.words = '1'; return el;
    }
    function textEl(c, k) {
      const sp = $$('.speaking').filter(x => !x.closest('#panel'))[0]; if (!sp) return null;
      if (sp.classList.contains('verse')) return $(`.${c.seg.lang}`, sp);
      return $('.say', sp) || sp;
    }
    function showWord(c, p) {
      const t = c.t; if (!t.ph && !t.wd) return;
      const k = unitAt(t, p); const el = textEl(c, k); if (!el) return;
      const words = c.words[k] || [];
      if (t.wd && t.wd[k] && t.wd[k].length) { // the time of every word (recognised speech)
        let idx = 0; const wt = t.wd[k]; while (idx + 1 < wt.length && wt[idx + 1] <= p + 0.04) idx++;
        return paintWord(c, el, idx, words.length);
      }
      const { ph } = c.phr[k] || phrasesOf(''); const times = (t.ph && t.ph[k]) || [];
      let j = 0; while (j + 1 < times.length && times[j + 1][0] <= p) j++;
      const x = ph[j]; const tm = times[j]; if (!x || !tm) return;
      let idx = x.w0;
      if (x.w1 > x.w0) {
        const u = clamp((p - tm[0]) / Math.max(0.1, tm[1] - tm[0]), 0, 0.999);
        const lens = words.slice(x.w0, x.w1).map(w => letters(w) + 1.5); const tot = lens.reduce((a, b) => a + b, 0); let acc = 0, i = 0;
        while (i < lens.length - 1 && (acc + lens[i]) / tot <= u) { acc += lens[i]; i++; }
        idx = x.w0 + i;
      }
      paintWord(c, el, idx, words.length);
    }
    function paintWord(c, el, idx, nWords) {
      const spans = $$('.w', wordify(el));
      while (spans[idx] && !letters(spans[idx].textContent) && idx > 0) idx--; // a lone "," stays with the word before it
      if (spans.length && spans.length !== nWords) idx = Math.min(spans.length - 1, Math.round(idx * spans.length / Math.max(1, nWords))); // the page shows another wording
      if (c.lastEl !== el || c.lastW !== idx) {
        $$('.w-now').forEach(s => s.classList.remove('w-now'));
        if (spans[idx]) spans[idx].classList.add('w-now');
        c.lastEl = el; c.lastW = idx;
      }
    }
    function startTicker() {
      clearInterval(ticker);
      ticker = setInterval(() => { const c = cur; if (!c || !c.t || P.el.paused) return; showWord(c, P.el.currentTime); }, 60);
    }
    const clearWords = () => $$('.w-now').forEach(s => s.classList.remove('w-now'));

    // ----- English: the words themselves (speech recognition, kept ahead of the listener) -----
    // A small Whisper model runs in a background worker in the browser (WebGPU when there is one) on the stretch being
    // played, 28 s at a time, a little faster than the reading. Its words are matched to the text's words, so every word
    // gets the time it is spoken; the whole chapter's result is kept on the server (method "asr-1") for every later play.
    const ASR = (() => {
      let worker = null, seq = 0; const waiting = new Map();
      function get() {
        if (worker) return worker;
        const code = `import { pipeline } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.0.2';
          let asr = null;
          const init = (async () => {
            const gpu = !!(self.navigator && self.navigator.gpu);
            try { asr = await pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny.en', gpu ? { device: 'webgpu', dtype: 'fp32' } : { dtype: 'q8' }); }
            catch (e) { asr = await pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny.en', { dtype: 'q8' }); }
          })();
          self.onmessage = async (e) => {
            const { id, audio } = e.data;
            try { await init; const out = await asr(audio, { return_timestamps: 'word' });
              self.postMessage({ id, words: (out.chunks || []).map(c => [c.text, c.timestamp[0], c.timestamp[1] == null ? c.timestamp[0] : c.timestamp[1]]) }); }
            catch (err) { self.postMessage({ id, error: String(err && err.message || err) }); }
          };`;
        worker = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })), { type: 'module' });
        worker.onmessage = (e) => { const w = waiting.get(e.data.id); if (!w) return; waiting.delete(e.data.id); e.data.error ? w.no(new Error(e.data.error)) : w.ok(e.data.words); };
        worker.onerror = (e) => { for (const w of waiting.values()) w.no(new Error('recognition unavailable')); waiting.clear(); worker = null; };
        return worker;
      }
      // 8 kHz samples beginning at t0 seconds -> words [{ n (normalised), t }], times in the file
      function words(x8, t0) {
        const s = t0; const L = x8.length;
        const up = new Float32Array(L * 2); // Whisper wants 16 kHz
        for (let i = 0; i < L; i++) { const v = x8[i], n = i + 1 < L ? x8[i + 1] : v; up[2 * i] = v; up[2 * i + 1] = (v + n) / 2; }
        const id = ++seq;
        return new Promise((ok, no) => { waiting.set(id, { ok, no }); get().postMessage({ id, audio: up }, [up.buffer]); })
          .then(list => list.map(([text, t0]) => ({ n: normW(text), t: s + t0 })).filter(w => w.n));
      }
      // load the model ahead (it was downloaded before), so the first stretch is quick
      let warmed = false;
      async function warm() {
        if (warmed || !window.caches) return; warmed = true;
        try { if (!(await caches.has('transformers-cache'))) { warmed = false; return; } } catch { return; }
        const id = ++seq; get().postMessage({ id, audio: new Float32Array(16000) }); waiting.set(id, { ok: () => {}, no: () => {} });
      }
      return { words, warm };
    })();
    A.hooks.chapter.push(() => { if (L() === 'en') setTimeout(() => ASR.warm(), 1500); });
    const normW = (w) => String(w).toLowerCase().replace(/[^a-z؀-ۿ]/g, '');
    let lastAudio = null; // the last recording decoded (8 kHz), for recognition after measuring
    async function samplesOf(url) {
      if (lastAudio && lastAudio.url === url) return lastAudio.x;
      const res = await fetch('/api/audio-proxy?u=' + encodeURIComponent(url)); if (!res.ok) throw new Error('audio ' + res.status);
      const ab = await new OfflineAudioContext(1, 8000, 8000).decodeAudioData(await res.arrayBuffer());
      lastAudio = { url, x: ab.getChannelData(0) }; return lastAudio.x;
    }
    // the text's words to the recognised words (local alignment: the recognised stretch may cover part of the chapter)
    function matchWords(flat, heard) {
      const N = flat.length, K = heard.length; if (!N || !K) return [];
      const near = (a, b) => { if (a === b) return 3; if (a.length >= 4 && b.length >= 4 && (a.startsWith(b.slice(0, 4)) || b.startsWith(a.slice(0, 4)))) return 1; return -2; };
      const H = new Float32Array((N + 1) * (K + 1)); const D = new Uint8Array((N + 1) * (K + 1)); // 1 diag, 2 up, 3 left
      let best = 0, bi = 0, bj = 0;
      for (let i = 1; i <= N; i++) {
        const fi = flat[i - 1].n;
        for (let j = 1; j <= K; j++) {
          const k = i * (K + 1) + j;
          const dg = H[k - K - 2] + near(fi, heard[j - 1].n), up = H[k - K - 1] - 1, lf = H[k - 1] - 1;
          let v = 0, d = 0; if (dg > v) { v = dg; d = 1; } if (up > v) { v = up; d = 2; } if (lf > v) { v = lf; d = 3; }
          H[k] = v; D[k] = d; if (v > best) { best = v; bi = i; bj = j; }
        }
      }
      const pairs = []; let i = bi, j = bj;
      while (i > 0 && j > 0) {
        const k = i * (K + 1) + j; const d = D[k]; if (!d) break;
        if (d === 1) { if (flat[i - 1].n === heard[j - 1].n || near(flat[i - 1].n, heard[j - 1].n) > 0) pairs.push([i - 1, heard[j - 1].t]); i--; j--; }
        else if (d === 2) i--; else j--;
      }
      return pairs.reverse();
    }
    // a timing from the matched words (other words placed between them by their length; outside them the old timing stays)
    function fromWords(c, flat, pairs) {
      const t = c.t; if (pairs.length < 4) return null;
      const time = new Array(flat.length).fill(null); for (const [i, s] of pairs) time[i] = s;
      // keep only matches that go forward in time
      let last = -1; for (let i = 0; i < time.length; i++) { if (time[i] == null) continue; if (time[i] <= last) time[i] = null; else last = time[i]; }
      const idx = []; time.forEach((v, i) => { if (v != null) idx.push(i); });
      if (idx.length < 4) return null;
      const first = idx[0], lastI = idx[idx.length - 1];
      const chars = flat.map(f => f.ch + 1.5); const cum = [0]; chars.forEach(ch => cum.push(cum[cum.length - 1] + ch));
      for (let k = 0; k + 1 < idx.length; k++) {
        const a = idx[k], b = idx[k + 1];
        for (let i = a + 1; i < b; i++) time[i] = time[a] + (time[b] - time[a]) * (cum[i] - cum[a]) / (cum[b] - cum[a]);
      }
      // before the first and after the last recognised word: at the reader's own pace in the recognised stretch
      const span = cum[lastI] - cum[first];
      const rate = span > 0 ? clamp((time[lastI] - time[first]) / span, 0.03, 0.15) : 0.065;
      for (let i = 0; i < first; i++) time[i] = time[first] - (cum[first] - cum[i]) * rate;
      for (let i = lastI + 1; i < flat.length; i++) time[i] = time[lastI] + (cum[i] - cum[lastI]) * rate;
      // every word of every verse (a word with no letters takes its neighbour's time)
      const wd = c.words.map(ws => ws.map(() => null));
      flat.forEach((f, i) => { wd[f.v][f.i] = Math.round(time[i] * 100) / 100; });
      wd.forEach(list => {
        for (let i = 1; i < list.length; i++) if (list[i] == null) list[i] = list[i - 1];
        for (let i = list.length - 2; i >= 0; i--) if (list[i] == null) list[i] = list[i + 1];
      });
      const starts = wd.map((list, v) => (list.length && list[0] != null ? list[0] : t.starts[v]));
      for (let v = 1; v < starts.length; v++) if (starts[v] < starts[v - 1]) starts[v] = starts[v - 1];
      const lastW = flat[flat.length - 1]; const covered = lastI >= flat.length - 3; // its last words (one may not be recognised)
      const end = Math.max(starts[starts.length - 1] + 0.3, time[flat.length - 1] + lastW.ch * 0.07 + 0.35);
      return { ...t, start: Math.max(0, starts[0] - 0.25), end, starts, wd, full: first <= 2 && covered };
    }
    // ----- a stretch of a long MP3 without the whole file (fixed bitrate: each second is a known number of bytes) -----
    const mp3s = {};
    function mp3Info(url) {
      if (!mp3s[url]) mp3s[url] = (async () => {
        const r = await fetch('/api/audio-proxy?u=' + encodeURIComponent(url), { headers: { Range: 'bytes=0-65535' } });
        if (r.status !== 206) return null;
        const total = Number(((r.headers.get('content-range') || '').split('/')[1]) || 0); if (!total) return null;
        const b = new Uint8Array(await r.arrayBuffer());
        let p = 0;
        if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) p = 10 + ((b[6] & 127) << 21 | (b[7] & 127) << 14 | (b[8] & 127) << 7 | (b[9] & 127)) + (b[5] & 0x10 ? 10 : 0);
        for (; p + 4 < b.length; p++) if (b[p] === 0xff && (b[p + 1] & 0xe0) === 0xe0) break; // the first audio frame
        if (p + 4 >= b.length) return null;
        const ver = (b[p + 1] >> 3) & 3, layer = (b[p + 1] >> 1) & 3, bi = b[p + 2] >> 4, si = (b[p + 2] >> 2) & 3;
        if (layer !== 1) return null; // MPEG layer III only
        const kbps = (ver === 3 ? [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320] : [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160])[bi];
        if (!kbps || si === 3) return null;
        if (/Xing|VBRI/.test(String.fromCharCode(...b.subarray(p, Math.min(b.length, p + 200))))) return null; // variable bitrate
        const bps = kbps * 125; return { start: p, bps, total, dur: (total - p) / bps };
      })().catch(() => null);
      return mp3s[url];
    }
    // the samples (8 kHz) of [s, e) seconds, the time of the first one, and the recording's length
    async function audioSlice(url, s, e) {
      const info = await mp3Info(url);
      if (!info) { const x = await samplesOf(url); const a = Math.floor(Math.max(0, s) * 8000); return { x: x.subarray(a, Math.floor(e * 8000)), t0: a / 8000, dur: x.length / 8000 }; }
      const a = Math.max(info.start, info.start + Math.floor((s - 0.5) * info.bps)), z = Math.min(info.total - 1, info.start + Math.ceil((e + 0.5) * info.bps));
      const r = await fetch('/api/audio-proxy?u=' + encodeURIComponent(url), { headers: { Range: `bytes=${a}-${z}` } });
      const ab = await new OfflineAudioContext(1, 8000, 8000).decodeAudioData(await r.arrayBuffer());
      return { x: ab.getChannelData(0), t0: (a - info.start) / info.bps, dur: info.dur };
    }
    const recordingLength = async (url) => { const i = await mp3Info(url); return i ? i.dur : (await samplesOf(url)).length / 8000; };
    // until a recording is measured or recognised: each verse's share of the chapter's place in the file, by its length
    async function estimateTiming(seg, texts) {
      const start = seg.start != null ? seg.start : 0;
      const end = seg.end != null ? seg.end : await recordingLength(seg.url);
      const w = texts.map(t => letters(t) + 10); const tot = w.reduce((a, b) => a + b, 0) || 1; let acc = 0;
      const starts = w.map(x => { const s = start + (end - start) * acc / tot; acc += x; return Math.round(s * 100) / 100; });
      return { start, end, starts, ph: null, url: seg.url, method: 'estimate' };
    }

    // A recognition job: the chapter playing (live) or the next one, prepared while this one plays.
    // job: { seg, words, t, at (the listener's place, seconds), live() (still wanted), update(t), first() (that place is timed) }
    // The recognised words are first matched against the text of every chapter in the recording, to find where this
    // chapter really is (the measured guess can be far off in a long file); then the whole chapter is recognised.
    const jobs = {};
    function gaps(lo, hi, done) { // the parts of [lo, hi] not recognised yet
      const out = []; let p = lo;
      for (const [a, b] of done.slice().sort((x, y) => x[0] - y[0])) { if (b <= p) continue; if (a > p + 1.5) out.push([p, Math.min(a, hi)]); p = Math.max(p, b); if (p >= hi) break; }
      if (hi - p > 1.5) out.push([p, hi]);
      return out.filter(g => g[1] - g[0] > 1.5);
    }
    function recognize(job) {
      const seg = job.seg; const key = seg.lang + ':' + seg.id;
      const running = jobs[key];
      if (running) { // already being prepared: the playing page follows it from now on
        running.live = job.live; running.update = job.update;
        if (running.firstDone) job.first && job.first(); else { const f = running.first; running.first = () => { f && f(); job.first && job.first(); }; }
        return running.done;
      }
      jobs[key] = job;
      job.done = (async () => {
        try {
          const ids = seg.kind === 'bible' ? (seg.group || [seg.id]) : [seg.id];
          const gflat = []; let lo = 0, hi = 0;
          for (const id of ids) {
            const ws = id === seg.id ? job.words : (await chapterTexts(seg.lang, id)).map(x => phrasesOf(x).words);
            if (id === seg.id) lo = gflat.length;
            ws.forEach((list, v) => list.forEach((w, i) => { const n = normW(w); if (n) gflat.push({ v, i, n, ch: letters(w) }); }));
            if (id === seg.id) hi = gflat.length;
          }
          const flat = gflat.slice(lo, hi); if (!flat.length) return null;
          const cumC = [0]; for (const f of gflat) cumC.push(cumC[cumC.length - 1] + f.ch + 1.5);
          const dur = await recordingLength(seg.url);
          const heard = [], done = [];
          let rate = 0.065, found = false, tries = 0;
          const want = job.at != null ? job.at : job.t.start;
          let s = clamp(want - 2, 0, Math.max(0, dur - 5));
          const covered = (a, b) => gaps(a, b, done).length === 0;
          for (let guard = 0; guard < 300 && job.live(); guard++) {
            const e = Math.min(dur, s + 28);
            if (!covered(s, e)) {
              const sl = await audioSlice(seg.url, s, e); const got = await ASR.words(sl.x, sl.t0); done.push([s, e]);
              for (const w of got) if (!heard.some(h => h.n === w.n && Math.abs(h.t - w.t) < 0.4)) heard.push(w);
              heard.sort((a, b) => a.t - b.t);
            }
            if (!found) { // which part of the recording's text was this stretch?
              const gp = matchWords(gflat, heard.filter(h => h.t >= s - 1 && h.t <= e + 1));
              if (gp.length >= 4) { const a = gp[0], b = gp[gp.length - 1]; const r = (b[1] - a[1]) / Math.max(1, cumC[b[0]] - cumC[a[0]]); if (r > 0.03 && r < 0.15) rate = r; }
              if (gp.filter(p => p[0] >= lo && p[0] < hi).length >= 4) found = true;
              else {
                if (++tries > 7 || gp.length < 3) break; // not found: the measured timing stays
                const ref = gp[Math.floor(gp.length / 2)]; // jump to where this chapter should begin
                s = clamp(ref[1] + (cumC[lo] - cumC[ref[0]]) * rate - 3, 0, Math.max(0, dur - 5)); continue;
              }
            }
            const pairs = matchWords(flat, heard); job.matched = pairs.length;
            if (pairs.length >= 8) { const a = pairs[0], b = pairs[pairs.length - 1]; const r = (b[1] - a[1]) / Math.max(1, cumC[lo + b[0]] - cumC[lo + a[0]]); if (r > 0.03 && r < 0.15) rate = r; }
            const nt = fromWords(job, flat, pairs);
            if (nt) { job.t = nt; job.update && job.update(nt); }
            // the chapter's span, from its matched words
            const p0 = pairs[0], p1 = pairs[pairs.length - 1];
            const cs = p0 ? p0[1] - (cumC[lo + p0[0]] - cumC[lo]) * rate : job.t.start;
            const ce = p1 ? p1[1] + (cumC[hi] - cumC[lo + p1[0] + 1]) * rate : job.t.end;
            const place = Math.max(cs, job.at != null ? job.at : cs);
            if (!job.firstDone && covered(Math.max(0, place - 1), Math.min(dur, place + 6))) { job.firstDone = true; job.first && job.first(); }
            const left = gaps(Math.max(0, cs - 3), Math.min(dur, ce + 3), done);
            if (!left.length || job.t.full && !gaps(Math.max(0, job.t.start), job.t.end, done).length) break;
            // first the listener's place (the chapter's real beginning), then ahead of the listener
            const pos = !job.firstDone || P.el.paused ? place : P.el.currentTime;
            const g = (!job.firstDone && left.find(q => q[0] <= place + 1 && q[1] >= place)) || left.find(q => q[1] > pos) || left[0];
            s = clamp(Math.max(g[0] - 1, Math.min(g[1] - 28, g[0])), 0, Math.max(0, dur - 5));
          }
          // kept when the whole chapter was heard and most of its words were recognised
          const whole = job.t.wd && !gaps(Math.max(0, job.t.start - 1), job.t.end + 1, done).length && (job.matched || 0) >= flat.length * 0.5;
          if (whole) {
            const t = { ...job.t, method: 'asr-1', url: seg.url }; delete t.full;
            await fetch(`/api/timing/${seg.kind}/${seg.lang}/${seg.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(t) }).catch(() => {});
            return t;
          }
          return null;
        } catch (e) { console.warn('recognition:', e && e.message); return null; } // unavailable (offline, old browser): the measured timing stays
        finally { delete jobs[key]; if (!job.firstDone) { job.firstDone = true; job.first && job.first(); } }
      })();
      return job.done;
    }

    // the next chapter, recognised in advance (English) or at least measured, so going on to it is exact at once
    async function prepareNext(seg) {
      if (seg.kind !== 'bible') return;
      const [b, c] = seg.id.split('.'); const bk = A.bookOf(b); if (!bk || Number(c) >= bk.chapters) return;
      try {
        const n = await (await fetch(`/api/audio/${seg.lang}/${b}/${Number(c) + 1}`)).json();
        if (!n || !n.url || n.sc || (n.timing && (n.lang !== 'en' || exact(n.timing)))) return;
        if (n.lang !== 'en') { if (!n.timing && !n.est) await measure(n); return; } // est: hours long, too big to measure
        const texts = await chapterTexts(n.lang, n.id);
        const t = n.timing && n.timing.starts.length === texts.length ? n.timing : await estimateTiming(n, texts);
        if (A.play.mode !== 'listen') return;
        recognize({ seg: n, words: texts.map(x => phrasesOf(x).words), t, at: t.start, live: () => A.play.mode === 'listen' });
      } catch (e) { /* the next chapter is measured when it plays */ }
    }

    async function ready(c) { // the timing, and the page's own shares, for what is playing
      const seg = c.seg; let t = seg.timing;
      const texts = seg.kind === 'bible' ? await chapterTexts(seg.lang, seg.id) : (seg.texts || []);
      if (!texts.length) throw new Error('nothing to follow');
      c.cum = seg.cum || textCum(texts);
      c.phr = texts.map(phrasesOf); c.words = c.phr.map(x => x.words);
      if (!t || t.starts.length !== texts.length) t = seg.lang === 'en' || seg.est ? await estimateTiming(seg, texts) : (await measure(seg))[seg.id];
      if (!t || t.starts.length !== texts.length) throw new Error('timing does not fit');
      return t;
    }
    P.play = function (seg, h = {}, from = 0) {
      clearWords();
      if (!seg || seg.sc || !seg.url || !seg.kind || !seg.id) { cur = null; return inner.play.call(P, seg, h, from); }
      const my = ++gen; const c = { seg, h, t: null }; cur = c;
      const wrapped = {
        ...h,
        ontime: (f, sec) => { if (cur !== c) return; h.ontime && h.ontime(c.t ? toPage(c, sec) : f, sec); },
        onend: () => { if (cur === c) { cur = null; clearWords(); } h.onend && h.onend(); },
      };
      const go = () => {
        if (my !== gen) return;
        if (c.t) { seg.start = c.t.start; seg.end = c.t.end; }
        const real = c.t ? realFrac(seg, toReal(c, from)) : from;
        inner.play.call(P, seg, wrapped, real); startTicker();
      };
      // measured already: play at once; otherwise measure first (a few seconds), and play anyway if it takes too long
      const wait = !(seg.timing && seg.timing.starts);
      if (wait) h.onwait && h.onwait(true);
      let started = false;
      const timer = wait ? setTimeout(() => { if (!started) { started = true; go(); } }, 9000) : null;
      ready(c).then(async (t) => {
        if (my !== gen) return;
        c.t = t; if (!started) clearTimeout(timer);
        if (seg.lang === 'en' && !exact(t)) {
          // English: the words are recognised; wait (a few seconds) for the first stretch so even the first words are exact
          let ok; const gotFirst = new Promise(r => { ok = r; });
          // the chapter's real beginning found after it started (a slow first lookup): go back to it once
          const first = () => { ok(); if (started && !(from > 0) && cur === c && Math.abs(P.el.currentTime - c.t.start) > 3) P.el.currentTime = c.t.start; };
          recognize({ seg, words: c.words, t, at: from > 0 ? toReal(c, from) : null, live: () => cur === c, first,
            update: (nt) => { if (cur !== c) return; c.t = nt; seg.start = nt.start; seg.end = nt.end; } })
            .then((done) => { if (done && cur === c) prepareNext(seg); });
          if (!started) await Promise.race([gotFirst, new Promise(r => setTimeout(r, 25000))]);
          if (my !== gen) return;
        } else prepareNext(seg);
        if (!started) { started = true; go(); return; }
        // it started on the estimate: from now on follow the measured places (and fix a wrong chapter start)
        const p = P.el.currentTime; seg.start = t.start; seg.end = t.end;
        if (p < t.start - 1 || p > t.end + 1) P.el.currentTime = t.start;
      }).catch(() => { if (my === gen && !started) { started = true; clearTimeout(timer); c.t = null; go(); } });
    };
    P.seekFrac = function (f) {
      const c = cur; if (!c || !c.t) return inner.seekFrac.call(P, f);
      P.el.currentTime = toReal(c, clamp(f, 0, 1));
    };
    P.stop = function () { gen++; cur = null; clearInterval(ticker); clearWords(); return inner.stop.call(P); };
    // what is being followed (for checking): the recording part, how its places were found, whether words are timed
    const state = () => (cur ? { id: cur.seg.id, lang: cur.seg.lang, method: cur.t ? cur.t.method : null, words: !!(cur.t && cur.t.wd), full: !!(cur.t && cur.t.full) } : null);
    return { measure, phrasesOf, state, parts: { pausesOf, unitsFor, align, ASR, matchWords, fromWords, samplesOf, normW } };
  })();

  // ---------- start ----------
  renderDrawer();
  A.hooks.ready.push(() => { renderDrawer(); applySettings(); });
  // another file's page: listed in "More" before the page named in `before` (or at the end)
  function add(id, def) { EXTRA[id] = def; if (def.icon) ICONS[id] = def.icon; const i = def.before ? PAGES.indexOf(def.before) : -1; if (!PAGES.includes(id)) PAGES.splice(i < 0 ? PAGES.length : i, 0, id); A.views.api[id] = { scroller: () => $('#pvBody'), listen: () => A.stopModes(), step: () => {} }; renderDrawer(); }
  window.Pages = { show, marks, set, sync: Sync, add, goVerse, current: () => current, drawer: renderDrawer };
})();
