/* Agape Bible - front end */
(() => {
  try { localStorage.removeItem('agape-gemini-key'); } catch {}
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  const I18N = {
    ar: { read: 'قراءة', explain: 'التفسير', ask: 'اسأل', helper: 'المساعد', prev: 'الأصحاح السابق', next: 'الأصحاح التالي', explainChapter: 'تفسير هذا الأصحاح',
      helperTitle: 'المساعد الكتابي', helperIntro: 'اسأل أي سؤال عن الكتاب المقدس، وستكون الإجابة مبنية على تفاسير آباء الكنيسة القبطية الأرثوذكسية المحفوظة في التطبيق، مع ذكر المرجع لكل نقطة.',
      display: 'العرض', done: 'تم', language: 'لغة التطبيق', bibleLang: 'لغة الكتاب المقدس', textSize: 'حجم النص', nightMode: 'الوضع الليلي', theme: 'المظهر', thClassic: 'كلاسيكي', thLight: 'فاتح', thDark: 'داكن', allSettings: 'كل الإعدادات', books: 'الأسفار', chapters: 'الأصحاحات',
      tabBible: 'الكتاب', tabAgpeya: 'الأجبية', tabHelper: 'المساعد', tabSearch: 'البحث', tabSynax: 'السنكسار', tabAsk: 'اسأل الكتاب', tabMore: 'المزيد', tabToday: 'اليوم', ot: 'العهد القديم', nt: 'العهد الجديد', dc: 'الأسفار القانونية الثانية',
      flow: 'عرض الآيات', flowPara: 'فقرات', flowVerse: 'سطور',
      iRead: 'أقرأ', iListen: 'أستمع', readMode: 'أقرأ', listenMode: 'أستمع', talkSage: 'تحدّث بالصوت', sageName: '',
      sageListening: '🎙', sageThinking: '…', sageSpeaking: '🔊',
      listenExplain: 'استمع إلى التفسير', stopListening: 'إيقاف القراءة', say: 'استمع',
      micOff: 'الميكروفون غير متاح.', noRecording: 'لا يوجد تسجيل', noRecChapter: 'لا يوجد تسجيل لهذا الأصحاح', noRecIn: 'لا يوجد تسجيل باللغة', 
      exChatTitle: 'اسأل عن هذا التفسير', exPlaceholder: 'اسأل عن هذا التفسير…',
      askVerse: 'اسأل عن هذه الآية', copy: 'نسخ', nokey: 'لتفعيل المساعد: ضع مفتاح ANTHROPIC_API_KEY في ملف ‎.env‎ ثم أعد تشغيل الخادم.',
      intro: 'مقدمة السفر', chapter: 'أصحاح', noCommentary: 'لا يوجد تفسير لهذا الأصحاح عند هذا الأب.', source: 'المصدر',
      noEnglish: 'هذا التفسير منشور بالعربية فقط. النص العربي الأصلي:', noArabicHere: '',
      verseExplain: 'تفسير هذه الآية', wholeChapter: 'تفسير الأصحاح كله', withinSection: 'يشرح الأب هذه الآية ضمن الآيات {r}:',
      noVerse: 'لا يوجد عند هذا الأب تفسير منفصل لهذه الآية.', noEnglishVerse: '',
      offline: 'يعمل بدون إنترنت: الإجابات من التفاسير المحفوظة في التطبيق.', engine: 'محرك إضافي:',
      placeholder: 'اكتب سؤالك هنا…', thinking: 'يبحث في التفاسير…', copied: 'تم النسخ',
      chips: ['ما الرسالة الرئيسية في هذا الأصحاح؟', 'ما الرموز المسيحية في هذا الأصحاح؟', 'كيف أطبق هذا الأصحاح في حياتي؟', 'ماذا يقول الآباء عن هذا الأصحاح؟'] },
    en: { read: 'Read', explain: 'Explanation', ask: 'Ask', helper: 'Bible Helper', prev: 'Previous chapter', next: 'Next chapter', explainChapter: 'Explain this chapter',
      helperTitle: 'Bible Helper', helperIntro: 'Ask anything about the Bible. Answers are built on the Coptic Orthodox pastors\' explanations stored in the app, with a citation for each point.',
      display: 'Display', done: 'Done', language: 'App language', bibleLang: 'Bible language', textSize: 'Text size', nightMode: 'Dark mode', theme: 'Look', thClassic: 'Classic', thLight: 'Light', thDark: 'Dark', allSettings: 'All settings', books: 'Books', chapters: 'Chapters',
      tabBible: 'Bible', tabAgpeya: 'Agpeya', tabHelper: 'Helper', tabSearch: 'Search', tabSynax: 'Synaxarium', tabAsk: 'Ask Bible', tabMore: 'More', tabToday: 'Today', ot: 'Old Testament', nt: 'New Testament', dc: 'Deuterocanon',
      flow: 'Verses', flowPara: 'Paragraphs', flowVerse: 'Lines',
      iRead: 'I read', iListen: 'I listen', readMode: 'I read', listenMode: 'I listen', talkSage: 'Talk by voice', sageName: '',
      sageListening: '🎙', sageThinking: '…', sageSpeaking: '🔊',
      listenExplain: 'Listen to this explanation', stopListening: 'Stop reading', say: 'Listen',
      micOff: 'The microphone is not available.', noRecording: 'No recording', noRecChapter: 'No recording of this chapter', noRecIn: 'No recording in', 
      exChatTitle: 'Ask about this explanation', exPlaceholder: 'Ask about this explanation…',
      askVerse: 'Ask about this verse', copy: 'Copy', nokey: 'To enable the helper: put your ANTHROPIC_API_KEY in the .env file and restart the server.',
      intro: 'Book introduction', chapter: 'Chapter', noCommentary: 'This pastor has no commentary on this chapter.', source: 'Source',
      noEnglish: 'This pastor\'s explanation is published in Arabic only. The original Arabic text:',
      verseExplain: 'Explanation of this verse', wholeChapter: 'Whole chapter', withinSection: 'The pastor explains this verse together with verses {r}:',
      noVerse: 'This pastor has no separate explanation of this verse.', noEnglishVerse: 'The English edition does not mark this verse separately. The pastor\'s Arabic text for this verse:',
      offline: 'Works offline: answers come from the explanations stored in the app.', engine: 'Extra engine:',
      placeholder: 'Ask anything…', thinking: 'Searching the commentaries…', copied: 'Copied',
      chips: ['What is the main message of this chapter?', 'What are the Christological symbols here?', 'How do I apply this chapter to my life?', 'What do the Fathers say about this chapter?'] },
  };
  // pastor id -> short display names (replaced by the server's list at boot)
  let AUTHORS = { malaty: { ar: 'القمص تادرس يعقوب ملطي', en: 'Fr. Tadros Y. Malaty' }, fekry: { ar: 'القمص أنطونيوس فكري', en: 'Fr. Antonious Fekry' } };

  const state = {
    books: [], book: 'Gen', chapter: 1, lang: 'ar', text: null, fs: 1.25, night: false, light: false,
    panel: null, author: 'malaty', exLang: 'ar', commentary: [], verse: null,
    history: [], config: {},
    ...JSON.parse(localStorage.getItem('agape-bible') || '{}'),
  };
  state.history = []; state.panel = null; state.verse = null; state.langs = [];
  if (state.lang !== 'ar' && state.lang !== 'en') state.lang = 'ar'; // the mixed view was removed
  if (state.exLang !== 'ar' && state.exLang !== 'en') state.exLang = state.lang;
  if (!state.text) state.text = state.lang; // the language the Bible is read in (the app itself is Arabic or English)
  const save = () => localStorage.setItem('agape-bible', JSON.stringify({ book: state.book, chapter: state.chapter, lang: state.lang, text: state.text, fs: state.fs, night: state.night, light: state.light, author: state.author, exLang: state.exLang }));
  const uiLang = () => (state.lang === 'en' ? 'en' : 'ar');
  const t = (k) => I18N[uiLang()][k];
  const bookOf = (id) => state.books.find(b => b.id === id);
  // the Bible's reading language: Arabic, English, or one of the others (data/bible/langs); its entry in /api/bibles
  const langInfo = (code) => state.langs.find(l => l.code === code) || null;
  // a language's name in the app's language (the app shows no third language outside the verses)
  const langName = (l) => (l && (l[uiLang()] || l.name)) || '';
  const readLang = () => (state.text === 'ar' || state.text === 'en' || langInfo(state.text) ? state.text : state.lang);
  // the human recordings are in the language read (Arabic, English, and some chapters of the others: a language's
  // `audio` in /api/bibles says how many)
  const audioLang = () => readLang();
  // why nothing plays: the language has no recording at all, or this chapter has none
  const noRecording = (lang) => {
    if (lang === 'ar' || lang === 'en') return t('noRecording');
    const l = langInfo(lang); return l && !l.audio ? `${t('noRecIn')} ${langName(l)}` : t('noRecChapter');
  };
  // a verse in the language read (a verse that language lacks: in the app's own language)
  const verseOf = (vs) => (!vs ? '' : readLang() === 'ar' ? vs.ar : readLang() === 'en' ? vs.en : (vs.tx != null ? vs.tx : vs[uiLang()]));

  // ---------- UI language / theme ----------
  // three looks: classic (parchment), light (clean, white) and dark; the bar's day/night button keeps the chosen day look
  const theme = () => (state.night ? 'dark' : state.light ? 'light' : 'classic');
  function setTheme(v) { state.night = v === 'dark'; if (v !== 'dark') state.light = v === 'light'; save(); applyUi(); }
  function applyUi() {
    const lang = uiLang();
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    $$('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
    $('#askInput').placeholder = t('placeholder');
    const rl = readLang();
    document.body.classList.remove('lang-ar', 'lang-en', 'lang-x');
    document.body.classList.add('lang-' + (rl === 'ar' || rl === 'en' ? rl : 'x'));
    document.body.classList.toggle('night', state.night);
    document.body.classList.toggle('light', !state.night && !!state.light); // the clean light look (day); classic = parchment
    $$('#themeSeg button').forEach(b => b.classList.toggle('active', b.dataset.theme === theme()));
    document.documentElement.style.setProperty('--fs', state.fs + 'rem');
    $$('#langSeg button').forEach(b => b.classList.toggle('active', b.dataset.lang === state.lang));
    $$('#exLangSeg button').forEach(b => b.classList.toggle('active', b.dataset.exlang === state.exLang));
    renderBookSelect();
    renderChips();
    renderAuthorSeg();
  }

  function renderBookSelect() {
    const sel = $('#bookSelect');
    const lang = uiLang();
    sel.innerHTML = '';
    const groups = { OT: ['العهد القديم', 'Old Testament'], NT: ['العهد الجديد', 'New Testament'], DC: ['الأسفار القانونية الثانية', 'Deuterocanonical'] };
    for (const test of ['OT', 'DC', 'NT']) {
      const list = state.books.filter(x => x.testament === test);
      if (!list.length) continue;
      const og = document.createElement('optgroup');
      og.label = groups[test][lang === 'ar' ? 0 : 1];
      for (const b of list) {
        const o = document.createElement('option'); o.value = b.id;
        o.textContent = lang === 'ar' ? b.ar : b.en;
        og.appendChild(o);
      }
      sel.appendChild(og);
    }
    sel.value = state.book;
    const cs = $('#chapterSelect'); cs.innerHTML = '';
    const bk = bookOf(state.book);
    for (let i = 1; i <= (bk ? bk.chapters : 1); i++) { const o = document.createElement('option'); o.value = i; o.textContent = i; cs.appendChild(o); }
    cs.value = state.chapter;
  }

  function renderEngineNote() {
    const el = $('#engineNote'); if (!el) return;
    el.textContent = state.engineLabel ? `${t('engine')} ${state.engineLabel}` : '';
  }
  function renderChips() {
    renderEngineNote();
    const c = $('#chips'); c.innerHTML = '';
    for (const q of t('chips')) { const b = document.createElement('button'); b.className = 'chip'; b.textContent = q; b.onclick = () => ask(q); c.appendChild(b); }
  }

  // ---------- Chapter loading ----------
  let chapterData = null;
  const POETRY = new Set(['Job', 'Ps', 'Prov', 'Eccl', 'Song', 'Lam', 'Sir']); // printed line by line, as in every Bible
  async function loadChapter(book, chapter, { scrollTop = true } = {}) {
    const bk = bookOf(book); if (!bk) return;
    state.book = book; state.chapter = Math.min(Math.max(1, chapter), bk.chapters); state.verse = null; save();
    renderBookSelect();
    const code = readLang(), other = code !== 'ar' && code !== 'en';
    const [res, tx] = await Promise.all([fetch(`/api/chapter/${book}/${state.chapter}`), other ? bookText(code, book) : null]);
    chapterData = await res.json();
    const info = langInfo(code) || {}, txc = tx && tx.chapters[state.chapter - 1];
    if (other) chapterData.verses.forEach((v, i) => { v.tx = txc && txc[i] ? txc[i] : null; });
    const head = $('#chapterHead');
    // the heading is in the app's language (only the verses are in the language read)
    const ui = uiLang();
    head.innerHTML = `<div class="book-tx" lang="${ui}" dir="${ui === 'ar' ? 'rtl' : 'ltr'}">${bk[ui]} ${state.chapter}</div><div class="ornament">✦ ✦ ✦</div>`;
    // only the active language's title is shown (see .lang-ar / .lang-en in styles.css)
    const v = $('#verses'); v.innerHTML = '';
    // prose flows as paragraphs (body.flow-para, ios.css): a space between verses lets lines break there, and a break
    // (.pb) ends a paragraph after a full sentence once it has grown long enough; poetry keeps a line per verse
    document.body.classList.toggle('poetry', POETRY.has(book));
    let run = 0;
    for (const vs of chapterData.verses) {
      const el = document.createElement('div'); el.className = 'verse'; el.dataset.n = vs.n; el.id = 'v' + vs.n;
      el.innerHTML = `<div class="ar"><span class="n">${vs.n}</span>${esc(vs.ar)}</div><div class="en"><span class="n">${vs.n}</span>${esc(vs.en)}</div>`
        + (!other ? '' : (vs.tx != null ? `<div class="tx" lang="${code}" dir="${info.dir}">` : `<div class="tx fb" lang="${uiLang()}" dir="${uiLang() === 'ar' ? 'rtl' : 'ltr'}">`) + `<span class="n">${vs.n}</span>${esc(verseOf(vs))}</div>`);
      el.onclick = (e) => { selectVerse(vs.n, el, e); if (play.mode === 'listen' && play.playing && !play.owner) speakFrom(vs.n); };
      v.appendChild(el); v.appendChild(document.createTextNode(' '));
      const txt = verseOf(vs) || ''; run += txt.length;
      if (vs.n < chapterData.verses.length && ((run > 420 && /[.!?؟:]\s*$/.test(txt)) || run > 760)) { const pb = document.createElement('i'); pb.className = 'pb'; v.appendChild(pb); run = 0; }
    }
    hooks.chapter.forEach(fn => fn(chapterData));
    if (scrollTop) $('#reader').scrollTo({ top: 0 });
    hidePop();
    document.title = `${bk.ar} ${state.chapter} · ${bk.en} ${state.chapter} · Ask Holy Bible`;
    state.commentary = []; exVerse = null; // invalidate
    if (state.panel === 'explain') loadCommentary();
    voiceAfterLoad();
  }
  // one book in another language, kept while the app is open (a few books)
  const texts = new Map();
  function bookText(code, book) {
    const k = code + '/' + book;
    if (!texts.has(k)) {
      texts.set(k, fetch(`/api/text/${encodeURIComponent(code)}/${book}`).then(r => (r.ok ? r.json() : null)).catch(() => { texts.delete(k); return null; }));
      if (texts.size > 12) texts.delete(texts.keys().next().value);
    }
    return texts.get(k);
  }
  // choose the Bible's reading language: the chapter shown is drawn again in it
  function setText(code) {
    if (code === state.text) return;
    state.text = code; save(); applyUi();
    if (play.mode === 'listen' && !viewApi()) stopModes();
    hooks.text.forEach(fn => fn(code));
    return loadChapter(state.book, state.chapter, { scrollTop: false });
  }
  function move(delta) {
    const bk = bookOf(state.book); let ch = state.chapter + delta; let b = state.book;
    if (ch < 1) { const i = state.books.findIndex(x => x.id === b); if (i > 0) { b = state.books[i - 1].id; ch = state.books[i - 1].chapters; } else ch = 1; }
    else if (ch > bk.chapters) { const i = state.books.findIndex(x => x.id === b); if (i < state.books.length - 1) { b = state.books[i + 1].id; ch = 1; } else ch = bk.chapters; }
    return loadChapter(b, ch);
  }

  // ---------- Verse selection ----------
  function selectVerse(n, el, e) {
    $$('.verse.active').forEach(x => x.classList.remove('active'));
    if (state.verse === n) { state.verse = null; hidePop(); return; }
    state.verse = n; el.classList.add('active');
    const pop = $('#versePop'); pop.classList.remove('hidden');
    const r = el.getBoundingClientRect();
    pop.style.top = Math.max(8, r.top - 44) + 'px';
    pop.style.left = Math.min(window.innerWidth - pop.offsetWidth - 8, Math.max(8, e.clientX - pop.offsetWidth / 2)) + 'px';
  }
  function hidePop() { $('#versePop').classList.add('hidden'); }
  $('#popAsk').onclick = () => {
    const bk = bookOf(state.book); const n = state.verse; hidePop();
    const vs = chapterData.verses[n - 1];
    const q = uiLang() === 'ar' ? `اشرح لي الآية ${n} من ${bk.ar} ${state.chapter}: «${vs.ar}»` : `Explain verse ${n} of ${bk.en} ${state.chapter}: "${vs.en}"`;
    openPanel('ask'); ask(q);
  };
  $('#popExplain').onclick = () => {
    const n = state.verse; hidePop();
    if (state.panel !== 'explain') openPanel('explain', { keep: true });
    loadVerse(n);
  };
  $('#popCopy').onclick = () => {
    const bk = bookOf(state.book); const vs = chapterData.verses[state.verse - 1];
    const txt = uiLang() === 'en' ? `${verseOf(vs)} (${bk.en} ${state.chapter}:${state.verse})` : `${verseOf(vs)} (${bk.ar} ${state.chapter}: ${state.verse})`;
    navigator.clipboard.writeText(txt).then(() => { $('#popCopy').textContent = t('copied'); setTimeout(hidePop, 700); });
  };

  // ---------- Panel ----------
  function openPanel(which, opts = {}) {
    state.panel = which;
    $('#layout').classList.add('panel-open');
    $('#panel').setAttribute('aria-hidden', 'false');
    $$('.ptab').forEach(b => b.classList.toggle('active', b.dataset.panel === which));
    $('#explainPanel').classList.toggle('hidden', which !== 'explain');
    $('#askPanel').classList.toggle('hidden', which !== 'ask');
    // (a verse explanation that is already showing stays when switching back to this tab)
    if (which === 'explain' && !opts.keep) { if (exVerse && exChapter === state.chapter) renderCommentary(); else loadCommentary(); }
    if (which === 'ask') setTimeout(() => $('#askInput').focus(), 300);
    if (document.body.classList.contains('read')) setRead(false);
  }
  function closePanel() { state.panel = null; $('#layout').classList.remove('panel-open'); $('#panel').setAttribute('aria-hidden', 'true'); }
  $$('.ptab').forEach(b => b.onclick = () => openPanel(b.dataset.panel));
  $('#panelClose').onclick = closePanel;
  $('#explainBtn').onclick = $('#explainBtn2').onclick = () => (state.panel === 'explain' ? closePanel() : openPanel('explain'));
  $('#askBtn').onclick = () => (state.panel === 'ask' ? closePanel() : openPanel('ask'));

  // ---------- Commentary ----------
  let exChapter = null; // chapter currently shown in the panel (0 = introduction)
  // Pastors who explain what the panel shows (all of them before anything is loaded).
  function shownAuthors() {
    const list = exVerse ? verseData : state.commentary;
    const ids = Object.keys(AUTHORS).filter(id => list.some(r => r.author === id));
    return ids.length ? ids : Object.keys(AUTHORS);
  }
  // The selected pastor, or the first one who explains this chapter (the choice itself is kept).
  function curAuthor() { const ids = shownAuthors(); return ids.includes(state.author) ? state.author : ids[0]; }
  function renderAuthorSeg() {
    const seg = $('#authorSeg'); seg.innerHTML = '';
    for (const id of shownAuthors()) {
      const b = document.createElement('button'); b.textContent = AUTHORS[id][uiLang()]; b.dataset.author = id;
      b.classList.toggle('active', id === curAuthor());
      b.onclick = () => { state.author = id; save(); renderAuthorSeg(); renderCommentary(); };
      seg.appendChild(b);
    }
  }
  async function loadCommentary(chapter = state.chapter) {
    exChapter = chapter; exVerse = null;
    const res = await fetch(`/api/commentary/${state.book}/${chapter}`);
    state.commentary = await res.json();
    renderAuthorSeg(); renderCommentary();
  }
  // ---------- Explanation of one verse ----------
  let exVerse = null, verseData = [];
  async function loadVerse(n) {
    exVerse = n; exChapter = state.chapter;
    const res = await fetch(`/api/verse/${state.book}/${state.chapter}/${n}`);
    verseData = await res.json();
    renderAuthorSeg(); renderCommentary();
  }
  function renderVerse() {
    const bk = bookOf(state.book); const lang = uiLang();
    const name = lang === 'ar' ? bk.ar : bk.en;
    const sub = $('#explainSub');
    sub.innerHTML = `<span>${name} ${state.chapter}:${exVerse}</span>${exListenBtn()}<a href="#" id="toWhole">${t('wholeChapter')} ›</a>`; bindExListen();
    $('#toWhole').onclick = (e) => { e.preventDefault(); loadCommentary(state.chapter); };
    const c = $('#explainContent');
    const vs = chapterData && chapterData.verses[exVerse - 1];
    const verseLine = vs ? `<blockquote class="verse-quote" dir="${state.exLang === 'en' ? 'ltr' : 'rtl'}"><span class="n">${exVerse}</span> ${esc(state.exLang === 'en' ? vs.en : vs.ar)}</blockquote>` : '';
    const rec = verseData.find(r => r.author === curAuthor());
    const author = rec ? AUTHORS[rec.author][lang] : '';
    const span = (seg) => seg.verses[0] === seg.verses[1] ? '' : `<p class="muted">${t('withinSection').replace('{r}', `${seg.verses[0]}–${seg.verses[1]}`)}</p>`;
    if (rec && state.exLang === 'en' && rec.en) {
      c.setAttribute('dir', 'ltr');
      c.innerHTML = verseLine + span(rec.en) + rec.en.html + `<div class="srcline">${t('source')}: <a href="${rec.enSource.source}" target="_blank" rel="noopener">${esc(rec.enSource.sourceName || 'English edition')}</a> · ${author}</div>`;
    } else if (rec && rec.ar) {
      c.setAttribute('dir', 'rtl');
      const note = state.exLang === 'en' ? `<p class="muted" dir="ltr">${rec.hasChapter.en ? t('noEnglishVerse') : t('noEnglish')}</p>` : '';
      c.innerHTML = verseLine + note + span(rec.ar) + rec.ar.html + `<div class="srcline">${t('source')}: <a href="${rec.source}" target="_blank" rel="noopener">st-takla.org</a> · ${author}</div>`;
    } else {
      c.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
      c.innerHTML = verseLine + `<p class="muted">${t('noVerse')}</p><p><a href="#" id="toWhole2">${t('wholeChapter')} ›</a></p>`;
      $('#toWhole2').onclick = (e) => { e.preventDefault(); loadCommentary(state.chapter); };
    }
    if (rec) mountExChat(c, rec.author);
    c.scrollTop = 0;
  }
  function renderCommentary() {
    if (exVerse) return renderVerse();
    const bk = bookOf(state.book); const lang = uiLang();
    const sub = $('#explainSub');
    const label = exChapter === 0 ? t('intro') : `${lang === 'ar' ? bk.ar : bk.en} ${exChapter}`;
    const other = exChapter === 0 ? `<a href="#" id="toChapter">${lang === 'ar' ? bk.ar : bk.en} ${state.chapter} ›</a>` : `<a href="#" id="toIntro">${t('intro')} ›</a>`;
    sub.innerHTML = `<span>${label}</span>${exListenBtn()}${other}`; bindExListen();
    const link = $('#toIntro') || $('#toChapter');
    if (link) link.onclick = (e) => { e.preventDefault(); loadCommentary(exChapter === 0 ? state.chapter : 0); };
    const c = $('#explainContent');
    // Only stored (built-in) texts are shown here: the pastors' own Arabic, and their published English editions.
    const rec = state.commentary.find(r => r.author === curAuthor());
    if (!rec) { c.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr'); c.innerHTML = `<p class="muted">${t('noCommentary')}</p>`; return; }
    const author = AUTHORS[rec.author][lang];
    if (state.exLang === 'en' && rec.en) {
      c.setAttribute('dir', 'ltr');
      const src = rec.en.source ? `<a href="${rec.en.source}" target="_blank" rel="noopener">${esc(rec.en.sourceName || 'English edition')}</a>` : '';
      const [from, to] = (rec.en.range || '').split('-').map(Number);
      const grouped = to && from !== to ? `<p class="muted">In this English edition, chapters ${from}–${to} are explained together.</p>` : '';
      c.innerHTML = grouped + rec.en.html + `<div class="srcline">${t('source')}: ${src} · ${author}${rec.en.translator ? ' · ' + esc(rec.en.translator) : ''}</div>`;
    } else {
      c.setAttribute('dir', 'rtl');
      const note = state.exLang === 'en' ? `<p class="muted" dir="ltr">${t('noEnglish')}</p>` : '';
      c.innerHTML = note + rec.ar.html + `<div class="srcline">${t('source')}: <a href="${rec.source}" target="_blank" rel="noopener">st-takla.org</a> · ${author}</div>`;
    }
    mountExChat(c, rec.author);
    c.scrollTop = 0;
  }

  // ---------- Chat under each explanation ----------
  // One conversation per explanation shown (book, chapter or verse, pastor); it stays while the app is open.
  const exThreads = new Map();
  function mountExChat(c, author) {
    const key = `${state.book}:${exChapter}:${exVerse || ''}:${author}`;
    if (!exThreads.has(key)) exThreads.set(key, { msgs: [], history: [], busy: false });
    const th = exThreads.get(key);
    const lang = uiLang();
    const box = document.createElement('section'); box.className = 'ex-chat'; box.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
    box.innerHTML = `<h4 class="ex-chat-title">💬 ${t('exChatTitle')}</h4>`
      + `<div class="ex-thread"></div><form class="ex-form"><textarea rows="1" placeholder="${esc(t('exPlaceholder'))}"></textarea><button type="button" class="mic" title="${esc(t('talkSage'))}">🎙</button><button type="submit" class="send" title="Send">➤</button></form>`;
    c.appendChild(box);
    const thread = $('.ex-thread', box), ta = $('textarea', box), form = $('form', box);
    thread.append(...th.msgs); // earlier messages of this conversation (an answer may still be streaming into them)
    const chat = {
      add: (el) => { th.msgs.push(el); thread.appendChild(el); },
      scroll: () => { const last = th.msgs[th.msgs.length - 1]; if (last && last.isConnected) last.scrollIntoView({ block: 'nearest' }); },
      history: th.history, author, chapter: exChapter, verse: exVerse,
      button: $('.send', box),
      get busy() { return th.busy; }, set busy(v) { th.busy = v; },
    };
    chat.button.disabled = th.busy;
    form.onsubmit = (e) => { e.preventDefault(); const q = ta.value; ta.value = ''; ta.style.height = 'auto'; ask(q, chat); };
    const mic = $('.mic', box); mic.dataset.sage = key;
    mic.classList.toggle('on', sageKey === key && S.Sage.active);
    mic.onclick = () => toggleSage(key, { send: (q, h) => ask(q, chat, h) });
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
    ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = Math.min(140, ta.scrollHeight) + 'px'; });
  }
  $$('#exLangSeg button').forEach(b => b.onclick = () => { state.exLang = b.dataset.exlang; save(); applyUi(); renderCommentary(); });

  // ---------- Ask (Bible Helper) ----------
  // The Bible Helper tab's conversation; the chat under each explanation passes its own (see mountExChat).
  const mainChat = {
    add: (el) => { $('.chat-intro', $('#chat'))?.classList.add('hidden'); $('#chat').appendChild(el); },
    scroll: () => { $('#chat').scrollTop = $('#chat').scrollHeight; },
    history: state.history, author: null, busy: false,
    get button() { return $('#askSend'); },
  };
  // hooks (the Sage): { voice, verse, signal, onDelta(fullText), onDone(fullText), onError() }
  async function ask(question, chat = mainChat, hooks = {}) {
    if (!question.trim()) return;
    if (chat.busy && hooks.voice) for (let i = 0; i < 40 && chat.busy; i++) await new Promise(r => setTimeout(r, 50)); // the interrupted answer is closing
    if (chat.busy) { hooks.onError && hooks.onError(); return; }
    chat.busy = true; chat.button.disabled = true;
    addMsg('user', question, chat);
    const bot = addMsg('bot', '', chat); bot.classList.add('streaming');
    const isAr = /[؀-ۿ]/.test(question);
    bot.setAttribute('dir', isAr ? 'rtl' : 'ltr');
    bot.textContent = t('thinking');
    let buf = '', started = false;
    try {
      const where = chat === mainChat ? { chapter: state.chapter, verse: hooks.verse || state.verse } : { chapter: chat.chapter, verse: chat.verse };
      await ssePost('/api/ask', { question, book: state.book, ...where, author: chat.author, lang: isAr ? 'ar' : 'en', voice: !!hooks.voice, history: chat.history.slice(-8) }, (ev) => {
        if (ev.type === 'delta') { if (!started) { started = true; buf = ''; } buf += ev.text; bot.innerHTML = md(buf); chat.scroll(); hooks.onDelta && hooks.onDelta(buf); }
        else if (ev.type === 'done') {
          bot.innerHTML = md(buf) + sourcesHtml(ev.sources || []);
          hooks.onDone && hooks.onDone(buf);
          $$('.srcs span', bot).forEach(s => s.onclick = () => {
            const P = window.Pages;
            if (s.dataset.kind === 'bible') { if (P && P.goVerse && bookOf(s.dataset.book)) P.goVerse(s.dataset.book, Number(s.dataset.ch) || 1, Number(s.dataset.v) || undefined); return; }
            if (s.dataset.kind === 'dict') { if (P && P.show) P.show('dictionary', { entry: s.dataset.id }); return; }
            if (s.dataset.kind || !bookOf(s.dataset.book)) return;
            loadChapter(s.dataset.book, Number(s.dataset.ch) || 1); openPanel('explain'); state.author = s.dataset.author; save(); renderAuthorSeg(); loadCommentary(Number(s.dataset.ch));
          });
          chat.history.push({ role: 'user', content: question }, { role: 'assistant', content: buf });
        }
        else if (ev.type === 'error') throw new Error(ev.message);
      }, hooks.signal);
    } catch (e) {
      if (e.name === 'AbortError') { bot.innerHTML = md(buf || '…'); } // interrupted by the reader's voice: keep what arrived
      else { bot.classList.remove('bot'); bot.classList.add('err'); bot.textContent = '⚠ ' + e.message; hooks.onError && hooks.onError(); }
    }
    finally { chat.busy = false; chat.button.disabled = false; bot.classList.remove('streaming'); chat.scroll(); }
  }
  function sourcesHtml(sources) {
    if (!sources.length) return '';
    const lang = uiLang();
    const extra = { Passion: { ar: 'آلام المسيح والقيامة', en: 'Passion Week' } };
    return `<div class="srcs">` + sources.map(s => {
      const bk = bookOf(s.book); const name = bk ? bk[lang] : (extra[s.book]?.[lang] || s.book);
      // a verse, a Bible dictionary entry, a chapter of a church book (the Library), or a pastor's explanation
      if (s.kind === 'bible') return bk ? `<span data-kind="bible" data-book="${esc(s.book)}" data-ch="${s.chapter}" data-v="${s.verse || ''}">${name} ${s.chapter}${s.verse ? ':' + s.verse : ''}</span>` : '';
      if (s.kind === 'dict') return `<span data-kind="dict" data-id="${esc(s.id)}">${esc(String(s.title || '').split('|')[0].trim())}</span>`;
      if (s.kind === 'library') return `<span data-kind="library">${esc([s.by, s.title].filter(Boolean).join(' · '))}</span>`;
      return `<span data-book="${s.book}" data-ch="${s.chapter}" data-author="${s.author}">${AUTHORS[s.author]?.[lang] || s.author} · ${name} ${s.chapter === 0 ? t('intro') : s.chapter}</span>`;
    }).join('') + `</div>`;
  }
  function addMsg(kind, text, chat = mainChat) {
    const el = document.createElement('div'); el.className = 'msg ' + kind; el.textContent = text;
    if (kind === 'user') el.setAttribute('dir', /[؀-ۿ]/.test(text) ? 'rtl' : 'ltr');
    chat.add(el); chat.scroll(); return el;
  }
  $('#askForm').onsubmit = (e) => { e.preventDefault(); const q = $('#askInput').value; $('#askInput').value = ''; autosize(); ask(q); };
  $('#askInput').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#askForm').requestSubmit(); } });
  const autosize = () => { const ta = $('#askInput'); ta.style.height = 'auto'; ta.style.height = Math.min(140, ta.scrollHeight) + 'px'; };
  $('#askInput').addEventListener('input', autosize);

  // tiny markdown -> html (bold, headings, lists, paragraphs, citations)
  function md(s) {
    let h = esc(s);
    h = h.replace(/^### (.*)$/gm, '<h4>$1</h4>').replace(/^## (.*)$/gm, '<h3>$1</h3>').replace(/^# (.*)$/gm, '<h3>$1</h3>');
    h = h.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|\s)\*(?!\s)(.+?)\*(?=[\s.,;:!?)]|$)/g, '$1<i>$2</i>');
    h = h.replace(/^(?:[-•*] .*(?:\n|$))+/gm, m => '<ul>' + m.trim().split('\n').map(l => '<li>' + l.replace(/^[-•*] /, '') + '</li>').join('') + '</ul>');
    h = h.replace(/^(?:\d+[.)] .*(?:\n|$))+/gm, m => '<ol>' + m.trim().split('\n').map(l => '<li>' + l.replace(/^\d+[.)] /, '') + '</li>').join('') + '</ol>');
    h = h.replace(/\(([^()]{3,80}?(?:Fr\.|القمص)[^()]*?)\)/g, '<span class="cite">($1)</span>');
    return h.replace(/\n{2,}/g, '\n\n');
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  // ---------- SSE helpers ----------
  async function readSse(res, onEvent) {
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = '';
    while (true) {
      const { value, done } = await reader.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      let i; while ((i = buf.indexOf('\n\n')) >= 0) {
        const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
        for (const line of chunk.split('\n')) if (line.startsWith('data: ')) onEvent(JSON.parse(line.slice(6)));
      }
    }
  }
  const ssePost = (url, body, cb, signal) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal }).then(r => readSse(r, cb));

  // ---------- Read mode ----------
  function setRead(on) {
    document.body.classList.toggle('read', on);
    $('#readBtn').setAttribute('aria-pressed', String(on));
    if (on) { closePanel(); hidePop(); }
  }
  $('#readBtn').onclick = () => setRead(!document.body.classList.contains('read'));
  $('#exitRead').onclick = () => setRead(false);
  document.addEventListener('keydown', (e) => {
    if (e.target.matches('textarea, input, select')) return;
    if (e.key === 'Escape') { if (document.body.classList.contains('read')) setRead(false); else { hidePop(); closePanel(); } }
    if (e.key === 'ArrowLeft') move(document.documentElement.dir === 'rtl' ? 1 : -1);
    if (e.key === 'ArrowRight') move(document.documentElement.dir === 'rtl' ? -1 : 1);
    if (e.key.toLowerCase() === 'r') setRead(!document.body.classList.contains('read'));
    if (e.key === ' ' && play.mode) { e.preventDefault(); togglePlay(); }
  });

  // ---------- Controls ----------
  $('#bookSelect').onchange = (e) => loadChapter(e.target.value, 1);
  $('#chapterSelect').onchange = (e) => loadChapter(state.book, Number(e.target.value));
  $('#prevBtn').onclick = $('#prevBtn2').onclick = () => move(-1);
  $('#nextBtn').onclick = $('#nextBtn2').onclick = () => move(1);
  $$('#langSeg button').forEach(b => b.onclick = () => { const was = state.lang; state.lang = b.dataset.lang; state.exLang = state.lang; if (state.text === was) state.text = state.lang; save(); applyUi(); if (chapterData && was !== state.lang) loadChapter(state.book, state.chapter, { scrollTop: false }); if (state.panel === 'explain') renderCommentary(); if (play.mode === 'listen' && play.playing) { S.Player.stop(); if (viewApi()) viewApi().listen(); else playChapter(play.verse); } });
  $('#fontMinus').onclick = () => { state.fs = Math.max(0.9, +(state.fs - 0.1).toFixed(2)); save(); applyUi(); };
  $('#fontPlus').onclick = () => { state.fs = Math.min(2.2, +(state.fs + 0.1).toFixed(2)); save(); applyUi(); };
  $('#nightBtn').onclick = () => { state.night = !state.night; save(); applyUi(); };
  // a look chosen by hand ends "automatic by time" (Settings)
  $$('#themeSeg button').forEach(b => b.onclick = () => { const P = window.Pages; if (P && P.set && P.set.theme === 'auto') { P.set.theme = 'manual'; try { localStorage.setItem('agape-settings', JSON.stringify(P.set)); } catch {} } setTheme(b.dataset.theme); });
  $('#reader').addEventListener('scroll', hidePop, { passive: true });

  // Keep the reading area below the (wrapping) toolbar and the notice banner.
  function layoutTop() {
    const bar = $('#topbar').offsetHeight;
    const banner = $('#noKey').classList.contains('hidden') ? 0 : $('#noKey').offsetHeight;
    document.documentElement.style.setProperty('--topbar-h', bar + 'px');
    document.documentElement.style.setProperty('--top', (bar + banner) + 'px');
  }
  new ResizeObserver(layoutTop).observe($('#topbar'));
  window.addEventListener('resize', layoutTop);

  // ---------- Sound: "I read", "I listen" (human recordings only) and voice questions (engine in speech.js) ----------
  // A chapter is heard in the language it is read in: Arabic from St-Takla.org's recordings, English from LibriVox.
  const S = window.Speech;
  const prefs = (() => { try { return JSON.parse(localStorage.getItem('agape-voice') || '{}'); } catch { return {}; } })();
  const play = { mode: null, owner: null, playing: false, verse: 1, rate: prefs.rate || 1, scroll: prefs.scroll || 30, mic: prefs.mic === true, autoNext: prefs.autoNext !== false, wait: false, none: false };
  const savePrefs = () => { try { localStorage.setItem('agape-voice', JSON.stringify({ rate: play.rate, scroll: play.scroll, mic: play.mic, autoNext: play.autoNext })); } catch {} };
  S.Player.setRate(play.rate);

  function toast(msg, ms = 4500) {
    const el = $('#toast'); el.textContent = msg; el.classList.remove('hidden');
    clearTimeout(toast.tm); toast.tm = setTimeout(() => el.classList.add('hidden'), ms);
  }
  const clearSpeaking = () => $$('.speaking').forEach(x => x.classList.remove('speaking'));

  // ----- play bar -----
  function renderBar() {
    const bar = $('#playBar');
    bar.classList.toggle('hidden', !play.mode);
    bar.classList.toggle('mode-listen', play.mode === 'listen');
    bar.classList.toggle('mode-read', play.mode === 'read');
    bar.classList.toggle('waiting', play.mode === 'listen' && play.wait);
    const pv = viewApi(); // a page may name who is heard (hymns and sermons)
    $('#pbMode').textContent = play.mode === 'listen' ? (play.none ? (typeof play.none === 'string' ? play.none : t('noRecording')) : (pv && pv.sub && pv.sub()) || t('listenMode')) : play.mode === 'read' ? t('readMode') : '';
    $('#pbPlay').innerHTML = play.playing ? ICON.pause : ICON.play;
    $('#pbSpeed').textContent = (play.mode === 'read' ? play.scroll / 30 : play.rate).toFixed(1) + '×';
    $('#pbMic').classList.toggle('on', S.Sage.active && sageKey === 'listen');
    $('#iReadBtn').classList.toggle('on', play.mode === 'read'); $('#iReadBtn').setAttribute('aria-pressed', String(play.mode === 'read'));
    $('#iListenBtn').classList.toggle('on', listenHere()); $('#iListenBtn').setAttribute('aria-pressed', String(listenHere()));
    document.body.classList.toggle('has-player', !!play.mode);
  }
  const ICON = {
    play: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M7 4.5v15l13-7.5z" fill="currentColor"/></svg>',
    pause: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z" fill="currentColor"/></svg>',
  };
  function stopModes() {
    if (play.mode === 'read') S.AutoScroll.stop();
    if (play.mode === 'listen') { S.Player.stop(); clearSpeaking(); if (sageKey === 'listen') S.Sage.stop(); }
    play.mode = null; play.owner = null; play.playing = false; play.none = false; play.wait = false; renderBar();
  }
  // a page may keep what it plays while the user goes elsewhere (hymns and sermons): play.owner names that page,
  // and the bar, the full-screen player and the lock screen follow it, not the page shown
  const listenHere = () => play.mode === 'listen' && !play.owner;

  // ----- "I read": the page moves slowly by itself -----
  const views = { current: 'bible', api: {} }; // pages.js registers the other pages: { scroller(), listen(), step(d), text() }
  const viewApi = () => (play.owner ? views.api[play.owner] : views.current === 'bible' ? null : views.api[views.current]) || null;
  function startRead() {
    stopModes(); hidePop();
    play.mode = 'read'; play.playing = true;
    const v = viewApi();
    S.AutoScroll.start(v ? v.scroller() : $('#reader'), play.scroll, () => {
      // end of the chapter: a short pause, then the next chapter (other pages simply stop at the end)
      if (v) { play.playing = false; renderBar(); return; }
      setTimeout(() => { if (play.mode === 'read' && play.playing) move(1); }, 2500);
    });
    renderBar();
  }

  // ----- "I listen": the chapter's human recording; the verse being read is followed on the page -----
  let heard = null; // { key, cum } for the chapter playing: where each verse ends, as a share of the recording
  function markVerse(n) {
    if (n === play.verse && $('#v' + n)?.classList.contains('speaking')) return;
    play.verse = n;
    $$('.verse.speaking').forEach(x => x.classList.remove('speaking'));
    const el = $('#v' + n); if (!el) return;
    el.classList.add('speaking');
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  const audioUrl = (lang, b, c) => fetch(`/api/audio/${lang}/${b}/${c}`).then(r => r.json()).catch(() => null);
  async function playChapter(fromVerse = 1) {
    const lang = audioLang(); if (!lang) { stopModes(); return; }
    const key = `${lang}:${state.book}:${state.chapter}`;
    play.playing = true; play.none = false; renderBar();
    const info = await audioUrl(lang, state.book, state.chapter);
    if (play.mode !== 'listen' || key !== `${audioLang()}:${state.book}:${state.chapter}`) return;
    if (!info) { play.playing = false; play.none = noRecording(lang); renderBar(); return; }
    // the share of the recording each verse takes, by the length of its text
    const vs = chapterData.verses;
    const w = vs.map(v => (lang === 'ar' ? v.ar : lang === 'en' ? v.en : v.tx || '').length + 14);
    const tot = w.reduce((a, b) => a + b, 0) || 1; let acc = 0;
    heard = { key, cum: w.map(x => (acc += x) / tot) };
    const from = fromVerse > 1 ? heard.cum[fromVerse - 2] : 0;
    markVerse(fromVerse);
    S.Player.play(info, {
      ontime: (f) => { if (!heard || heard.key !== key) return; const i = heard.cum.findIndex(c => f < c); markVerse(i < 0 ? vs.length : i + 1); },
      onend: () => { clearSpeaking(); if (play.mode === 'listen' && play.playing && play.autoNext) setTimeout(() => { if (play.mode === 'listen' && play.playing) move(1); }, 700); else { play.playing = false; renderBar(); } },
      onwait: (w2) => { play.wait = w2; renderBar(); },
      onerror: () => { play.playing = false; renderBar(); },
    }, from);
    // the next chapter's recording loads while this one plays
    const bk = bookOf(state.book); let nb = state.book, nc = state.chapter + 1;
    if (nc > bk.chapters) { const i = state.books.findIndex(x => x.id === nb); if (i < state.books.length - 1) { nb = state.books[i + 1].id; nc = 1; } }
    audioUrl(lang, nb, nc).then(n => n && n.url !== info.url && S.Player.prefetch(n.url));
  }
  // go to verse n of the chapter playing (or start it there)
  function speakFrom(n) {
    if (!chapterData) return;
    n = Math.min(Math.max(1, n), chapterData.verses.length);
    const key = `${audioLang()}:${state.book}:${state.chapter}`;
    if (heard && heard.key === key && S.Player.active) { S.Player.seekFrac(n > 1 ? heard.cum[n - 2] : 0); markVerse(n); if (!play.playing) { S.Player.resume(); play.playing = true; renderBar(); } }
    else playChapter(n);
  }
  function resumeListen() {
    if (S.Player.active) { S.Player.resume(); play.playing = true; renderBar(); return; }
    const v = viewApi(); if (v) { play.playing = true; v.listen(); renderBar(); } else playChapter(play.verse);
  }
  function startListen() {
    const v = viewApi();
    stopModes(); hidePop();
    play.mode = 'listen';
    if (v) { play.playing = true; v.listen(); } else playChapter(state.verse || 1);
    if (play.mic && !v) startListenMic(); // voice questions only while listening to the Bible, not on the other pages
    renderBar();
  }
  // Questions by voice while listening: speak, the recording pauses, the answer appears; quiet again and the recording goes on.
  function startListenMic() {
    if (!S.canListen) return;
    sageKey = 'listen';
    S.Sage.start({
      lang: uiLang(),
      send: (q, h) => { openPanel('ask'); return ask(q, mainChat, { ...h, voice: true, verse: play.verse }); },
      playingText: () => (S.Player.playing ? (viewApi() ? (viewApi().text ? viewApi().text() : '') : verseText(play.verse)) : ''),
      onheard: () => { if (S.Player.playing) { S.Player.pause(); play.playing = false; play.askPaused = true; renderBar(); } },
      onanswered: () => { const at = Date.now(); setTimeout(() => { if (play.askPaused && lastHeard < at && play.mode === 'listen') { play.askPaused = false; resumeListen(); } }, 8000); },
    }, sageUi);
    renderBar();
  }
  const verseText = (n) => { const v = chapterData && chapterData.verses[n - 1]; return v ? verseOf(v) : ''; };
  function voiceAfterLoad() {
    if (play.mode === 'listen' && (!play.owner || play.owner === 'bible') && play.playing) playChapter(1); // also while another page is shown
    if (play.mode === 'read' && play.playing) { S.AutoScroll.paused = false; }
  }
  function togglePlay() {
    if (!play.mode) return;
    if (play.mode === 'read') { play.playing = !play.playing; S.AutoScroll.paused = !play.playing; renderBar(); return; }
    if (play.playing) { S.Player.pause(); play.playing = false; play.askPaused = false; renderBar(); }
    else resumeListen();
  }
  function changeSpeed(d) {
    if (play.mode === 'read') { play.scroll = Math.min(150, Math.max(6, play.scroll + d * 6)); S.AutoScroll.speed = play.scroll; }
    else { play.rate = Math.round(Math.min(2, Math.max(0.5, play.rate + d * 0.1)) * 10) / 10; S.Player.setRate(play.rate); }
    savePrefs(); renderBar();
  }
  $('#iReadBtn').onclick = () => (play.mode === 'read' ? stopModes() : startRead());
  $('#iListenBtn').onclick = () => (listenHere() ? stopModes() : startListen());
  $('#pbPlay').onclick = togglePlay;
  $('#pbPrev').onclick = () => { const v = viewApi(); if (v) v.step(-1); else speakFrom(play.verse - 1); };
  $('#pbNext').onclick = () => { const v = viewApi(); if (v) v.step(1); else speakFrom(play.verse + 1); };
  $('#pbSlower').onclick = () => changeSpeed(-1);
  $('#pbFaster').onclick = () => changeSpeed(1);
  $('#pbClose').onclick = stopModes;
  $('#pbMic').onclick = () => {
    if (S.Sage.active && sageKey === 'listen') { S.Sage.stop(); play.mic = false; }
    else { play.mic = true; startListenMic(); }
    savePrefs(); renderBar();
  };
  // Scrolling by hand while "I read" runs just moves the page; the slow scroll goes on from there.

  // ----- Voice questions in the Bible Helper and under each explanation (the answer is written) -----
  let sageKey = null; // which conversation is listening: 'main', 'listen', or an explanation key
  let lastHeard = 0;
  const sageUi = {
    state(st) {
      const dock = $('#sageDock');
      dock.classList.toggle('hidden', st === 'idle');
      dock.classList.remove('listening', 'thinking', 'speaking'); if (st !== 'idle') dock.classList.add(st);
      $('#sageStatus').textContent = st === 'listening' ? t('sageListening') : st === 'thinking' ? t('sageThinking') : '';
      $$('.mic').forEach(m => m.classList.toggle('on', st !== 'idle' && m.dataset.sage === sageKey));
      $('#talkSage').classList.toggle('on', st !== 'idle' && sageKey === 'main');
      if (st === 'idle') { $('#sageHeard').textContent = ''; sageKey = null; }
      renderBar();
    },
    transcript(text, final) { lastHeard = Date.now(); $('#sageHeard').textContent = '«' + text + '»'; if (final) setTimeout(() => { if ($('#sageHeard').textContent === '«' + text + '»') $('#sageHeard').textContent = ''; }, 4000); },
    error() { toast(t('micOff')); },
  };
  function toggleSage(key, target) {
    if (S.Sage.active && sageKey === key) { S.Sage.stop(); sageKey = null; return; }
    if (!S.canListen) { toast(t('micOff')); return; }
    if (play.mode === 'listen' && S.Player.playing) { S.Player.pause(); play.playing = false; renderBar(); }
    sageKey = key;
    S.Sage.start({ lang: uiLang(), send: (q, h) => target.send(q, { ...h, voice: true }) }, sageUi);
  }
  const mainSage = () => toggleSage('main', { send: (q, h) => ask(q, mainChat, h) });
  $('#askMic').dataset.sage = 'main';
  $('#askMic').onclick = mainSage;
  $('#talkSage').onclick = mainSage;
  $('#sageStop').onclick = () => { S.Sage.stop(); sageKey = null; };
  const exListenBtn = () => '';
  const bindExListen = () => {};

  // ---------- For pages.js (Agpeya, search, saved verses, reading plan, settings) ----------
  const hooks = { chapter: [], ready: [], text: [] };
  window.App = {
    state, hooks, views, play, S, $, $$, esc, md, t, uiLang, readLang, langInfo, langName, verseOf, setText, bookText, save, savePrefs, bookOf, toast, stopModes, renderBar, clearSpeaking, viewApi,
    applyUi, theme, setTheme, loadChapter, openPanel, closePanel, hidePop, ask, mainChat, layoutTop,
    get chapterData() { return chapterData; }, get authors() { return AUTHORS; },
  };

  // ---------- Boot ----------
  (async () => {
    const [cfg, books, langs] = await Promise.all([fetch('/api/config').then(r => r.json()), fetch('/api/books').then(r => r.json()), fetch('/api/bibles').then(r => (r.ok ? r.json() : [])).catch(() => [])]);
    state.config = cfg; state.books = books; state.langs = Array.isArray(langs) ? langs : [];
    if (cfg.authors) AUTHORS = Object.fromEntries(Object.entries(cfg.authors).map(([id, a]) => [id, a.short || { ar: a.ar, en: a.en }]));
    if (cfg.background) { document.documentElement.style.setProperty('--bg-image', `url("${cfg.background}")`); document.body.classList.add('has-bg'); }
    // The helper always works offline from the stored explanations; an AI engine is optional.
    const eng = cfg.engine || { engine: 'builtin' };
    state.engineLabel = eng.engine === 'builtin' ? '' : eng.label;
    applyUi();
    $('#sageIntro').innerHTML = S.SAGE_SVG; $('#sagePic').innerHTML = S.SAGE_SVG;
    layoutTop();
    await loadChapter(state.book, state.chapter);
    hooks.ready.forEach(fn => fn());
  })();
})();
