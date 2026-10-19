/* Agape Bible - iOS-style shell: navigation title, book & chapter sheet, text sheet, tab bar,
   explanation sheet, swipe between chapters, verse action sheet, offline app (service worker). */
(() => {
  const A = window.App, P = window.Pages; if (!A || !P) return;
  const { $, $$, state } = A;
  const L = () => A.uiLang();
  const wide = () => window.matchMedia('(min-width: 1024px)').matches;

  // ---------- navigation title ----------
  function title() {
    const bk = A.bookOf(state.book); if (!bk) return;
    $('#navTitle').textContent = `${bk[L()]} ${state.chapter}`;
  }
  A.hooks.chapter.push(title);
  A.hooks.ready.push(title);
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
    grabber.addEventListener('pointerdown', (e) => { y0 = e.clientY; dy = 0; sheet.classList.add('dragging'); grabber.setPointerCapture(e.pointerId); });
    grabber.addEventListener('pointermove', (e) => { if (y0 === null) return; dy = Math.max(0, e.clientY - y0); sheet.style.transform = `translateY(${dy}px)`; });
    const end = () => { if (y0 === null) return; y0 = null; sheet.classList.remove('dragging'); sheet.style.transform = ''; if (dy > 90) close(); };
    grabber.addEventListener('pointerup', end); grabber.addEventListener('pointercancel', end);
  }
  $$('.sheet').forEach(s => dragToClose(s, $('.sheet-grabber', s), closeSheet));
  dragToClose($('#panel'), $('#panelGrab'), () => A.closePanel());

  // ---------- "Aa": text and display ----------
  $('#aaBtn').onclick = () => openSheet($('#aaSheet'));
  $('#aaMore').onclick = () => { closeSheet(); P.show('settings', { sub: true }); };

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
  P.onshow = (page) => { if (page === 'bible') { if (tab !== 'helper') setTab('bible'); } else setTab(['agpeya', 'search'].includes(page) ? page : 'more'); };
  $$('#tabBar button').forEach(b => b.onclick = () => {
    const t = b.dataset.tab;
    closeSheet(); A.hidePop();
    if (t === 'helper') { P.show('bible'); setTab('helper'); A.openPanel('ask'); return; }
    if (A.state.panel && !wide()) A.closePanel();
    if (t === 'bible') { P.show('bible'); setTab('bible'); return; }
    if (t === tab && t !== 'more') { $('#pvBody').scrollTo({ top: 0, behavior: 'smooth' }); return; }
    P.show(t === 'more' ? 'more' : t); setTab(t);
  });
  // the explanation / helper sheet: dim behind it on the phone; closing the helper returns to the Bible tab
  new MutationObserver(() => {
    const isOpen = $('#layout').classList.contains('panel-open');
    if (!open) $('#sheetShade').classList.toggle('on', isOpen && !wide());
    if (!isOpen && tab === 'helper') setTab('bible');
    if (isOpen && A.state.panel === 'ask' && !wide()) setTab('helper');
  }).observe($('#layout'), { attributes: true, attributeFilter: ['class'] });

  // ---------- swipe between chapters (right-to-left books turn the other way) ----------
  let sx = 0, sy = 0, st = 0;
  const reader = $('#reader');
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
  const paintChrome = () => { $('#themeColor').setAttribute('content', document.body.classList.contains('night') ? '#18130e' : '#f4ecdc'); };
  new MutationObserver(paintChrome).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  paintChrome();

  // ---------- after the keyboard closes, iOS can leave the whole app pushed up with an empty band below: put it back ----------
  const unshift = () => { if (window.scrollY || document.documentElement.scrollTop || document.body.scrollTop) { window.scrollTo(0, 0); document.documentElement.scrollTop = 0; document.body.scrollTop = 0; } };
  const typing = () => { const a = document.activeElement; return !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName); };
  document.addEventListener('focusout', () => setTimeout(() => { if (!typing()) unshift(); }, 80));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', () => { if (!typing()) unshift(); });
  window.addEventListener('orientationchange', () => setTimeout(unshift, 300));

  // ---------- installable, works offline ----------
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
  }
})();
