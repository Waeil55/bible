/* Agape Bible - the church books Library: categories, authors, books and their chapters, a reading view with the Bible's
   own fonts and sizes, the last place in every book, and searching inside the books. Arabic books in Arabic, English
   books in English (the reading language). The books come from /api/library (lib/library.js; on the static site the
   same files under api/library). Registered with window.Pages.add from pages.js. */
(() => {
  const A = window.App, P = window.Pages; if (!A || !P || !P.add) return;
  const { $, $$, esc } = A;
  const L = () => A.uiLang();

  const T = {
    ar: {
      title: 'المكتبة', search: 'ابحث في المكتبة', go: 'بحث', recent: 'تابع القراءة', cats: 'الأقسام', authors: 'المؤلفون', allAuthors: 'كل المؤلفين',
      start: 'ابدأ القراءة', resume: 'تابع: {c}', contents: 'الفهرس', prev: 'السابق', next: 'التالي', by: 'ترجمة: {t}',
      books: 'الكتب', inText: 'داخل الكتب', none: 'لا توجد نتائج.', more: 'المزيد', results: '{n} نتيجة', empty: 'لم تُحمَّل كتب المكتبة بعد.',
      keep: 'حفظ للقراءة بدون إنترنت', kept: 'محفوظ للقراءة بدون إنترنت', keeping: 'جارٍ الحفظ… {a} من {b}', source: 'St-Takla.org',
    },
    en: {
      title: 'Library', search: 'Search the library', go: 'Search', recent: 'Continue reading', cats: 'Categories', authors: 'Authors', allAuthors: 'All authors',
      start: 'Start reading', resume: 'Continue: {c}', contents: 'Contents', prev: 'Previous', next: 'Next', by: 'Translated by {t}',
      books: 'Books', inText: 'Inside the books', none: 'Nothing found.', more: 'More', results: '{n} results', empty: 'The library\'s books are not downloaded yet.',
      keep: 'Keep for reading offline', kept: 'Kept for reading offline', keeping: 'Saving… {a} of {b}', source: 'St-Takla.org',
    },
  };
  const tt = (k, v = {}) => T[L()][k].replace(/\{(\w+)\}/g, (m, x) => v[x] ?? m);
  // counted words: Arabic has its own forms for one, two, three to ten, and more
  function count(n, w) {
    if (L() === 'en') return `${n} ${w === 'b' ? (n === 1 ? 'book' : 'books') : (n === 1 ? 'chapter' : 'chapters')}`;
    const f = w === 'b' ? ['كتاب واحد', 'كتابان', 'كتب', 'كتابًا'] : ['فصل واحد', 'فصلان', 'فصول', 'فصلًا'];
    return n === 1 ? f[0] : n === 2 ? f[1] : n <= 10 ? `${n} ${f[2]}` : `${n} ${f[3]}`;
  }
  const getJ = (u) => fetch(u).then(r => (r.ok ? r.json() : null)).catch(() => null);

  // ---------- what is kept on this device: the last place in every book, the books kept for offline ----------
  const KEY = 'agape.library';
  let store = {}; try { store = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch {}
  store.pos = store.pos || {}; store.kept = store.kept || {};
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch {} };
  const posOf = (id) => store.pos[`${L()}:${id}`] || null;

  // ---------- the state: a stack of views (home > category / author / search > book > chapter) ----------
  const st = { lang: null, cat: null, stack: [{ v: 'home' }], books: new Map() };
  const top = () => st.stack[st.stack.length - 1];
  async function catalog() {
    if (!st.cat || st.cat.lang !== L()) { st.cat = (await getJ(`/api/library/${L()}`)) || { categories: [], books: {} }; st.cat.lang = L(); st.books.clear(); }
    return st.cat;
  }
  async function bookOf(id) {
    if (!st.books.has(id)) { const b = await getJ(`/api/library/${L()}/${encodeURIComponent(id)}`); if (!b) return null; st.books.set(id, b); }
    return st.books.get(id);
  }
  const go = (view) => { st.stack.push(view); render(); };
  function back() { if (st.stack.length <= 1) return false; st.stack.pop(); render(); return true; }

  // ---------- the page frame ----------
  let fromMore = false;
  function frame(title, depth, html) {
    $('#pvTitle').textContent = title;
    $('#pageView').setAttribute('dir', L() === 'ar' ? 'rtl' : 'ltr');
    document.body.classList.toggle('sub-page', depth > 0 || fromMore);
    $('#pvTools').innerHTML = ''; onScroll = null;
    $('#pvBody').innerHTML = `<div class="pv-inner lib lib-${top().v}" data-depth="${depth}" lang="${L()}">${html}</div>`;
    $('#pvBody').scrollTop = 0;
  }
  const row = (attrs, main, sub, extra = '') => `<button class="ios-row lib-row" ${attrs}><span class="lib-row-t">${main}${sub ? `<small>${sub}</small>` : ''}</span>${extra}<span class="chev">›</span></button>`;
  const bookRow = (id, b, showAuthor = true) => row(`data-book="${esc(id)}"`, `<b>${esc(b.t)}</b>`, [showAuthor && b.a && !b.t.includes(b.a) ? esc(b.a) : '', count(b.chapters, 'c')].filter(Boolean).join(' · '));
  const bindBooks = (root) => $$('[data-book]', root).forEach(el => el.onclick = () => openBook(el.dataset.book));
  async function openBook(id) { go({ v: 'book', id }); }
  async function openChapter(id, n, extra = {}) {
    const t = top();
    if (t.v === 'chapter') { t.id = id; t.n = n; Object.assign(t, { q: null, f: null }, extra); render(); } else go({ v: 'chapter', id, n, ...extra });
  }

  async function render() {
    if (st.lang !== L()) { st.lang = L(); st.stack = [{ v: 'home' }]; } // the other language has other books
    const v = top();
    if (v.v === 'chapter') return renderChapter(v);
    const cat = await catalog();
    if (v !== top()) return; // another view was opened while this one loaded
    if (v.v === 'home') return renderHome(cat);
    if (v.v === 'cat') return renderCat(cat, v);
    if (v.v === 'authors') return renderAuthors(cat);
    if (v.v === 'author') return renderAuthor(cat, v);
    if (v.v === 'search') return renderSearch(cat, v);
    if (v.v === 'book') return renderBook(v);
  }

  // ---------- home: search, continue reading, categories, authors ----------
  function searchForm(q = '') {
    return `<form class="srch-form lib-search" role="search"><input type="search" name="q" placeholder="${tt('search')}" value="${esc(q)}" autocomplete="off" enterkeyhint="search"><button class="primary" type="submit" aria-label="${tt('go')}">⌕</button></form>`;
  }
  function bindSearch(root) {
    const f = $('.lib-search', root); if (!f) return;
    f.onsubmit = (e) => {
      e.preventDefault(); const q = f.q.value.trim(); if (!q) return; f.q.blur();
      if (top().v === 'search') { top().q = q; top().shown = 0; render(); } else go({ v: 'search', q });
    };
  }
  function renderHome(cat) {
    if (!cat.categories.length) { frame(tt('title'), 0, `<p class="pv-sub">${tt('empty')}</p>`); return; }
    const recent = Object.entries(store.pos).filter(([k]) => k.startsWith(L() + ':')).map(([k, p]) => ({ id: k.slice(3), ...p }))
      .filter(p => cat.books[p.id]).sort((a, b) => b.at - a.at).slice(0, 3);
    let html = searchForm();
    if (recent.length) {
      html += `<h3 class="ios-head">${tt('recent')}</h3><div class="ios-group">`
        + recent.map(p => row(`data-resume="${esc(p.id)}"`, `<b>${esc(cat.books[p.id].t)}</b>`, esc(p.ct || ''), `<span class="lib-prog" style="--p:${Math.round(100 * p.n / Math.max(1, cat.books[p.id].chapters))}%"></span>`)).join('') + '</div>';
    }
    html += `<h3 class="ios-head">${tt('cats')}</h3><div class="ios-group">`
      + cat.categories.map((c, i) => {
        const n = c.sections.reduce((a, s) => a + s.books.length, 0);
        return `<button class="ios-row lib-row lib-cat" data-cat="${esc(c.id)}" style="--tile:${TILES[i % TILES.length]}"><span class="lib-row-t"><span class="lib-tile" aria-hidden="true"></span><span><b>${esc(c.title)}</b><small>${count(n, 'b')}</small></span></span><span class="chev">›</span></button>`;
      }).join('') + '</div>'
      + `<div class="ios-group">${row('data-authors', `<b>${tt('allAuthors')}</b>`, '')}</div>`;
    frame(tt('title'), 0, html);
    const root = $('#pvBody');
    bindSearch(root);
    $$('[data-cat]', root).forEach(el => el.onclick = () => go({ v: 'cat', id: el.dataset.cat }));
    $$('[data-resume]', root).forEach(el => el.onclick = () => { const p = posOf(el.dataset.resume); st.stack.push({ v: 'book', id: el.dataset.resume }); openChapter(el.dataset.resume, p ? p.n : 1, { f: p ? p.f : 0 }); });
    $('[data-authors]', root).onclick = () => go({ v: 'authors' });
  }
  const TILES = ['#8a3a16', '#b5651d', '#3f7d5a', '#2f6f8f', '#7a4e9a', '#c9962b', '#a8443a', '#5c6b7a', '#4f7a3a'];

  function renderCat(cat, v) {
    const c = cat.categories.find(x => x.id === v.id); if (!c) { back(); return; }
    // the author under each title, unless the whole category or the section is one author's
    const one = new Set(c.sections.flatMap(s => s.books.map(id => cat.books[id].a))).size === 1;
    const html = (c.note ? `<p class="pv-sub">${esc(c.note)}</p>` : '') + c.sections.map(s => (s.title ? `<h3 class="ios-head">${esc(s.title)}</h3>` : '') + `<div class="ios-group">${s.books.map(id => bookRow(id, cat.books[id], !one && cat.books[id].a !== s.title)).join('')}</div>`).join('');
    frame(c.title, 1, html);
    bindBooks($('#pvBody'));
  }
  const authorsOf = (cat) => {
    const m = new Map();
    for (const c of cat.categories) for (const s of c.sections) for (const id of s.books) { const a = cat.books[id].a; if (!a) continue; if (!m.has(a)) m.set(a, []); m.get(a).push(id); }
    return [...m].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], L()));
  };
  function renderAuthors(cat) {
    frame(tt('authors'), 1, `<div class="ios-group">${authorsOf(cat).map(([a, ids]) => row(`data-author="${esc(a)}"`, `<b>${esc(a)}</b>`, count(ids.length, 'b'))).join('')}</div>`);
    $$('[data-author]', $('#pvBody')).forEach(el => el.onclick = () => go({ v: 'author', a: el.dataset.author }));
  }
  function renderAuthor(cat, v) {
    const ids = (authorsOf(cat).find(([a]) => a === v.a) || [])[1] || [];
    frame(v.a, 2, `<div class="ios-group">${ids.map(id => bookRow(id, cat.books[id], false)).join('')}</div>`);
    bindBooks($('#pvBody'));
  }

  // ---------- a book: its author, where the reader stopped, its chapters ----------
  async function renderBook(v) {
    const b = await bookOf(v.id); if (v !== top()) return;
    if (!b) { back(); return; }
    const p = posOf(v.id);
    const cur = p && b.ch[p.n - 1] ? p.n : 0;
    const kept = store.kept[`${L()}:${v.id}`];
    const html = `<div class="lib-card">${b.a ? `<p class="lib-author">${esc(b.a)}</p>` : ''}${b.by ? `<p class="lib-by">${esc(/^(tr|ed)\. /.test(b.by) ? b.by : tt('by', { t: b.by }))}</p>` : ''}${b.pd ? `<p class="lib-meta">${esc(b.pd)}</p>` : ''}`
      + `<p class="lib-meta">${count(b.ch.length, 'c')}</p>`
      + `<button class="lib-start" data-n="${cur || 1}">${cur ? esc(tt('resume', { c: b.ch[cur - 1].t })) : tt('start')}</button>`
      + `<button class="lib-keep${kept ? ' on' : ''}" ${kept ? 'disabled' : ''}>${kept ? '✓ ' + tt('kept') : tt('keep')}</button></div>`
      + `<h3 class="ios-head">${tt('contents')}</h3><div class="ios-group lib-toc">`
      + b.ch.map((c, i) => `<button class="ios-row lib-row${i + 1 === cur ? ' current' : ''}" data-n="${i + 1}"><span class="lib-row-t"><span class="lib-n">${i + 1}</span><span>${esc(c.t)}</span></span><span class="chev">›</span></button>`).join('')
      + `</div><p class="srcline"><a href="${esc(b.src)}" target="_blank" rel="noopener">${tt('source')}</a></p>`;
    frame(b.t, 2, html);
    const root = $('#pvBody');
    $$('[data-n]', root).forEach(el => el.onclick = () => { const n = Number(el.dataset.n); const q = posOf(v.id); openChapter(v.id, n, { f: q && q.n === n ? q.f : 0 }); });
    $('.lib-keep', root).onclick = (e) => keepOffline(v.id, b, e.currentTarget);
  }
  // fetch every chapter once, so the service worker keeps them for reading offline
  async function keepOffline(id, b, btn) {
    btn.disabled = true; const lang = L(); let ok = 0;
    for (let n = 1; n <= b.ch.length; n++) {
      btn.textContent = tt('keeping', { a: n, b: b.ch.length });
      if (await getJ(`/api/library/${lang}/${encodeURIComponent(id)}/${n}`)) ok++;
    }
    if (ok === b.ch.length) { store.kept[`${lang}:${id}`] = 1; save(); btn.textContent = '✓ ' + tt('kept'); btn.classList.add('on'); }
    else { btn.disabled = false; btn.textContent = tt('keep'); }
  }

  // ---------- reading a chapter ----------
  let saveTimer = 0;
  async function renderChapter(v) {
    const id = v.id, n = v.n;
    const b = await bookOf(id);
    const c = b && await getJ(`/api/library/${L()}/${encodeURIComponent(id)}/${n}`);
    if (v !== top() || v.id !== id || v.n !== n) return; // another chapter was asked for meanwhile
    if (!b || !c) { back(); return; }
    const lang = L(); const [pa, na] = lang === 'ar' ? ['→', '←'] : ['←', '→'];
    const sel = `<select class="select lib-jump" aria-label="${tt('contents')}">${b.ch.map((x, i) => `<option value="${i + 1}"${i + 1 === v.n ? ' selected' : ''}>${i + 1}. ${esc(x.t)}</option>`).join('')}</select>`;
    const html = `<div class="pg-pickers">${sel}</div>`
      + `<article class="lib-text" dir="${lang === 'ar' ? 'rtl' : 'ltr'}" lang="${lang}"><h2 class="lib-ch">${esc(c.t)}</h2>${c.html}</article>`
      + `<div class="chapter-foot lib-foot">${v.n > 1 ? `<button class="ghost" data-go="${v.n - 1}">${pa} ${tt('prev')}</button>` : '<span></span>'}`
      + `${v.n < b.ch.length ? `<button class="ghost accent" data-go="${v.n + 1}">${tt('next')} ${na}</button>` : '<span></span>'}</div>`
      + `<p class="srcline"><a href="${esc(c.src || b.src)}" target="_blank" rel="noopener">${tt('source')}</a></p>`;
    frame(b.t, 3, html);
    const body = $('#pvBody');
    $('.lib-jump', body).onchange = (e) => openChapter(v.id, Number(e.target.value));
    $$('[data-go]', body).forEach(el => el.onclick = () => openChapter(v.id, Number(el.dataset.go)));
    // back where the reader was, or at the first place the searched words appear
    if (v.q) { const hit = highlight($('.lib-text', body), v.q); if (hit) requestAnimationFrame(() => hit.scrollIntoView({ block: 'center' })); }
    else if (v.f) requestAnimationFrame(() => { body.scrollTop = v.f * Math.max(0, body.scrollHeight - body.clientHeight); });
    remember(v, b);
  }
  let onScroll = null;
  function remember(v, b) {
    const body = $('#pvBody');
    const put = () => {
      if (top() !== v || document.body.dataset.page !== 'library' || !$('.lib-text', body)) return;
      const f = body.scrollHeight > body.clientHeight ? body.scrollTop / (body.scrollHeight - body.clientHeight) : 0;
      v.f = f; store.pos[`${L()}:${v.id}`] = { n: v.n, f: Math.round(f * 1000) / 1000, ct: b.ch[v.n - 1].t, at: Date.now() }; save();
    };
    put(); onScroll = put;
  }
  $('#pvBody').addEventListener('scroll', () => { if (!onScroll) return; clearTimeout(saveTimer); saveTimer = setTimeout(onScroll, 400); }, { passive: true });

  // ---------- searching inside the books ----------
  // words are compared like lib/library.js makes its index: no Arabic diacritics, one form of alef / ya / ta marbuta, no accents
  const norm = (s) => s.normalize('NFKD').replace(/[̀-ًͯ-ٰٟـ]/g, '').toLowerCase()
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
  const words = (s) => norm(s).match(/[a-z0-9]{2,}|[ء-ي]{2,}/g) || [];
  const shardOf = (w, n) => { let h = 0; for (let i = 0; i < w.length; i++) h = (h * 31 + w.charCodeAt(i)) >>> 0; return h % n; };
  // the form a word is indexed under (as lib/library.js): Arabic without ال / وال / بال…, English without a plural s
  const key = (w) => {
    if (/^[a-z0-9]+$/.test(w)) return w.length > 3 ? w.replace(/(?:'s|s)$/, '') : w;
    const m = /^(وال|بال|فال|كال|لل|ال)(.{2,})$/.exec(w); return m ? m[2] : w;
  };
  // a searched word's keys: also without a joined و / ب / ل / ف / ك ("وقال" is also "قال")
  const keys = (w) => [...new Set([key(w), ...(/^[وبلفك][ء-ي]{3,}$/.test(w) ? [key(w.slice(1))] : [])])];
  const PRE = ['وال', 'بال', 'فال', 'كال', 'لل', 'ال', 'و', 'ب', 'ل', 'ف', 'ك'];
  // the forms a word is lit in: Arabic with or without its prefixes (و، ال، بال…); English with or without a plural s
  function forms(w) {
    if (/^[a-z0-9]+$/.test(w)) { const k = key(w); return [...new Set([w, k, k + 's', k + "'s"])].filter(x => x.length > 1); }
    return [...new Set(keys(w).flatMap(k => [k, ...PRE.map(p => p + k)]))];
  }
  const ix = {};
  async function meta() { const l = L(); if (!ix[l]) ix[l] = { meta: await getJ(`/api/library-index/${l}`), shards: new Map() }; return ix[l]; }
  async function shard(x, i) { if (!x.shards.has(i)) x.shards.set(i, getJ(`/api/library-index/${L()}/${i}`).then(s => s || {})); return x.shards.get(i); }
  const decode = (s) => { const out = []; let d = 0; for (const g of s.split(',')) { d += parseInt(g, 36); out.push(d); } return out; };
  async function findChapters(q) {
    const x = await meta(); if (!x.meta) return [];
    const common = new Set(x.meta.common);
    const ws = [...new Set(words(q))].map(keys).filter(ks => !ks.some(k => common.has(k)));
    if (!ws.length) return [];
    let hits = null;
    for (const ks of ws) {
      const set = new Set();
      for (const f of ks) { const s = await shard(x, shardOf(f, x.meta.shards)); if (s[f]) for (const d of decode(s[f])) set.add(d); }
      hits = hits ? new Set([...hits].filter(d => set.has(d))) : set;
      if (!hits.size) break;
    }
    return [...hits].sort((a, b) => a - b).map(d => x.meta.docs[d]);
  }
  // the original text around the first searched word, with the words lit
  // small joining words are lit only when nothing else was searched for
  const SMALL = new Set(['the', 'of', 'and', 'to', 'in', 'is', 'on', 'for', 'by', 'with', 'as', 'at', 'be', 'or', 'an', 'it', 'that', 'this', 'from', 'his', 'he', 'we',
    'في', 'من', 'علي', 'الي', 'عن', 'او', 'ما', 'لا', 'هو', 'هي', 'مع', 'كل', 'ان', 'قد']);
  const litWords = (q) => { const ws = [...new Set(words(q))]; const big = ws.filter(w => !SMALL.has(w)); return (big.length ? big : ws).sort((a, b) => b.length - a.length); };
  const reOf = (alts) => new RegExp(`(^|[^\\p{L}\\p{N}])(${alts.sort((a, b) => b.length - a.length).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?=$|[^\\p{L}\\p{N}])`, 'u');
  // one pattern for every lit word; `each` gives the words one by one, longest first (the snippet shows the longest found)
  function finder(q) {
    const ws = litWords(q); if (!ws.length) return null;
    const re = reOf(ws.flatMap(forms)); re.each = ws.map(w => reOf(forms(w)));
    return re;
  }
  // map a text to its compared form, keeping where every compared character came from
  function normMap(text) {
    let out = ''; const at = [];
    for (let i = 0; i < text.length; i++) { const n = norm(text[i]); for (let k = 0; k < n.length; k++) { out += n[k]; at.push(i); } }
    return { out, at };
  }
  function snippet(html, re) {
    const text = html.replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
    const { out, at } = normMap(text);
    let m = null; if (re) for (const r of re.each) if ((m = r.exec(out))) break;
    if (!m) return esc(text.slice(0, 160)) + '…';
    const s = at[m.index + m[1].length];
    const a = Math.max(0, s - 70), z = Math.min(text.length, s + 160);
    // every lit word inside the shown stretch
    const part = normMap(text.slice(a, z)); const g = new RegExp(re.source, 'gu'); let lit = '', last = 0, k;
    while ((k = g.exec(part.out))) { const ks = part.at[k.index + k[1].length], ke = part.at[k.index + k[0].length - 1] + 1; lit += esc(text.slice(a + last, a + ks)) + `<mark>${esc(text.slice(a + ks, a + ke))}</mark>`; last = ke; g.lastIndex = k.index + k[0].length; }
    lit += esc(text.slice(a + last, z));
    return (a ? '…' : '') + lit + (z < text.length ? '…' : '');
  }
  function highlight(root, q) {
    const re = finder(q); if (!re) return null;
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let first = null, node; const todo = [];
    while ((node = walk.nextNode())) { const { out, at } = normMap(node.nodeValue); const m = re.exec(out); if (m) todo.push([node, at[m.index + m[1].length], at[m.index + m[0].length - 1] + 1]); if (todo.length > 40) break; }
    for (const [n, s, e] of todo) {
      const r = document.createRange(); r.setStart(n, s); r.setEnd(n, e);
      const mk = document.createElement('mark'); mk.className = 'lib-hit'; r.surroundContents(mk); first = first || mk;
    }
    return first;
  }
  const PAGE = 25;
  async function renderSearch(cat, v) {
    const q = v.q; const nq = words(q);
    // books whose title or author holds every word
    const bookHits = Object.entries(cat.books).filter(([, b]) => { const t = norm(`${b.t} ${b.a} ${b.by}`); return nq.every(w => t.includes(w)); }).slice(0, 30);
    frame(tt('title'), 1, searchForm(q) + `<div class="lib-results"><p class="pv-sub">…</p></div>`);
    bindSearch($('#pvBody'));
    if (!v.hits || v.hitsQ !== q) { v.hits = await findChapters(q); v.hitsQ = q; v.shown = 0; }
    if (v !== top()) return;
    const res = $('.lib-results', $('#pvBody'));
    let html = '';
    if (bookHits.length) html += `<h3 class="ios-head">${tt('books')}</h3><div class="ios-group">${bookHits.map(([id, b]) => bookRow(id, b)).join('')}</div>`;
    if (v.hits.length) html += `<h3 class="ios-head">${tt('inText')} · ${tt('results', { n: v.hits.length })}</h3><div class="lib-hits"></div>`;
    if (!bookHits.length && !v.hits.length) html += `<p class="pv-sub">${tt('none')}</p>`;
    res.innerHTML = html; bindBooks(res);
    v.shown = 0; await moreHits(v, cat);
  }
  async function moreHits(v, cat) {
    const box = $('.lib-hits', $('#pvBody')); if (!box) return;
    const list = v.hits.slice(v.shown, v.shown + PAGE); v.shown += list.length;
    $('.lib-more', box)?.remove();
    const re = finder(v.q);
    const items = list.map(([id, n]) => {
      const b = cat.books[id]; const el = document.createElement('button');
      el.className = 'srch-item lib-hit-item'; el.setAttribute('dir', L() === 'ar' ? 'rtl' : 'ltr');
      el.innerHTML = `<span class="ref">${esc(b ? b.t : id)}</span><span class="txt">…</span>`;
      el.onclick = () => { st.stack.push({ v: 'book', id }); openChapter(id, n, { q: v.q }); };
      box.appendChild(el); return [el, id, n];
    });
    if (v.shown < v.hits.length) { const m = document.createElement('button'); m.className = 'ghost lib-more'; m.textContent = tt('more'); m.onclick = () => moreHits(v, cat); box.appendChild(m); }
    // the chapter's title and the words around the hit, a few at a time
    for (const [el, id, n] of items) {
      const [bk, c] = await Promise.all([bookOf(id), getJ(`/api/library/${L()}/${encodeURIComponent(id)}/${n}`)]);
      if (v !== top()) return;
      if (bk && bk.ch[n - 1]) $('.ref', el).textContent = `${bk.t} · ${bk.ch[n - 1].t}`;
      $('.txt', el).innerHTML = c ? snippet(c.html, re) : '';
    }
  }

  // ---------- registration ----------
  P.add('library', {
    // opened from the menu or "More": the library's first page; the reading language changed: the same place redrawn
    render: (o = {}) => { fromMore = !!o.fromMore; if (o.opened) st.stack = [{ v: 'home' }]; render(); },
    back,
  });
  A.views.api.library = { scroller: () => $('#pvBody'), listen: () => A.stopModes(), step: () => {} };
})();
