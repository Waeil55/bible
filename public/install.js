/* Agape Bible - "Install the app": a row at the end of More. Chrome / Edge / Android get the browser's own install
   prompt; Safari on the iPhone and iPad (which has none) gets the steps: Share, then Add to Home Screen.
   Nothing shows once the app runs from the home screen. */
(() => {
  const A = window.App; if (!A) return;
  const { $ } = A;
  const L = () => A.uiLang();
  const T = {
    ar: { install: 'ثبّت التطبيق على الشاشة الرئيسية', sub: 'يفتح بملء الشاشة ويعمل بدون إنترنت',
      ios1: '١. اضغط زر المشاركة ⬆︎ في Safari (في القائمة ⋯ على الإصدارات الأحدث)', ios2: '٢. اختر «إضافة إلى الشاشة الرئيسية» ثم «إضافة»' },
    en: { install: 'Install the app on your home screen', sub: 'Opens full screen and works offline',
      ios1: '1. Tap Share ⬆︎ in Safari (inside the ⋯ menu on newer iOS)', ios2: '2. Choose “Add to Home Screen”, then “Add”' },
  };
  const standalone = () => navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let deferred = null;
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; add(); });
  addEventListener('appinstalled', () => { deferred = null; const g = $('#installGroup'); if (g) g.remove(); });

  // the glyph for the row's coloured tile (the More rows' style: ios.css, .ios-row[data-page] .di-ico)
  const ICO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M12 7v7M9 11l3 3 3-3M10.5 18.5h3"/></svg>';
  function add() {
    if (standalone() || !(deferred || ios) || document.body.dataset.page !== 'more') return;
    const inner = $('#pvBody .pv-inner'); if (!inner || $('#installGroup')) return;
    const t = T[L()], g = document.createElement('div');
    g.className = 'ios-group'; g.id = 'installGroup';
    g.innerHTML = `<button class="ios-row" id="installRow" data-page="install"><span><span class="di-ico"></span><span>${t.install}<small style="display:block; opacity:.6; font-size:13px">${t.sub}</small></span></span><span class="chev">›</span></button>`
      + (ios ? `<div class="ios-row ios-step" style="display:none">${t.ios1}</div><div class="ios-row ios-step" style="display:none">${t.ios2}</div>` : '');
    inner.appendChild(g);
    const row = $('#installRow');
    row.style.setProperty('--tile', '#6a2c10'); row.style.setProperty('--ico', `url("data:image/svg+xml,${encodeURIComponent(ICO)}")`);
    row.onclick = async () => {
      if (deferred) { deferred.prompt(); const r = await deferred.userChoice; if (r.outcome === 'accepted') { deferred = null; g.remove(); } return; }
      g.querySelectorAll('.ios-step').forEach(d => { d.style.display = d.style.display ? '' : 'none'; });
    };
  }
  new MutationObserver(add).observe($('#pvBody'), { childList: true });
})();
