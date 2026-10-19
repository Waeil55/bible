// The reader's own Gemini key (a free key from Google AI Studio), so the Bible Helper writes real answers from the
// pastors' explanations. The key is kept in this browser only: it is sent with each question to the app's own server
// (header x-gemini-key), or, on the static website, straight to Google by tools/static/static-api.js. Without a key the
// helper gives its built-in answers.
(function () {
  'use strict';
  const KEY = 'agape-gemini-key';
  const get = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
  const put = (v) => { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch {} };

  // the key goes with every question to the app's server
  const realFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    const url = typeof input === 'string' ? input : input && input.url;
    const k = get();
    let path = ''; try { path = new URL(String(url), location.href).pathname; } catch {}
    if (k && init && String(init.method || '').toUpperCase() === 'POST' && path.endsWith('/api/ask')) {
      const h = new Headers(init.headers || {}); h.set('x-gemini-key', k);
      init = { ...init, headers: h };
    }
    return realFetch(input, init);
  };

  const T = {
    ar: { row: 'إجابات الذكاء الاصطناعي', ph: 'الصق المفتاح هنا', save: 'حفظ', del: 'حذف', get: 'احصل على مفتاح مجاني',
      help: 'مفتاح مجاني من استوديو جوجل للذكاء الاصطناعي، يُحفظ على هذا الجهاز فقط. يكتب المساعد به إجابة عن سؤالك من تفاسير الآباء.',
      on: 'جوجل جيميناي', ok: 'تم حفظ المفتاح، وهو يعمل', bad: 'لم يقبل جوجل هذا المفتاح', gone: 'تم حذف المفتاح', net: 'تعذر التحقق من المفتاح الآن، وقد حُفظ',
      invalid: 'المفتاح غير صحيح، انسخه كاملًا مرة أخرى', disabled: 'خدمة الذكاء الاصطناعي غير مفعّلة لمشروع هذا المفتاح، أنشئ مفتاحًا من استوديو جوجل', limited: 'المفتاح مقيد بمواقع أخرى، أزل القيود أو أنشئ مفتاحًا جديدًا' },
    en: { row: 'AI answers', ph: 'Paste the key here', save: 'Save', del: 'Remove', get: 'Get a free key',
      help: 'A free key from Google AI Studio, kept on this device only. With it the helper writes an answer to your question from the pastors\' explanations.',
      on: 'Google Gemini', ok: 'The key is saved and works', bad: 'Google did not accept this key', gone: 'The key was removed', net: 'The key could not be checked now; it is saved',
      invalid: 'the key is not valid; copy all of it again', disabled: 'the AI service is not turned on for this key\'s project; create the key in Google AI Studio', limited: 'the key is limited to other sites; remove the limit or create a new key' },
  };
  const lang = () => (window.App && App.uiLang ? App.uiLang() : 'ar') === 'en' ? 'en' : 'ar';
  const toast = (s) => (window.App && App.toast ? App.toast(s) : null);
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  async function check(k) {
    try {
      const r = await realFetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', { headers: { 'x-goog-api-key': k } });
      if (r.ok) return { ok: 'ok' };
      // Google's own reason (an invalid key, the API not turned on for the key's project, a key limited to other sites)
      let why = ''; try { why = ((await r.json()).error || {}).message || ''; } catch {}
      return { ok: (r.status === 400 || r.status === 401 || r.status === 403) ? 'bad' : 'net', why };
    } catch { return { ok: 'net' }; }
  }

  // a row in Settings, under the explanations' section (the Settings page is drawn by pages.js)
  function addRow(box) {
    const t = T[lang()];
    // the explanations' section (it holds the pastor picker); its last row names the helper's engine
    const section = (box.querySelector('#setAuthor') && box.querySelector('#setAuthor').closest('section')) || box;
    const rows = section.querySelectorAll('.set-row'); const eng = section !== box ? rows[rows.length - 1] : null;
    const has = !!get();
    if (eng && has) { const m = eng.querySelector('.set-ctl .muted'); if (m) m.textContent = t.on; }
    const row = document.createElement('div');
    row.className = 'set-row'; row.id = 'setAiKey';
    row.innerHTML = `<span class="set-label">${t.row}</span><div class="set-ctl" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center">`
      + `<input type="password" id="aiKeyIn" class="select" autocomplete="off" spellcheck="false" placeholder="${esc(has ? '••••••••••••' : t.ph)}" style="min-width:12em;flex:1;background-image:none;padding:0 12px;direction:ltr">`
      + `<button class="primary" id="aiKeySave">${t.save}</button>${has ? `<button class="ghost" id="aiKeyDel">${t.del}</button>` : ''}</div>`;
    const help = document.createElement('p');
    help.className = 'muted'; help.id = 'setAiKeyHelp';
    help.innerHTML = `${esc(t.help)} <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">${t.get}</a>`;
    section.appendChild(row); section.appendChild(help);
    row.querySelector('#aiKeySave').onclick = async () => {
      const k = row.querySelector('#aiKeyIn').value.trim(); if (!k) return;
      const r = await check(k);
      if (r.ok === 'bad') {
        const why = /not valid|invalid/i.test(r.why || '') ? t.invalid : /disabled|not been used|enable/i.test(r.why || '') ? t.disabled : /referer|referrer|blocked|restrict/i.test(r.why || '') ? t.limited : '';
        toast(why ? `${t.bad}: ${why}` : t.bad); return;
      }
      put(k); toast(r.ok === 'ok' ? t.ok : t.net); redraw(box);
    };
    const del = row.querySelector('#aiKeyDel');
    if (del) del.onclick = () => { put(''); toast(t.gone); redraw(box); };
  }
  function redraw(box) { ['setAiKey', 'setAiKeyHelp'].forEach(id => { const el = document.getElementById(id); if (el) el.remove(); }); addRow(box); }

  new MutationObserver(() => {
    const box = document.querySelector('#pvBody .pv-inner.settings');
    if (box && !box.querySelector('#setAiKey')) addRow(box);
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
