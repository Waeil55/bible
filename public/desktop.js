/* Agape Bible - desktop layout (wide screens, 1024 px and up; styles in desktop.css).
   Phones keep the floating tab bar; a desktop gets a sidebar on the reading side's start edge with every page in it:
   the four main ones (the tab bar's own icons and names) and then the pages that sit under "More" on a phone
   (names from the page list in pages.js, so new pages such as the library or the dictionary appear by themselves). */
(() => {
  const A = window.App, P = window.Pages;
  if (!A || !P) return;
  const $ = (s, r = document) => r.querySelector(s);
  const MAIN = ['bible', 'agpeya', 'synax', 'pastors'];
  const SKIP = new Set([...MAIN, 'helper', 'more']);
  const svg = (d) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICONS = {
    readings: svg('<path d="M2.5 5.5C5 4 8.5 4 12 6c3.5-2 7-2 9.5-.5V19c-2.5-1.5-6-1.5-9.5.5-3.5-2-7-2-9.5-.5z"/><path d="M12 6v13.5"/>'),
    media: svg('<path d="M9 18V5.5l11-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>'),
    library: svg('<rect x="3" y="4" width="4.5" height="16" rx="1"/><rect x="9.5" y="4" width="4.5" height="16" rx="1"/><path d="M15.8 5.3l3.6-.9 3.3 14.7-3.6.9z"/>'),
    dictionary: svg('<path d="M4 19.5V5a2 2 0 0 1 2-2h14v15H6a2 2 0 0 0-2 2z"/><path d="M4 19.5A2 2 0 0 0 6 21.5h14v-3.5"/><path d="M9 13l2.5-6 2.5 6M9.9 11h3.2"/>'),
    search: svg('<circle cx="11" cy="11" r="7"/><path d="M20.5 20.5l-4.5-4.5"/>'),
    saved: svg('<path d="M6.5 3h11a1 1 0 0 1 1 1v17l-6.5-4.5L5.5 21V4a1 1 0 0 1 1-1z"/>'),
    plan: svg('<rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4M7.5 13.5h3M7.5 17h6"/>'),
    settings: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  };
  const DOT = svg('<circle cx="12" cy="12" r="3.5"/>');
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const nav = document.createElement('aside');
  nav.className = 'desk-nav'; nav.id = 'deskNav';
  document.body.appendChild(nav);
  const wide = window.matchMedia('(min-width: 1024px)');

  function render() {
    const lang = A.uiLang();
    const main = MAIN.map(id => {
      const b = $(`#tabBar button[data-tab="${id}"]`);
      return b ? { id, label: (b.querySelector('span') || b).textContent.trim(), icon: b.querySelector('svg').outerHTML } : null;
    }).filter(Boolean);
    const more = [...document.querySelectorAll('#drawerItems .drawer-item')].map(b => b.dataset.page).filter(id => id && !SKIP.has(id)).map(id => {
      const b = $(`#drawerItems .drawer-item[data-page="${id}"]`);
      const ico = b.querySelector('.di-ico');
      return { id, label: b.textContent.replace(ico ? ico.textContent : '', '').trim(), icon: ICONS[id] || DOT };
    });
    const item = (x) => `<button class="dn-item" data-page="${x.id}"><span class="dn-ico">${x.icon}</span><span class="dn-label">${esc(x.label)}</span></button>`;
    nav.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
    nav.innerHTML = `<div class="dn-brand"><img src="icons/holy-bible-192.png" alt="" width="36" height="36"><b>Ask Holy Bible</b></div>`
      + `<nav class="dn-group">${main.map(item).join('')}</nav>`
      + (more.length ? `<div class="dn-sep"></div><nav class="dn-group">${more.map(item).join('')}</nav>` : '');
    mark();
  }
  function mark() {
    const page = document.body.classList.contains('in-page') ? (document.body.dataset.page || 'bible') : 'bible';
    nav.querySelectorAll('.dn-item').forEach(b => b.classList.toggle('active', b.dataset.page === page));
  }
  nav.addEventListener('click', (e) => {
    const b = e.target.closest('.dn-item'); if (!b) return;
    const id = b.dataset.page;
    // the four main pages go through the tab bar, so everything it does on a tap (closing sheets, the chosen tab) still happens
    const tab = $(`#tabBar button[data-tab="${id}"]`);
    if (tab) tab.click(); else P.show(id);
    mark();
  });

  // redraw when the page list or the names change (a page added, the language switched); follow the page shown
  let queued = false;
  const later = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; render(); }); };
  new MutationObserver(later).observe($('#drawerItems'), { childList: true });
  new MutationObserver(later).observe($('#tabBar'), { childList: true, subtree: true, characterData: true });
  // a language change redraws the page list first, so the names are never half Arabic, half English
  new MutationObserver(() => { if (P.drawer) P.drawer(); later(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['dir', 'lang'] });
  new MutationObserver(mark).observe(document.body, { attributes: true, attributeFilter: ['class', 'data-page'] });
  // (the page list in #drawerItems is drawn as soon as dictionary.js / library.js register their pages, before this file runs)
  A.hooks.ready.push(render);
  render();
  const sync = () => document.body.classList.toggle('desk', wide.matches);
  wide.addEventListener('change', sync); sync();
})();
