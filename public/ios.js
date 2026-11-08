/* Agape Bible - iOS-style shell: navigation title, book & chapter sheet, text sheet, tab bar,
   explanation sheet, swipe between chapters, verse action sheet, offline app (service worker). */
(() => {
  const A = window.App, P = window.Pages; if (!A || !P) return;
  const { $, $$, state } = A;
  const L = () => A.uiLang();
  const wide = () => window.matchMedia('(min-width: 1024px)').matches;

  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const EASE = 'cubic-bezier(.32, .72, 0, 1)';
  const anim = (el, frames, ms, opts = {}) => (reduced() || !el || !el.animate ? null : el.animate(frames, { duration: ms, easing: EASE, ...opts }));
  const after = (a, fn) => (a ? a.finished.then(fn, fn) : fn());
  const buzz = () => { try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.isActive)) navigator.vibrate(6); } catch {} };
  const reader = $('#reader'), nav = $('#topbar');

  // ---------- navigation title: the chapter's name shows in the bar once its own heading has scrolled away ----------
  let compact = null;
  function title() {
    const bk = A.bookOf(state.book); if (!bk) return;
    const h = $$('#chapterHead > div:not(.ornament)').find(x => x.offsetParent !== null); // the heading shown (in the language read)
    const away = !h || document.body.classList.contains('in-page') ? true : h.getBoundingClientRect().bottom < nav.getBoundingClientRect().bottom + 2;
    const text = away ? `${bk[L()]} ${state.chapter}` : A.t('books');
    const el = $('#navTitle'); if (el.textContent === text && compact === away) return;
    const changed = compact !== null && compact !== away;
    compact = away; el.textContent = text; nav.classList.toggle('compact', away);
    if (changed) anim(el, [{ opacity: 0, transform: `translateY(${away ? 8 : -8}px)` }, { opacity: 1, transform: 'none' }], 260);
  }
  A.hooks.chapter.push(() => { compact = null; title(); });
  A.hooks.ready.push(title);
  // reading progress: a hairline under the bar
  reader.addEventListener('scroll', () => {
    title();
    const max = reader.scrollHeight - reader.clientHeight;
    nav.style.setProperty('--rp', max > 0 ? Math.min(1, reader.scrollTop / max).toFixed(4) : 0);
  }, { passive: true });
  window.addEventListener('resize', title);
  // the chapter's heading opens the book and chapter list too
  $('#chapterHead').addEventListener('click', () => $('#titleBtn').click());
  $$('#langSeg button').forEach(b => b.addEventListener('click', () => setTimeout(() => { title(); if (open === $('#bookSheet')) renderBooks(); }, 0)));

  // ---------- sheets ----------
  let open = null;
  function openSheet(el) {
    if (open && open !== el) closeSheet();
    open = el; el.classList.add('open'); el.setAttribute('aria-hidden', 'false'); $('#sheetShade').classList.add('on');
    el.setAttribute('dir', L() === 'ar' ? 'rtl' : 'ltr');
  }
  function closeSheet() {
    if (open) { open.classList.remove('open'); open.setAttribute('aria-hidden', 'true'); open = null; }
    if (!(A.state.panel && !wide())) $('#sheetShade').classList.remove('on');
  }
  $('#sheetShade').onclick = () => { if (open) closeSheet(); else if (A.state.panel) A.closePanel(); };
  $$('.sheet [data-close]').forEach(b => b.onclick = closeSheet);
  // pull a sheet (or the explanation sheet) down by its grabber to close it
  function dragToClose(sheet, grabber, close) {
    let y0 = null, dy = 0;
    grabber.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; y0 = e.clientY; dy = 0; sheet.classList.add('dragging'); grabber.setPointerCapture(e.pointerId); });
    grabber.addEventListener('pointermove', (e) => { if (y0 === null) return; dy = Math.max(0, e.clientY - y0); sheet.style.transform = `translateY(${dy}px)`; });
    const end = () => { if (y0 === null) return; y0 = null; sheet.classList.remove('dragging'); sheet.style.transform = ''; if (dy > 90) close(); };
    grabber.addEventListener('pointerup', end); grabber.addEventListener('pointercancel', end);
  }
  $$('.sheet').forEach(s => dragToClose(s, $('.sheet-grabber', s), closeSheet));
  dragToClose($('#panel'), $('#panelGrab'), () => A.closePanel());

  // ---------- "Aa": text and display ----------
  $('#aaBtn').onclick = () => openSheet($('#aaSheet'));
  // "I read" (the page moves by itself) is a switch here; the reader's own button stays for the logic
  $('#aaRead').onclick = () => { buzz(); $('#iReadBtn').click(); };
  new MutationObserver(() => $('#aaRead').setAttribute('aria-pressed', $('#iReadBtn').getAttribute('aria-pressed') || 'false')).observe($('#iReadBtn'), { attributes: true, attributeFilter: ['aria-pressed'] });
  $('#aaMore').onclick = () => { closeSheet(); P.show('settings', { sub: true }); };
  // ---------- day / night from the bar: the whole screen cross-fades; a choice made here is kept (not "automatic by time") ----------
  $('#themeBtn').onclick = () => {
    buzz();
    if (P.set && P.set.theme === 'auto') { P.set.theme = 'manual'; try { localStorage.setItem('agape-settings', JSON.stringify(P.set)); } catch {} }
    let done = false; const flip = () => { if (!done) { done = true; $('#nightBtn').click(); } };
    if (document.startViewTransition && !reduced()) { document.startViewTransition(flip); setTimeout(flip, 250); } else flip(); // switched even if the fade cannot run
  };

  // ---------- book and chapter sheet ----------
  let pickBook = null;
  function renderBooks() {
    pickBook = null;
    $('#bsTitle').textContent = A.t('books'); $('#bsBack').classList.add('hidden');
    const groups = [['OT', 'ot'], ['DC', 'dc'], ['NT', 'nt']];
    $('#bsBody').innerHTML = groups.map(([tst, k]) => {
      const list = state.books.filter(b => b.testament === tst); if (!list.length) return '';
      return `<div class="bs-test">${A.t(k)}</div><div class="ios-group bs-books">${list.map(b => `<button class="ios-row${b.id === state.book ? ' current' : ''}" data-b="${b.id}"><span>${A.esc(b[L()])}</span><small>${b.chapters}</small></button>`).join('')}</div>`;
    }).join('');
    $$('#bsBody .ios-row').forEach(r => r.onclick = () => renderChapters(r.dataset.b));
    const cur = $('#bsBody .ios-row.current'); if (cur) setTimeout(() => cur.scrollIntoView({ block: 'center' }), 50);
  }
  function renderChapters(id) {
    pickBook = id; const bk = A.bookOf(id);
    $('#bsTitle').textContent = bk[L()]; $('#bsBack').classList.remove('hidden');
    let html = '<div class="ch-grid">';
    for (let c = 1; c <= bk.chapters; c++) html += `<button data-c="${c}" class="${id === state.book && c === state.chapter ? 'current' : ''}">${c}</button>`;
    $('#bsBody').innerHTML = html + '</div>'; $('#bsBody').scrollTop = 0;
    $$('#bsBody .ch-grid button').forEach(b => b.onclick = () => { closeSheet(); P.show('bible'); A.loadChapter(id, Number(b.dataset.c)); });
  }
  $('#bsBack').onclick = renderBooks;
  $('#titleBtn').onclick = () => { renderBooks(); openSheet($('#bookSheet')); };

  // ---------- tab bar ----------
  let tab = 'bible';
  function setTab(t) { tab = t; $$('#tabBar button').forEach(b => b.classList.toggle('active', b.dataset.tab === t)); }
  // one capsule that slides to the chosen tab
  const tabInd = document.createElement('span'); tabInd.className = 'tab-ind'; tabInd.setAttribute('aria-hidden', 'true'); $('#tabBar').prepend(tabInd);
  let indAt = null;
  function placeInd() {
    const b = $('#tabBar button.active'); if (!b || !b.offsetWidth) return;
    const x = b.offsetLeft + 3, w = b.offsetWidth - 6;
    if (indAt === null) tabInd.classList.add('still');
    tabInd.style.width = w + 'px'; tabInd.style.transform = `translateX(${x}px)`;
    if (indAt !== null && indAt !== x) anim(tabInd, [{ scale: '1 1' }, { scale: '1.12 .92' }, { scale: '1 1' }], 420, { easing: 'ease-out' });
    if (indAt === null) { void tabInd.offsetWidth; tabInd.classList.remove('still'); }
    indAt = x;
  }
  new MutationObserver(placeInd).observe($('#tabBar'), { subtree: true, attributes: true, attributeFilter: ['class'] });
  window.addEventListener('resize', () => { indAt = null; placeInd(); });
  new MutationObserver(() => { indAt = null; placeInd(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['dir'] }); // Arabic lays the tabs out the other way
  A.hooks.ready.push(() => { indAt = null; placeInd(); });
  $('#tabBar').addEventListener('click', (e) => { if (e.target.closest('button')) buzz(); });
  const TABS = ['home', 'bible', 'agpeya', 'pastors'];
  // search opens from the Bible's bar and keeps the tab it came from
  P.onshow = (page) => { if (page !== 'search') setTab(TABS.includes(page) ? page : 'more'); };
  $$('#tabBar button').forEach(b => b.onclick = () => {
    const t = b.dataset.tab;
    closeSheet(); A.hidePop(); searchFromBar = false;
    if (A.state.panel && !wide()) A.closePanel();
    if (t === 'bible') { P.show('bible'); setTab('bible'); return; }
    if (t === tab && t !== 'more' && document.body.dataset.page === t) { $('#pvBody').scrollTo({ top: 0, behavior: 'smooth' }); return; }
    P.show(t); setTab(t);
  });
  // ---------- search, from the Bible's bar: its back button returns to the chapter ----------
  let searchFromBar = false;
  $('#searchBtn').onclick = () => { closeSheet(); A.hidePop(); if (A.state.panel && !wide()) A.closePanel(); searchFromBar = true; P.show('search', { sub: true }); };
  $('#pvBack').addEventListener('click', (e) => {
    if (!(searchFromBar && document.body.dataset.page === 'search')) return;
    e.stopImmediatePropagation(); searchFromBar = false; P.show('bible');
  }, true);
  reader.addEventListener('click', (e) => { if (e.target === reader && $('#layout').classList.contains('panel-open') && !wide()) A.closePanel(); });
  // the explanation / helper sheet: dim behind it on the phone
  new MutationObserver(() => {
    const isOpen = $('#layout').classList.contains('panel-open');
    if (!open) $('#sheetShade').classList.toggle('on', isOpen && !wide());
  }).observe($('#layout'), { attributes: true, attributeFilter: ['class'] });

  // ---------- swipe between chapters (right-to-left books turn the other way) ----------
  let sx = 0, sy = 0, st = 0;
  reader.addEventListener('touchstart', (e) => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; st = Date.now(); }, { passive: true });
  reader.addEventListener('touchend', (e) => {
    const t = e.changedTouches[0]; const dx = t.clientX - sx, dy = t.clientY - sy;
    if (Date.now() - st > 600 || Math.abs(dx) < 70 || Math.abs(dy) > 45) return;
    const next = (L() === 'ar') ? dx > 0 : dx < 0;
    (next ? $('#nextBtn') : $('#prevBtn')).click();
  }, { passive: true });

  // ---------- verse action sheet: the verse it is about; a tap elsewhere closes it ----------
  new MutationObserver(() => {
    if ($('#versePop').classList.contains('hidden') || !state.verse) return;
    const bk = A.bookOf(state.book); $('#vpRef').textContent = `${bk ? bk[L()] : ''} ${state.chapter}:${state.verse}`;
  }).observe($('#versePop'), { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('pointerdown', (e) => {
    if ($('#versePop').classList.contains('hidden')) return;
    if (e.target.closest('#versePop, .verse, #dialog')) return;
    A.hidePop(); $$('.verse.active').forEach(v => v.classList.remove('active')); state.verse = null;
  }, true);

  // ---------- bars: a hairline appears once the text slides under them ----------
  const edge = (scroller, bar) => scroller.addEventListener('scroll', () => bar.classList.toggle('scrolled', scroller.scrollTop > 4), { passive: true });
  edge(reader, $('#topbar')); edge($('#pvBody'), $('.pv-head'));
  new MutationObserver(() => $('.pv-head').classList.toggle('scrolled', $('#pvBody').scrollTop > 4)).observe($('#pvBody'), { childList: true });

  // ---------- the phone's own status bar and toolbar take the colour of the bars ----------
  const paintChrome = () => { const c = document.body.classList; $('#themeColor').setAttribute('content', c.contains('night') ? '#18130e' : c.contains('light') ? '#ffffff' : '#f4ecdc'); };
  new MutationObserver(paintChrome).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  paintChrome();
  // a home-screen app on the iPhone keeps white status-bar text (black-translucent): #statusBand darkens what lies under it in day mode
  if (navigator.standalone || window.matchMedia('(display-mode: standalone)').matches) document.body.classList.add('standalone');

  // ---------- after the keyboard closes, iOS can leave the whole app pushed up with an empty band below: put it back ----------
  const unshift = () => { if (window.scrollY || document.documentElement.scrollTop || document.body.scrollTop) { window.scrollTo(0, 0); document.documentElement.scrollTop = 0; document.body.scrollTop = 0; } };
  const typing = () => { const a = document.activeElement; return !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName); };
  document.addEventListener('focusout', () => setTimeout(() => { if (!typing()) unshift(); }, 80));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', () => { if (!typing()) unshift(); });
  window.addEventListener('orientationchange', () => setTimeout(unshift, 300));

  // ---------- pages: a large title that scrolls with the page and folds into the bar ----------
  const pv = $('#pageView'), pvBody = $('#pvBody'), pvTitle = $('#pvTitle');
  const ltOf = () => { const f = pvBody.firstElementChild; return f && f.classList.contains('lt') ? f : null; };
  function largeTitle() {
    let lt = ltOf();
    if ($('.pst-page', pvBody)) { if (lt) lt.remove(); pv.classList.add('no-lt'); fold(); return; } // the pastors' chat keeps the small title
    pv.classList.remove('no-lt');
    if (!lt) { lt = document.createElement('h1'); lt.className = 'lt'; lt.setAttribute('aria-hidden', 'true'); pvBody.prepend(lt); }
    if (lt.textContent !== pvTitle.textContent) lt.textContent = pvTitle.textContent;
    fold();
  }
  let pvScroll = 0;
  function fold() {
    const lt = ltOf(); const y = pvBody.scrollTop;
    pv.classList.toggle('collapsed', !lt || y > lt.offsetTop + lt.offsetHeight - 12 - pvBody.offsetTop);
    if (lt) lt.style.transform = y < 0 ? `scale(${(1 + Math.min(0.1, -y / 900)).toFixed(4)})` : '';
  }
  pvBody.addEventListener('scroll', () => { pvScroll = pvBody.scrollTop; fold(); }, { passive: true });
  new MutationObserver(() => { const lt = ltOf(); if (lt && lt.textContent !== pvTitle.textContent) lt.textContent = pvTitle.textContent; })
    .observe(pvTitle, { childList: true, characterData: true, subtree: true });

  // ---------- moving between pages: pushed in and popped out sideways (mirrored for Arabic), tabs cross-fade ----------
  let intent = null, intentAt = 0, lastKey = null, appeared = false, moving = [];
  const setIntent = (k) => { intent = k; intentAt = Date.now(); };
  $('#pvBack').addEventListener('click', () => setIntent('pop'), true);
  $('#tabBar').addEventListener('click', () => setIntent('tab'), true);
  const pageKey = () => `${document.body.dataset.page}|${(document.body.classList.contains('sub-page') ? 1 : 0) + ($('.pst-hist, .dict-entry', pvBody) ? 1 : 0) + Number(($('[data-depth]', pvBody) || { dataset: {} }).dataset.depth || 0)}`; // [data-depth]: how deep a page with its own levels is (the library)
  const own = (n) => n.nodeType !== 1 || n.classList.contains('lt');
  // what was on screen a moment ago, as a still picture laid over the page while the new one comes in
  function snapshot(nodes, host, top, scroll, cls) {
    nodes = nodes.filter(n => n.nodeType === 1); if (!nodes.length) return null;
    const g = document.createElement('div'); g.className = 'fx-ghost'; g.setAttribute('aria-hidden', 'true'); g.style.top = top + 'px';
    const w = document.createElement('div'); w.className = cls; w.style.transform = `translateY(${-scroll}px)`;
    nodes.forEach(n => w.appendChild(n)); $$('[id]', w).forEach(e => e.removeAttribute('id'));
    g.appendChild(w); host.appendChild(g); return g;
  }
  function settle() { moving.forEach(a => a && a.finish()); moving = []; $$('.fx-ghost', pv).forEach(g => g.remove()); pv.classList.remove('pv-moving'); }
  function slide(kind, old) {
    settle(); if (reduced()) return;
    const g = snapshot(old, pv, pvBody.offsetTop, pvScroll, 'pv-body fx-in');
    const d = L() === 'ar' ? -1 : 1;
    pv.classList.add('pv-moving');
    if (kind === 'fade' || !g) {
      moving = [anim(pvBody, [{ opacity: 0 }, { opacity: 1 }], 240, { easing: 'ease-out' }), g && anim(g, [{ opacity: 1 }, { opacity: 0 }], 180, { easing: 'ease-in', fill: 'forwards' })];
    } else if (kind === 'push') {
      g.classList.add('under');
      moving = [anim(pvBody, [{ transform: `translateX(${d * 100}%)` }, { transform: 'none' }], 460),
        anim(g, [{ transform: 'none', opacity: 1 }, { transform: `translateX(${-d * 30}%)`, opacity: 0.55 }], 460, { fill: 'forwards' })];
    } else {
      moving = [anim(pvBody, [{ transform: `translateX(${-d * 30}%)`, opacity: 0.55 }, { transform: 'none', opacity: 1 }], 420),
        anim(g, [{ transform: 'none' }, { transform: `translateX(${d * 100}%)` }], 420, { fill: 'forwards' })];
    }
    const mine = moving;
    after(mine[0], () => { if (moving === mine) settle(); });
  }
  new MutationObserver((recs) => {
    const added = [], removed = [];
    for (const r of recs) { r.addedNodes.forEach(n => { if (!own(n)) added.push(n); }); r.removedNodes.forEach(n => removed.push(n)); }
    if (!added.length) return;
    largeTitle();
    if (document.body.dataset.page === 'more' || document.body.dataset.page === 'home') todayCard();
    const key = pageKey(), was = lastKey; lastKey = key;
    const why = Date.now() - intentAt < 2000 ? intent : null; intent = null;
    if (removed.some(n => n.nodeType === 1 && n.classList.contains('skel-page'))) { settle(); anim(pvBody, [{ opacity: 0 }, { opacity: 1 }], 220, { easing: 'ease-out' }); return; } // the real page replaces its outline
    const fresh = appeared; appeared = false;
    if (pv.classList.contains('hidden') || was === key) return;
    const [, wd] = (was || '|0').split('|'), [, nd] = key.split('|');
    slide(fresh || why === 'tab' || was === null ? 'fade' : why === 'pop' || Number(nd) < Number(wd) ? 'pop' : 'push', removed);
  }).observe(pvBody, { childList: true });
  // switching between the Bible and the other tabs: a quick cross-fade
  let pvHidden = pv.classList.contains('hidden');
  new MutationObserver(() => {
    const h = pv.classList.contains('hidden'); if (h === pvHidden) return; pvHidden = h;
    if (h) { settle(); anim($('#layout'), [{ opacity: 0 }, { opacity: 1 }], 220, { easing: 'ease-out' }); compact = null; title(); }
    else { appeared = true; anim(pv, [{ opacity: 0 }, { opacity: 1 }], 200, { easing: 'ease-out' }); }
  }).observe(pv, { attributes: true, attributeFilter: ['class'] });

  // ---------- a new chapter cross-fades in from the side it comes from ----------
  let rScroll = 0, place = null;
  reader.addEventListener('scroll', () => { rScroll = reader.scrollTop; }, { passive: true });
  const posOf = () => { const i = state.books.findIndex(b => b.id === state.book); return i * 1000 + state.chapter; };
  const chObs = new MutationObserver((recs) => {
    const head = [], verses = [];
    for (const r of recs) r.removedNodes.forEach(n => { if (n.nodeType === 1) (r.target.id === 'verses' ? verses : head).push(n); });
    const now = posOf(), was = place; place = now;
    if (!verses.length) return;
    // the new chapter starts at its top at once, not with a slow scroll over it
    reader.style.scrollBehavior = 'auto'; reader.scrollTop = 0; requestAnimationFrame(() => { reader.style.scrollBehavior = ''; });
    $$('.fx-chapter').forEach(g => g.remove());
    if (reduced() || was === now) return;
    const r = reader.getBoundingClientRect();
    const g = document.createElement('div'); g.className = 'fx-ghost fx-chapter'; g.setAttribute('aria-hidden', 'true');
    Object.assign(g.style, { top: r.top + 'px', left: r.left + 'px', width: r.width + 'px', height: r.height + 'px' });
    g.innerHTML = '<div class="page"><div class="chapter-head"></div><div class="verses"></div></div>';
    g.firstChild.style.transform = `translateY(${-rScroll}px)`;
    head.forEach(n => g.querySelector('.chapter-head').appendChild(n)); verses.forEach(n => g.querySelector('.verses').appendChild(n));
    $$('[id]', g).forEach(e => e.removeAttribute('id')); $$('.speaking, .active', g).forEach(e => e.classList.remove('speaking', 'active'));
    document.body.appendChild(g);
    const d = (now > was ? 1 : -1) * (L() === 'ar' ? -1 : 1);
    anim($('#page'), [{ opacity: 0, transform: `translateX(${d * 36}px)` }, { opacity: 1, transform: 'none' }], 420);
    after(anim(g, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${-d * 36}px)` }], 300, { fill: 'forwards' }), () => g.remove());
  });
  chObs.observe($('#verses'), { childList: true }); chObs.observe($('#chapterHead'), { childList: true });
  A.hooks.ready.push(() => { place = posOf(); });

  // ---------- while a page or an explanation loads: its outline, shimmering ----------
  const bars = (ws) => ws.map(w => `<i class="skel" style="width:${w}%"></i>`).join('');
  const SKEL = {
    explain: () => `<div class="skel-wrap" aria-hidden="true"><i class="skel skel-h"></i>${bars([96, 100, 92, 98, 64])}<br>${bars([100, 94, 99, 88, 97, 52])}<br>${bars([95, 100, 90, 70])}</div>`,
    hours: () => `<div class="pv-inner skel-page" aria-hidden="true"><i class="skel skel-sub"></i><div class="hour-grid">${'<div class="skel skel-card"></div>'.repeat(8)}</div></div>`,
    hour: () => `<div class="pv-inner skel-page" aria-hidden="true"><i class="skel skel-pick"></i><div class="skel-wrap">${bars([40])}<br>${bars([100, 96, 99, 90, 60])}<br>${bars([98, 100, 93, 97, 76])}<br>${bars([100, 92, 58])}</div></div>`,
  };
  // the outline shows if, a moment after the request, the place it is for still shows the old content (a slow answer or a slow download)
  const drawn = { explain: 0, page: 0 };
  new MutationObserver(() => { drawn.explain++; }).observe($('#explainContent'), { childList: true });
  new MutationObserver(() => { drawn.page++; }).observe(pvBody, { childList: true });
  const realFetch = window.fetch;
  window.fetch = function (input) {
    const p = realFetch.apply(this, arguments);
    try {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      let put = null, where = null;
      if (/\/api\/(commentary|verse)\//.test(url)) { where = 'explain'; put = () => { if (A.state.panel === 'explain') $('#explainContent').innerHTML = SKEL.explain(); }; }
      const ag = url.match(/\/api\/agpeya\/(ar|en)(\/[\w-]+)?(\?|$)/);
      if (ag) { where = 'page'; put = () => { if (document.body.dataset.page === 'agpeya') pvBody.innerHTML = ag[2] ? SKEL.hour() : SKEL.hours(); }; }
      if (put) { const at = drawn[where]; let failed = false; p.catch(() => { failed = true; }); setTimeout(() => { if (!failed && drawn[where] === at) put(); }, 120); }
    } catch {}
    return p;
  };

  // ---------- "More": today, from what the app already has - the hour's prayer, the day's readings, its saints ----------
  const HOUR_TIME = { prime: [6, 9], terce: [9, 12], sext: [12, 15], none: [15, 17], vespers: [17, 18], compline: [18, 21], veil: [21, 24], midnight: [0, 6] };
  const nowHour = () => { const h = new Date().getHours(); return Object.keys(HOUR_TIME).find(k => h >= HOUR_TIME[k][0] && h < HOUR_TIME[k][1]) || 'prime'; };
  const isoToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const ERA = { ar: 'ش', en: 'A.M.' };
  const getJson = (u) => realFetch(u).then(r => (r.ok ? r.json() : null)).catch(() => null);
  const todayCache = {};
  function todayData(lang) {
    const iso = isoToday(), k = lang + iso;
    return todayCache[k] || (todayCache[k] = Promise.all([getJson(`/api/agpeya/${lang}`), getJson(`/api/katameros/${lang}?date=${iso}`), getJson(`/api/synaxarium/${lang}?date=${iso}`)])
      .then(([hours, kat, syn]) => {
        const id = nowHour(); const hour = (hours || []).find(h => h.id === id);
        // the day's Gospel: the last reading, under the heading just before it
        let read = null, label = '';
        for (const x of (kat && kat.items) || []) { if (x.k === 'h' && x.l !== 1) label = x.t; if (x.ref) read = { ref: x.ref, label }; }
        const c = (kat && kat.coptic) || (syn && syn.coptic);
        return { iso, id, hour: hour && hour.title, read, saints: ((syn && syn.saints) || []).map(s => s.title), coptic: c ? `${c.d} ${c.month}${c.y ? ` ${c.y} ${ERA[lang]}` : ''}` : '' };
      }));
  }
  const ICO_T = {
    hour: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
    read: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5.5C5.5 4 8.5 4 12 6c3.5-2 6.5-2 9-.5V19c-2.5-1.5-5.5-1.5-9 .5-3.5-2-6.5-2-9-.5z"/><path d="M12 6v13.5"/></svg>',
    syn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5c1.7 1.9 2.4 3.2 2.4 4.4a2.4 2.4 0 0 1-4.8 0c0-1.2.7-2.5 2.4-4.4z"/><rect x="8.5" y="11" width="7" height="10.5" rx="1.5"/></svg>',
  };
  function todayCard() {
    const inner = $('.pv-inner', pvBody); if (!inner || $('.today', inner)) return;
    const lang = L();
    const card = document.createElement('section'); card.className = 'today'; card.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
    const date = new Date().toLocaleDateString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
    const row = (k, main, sub, extra = '') => `<button class="td-row" data-go="${k}"><span class="td-ico">${ICO_T[k]}</span><span class="td-txt">${sub ? `<small>${A.esc(sub)}</small>` : ''}<b>${A.esc(main)}</b></span>${extra}<span class="chev">›</span></button>`;
    card.innerHTML = `<header class="td-head"><b>${A.esc(date)}</b><span class="td-coptic"><i class="skel"></i></span></header><div class="td-rows">${['hour', 'read', 'syn'].map(k => `<div class="td-row td-wait"><span class="td-ico">${ICO_T[k]}</span><i class="skel"></i></div>`).join('')}</div>`;
    const slot = $('.today-slot', inner); if (slot) slot.replaceWith(card); else inner.prepend(card); // Home keeps a place for it
    todayData(lang).then((t) => {
      if (!card.isConnected || L() !== lang) return;
      $('.td-coptic', card).textContent = t.coptic;
      const more = t.saints.length > 1 ? `<span class="td-count">+${t.saints.length - 1}</span>` : '';
      $('.td-rows', card).innerHTML = (t.hour ? row('hour', t.hour) : '') + (t.read ? row('read', t.read.ref, t.read.label) : '') + (t.saints.length ? row('syn', t.saints[0], '', more) : '');
      anim($('.td-rows', card), [{ opacity: 0 }, { opacity: 1 }], 260, { easing: 'ease-out' });
      $$('.td-row', card).forEach(b => b.onclick = () => go(b.dataset.go, t));
    });
  }
  // wait for something on the page that is being drawn, then act on it
  function when(test, fn, ms = 4000) {
    const t0 = Date.now();
    (function look() { const el = test(); if (el) fn(el); else if (Date.now() - t0 < ms) setTimeout(look, 60); })();
  }
  function go(k, t) {
    if (k === 'hour') {
      P.show('agpeya');
      when(() => $(`#pvBody .hour-card[data-id="${t.id}"]`) || ($('#pvBody .agpeya-text') && pvTitle.textContent !== t.hour && $('#pvBack')), (el) => {
        if (el.id === 'pvBack') { el.click(); when(() => $(`#pvBody .hour-card[data-id="${t.id}"]`), (c) => c.click()); } else el.click();
      });
      return;
    }
    const page = k === 'read' ? 'readings' : 'synax';
    P.show(page, { sub: true, from: document.body.dataset.page === 'home' ? 'home' : 'more' });
    when(() => $('#pvBody .kt-page'), () => { const b = $(k === 'read' ? '#ktToday' : '#synToday'); if (b) b.click(); });
  }

  // ---------- the player: a line for the place in the chapter; tapped, it opens to the full screen ----------
  const bar = $('#playBar'), np = $('#npSheet'), S = A.S;
  const ICON_PLAY = '<svg viewBox="0 0 24 24" width="38" height="38"><path d="M7 4.5v15l13-7.5z" fill="currentColor"/></svg>';
  const ICON_PAUSE = '<svg viewBox="0 0 24 24" width="38" height="38"><path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z" fill="currentColor"/></svg>';
  const onBible = () => A.views.current === 'bible';
  const scroller = () => (onBible() ? reader : pvBody);
  const pageApi = () => A.viewApi() || {}; // the page playing (A.play.owner), or the page shown
  // a Bible chapter may go on playing while another page is shown (A.play.owner === 'bible')
  const fromPage = () => (A.play.owner ? A.play.owner !== 'bible' : !onBible());
  function nowTitle() {
    if (fromPage()) return (pageApi().title && pageApi().title()) || (A.play.owner && A.play.ownerTitle) || pvTitle.textContent;
    const bk = A.bookOf(state.book); return bk ? `${bk[L()]} ${state.chapter}` : '';
  }
  function nowText() {
    // the Bible only: elsewhere the part being read is an estimate
    const el = !fromPage() ? $(`.verse.speaking .${L()}`) : null;
    if (!el) return '';
    return [...el.childNodes].filter(n => !(n.classList && n.classList.contains('n'))).map(n => n.textContent).join('').trim();
  }
  function frac() {
    const p = A.play;
    if (p.mode === 'listen') return S.Player.active ? S.Player.frac() : 0;
    if (p.mode === 'read') { const s = scroller(); const max = s.scrollHeight - s.clientHeight; return max > 0 ? s.scrollTop / max : 0; }
    return 0;
  }
  function times() {
    const Pl = S.Player, el = Pl.el, s = Pl.seg;
    if (A.play.mode !== 'listen' || !s || !el) return null;
    const len = (s.end || el.duration) - (s.start || 0);
    if (!isFinite(len) || len <= 0) return null;
    const cur = Pl.frac() * len; return [cur, len - cur];
  }
  const mmss = (s) => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  let npOpen = false, seeking = false, loop = 0;
  function paint() {
    const p = A.play, on = !!p.mode;
    const dir = L() === 'ar' ? 'rtl' : 'ltr';
    bar.setAttribute('dir', dir); np.setAttribute('dir', dir);
    const t = nowTitle();
    if ($('#pbTitle').textContent !== t) $('#pbTitle').textContent = t;
    $('#npTitle').textContent = t; $('#npArtText').textContent = t;
    $('#npSub').textContent = $('#pbMode').textContent;
    $('#npPlay').innerHTML = p.playing ? ICON_PAUSE : ICON_PLAY;
    $('#npSpeed').textContent = $('#pbSpeed').textContent;
    $('#npMic').classList.toggle('on', $('#pbMic').classList.contains('on'));
    np.classList.toggle('mode-listen', p.mode === 'listen'); np.classList.toggle('mode-read', p.mode === 'read');
    np.classList.toggle('paused', !p.playing); np.classList.toggle('waiting', bar.classList.contains('waiting'));
    if (!on && npOpen) closeNp();
    if (on && !loop) loop = requestAnimationFrame(tick);
    media();
  }
  function tick() {
    loop = 0; if (!A.play.mode) return;
    const f = frac();
    $('#pbLine').style.transform = `scaleX(${f.toFixed(4)})`;
    if (npOpen) {
      if (!seeking) { $('#npRange').value = Math.round(f * 1000); $('#npRange').style.setProperty('--p', f); }
      const tm = times();
      $('#npCur').textContent = tm ? mmss(tm[0]) : ''; $('#npLeft').textContent = tm ? '-' + mmss(tm[1]) : '';
      const tx = A.play.mode === 'listen' ? nowText() : '';
      if ($('#npText').textContent !== tx) { $('#npText').textContent = tx; $('#npText').setAttribute('dir', L() === 'ar' ? 'rtl' : 'ltr'); anim($('#npText'), [{ opacity: 0 }, { opacity: 1 }], 300, { easing: 'ease-out' }); }
    }
    loop = requestAnimationFrame(tick);
  }
  new MutationObserver(paint).observe(bar, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(paint).observe($('#pbPlay'), { childList: true });
  new MutationObserver(paint).observe($('#pbMode'), { childList: true, characterData: true, subtree: true });
  new MutationObserver(paint).observe($('#pbSpeed'), { childList: true, characterData: true, subtree: true });
  A.hooks.chapter.push(() => { if (A.play.mode) paint(); });
  function openNp() {
    if (!A.play.mode) return;
    npOpen = true; np.classList.add('open'); np.setAttribute('aria-hidden', 'false'); document.body.classList.add('np-open'); buzz(); paint();
  }
  function closeNp() { npOpen = false; np.classList.remove('open'); np.setAttribute('aria-hidden', 'true'); document.body.classList.remove('np-open'); }
  $('#pbOpen').onclick = openNp;
  $('#npClose').onclick = closeNp;
  dragToClose(np, $('.np-top', np), closeNp);
  const press = (id, target) => { $(id).onclick = () => { buzz(); $(target).click(); }; };
  press('#npPlay', '#pbPlay'); press('#npPrev', '#pbPrev'); press('#npNext', '#pbNext');
  press('#npSlower', '#pbSlower'); press('#npFaster', '#pbFaster'); press('#npMic', '#pbMic');
  $('#npStop').onclick = () => { closeNp(); $('#pbClose').click(); };
  const range = $('#npRange');
  range.addEventListener('input', () => {
    seeking = true; const f = range.value / 1000; range.style.setProperty('--p', f);
    if (A.play.mode === 'read') { const s = scroller(); s.scrollTop = f * (s.scrollHeight - s.clientHeight); }
  });
  range.addEventListener('change', () => {
    const f = range.value / 1000;
    if (A.play.mode === 'listen' && S.Player.active) S.Player.seekFrac(f);
    seeking = false;
  });
  // the phone's lock screen and headphones: title and buttons
  function media() {
    const ms = navigator.mediaSession; if (!ms || typeof window.MediaMetadata !== 'function') return;
    if (A.play.mode !== 'listen') { ms.metadata = null; return; }
    const t = nowTitle();
    const by = (fromPage() && pageApi().sub && pageApi().sub()) || 'Ask Holy Bible';
    if (!ms.metadata || ms.metadata.title !== t || ms.metadata.artist !== by) ms.metadata = new MediaMetadata({ title: t, artist: by, album: (fromPage() && pageApi().album && pageApi().album()) || '', artwork: [{ src: 'icons/holy-bible-512.png', sizes: '512x512', type: 'image/png' }, { src: 'icons/holy-bible-192.png', sizes: '192x192', type: 'image/png' }] });
  }
  if (navigator.mediaSession) {
    const h = (a, id) => { try { navigator.mediaSession.setActionHandler(a, () => $(id).click()); } catch {} };
    h('play', '#pbPlay'); h('pause', '#pbPlay'); h('previoustrack', '#pbPrev'); h('nexttrack', '#pbNext');
  }

  // ---------- installable, works offline ----------
  // relative to the page: the site may live in a folder (e.g. /bible/ on GitHub Pages), where /sw.js does not exist
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    const reg = () => navigator.serviceWorker.register('sw.js', { scope: './', updateViaCache: 'none' }).catch(() => {});
    if (document.readyState === 'complete') reg(); else window.addEventListener('load', reg);
  }
})();
