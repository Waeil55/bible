/* Agape Bible - hymns and sermons: Coptic hymns and sermons, human recordings in men's voices only.
   Categories -> albums -> recordings (the lists come from /api/media, built by tools/build-media-map.js; the sound
   streams from its own site). A recording plays in the app's player: the mini bar, the full-screen sheet and the
   phone's lock screen, with next / previous inside the album. */
(() => {
  const A = window.App; if (!A || !A.S) return;
  const { $, $$, esc } = A;
  const P = A.S.Player;
  const L = () => A.uiLang();

  const T = {
    ar: { title: 'الألحان والعظات', play: 'تشغيل', pause: 'إيقاف مؤقت', recs: (n) => (n === 1 ? 'تسجيل واحد' : n === 2 ? 'تسجيلان' : n <= 10 ? `${n} تسجيلات` : `${n} تسجيلًا`), albums: (n) => (n === 1 ? 'ألبوم واحد' : n === 2 ? 'ألبومان' : n <= 10 ? `${n} ألبومات` : `${n} ألبومًا`), h: 'س', m: 'د', err: 'تعذّر تشغيل هذا التسجيل.' },
    en: { title: 'Hymns & Sermons', play: 'Play', pause: 'Pause', recs: (n) => (n === 1 ? '1 recording' : `${n} recordings`), albums: (n) => (n === 1 ? '1 album' : `${n} albums`), h: 'h', m: 'min', err: 'This recording could not be played.' },
  };
  const tt = (k, ...a) => { const v = T[L()][k]; return typeof v === 'function' ? v(...a) : v; };
  const getJ = (u) => fetch(u).then(r => (r.ok ? r.json() : null)).catch(() => null);
  const clock = (s) => { s = Math.max(0, Math.round(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
  const hours = (s) => { if (!s) return ''; const h = Math.floor(s / 3600), m = Math.round(s / 60) % 60; return h ? `${h} ${tt('h')}${m ? ` ${m} ${tt('m')}` : ''}` : `${Math.max(1, m)} ${tt('m')}`; };

  // glyphs for the categories (and the album art)
  const ICO = {
    tasbeha: '<path d="M18.5 14.5A7 7 0 0 1 9.5 5.5a7 7 0 1 0 9 9z"/><path d="M17 3.5v3M15.5 5h3"/>',
    liturgy: '<path d="M7 3.5h10l-1 5a4 4 0 0 1-8 0z"/><path d="M12 12.5v6M8.5 20.5h7"/>',
    seasons: '<path d="M12 3.5l2.4 5 5.4.6-4 3.7 1.1 5.4L12 15.5l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z"/>',
    sermons: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
  };
  const svg = (k, size = 22) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[k] || ICO.seasons}</svg>`;
  const PLAY = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" fill="currentColor"/></svg>';
  const PAUSE = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z" fill="currentColor"/></svg>';
  const dot = (...xs) => xs.filter(Boolean).join(' · ');

  // ---------- where the page is: the list of categories, one category, one album ----------
  const st = { view: 'root', cat: null, album: null, index: null, lang: null, sub: false };
  const now = { album: null, i: -1, lang: null }; // what is playing (the album as loaded in the language of the page)
  const mine = () => A.play.owner === 'media'; // a recording from here plays on while the user goes to other pages
  const cache = new Map();
  const albumData = async (lang, id) => { const k = lang + ':' + id; if (!cache.has(k)) cache.set(k, await getJ(`/api/media/${lang}/${encodeURIComponent(id)}`)); return cache.get(k); };
  const head = (title) => { $('#pvTitle').textContent = title; $('#pageView').setAttribute('dir', L() === 'ar' ? 'rtl' : 'ltr'); };
  const depth = () => (st.view === 'album' ? 2 : st.view === 'cat' ? 1 : 0);

  async function render() {
    if (st.lang !== L()) st.index = null; // the language changed: the lists in the other language
    st.lang = L();
    document.body.classList.toggle('sub-page', st.sub || depth() > 0);
    $('#pvTools').innerHTML = '';
    if (!st.index) st.index = await getJ(`/api/media/${L()}`);
    if (A.views.current !== 'media') return;
    if (st.view === 'album' && st.album) return renderAlbum();
    if (st.view === 'cat' && st.cat) return renderCat();
    renderRoot();
  }
  const cats = () => (st.index && st.index.categories) || [];

  function renderRoot() {
    st.view = 'root'; head(tt('title'));
    const body = $('#pvBody');
    body.innerHTML = `<div class="pv-inner md-page"><div class="md-cats">${cats().map(c => {
      const secs = c.albums.reduce((s, a) => s + a.duration, 0);
      return `<button class="md-cat" data-cat="${c.id}"><span class="md-cat-ico">${svg(c.id, 26)}</span><b>${esc(c.title)}</b><small>${dot(tt('albums', c.albums.length), hours(secs))}</small></button>`;
    }).join('')}</div>${nowCard()}</div>`;
    $$('.md-cat', body).forEach(b => b.onclick = () => { st.cat = b.dataset.cat; st.view = 'cat'; render(); body.scrollTop = 0; });
    bindNowCard();
  }
  // what is playing, at the top level: back to its album with one tap
  function nowCard() {
    if (!now.album || !mine()) return '';
    const t = now.album.tracks[now.i];
    return `<div class="ios-group md-now-group"><button class="ios-row md-now" id="mdNow"><span class="md-art sm" data-cat="${now.album.cat}">${svg(now.album.cat, 18)}</span><span class="md-row-text"><b>${esc(t ? t.title : '')}</b><small>${esc(now.album.title)}</small></span><span class="md-eq${A.play.playing ? ' on' : ''}" aria-hidden="true"><i></i><i></i><i></i></span></button></div>`;
  }
  function bindNowCard() {
    const b = $('#mdNow'); if (!b) return;
    b.onclick = () => { st.cat = now.album.cat; st.album = now.album.id; st.view = 'album'; render(); $('#pvBody').scrollTop = 0; };
  }

  function renderCat() {
    const c = cats().find(x => x.id === st.cat); if (!c) { st.view = 'root'; return renderRoot(); }
    head(c.title);
    // albums under their group headings, in the catalogue's order
    const groups = []; for (const a of c.albums) { const g = groups.find(x => x.title === a.group); if (g) g.list.push(a); else groups.push({ title: a.group, list: [a] }); }
    const body = $('#pvBody');
    body.innerHTML = `<div class="pv-inner md-page">${groups.map(g => `${g.title ? `<h3 class="md-gh">${esc(g.title)}</h3>` : ''}<div class="ios-group">${g.list.map(a => `
      <button class="ios-row md-album${now.album && now.album.id === a.id && mine() ? ' playing' : ''}" data-album="${a.id}">
        <span class="md-art sm" data-cat="${c.id}">${svg(c.id, 18)}</span>
        <span class="md-row-text"><b>${esc(a.title)}</b><small>${esc(dot(a.by, tt('recs', a.count), hours(a.duration)))}</small></span>
        <span class="chev">›</span></button>`).join('')}</div>`).join('')}</div>`;
    $$('.md-album', body).forEach(b => b.onclick = () => { st.album = b.dataset.album; st.view = 'album'; render(); body.scrollTop = 0; });
  }

  async function renderAlbum() {
    const a = await albumData(L(), st.album);
    if (A.views.current !== 'media' || st.view !== 'album') return;
    if (!a) { st.view = 'cat'; return renderCat(); }
    head(a.title);
    const playingHere = () => now.album && now.album.id === a.id && mine();
    const body = $('#pvBody');
    body.innerHTML = `<div class="pv-inner md-page">
      <div class="md-hero"><span class="md-art lg" data-cat="${a.cat}">${svg(a.cat, 40)}</span>
        <div class="md-hero-text"><b>${esc(a.by)}</b><small>${esc(dot(a.catTitle, tt('recs', a.tracks.length), hours(a.duration)))}</small>
        <button class="md-play" id="mdPlayAll"></button></div></div>
      <div class="ios-group md-tracks">${a.tracks.map((t, i) => `
        <button class="ios-row md-track${playingHere() && now.i === i ? ' playing' : ''}" data-i="${i}">
          <span class="md-n">${t.n}</span><span class="md-eq" aria-hidden="true"><i></i><i></i><i></i></span>
          <span class="md-row-text"><b>${esc(t.title)}</b>${t.by && t.by !== a.by ? `<small>${esc(t.by)}</small>` : ''}</span>
          <span class="md-d">${t.d ? clock(t.d) : ''}</span></button>`).join('')}</div>
      ${a.source.name ? `<p class="srcline md-src"><a href="${esc(a.source.url)}" target="_blank" rel="noopener">${esc(a.source.name)}</a>${a.source.licence ? ` · ${esc(a.source.licence)}` : ''}</p>` : ''}
    </div>`;
    $$('.md-track', body).forEach(b => b.onclick = () => (playingHere() && now.i === Number(b.dataset.i) ? $('#pbPlay').click() : play(a, Number(b.dataset.i))));
    $('#mdPlayAll').onclick = () => (playingHere() ? $('#pbPlay').click() : play(a, 0));
    mark();
  }
  // the recording playing is marked in the list (and its little bars move while it plays)
  function mark() {
    const here = now.album && st.view === 'album' && now.album.id === st.album && mine();
    $$('#pvBody .md-track').forEach(b => { const on = here && Number(b.dataset.i) === now.i; b.classList.toggle('playing', on); b.classList.toggle('paused', on && !A.play.playing); });
    const pa = $('#mdPlayAll'); if (pa) { const on = !!(here && A.play.playing); pa.classList.toggle('on', on); pa.innerHTML = `${on ? PAUSE : PLAY}<span>${tt(on ? 'pause' : 'play')}</span>`; }
    $$('#pvBody .md-eq').forEach(e => e.classList.toggle('on', !!A.play.playing));
  }

  // ---------- playing: the album's recordings one after another ----------
  function play(album, i, at = 0) {
    if (!album || !album.tracks[i]) return;
    if (A.play.mode) A.stopModes();
    now.album = album; now.i = i; now.lang = L();
    A.play.mode = 'listen'; A.play.owner = 'media'; A.play.playing = true; A.play.none = false; A.play.wait = true;
    const t = album.tracks[i];
    P.play({ url: t.url }, {
      onend: () => { if (now.album === album && now.i === i && mine()) { if (i + 1 < album.tracks.length) play(album, i + 1); else { A.stopModes(); mark(); } } },
      onwait: (w) => { A.play.wait = w; A.renderBar(); },
      onerror: () => { if (now.album !== album || now.i !== i) return; A.play.playing = false; A.play.wait = false; A.renderBar(); A.toast(tt('err')); },
    }, at > 0 && P.el.duration ? at / P.el.duration : 0);
    if (album.tracks[i + 1]) P.prefetch(album.tracks[i + 1].url);
    A.renderBar(); mark();
  }
  function step(d) {
    if (!now.album || !mine()) return;
    // back: to the start of this recording first, as music players do
    if (d < 0 && P.active && P.el.currentTime > 4) { P.el.currentTime = 0; return; }
    const j = now.i + d;
    if (j >= 0 && j < now.album.tracks.length) play(now.album, j);
  }
  A.views.api.media = {
    scroller: () => $('#pvBody'),
    // play again (the language changed while playing): the same recording from the same place, titles in the new language
    listen: async () => {
      if (!now.album) return A.stopModes();
      const t = now.album.tracks[now.i], at = t && P.el.dataset.url === t.url ? P.el.currentTime : 0;
      const a = now.lang !== L() ? (await albumData(L(), now.album.id)) || now.album : now.album;
      play(a, Math.max(0, now.i), at);
    },
    step,
    text: () => '',
    title: () => (now.album && mine() && now.album.tracks[now.i] ? now.album.tracks[now.i].title : ''),
    sub: () => (now.album && mine() ? (now.album.tracks[now.i] && now.album.tracks[now.i].by) || now.album.by : ''),
    album: () => (now.album ? now.album.title : ''),
  };
  // the bar's buttons change what is marked in the list
  new MutationObserver(() => { if (A.views.current === 'media') mark(); }).observe($('#pbPlay'), { childList: true });
  new MutationObserver(() => { if (!mine() && now.album) { now.album = null; now.i = -1; mark(); const c = $('.md-now-group'); if (c) c.remove(); } }).observe($('#playBar'), { attributes: true, attributeFilter: ['class'] });

  // the language changed: the recording goes on; its titles follow the language
  const relang = async () => {
    if (!now.album || now.lang === L()) return;
    const a = await albumData(L(), now.album.id);
    if (a && now.album) { now.album = Object.assign(a, {}); now.lang = L(); A.renderBar(); }
  };
  $$('#langSeg button').forEach(b => b.addEventListener('click', () => setTimeout(relang, 0)));

  // lock screen and headphones: the place in the recording, and moving it
  if (navigator.mediaSession) {
    try { navigator.mediaSession.setActionHandler('seekto', (e) => { if (P.active && P.el.duration) { P.el.currentTime = e.seekTime; } }); } catch {}
    const pos = () => { try { if (A.play.mode === 'listen' && P.active && isFinite(P.el.duration) && P.el.duration > 0) navigator.mediaSession.setPositionState({ duration: P.el.duration, position: Math.min(P.el.duration, P.el.currentTime), playbackRate: P.el.playbackRate || 1 }); } catch {} };
    P.el.addEventListener('loadedmetadata', pos); P.el.addEventListener('seeked', pos); P.el.addEventListener('play', pos); P.el.addEventListener('ratechange', pos);
  }

  // back: album -> category -> the list of categories -> where the page was opened from
  $('#pvBack').addEventListener('click', (e) => {
    if (A.views.current !== 'media' || depth() === 0) return;
    e.stopImmediatePropagation();
    st.view = st.view === 'album' ? 'cat' : 'root';
    render();
  }, true);
  // opened (from "More" or the menu): at the top, with a back button when it came from "More"
  const shown = window.Pages && window.Pages.onshow;
  if (window.Pages) window.Pages.onshow = (page) => { if (shown) shown(page); if (page === 'media') { st.view = 'root'; st.sub = document.body.classList.contains('sub-page'); } };

  window.Media = { render, play: (id, i = 0) => albumData(L(), id).then(a => play(a, i)), state: () => ({ view: st.view, album: now.album && now.album.id, i: now.i }) };
})();
