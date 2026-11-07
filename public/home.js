/* Agape Bible - Home ("Today"): the first page, as in the phone app. Continue reading (back to the exact verse),
   the verse of the day, today (the hour's prayer, the Gospel, the saints: the Today card from ios.js), and everything
   the app holds as tiles. The app opens here; the Bible tab keeps the chapter. */
(() => {
  const A = window.App, P = window.Pages; if (!A || !P || !P.add) return;
  const { $, $$, esc, state } = A;
  const L = () => A.uiLang();
  const T = {
    ar: { title: 'اليوم', cont: 'تابع القراءة', fromStart: 'من البداية', fromVerse: 'من الآية {n}', votd: 'آية اليوم', read: 'اقرأ', explain: 'التفسير', ask: 'اسأل', all: 'كل ما في التطبيق',
      bible: 'الكتاب المقدس', agpeya: 'الأجبية', synax: 'السنكسار', readings: 'القراءات اليومية', pastors: 'اسأل الكتاب', library: 'المكتبة', dictionary: 'القاموس', media: 'الألحان والعظات', saved: 'المحفوظات', plan: 'خطة القراءة', search: 'البحث', settings: 'الإعدادات' },
    en: { title: 'Today', cont: 'Continue reading', fromStart: 'From the start', fromVerse: 'From verse {n}', votd: 'Verse of the day', read: 'Read', explain: 'Explanation', ask: 'Ask', all: 'Everything in the app',
      bible: 'Holy Bible', agpeya: 'Agpeya', synax: 'Synaxarium', readings: 'Daily readings', pastors: 'Ask Bible', library: 'Library', dictionary: 'Dictionary', media: 'Hymns & Sermons', saved: 'Saved', plan: 'Reading plan', search: 'Search', settings: 'Settings' },
  };
  const tt = (k, vars) => { let s = T[L()][k] || k; if (vars) for (const [a, b] of Object.entries(vars)) s = s.replace('{' + a + '}', b); return s; };

  // ---------- the reader's place: the first verse under the bar, kept while reading ----------
  const PLACE = 'agape-place';
  const loadPlace = () => { try { return JSON.parse(localStorage.getItem(PLACE) || 'null'); } catch { return null; } };
  let placeTick = 0;
  function notePlace() {
    placeTick = 0;
    if (document.body.classList.contains('in-page')) return;
    const top = $('#topbar').getBoundingClientRect().bottom + 4;
    const el = $$('#verses .verse').find(v => v.getBoundingClientRect().bottom > top);
    if (!el) return;
    try { localStorage.setItem(PLACE, JSON.stringify({ book: state.book, chapter: state.chapter, verse: Number(el.dataset.n) || 1 })); } catch {}
  }
  $('#reader').addEventListener('scroll', () => { if (!placeTick) placeTick = requestAnimationFrame(notePlace); }, { passive: true });
  A.hooks.chapter.push(() => setTimeout(notePlace, 50));
  // back to that verse: the chapter if it is not the one shown, then the verse at the top of the page
  async function resume(pl) {
    P.show('bible');
    if (pl.book !== state.book || pl.chapter !== state.chapter) await A.loadChapter(pl.book, pl.chapter);
    const el = pl.verse > 1 ? $('#v' + pl.verse) : null;
    if (el) { $('#reader').style.scrollBehavior = 'auto'; el.scrollIntoView({ block: 'start' }); requestAnimationFrame(() => { $('#reader').style.scrollBehavior = ''; }); }
    else $('#reader').scrollTo({ top: 0 });
  }

  // ---------- the verse of the day: one of the best-known verses, the same for everyone on a given day ----------
  const VOTD = [['John', 3, 16], ['Ps', 23, 1], ['Isa', 41, 10], ['Phil', 4, 13], ['Rom', 8, 28], ['Jer', 29, 11], ['Prov', 3, 5], ['Matt', 11, 28], ['Ps', 46, 1], ['Josh', 1, 9],
    ['2Cor', 5, 17], ['Gal', 5, 22], ['1Cor', 13, 4], ['Ps', 119, 105], ['Matt', 6, 33], ['John', 14, 6], ['Rom', 12, 2], ['Heb', 11, 1], ['Ps', 27, 1], ['Isa', 40, 31],
    ['Matt', 5, 16], ['John', 8, 12], ['Ps', 37, 4], ['1John', 4, 19], ['Eph', 2, 8], ['Col', 3, 23], ['Ps', 91, 1], ['Lam', 3, 22], ['John', 10, 10], ['1Pet', 5, 7],
    ['Ps', 34, 8], ['Mic', 6, 8], ['Matt', 28, 20], ['Rom', 5, 8], ['Ps', 139, 14], ['John', 16, 33], ['Isa', 53, 5], ['Ps', 121, 1], ['Matt', 7, 7], ['Rev', 21, 4],
    ['Ps', 51, 10], ['John', 1, 1], ['1Thess', 5, 16], ['Ps', 100, 4], ['Deut', 31, 6], ['Jas', 1, 5], ['Ps', 19, 1], ['Luke', 1, 37], ['Heb', 4, 12], ['Ps', 103, 1],
    ['John', 15, 5], ['Matt', 22, 37], ['Ps', 118, 24], ['Rom', 15, 13], ['Isa', 26, 3], ['John', 11, 25], ['Ps', 42, 1], ['Phil', 4, 6], ['Matt', 4, 4], ['Ps', 1, 1]];
  const dayNumber = () => { const d = new Date(); return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 1)) / 864e5) + d.getFullYear() * 7; };
  const votd = () => { const [book, chapter, verse] = VOTD[dayNumber() % VOTD.length]; return A.bookOf(book) ? { book, chapter, verse } : { book: 'John', chapter: 3, verse: 16 }; };
  const chapters = new Map();
  const chapterOf = (book, chapter) => { const k = book + '/' + chapter; if (!chapters.has(k)) chapters.set(k, fetch(`/api/chapter/${book}/${chapter}`).then(r => r.json()).catch(() => null)); return chapters.get(k); };
  const refName = (book, chapter, verse) => { const bk = A.bookOf(book); return `${bk ? bk[L()] : book} ${chapter}${verse ? (L() === 'ar' ? ': ' : ':') + verse : ''}`; };
  // the verse as the Bible is read (Arabic, English, or another language, from the whole book's text)
  async function wordsOf(book, chapter, verse) {
    const code = A.readLang();
    if (code !== 'ar' && code !== 'en') {
      const tx = await A.bookText(code, book); const ch = tx && tx.chapters[chapter - 1];
      if (ch && ch[verse - 1]) return ch[verse - 1];
    }
    const d = await chapterOf(book, chapter); const vs = d && d.verses[verse - 1];
    return vs ? A.verseOf(vs) : '';
  }
  const textDir = () => { const c = A.readLang(); return c === 'ar' ? 'rtl' : c === 'en' ? 'ltr' : (A.langInfo(c) || {}).dir || 'ltr'; };

  // ---------- tiles: everything the app holds, each with the coloured icon of its row in "More" ----------
  const TILES = ['bible', 'agpeya', 'synax', 'readings', 'pastors', 'library', 'dictionary', 'media', 'saved', 'plan', 'search', 'settings'];

  function render() {
    $('#pvTitle').textContent = tt('title'); $('#pageView').setAttribute('dir', L() === 'ar' ? 'rtl' : 'ltr');
    const lang = L(), rtl = lang === 'ar';
    const date = new Date().toLocaleDateString(rtl ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const pl = loadPlace() || { book: state.book, chapter: state.chapter, verse: 1 };
    if (!A.bookOf(pl.book)) { pl.book = state.book; pl.chapter = state.chapter; pl.verse = 1; }
    const v = votd();
    const dir = textDir();
    $('#pvBody').innerHTML = `<div class="pv-inner home" dir="${rtl ? 'rtl' : 'ltr'}">
      <p class="hm-date">${esc(date)}</p>
      <button class="hm-continue" id="hmContinue" aria-label="${esc(tt('cont'))}">
        <span class="hm-line"><span class="hm-label">${ICO.book} ${esc(tt('cont'))}</span><small id="hmFrom">${esc(pl.verse > 1 ? tt('fromVerse', { n: pl.verse }) : tt('fromStart'))}</small></span>
        <b class="hm-name" lang="${lang}">${esc(refName(pl.book, pl.chapter))}</b>
        <span class="hm-words bible" id="hmWords" dir="${dir}"></span>
        <span class="hm-track"><i id="hmFill"></i></span>
      </button>
      <section class="hm-votd">
        <small class="hm-label">${ICO.quote} ${esc(tt('votd'))}</small>
        <p class="hm-vtext bible" id="hmVtext" dir="${dir}"><i class="skel" style="width:92%"></i><i class="skel" style="width:70%"></i></p>
        <span class="hm-vref">${esc(refName(v.book, v.chapter, v.verse))}</span>
        <span class="hm-vbtns"><button data-act="read">${esc(tt('read'))}</button><button data-act="explain">${esc(tt('explain'))}</button><button data-act="ask">${esc(tt('ask'))}</button></span>
      </section>
      <div class="today-slot"></div>
      <h3 class="hm-h">${esc(tt('all'))}</h3>
      <div class="hm-grid">${TILES.map(p => `<button class="hm-tile" data-page="${p}"><span class="di-ico"></span><span class="hm-tlabel">${esc(tt(p))}</span></button>`).join('')}</div>
    </div>`;
    $('#hmContinue').onclick = () => resume(pl);
    wordsOf(pl.book, pl.chapter, pl.verse).then(w => { const el = $('#hmWords'); if (el) el.textContent = w; });
    chapterOf(pl.book, pl.chapter).then(d => { const n = d ? d.verses.length : 0; const f = $('#hmFill'); if (f && n) f.style.width = Math.round(Math.min(1, pl.verse / n) * 100) + '%'; });
    wordsOf(v.book, v.chapter, v.verse).then(w => { const el = $('#hmVtext'); if (el) el.textContent = w; });
    $$('.hm-vbtns button').forEach(b => b.onclick = async () => {
      await P.goVerse(v.book, v.chapter, v.verse);
      if (b.dataset.act === 'read') return;
      state.verse = v.verse; $(b.dataset.act === 'explain' ? '#popExplain' : '#popAsk').click();
    });
    $$('.hm-tile').forEach(b => b.onclick = () => {
      const p = b.dataset.page;
      if (p === 'bible') { P.show('bible'); return; }
      P.show(p, ['agpeya', 'pastors'].includes(p) ? {} : { sub: true, from: 'home' });
    });
  }
  const ICO = {
    book: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5.5C5.5 4 8.5 4 12 6c3.5-2 6.5-2 9-.5V19c-2.5-1.5-5.5-1.5-9 .5-3.5-2-6.5-2-9-.5z"/><path d="M12 6v13.5"/></svg>',
    quote: '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M7.5 6C5 6 3 8 3 10.5V18h7v-7H6.2c.1-1.6 1.1-2.6 2.8-2.9V6zm10 0c-2.5 0-4.5 2-4.5 4.5V18h7v-7h-3.8c.1-1.6 1.1-2.6 2.8-2.9V6z"/></svg>',
  };

  P.add('home', { title: { ar: T.ar.title, en: T.en.title }, render });
  // the app opens here (the chapter stays loaded behind, one tap away on the Bible tab)
  A.hooks.ready.push(() => { if (document.body.dataset.page === 'bible' || !document.body.dataset.page) P.show('home'); });
})();
