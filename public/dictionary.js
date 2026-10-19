/* Agape Bible - the Bible dictionary: Arabic (st-takla.org's "قاموس الكتاب المقدس") with the Arabic interface,
   English (Easton's Bible Dictionary, 1897) with the English one; never mixed.
   The top part (Core: normalising words, finding the dictionary's words in a verse) also runs in Node:
   tools/fetch-dictionary.js uses it to build data/dictionary/<lang>/index.json, so the app and the build agree. */
(function () {
  const Core = (() => {
    const AR_MARKS = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/g; // tashkeel, Quranic marks, tatweel
    // Arabic: no tashkeel, every alef as ا, ى as ي, ة as ه, ؤ as و, ئ as ي; English: lower case without accents.
    function norm(s, lang) {
      s = String(s || '');
      if (lang === 'ar') {
        return s.replace(AR_MARKS, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
          .replace(/[^ء-ي0-9]+/g, ' ').trim();
      }
      return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    }
    // Arabic words in a verse carry their prefixes (و، ف، ب، ل، ك، ال): the forms to look up, the word itself first.
    const AR_PRE = ['وال', 'فال', 'بال', 'كال', 'لل', 'ال', 'و', 'ف', 'ب', 'ل', 'ك'];
    function forms(w, lang) {
      if (lang !== 'ar') return [w];
      const out = [w];
      for (const p of AR_PRE) if (w.startsWith(p) && w.length - p.length >= 3) out.push(w.slice(p.length));
      return out;
    }
    // index rows: [id, title, keys, letter]; keys = normalised names joined by "|", a key starting with "!" is
    // too common in the Bible's text to be listed for a verse (in English it still counts when written with a capital).
    function matcher(rows, lang, { all = false } = {}) {
      const map = new Map();
      rows.forEach((r, i) => {
        r[2].split('|').forEach((k, n) => {
          const common = k[0] === '!'; if (common) k = k.slice(1);
          if (!k) return;
          if (!map.has(k)) map.set(k, []);
          map.get(k).push({ i, common, first: n === 0 });
        });
      });
      for (const list of map.values()) list.sort((a, b) => b.first - a.first); // the entry named so first
      const MAXN = 4;
      // the dictionary's words in a text, in order: [{ key, rows: [row index], at: token index }]
      return function find(text) {
        const raw = lang === 'ar' ? norm(text, 'ar').split(' ') : (String(text).match(/[A-Za-zÀ-ɏ0-9]+/g) || []);
        const toks = lang === 'ar' ? raw : raw.map(w => norm(w, 'en'));
        const found = []; const seen = new Set();
        for (let i = 0; i < toks.length;) {
          let hit = null;
          for (let n = Math.min(MAXN, toks.length - i); n >= 1 && !hit; n--) {
            const rest = toks.slice(i + 1, i + n).join(' ');
            for (const f of forms(toks[i], lang)) {
              const key = rest ? f + ' ' + rest : f;
              const list = map.get(key); if (!list) continue;
              // English: a common word counts only as a name (a capital, not the verse's first word)
              const capital = lang === 'en' && i > 0 && /^[A-Z]/.test(raw[i]);
              const ok = list.filter(x => all || !x.common || capital);
              if (ok.length) { hit = { key, rows: ok.map(x => x.i), at: i, n }; break; }
            }
          }
          if (hit) { if (!seen.has(hit.rows[0])) { seen.add(hit.rows[0]); found.push(hit); } i += hit.n; } else i++;
        }
        return found;
      };
    }
    return { norm, forms, matcher };
  })();
  if (typeof module !== 'undefined' && module.exports) { module.exports = Core; return; }

  // ---------------------------------------------------------------- the page ----------------------------------------------------------------
  const A = window.App, P = window.Pages; if (!A || !P || !P.add) return;
  const { $, $$, esc, state } = A;
  const L = () => (A.uiLang() === 'ar' ? 'ar' : 'en'); // the dictionary's language follows the interface
  const T = {
    ar: { title: 'قاموس الكتاب المقدس', ph: 'ابحث عن كلمة أو اسم أو مكان…', none: 'لا توجد نتائج.', count: '{n} كلمة', src: 'المصدر: قاموس الكتاب المقدس، موقع الأنبا تكلا هيمانوت.', fail: 'تعذر فتح القاموس.', inVerse: 'في القاموس' },
    en: { title: 'Bible Dictionary', ph: 'Search a word, name or place…', none: 'No results.', count: '{n} words', src: 'Source: Easton\'s Bible Dictionary (M. G. Easton, 1897).', fail: 'The dictionary could not be opened.', inVerse: 'In the dictionary' },
  };
  const tt = (k, n) => T[L()][k].replace('{n}', n);

  // the index of each language, loaded once: rows [id, headword, keys, letter]
  const ix = {};
  function index(lang) {
    if (!ix[lang]) {
      ix[lang] = fetch(`/api/dictionary/${lang}`).then(r => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)))).then(d => {
        d.byId = new Map(d.rows.map(r => [r[0], r]));
        d.keys = d.rows.map(r => r[2].split('|').map(k => k.replace(/^!/, '')));
        d.find = Core.matcher(d.rows, lang);
        return d;
      });
      ix[lang].catch(() => { delete ix[lang]; });
    }
    return ix[lang];
  }
  const entries = new Map();
  function entry(lang, id) {
    const k = lang + ':' + id;
    if (!entries.has(k)) { entries.set(k, fetch(`/api/dictionary/${lang}/${encodeURIComponent(id)}`).then(r => (r.ok ? r.json() : null))); entries.get(k).then(e => { if (!e) entries.delete(k); }); }
    return entries.get(k);
  }
  const shortWord = (w) => w.split('|')[0].replace(/\s*-\s*فهرس\s*$/, '').trim();

  // search: the headword itself, then headwords starting with it, then any of its words starting with it, then containing it
  function search(d, q, lang) {
    q = Core.norm(q, lang); if (!q) return [];
    const qs = lang === 'ar' && q.startsWith('ال') && q.length > 3 ? [q, q.slice(2)] : [q];
    const out = [];
    d.rows.forEach((r, i) => {
      let best = 9;
      for (const k of d.keys[i]) for (const x of qs) {
        const s = k === x ? 0 : k.startsWith(x) ? 1 : (' ' + k).includes(' ' + x) ? 2 : k.includes(x) ? 3 : 9;
        if (s < best) best = s;
      }
      if (best < 9) out.push([best, r[1].length, i]);
    });
    out.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    return out.slice(0, 80).map(x => d.rows[x[2]]);
  }

  // what the page shows: the list (search box, letters, words) or an entry; entries opened from entries stack up for "back"
  const view = { lang: null, q: '', only: null, letter: 0, stack: [], fromVerse: false, listScroll: 0 };
  const rowBtn = (r) => `<button class="ios-row dict-row" data-id="${esc(r[0])}"><span>${esc(shortWord(r[1]))}</span><span class="chev">›</span></button>`;

  function head(title) { $('#pvTitle').textContent = title; $('#pageView').setAttribute('dir', L() === 'ar' ? 'rtl' : 'ltr'); }
  async function render(opts = {}) {
    const lang = L();
    if (view.lang !== lang) { view.lang = lang; view.q = ''; view.letter = 0; view.stack = []; }
    if (!opts.relang && !opts.keep) { view.stack = opts.entry ? [opts.entry] : []; view.fromVerse = !!opts.fromVerse; }
    if (opts.q != null) view.q = opts.q;
    if (!opts.relang && !opts.keep) view.only = opts.only || null; // the entries of one name tapped in a verse
    if (view.stack.length) return showEntry(view.stack[view.stack.length - 1]);
    head(tt('title'));
    const body = $('#pvBody');
    body.innerHTML = `<div class="pv-inner dict-page" dir="${lang === 'ar' ? 'rtl' : 'ltr'}"><form class="srch-form dict-form" onsubmit="return false"><input id="dictQ" type="search" enterkeyhint="search" autocomplete="off" placeholder="${tt('ph')}" value="${esc(view.q)}"></form>`
      + `<div class="dict-letters" id="dictLetters"></div><div id="dictList" class="dict-list"></div></div>`;
    let d;
    try { d = await index(lang); } catch { $('#dictList').innerHTML = `<p class="pv-sub">${tt('fail')}</p>`; return; }
    if (L() !== lang || P.current() !== 'dictionary' || !$('#dictList')) return;
    $('#dictLetters').innerHTML = d.letters.map((c, i) => `<button data-l="${i}" class="${i === view.letter ? 'on' : ''}">${c}</button>`).join('');
    $$('#dictLetters button').forEach(b => b.onclick = () => { view.letter = Number(b.dataset.l); view.q = ''; view.only = null; $('#dictQ').value = ''; list(d); $('#dictLetters').scrollIntoView({ block: 'start', behavior: 'smooth' }); });
    $('#dictQ').oninput = () => { view.q = $('#dictQ').value; view.only = null; list(d); };
    list(d);
    if (opts.restore) body.scrollTop = view.listScroll;
  }
  function list(d) {
    const lang = view.lang, q = view.q.trim();
    const rows = view.only ? view.only.map(id => d.byId.get(id)).filter(Boolean) : q ? search(d, q, lang) : d.rows.filter(r => r[3] === view.letter);
    $$('#dictLetters button').forEach(b => b.classList.toggle('on', !q && Number(b.dataset.l) === view.letter));
    $('#dictLetters').classList.toggle('hidden', !!(q || view.only));
    $('#dictList').innerHTML = rows.length
      ? `<p class="dict-count">${q || view.only ? '' : esc(d.letters[view.letter]) + ' · '}${tt('count', rows.length)}</p><div class="ios-group">${rows.map(rowBtn).join('')}</div>`
      : `<p class="pv-sub dict-none">${tt('none')}</p>`;
    $$('#dictList .dict-row').forEach(b => b.onclick = () => open(b.dataset.id));
  }
  function open(id) {
    if (!view.stack.length) view.listScroll = $('#pvBody').scrollTop;
    view.stack.push(id); showEntry(id);
  }
  async function showEntry(id) {
    const lang = view.lang;
    const [d, e] = await Promise.all([index(lang).catch(() => null), entry(lang, id)]);
    if (P.current() !== 'dictionary' || view.stack[view.stack.length - 1] !== id) return;
    const r = d && d.byId.get(id);
    head(e ? e.t : r ? shortWord(r[1]) : '');
    $('#pvBody').innerHTML = `<div class="pv-inner dict-entry" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">`
      + (e ? `<article class="dict-body">${e.h}</article><p class="dict-src">${tt('src')}</p>` : `<p class="pv-sub">${tt('fail')}</p>`) + `</div>`;
    $('#pvBody').scrollTop = 0;
    $$('#pvBody .dict-body a[data-e]').forEach(a => { a.href = '#'; a.onclick = (ev) => { ev.preventDefault(); open(a.dataset.e); }; });
    $$('#pvBody .dict-body a[data-v]').forEach(a => {
      const [b, c, v] = a.dataset.v.split('.');
      if (!A.bookOf(b)) { a.replaceWith(...a.childNodes); return; }
      a.href = '#'; a.classList.add('dict-ref');
      a.onclick = (ev) => { ev.preventDefault(); P.goVerse(b, Number(c), v ? Number(v) : undefined); };
    });
  }
  // back: from an entry to the one before it, or to the list (or to the verse it was opened from)
  function back() {
    if (!view.stack.length) { if (!view.fromVerse) return false; view.fromVerse = false; P.show('bible'); return true; }
    view.stack.pop();
    if (view.stack.length) { showEntry(view.stack[view.stack.length - 1]); return true; }
    if (view.fromVerse) { view.fromVerse = false; P.show('bible'); return true; }
    render({ keep: true, restore: true });
    return true;
  }
  P.add('dictionary', { title: { ar: T.ar.title, en: T.en.title }, icon: '📚', render, back, before: 'saved' });

  // ---------------------------------------------------------------- the verse sheet: the dictionary's words in the verse ----------------------------------------------------------------
  const pop = $('#versePop');
  const row = document.createElement('div');
  row.className = 'vp-dict hidden'; row.id = 'vpDict';
  pop.insertBefore(row, $('#popColors', pop));
  let shownFor = '';
  async function fillRow() {
    const n = state.verse, ch = A.chapterData; const lang = L();
    const key = `${lang}:${state.book}:${state.chapter}:${n}`;
    if (!n || !ch || key === shownFor) return;
    shownFor = key; row.classList.add('hidden'); row.innerHTML = '';
    let d; try { d = await index(lang); } catch { return; }
    if (shownFor !== key) return;
    const vs = ch.verses[n - 1]; if (!vs) return;
    const hits = d.find(vs[lang] || '').slice(0, 24);
    if (!hits.length) return;
    row.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr'); row.setAttribute('aria-label', tt('inVerse'));
    row.innerHTML = `<span class="vp-dict-ico" aria-hidden="true"></span>` + hits.map(h => `<button class="vp-word" data-rows="${h.rows.join(',')}" data-key="${esc(h.key)}">${esc(shortWord(d.rows[h.rows[0]][1]))}</button>`).join('');
    row.classList.remove('hidden');
    $$('.vp-word', row).forEach(b => b.onclick = (e) => {
      e.stopPropagation();
      const rows = b.dataset.rows.split(',').map(Number);
      A.hidePop();
      // one entry: open it; several entries with this name: the list of them
      if (rows.length === 1) P.show('dictionary', { sub: true, entry: d.rows[rows[0]][0], fromVerse: true });
      else P.show('dictionary', { sub: true, q: shortWord(d.rows[rows[0]][1]), only: rows.map(i => d.rows[i][0]), fromVerse: true });
    });
  }
  new MutationObserver(() => { if (pop.classList.contains('hidden')) shownFor = ''; else fillRow(); }).observe(pop, { attributes: true, attributeFilter: ['class'] });
  // a different verse tapped while the sheet stays open
  document.addEventListener('click', (e) => { if (e.target.closest('.verse') && !pop.classList.contains('hidden')) setTimeout(fillRow, 0); });
})();
