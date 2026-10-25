/* Agape Bible - the Bible in other languages: the language list in "Aa" (each language by its own name), and the
   first-launch welcome that asks once for the app's language (Arabic or English) and the Bible's reading language.
   The choices are kept in localStorage (agape-bible: lang, text) and can be changed in "Aa" and Settings. */
(() => {
  const A = window.App; if (!A) return;
  const { $, $$, esc, state } = A;
  const L = () => A.uiLang();
  const START = { ar: 'ابدأ', en: 'Start' };
  const ready = new Promise(r => A.hooks.ready.push(r)); // the app has started (the list of languages has come)

  // ---------- "Aa": a row with the Bible's language, which opens the list of languages in the same sheet ----------
  const sheet = $('#aaSheet'); if (!sheet) return;
  const head = $('.sheet-head', sheet), h3 = $('h3', head), main = $('.sheet-body', sheet);
  main.classList.add('aa-main');
  const back = document.createElement('button');
  back.className = 'sheet-back hidden'; back.id = 'aaBack'; back.setAttribute('aria-label', 'Back'); back.textContent = '‹';
  head.firstElementChild.appendChild(back); // in the heading's first column (kept, so the title stays centred)
  const list = document.createElement('div'); list.className = 'sheet-body aa-langs hidden'; list.id = 'aaLangs';
  sheet.appendChild(list);
  const row = document.createElement('button');
  row.className = 'ios-row'; row.id = 'bibleLangBtn';
  row.innerHTML = '<span data-i18n="bibleLang"></span><span class="aa-val"><b id="bibleLangName"></b><span class="chev">›</span></span>';
  const langRow = $('#langSeg').closest('.ios-row'); langRow.after(row);
  $('[data-i18n="bibleLang"]', row).textContent = A.t('bibleLang');

  const BASE = [{ code: 'ar', name: 'العربية', ar: 'العربية', en: 'Arabic', dir: 'rtl' }, { code: 'en', name: 'English', ar: 'الإنجليزية', en: 'English', dir: 'ltr' }];
  const current = () => A.langInfo(A.readLang()) || BASE.find(l => l.code === A.readLang()) || BASE[0];
  function showName() {
    const l = current(), el = $('#bibleLangName');
    el.textContent = A.langName(l);
  }
  // the languages in order: the app's own first, then the other of Arabic / English, then the rest
  const ordered = () => { const ui = L(); return [...state.langs].sort((a, b) => (b.code === ui) - (a.code === ui) || ((b.code === 'ar' || b.code === 'en') - (a.code === 'ar' || a.code === 'en'))); };
  function renderList() {
    const cur = A.readLang();
    list.innerHTML = `<div class="ios-group">${ordered().map(l => `<button class="ios-row lang-row${l.code === cur ? ' on' : ''}" data-code="${esc(l.code)}"><b>${esc(A.langName(l))}</b><span class="check">✓</span></button>`).join('')}</div>`;
    $$('.lang-row', list).forEach(b => b.onclick = () => {
      $$('.lang-row', list).forEach(x => x.classList.toggle('on', x === b));
      A.setText(b.dataset.code); showName();
      setTimeout(showMain, 180);
    });
  }
  function showList() {
    renderList();
    main.classList.add('hidden'); list.classList.remove('hidden'); back.classList.remove('hidden');
    h3.dataset.i18n = 'bibleLang'; h3.textContent = A.t('bibleLang');
    const on = $('.lang-row.on', list); if (on) on.scrollIntoView({ block: 'center' });
  }
  function showMain() {
    list.classList.add('hidden'); main.classList.remove('hidden'); back.classList.add('hidden');
    h3.dataset.i18n = 'display'; h3.textContent = A.t('display');
  }
  row.onclick = showList;
  back.onclick = showMain;
  // the sheet opens on its first page again
  new MutationObserver(() => { if (!sheet.classList.contains('open')) showMain(); }).observe(sheet, { attributes: true, attributeFilter: ['class'] });
  A.hooks.ready.push(showName);
  A.hooks.text.push(showName);
  $$('#langSeg button').forEach(b => b.addEventListener('click', () => setTimeout(showName, 0)));

  // ---------- first launch: the app's language, then the Bible's ----------
  let welcomed = false; try { welcomed = localStorage.getItem('agape-welcome') === '1'; } catch { welcomed = true; }
  if (welcomed) return;
  const w = document.createElement('div');
  w.className = 'welcome'; w.id = 'welcome'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true');
  w.innerHTML = `<section class="wl-step wl-one">
      <img class="wl-mark" src="icons/holy-bible-192.png" alt="">
      <h1 class="wl-name">Ask Holy Bible</h1>
      <div class="ios-group"><button class="ios-row" data-ui="ar" lang="ar" dir="rtl">العربية</button><button class="ios-row" data-ui="en" lang="en" dir="ltr">English</button></div>
    </section>
    <section class="wl-step wl-two off">
      <div class="wl-head"><button class="sheet-back" aria-label="Back">‹</button><h2></h2><span></span></div>
      <div class="wl-list"></div>
      <div class="wl-foot"><button class="wl-start"></button></div>
    </section>`;
  document.body.appendChild(w);
  document.body.classList.add('welcoming');
  const one = $('.wl-one', w), two = $('.wl-two', w);
  let ui = null, pick = null;
  async function toTwo(lang) {
    ui = lang;
    await ready;
    if (!state.langs.length) state.langs = BASE.slice();
    // the app turns to the chosen language now (and the Bible with it, while it is read in the app's language)
    if (state.lang !== ui) $(`#langSeg button[data-lang="${ui}"]`).click();
    pick = pick || A.readLang();
    two.setAttribute('dir', ui === 'ar' ? 'rtl' : 'ltr'); two.lang = ui;
    $('h2', two).textContent = A.t('bibleLang');
    $('.wl-start', two).textContent = START[ui];
    const ord = [...state.langs].sort((a, b) => (b.code === ui) - (a.code === ui) || ((b.code === 'ar' || b.code === 'en') - (a.code === 'ar' || a.code === 'en')));
    $('.wl-list', two).innerHTML = `<div class="ios-group">${ord.map(l => `<button class="ios-row wl-row${l.code === pick ? ' on' : ''}" data-code="${esc(l.code)}"><span>${esc(A.langName(l))}</span><span class="check">✓</span></button>`).join('')}</div>`;
    $$('.wl-row', two).forEach(b => b.onclick = () => { pick = b.dataset.code; $$('.wl-row', two).forEach(x => x.classList.toggle('on', x === b)); });
    one.classList.add('past'); two.classList.remove('off');
  }
  $$('[data-ui]', one).forEach(b => b.onclick = () => toTwo(b.dataset.ui));
  $('.sheet-back', two).onclick = () => { one.classList.remove('past'); two.classList.add('off'); };
  $('.wl-start', two).onclick = () => {
    try { localStorage.setItem('agape-welcome', '1'); } catch {}
    if (pick && pick !== A.readLang()) A.setText(pick); else A.save();
    w.classList.add('hide'); document.body.classList.remove('welcoming');
    setTimeout(() => w.remove(), 400);
  };

})();
