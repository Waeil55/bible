/* Agape Bible - sound: only human voices.
   Player: plays the human-read recordings (Bible chapters, Agpeya hours) - no computer speech anywhere.
   Listener: voice questions (speech recognition). Sage: the voice-question loop (listen -> answer as text -> listen).
   AutoScroll: "I read". */
(() => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;

  // ---------- Player: a human recording, or a part of one (start..end seconds) ----------
  // A dropped connection, a file that never starts or stalls is tried again (up to 4 times, a little later each time)
  // from the place it had reached; only then does the page hear of an error.
  const Player = {
    el: new Audio(), pre: new Audio(), gen: 0, seg: null, h: {}, rate: 1, tries: 0, last: null, tm: 0, stall: 0, next: null,
    get playing() { return !!this.seg && !this.el.paused; },
    get active() { return !!this.seg; },
    // seg: { url, start, end }; h: { ontime(frac, seconds), onend(), onerror(), onwait(bool) }; from: 0..1 inside the part
    play(seg, h = {}, from = 0) {
      const gen = ++this.gen; const el = this.el;
      this.seg = seg; this.h = h; this.tries = 0; this.last = null; this.next = null; this._clear();
      el.pause();
      el.preload = 'auto';
      if (el.dataset.url !== seg.url) { el.src = seg.url; el.dataset.url = seg.url; }
      el.playbackRate = this.rate; el.defaultPlaybackRate = this.rate; el.preservesPitch = true;
      this._start(gen, () => { const len = (seg.end || el.duration || 0) - (seg.start || 0); return (seg.start || 0) + Math.max(0, len) * from; });
    },
    _clear() { clearTimeout(this.tm); clearTimeout(this.stall); this.tm = this.stall = 0; },
    _start(gen, at) {
      const el = this.el;
      const go = () => {
        if (gen !== this.gen) return; clearTimeout(this.tm);
        try { el.currentTime = at(); } catch {}
        el.play().catch(e => {
          if (gen !== this.gen || e.name === 'AbortError') return;
          if (e.name === 'NotAllowedError') { this.h.onerror && this.h.onerror(e); return; } // the phone wants a tap first
          this._retry(gen);
        });
      };
      if (el.readyState >= 1) go();
      else { el.addEventListener('loadedmetadata', go, { once: true }); clearTimeout(this.tm); this.tm = setTimeout(() => this._retry(gen), 15000); }
    },
    _retry(gen) {
      if (gen !== this.gen || !this.seg || this.retrying === gen) return; // one retry at a time (an error and a refused play() come together)
      this._clear(); this.retrying = gen;
      if (++this.tries > 4) { const h = this.h; h.onwait && h.onwait(false); h.onerror && h.onerror(this.el.error); return; }
      this.h.onwait && this.h.onwait(true);
      const s = this.seg, pos = this.last;
      this.tm = setTimeout(() => {
        this.retrying = null;
        if (gen !== this.gen) return;
        const el = this.el; el.src = s.url; el.dataset.url = s.url; // loads the file again
        el.playbackRate = this.rate;
        this._start(gen, () => (pos != null ? pos : s.start || 0));
      }, 1500 * this.tries);
    },
    // waiting for data: if nothing comes for a while, the file is loaded again
    _waiting(on) {
      clearTimeout(this.stall); this.stall = 0;
      if (on && this.seg) { const gen = this.gen; this.stall = setTimeout(() => { if (gen === this.gen && this.seg && !this.el.paused) this._retry(gen); }, 20000); }
    },
    frac() { const s = this.seg; if (!s) return 0; const el = this.el; const len = (s.end || el.duration || 1) - (s.start || 0); return Math.min(1, Math.max(0, (el.currentTime - (s.start || 0)) / (len || 1))); },
    seekFrac(f) { const s = this.seg; if (!s) return; const el = this.el; const len = (s.end || el.duration || 0) - (s.start || 0); el.currentTime = (s.start || 0) + len * Math.min(1, Math.max(0, f)); },
    skip(sec) { const s = this.seg; if (!s) return; const el = this.el; el.currentTime = Math.min((s.end || el.duration || 1e9), Math.max(s.start || 0, el.currentTime + sec)); },
    pause() { this.el.pause(); },
    resume() { if (this.seg) this.el.play().catch(() => {}); },
    setRate(r) { this.rate = r; this.el.playbackRate = r; this.el.defaultPlaybackRate = r; },
    stop() { this.gen++; this.seg = null; this.next = null; this._clear(); this.el.pause(); },
    // the next chapter starts at once: its file is fetched once this one is well under way (not at the start,
    // where the two downloads would share a slow connection)
    prefetch(url) { if (url && this.pre.dataset.url !== url && this.el.dataset.url !== url) this.next = url; },
    _prefetchNow() { const url = this.next; this.next = null; if (url && this.pre.dataset.url !== url) { this.pre.preload = 'auto'; this.pre.src = url; this.pre.dataset.url = url; } },
  };
  const el = Player.el;
  el.addEventListener('timeupdate', () => {
    const s = Player.seg; if (!s) return;
    if (s.end && el.currentTime >= s.end) { const h = Player.h; Player.stop(); h.onend && h.onend(); return; }
    if (el.currentTime > 0) { Player.last = el.currentTime; if (Player.tries && !el.paused) Player.tries = 0; }
    if (Player.next && Player.frac() > 0.5) Player._prefetchNow();
    Player.h.ontime && Player.h.ontime(Player.frac(), el.currentTime);
  });
  el.addEventListener('ended', () => { if (!Player.seg) return; const h = Player.h; Player.stop(); h.onend && h.onend(); });
  el.addEventListener('waiting', () => { Player._waiting(true); Player.h.onwait && Player.h.onwait(true); });
  el.addEventListener('playing', () => { Player._waiting(false); Player.h.onwait && Player.h.onwait(false); });
  el.addEventListener('pause', () => Player._waiting(false));
  el.addEventListener('error', () => { if (Player.seg) Player._retry(Player.gen); });

  // ---------- Echo filter: is what the microphone heard just the recording playing? ----------
  const norm = (s) => s.toLowerCase().replace(/[ً-ٰٟ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[^\p{L}\p{N}\s]/gu, ' ');
  function isEcho(heard, playingText) {
    const words = norm(heard).split(/\s+/).filter(w => w.length > 1);
    if (!words.length) return true;
    const spoken = new Set(norm(playingText || '').split(/\s+/));
    return words.filter(w => spoken.has(w)).length / words.length >= 0.5;
  }

  // ---------- Listener (continuous recognition that restarts itself) ----------
  const Listener = {
    rec: null, on: false, lang: 'ar-EG', handlers: {},
    start(lang, handlers) {
      this.lang = lang; this.handlers = handlers || {};
      if (!SR) { this.handlers.onerror && this.handlers.onerror('unsupported'); return false; }
      this.on = true; this._open(); return true;
    },
    _open() {
      if (!this.on) return;
      try { this.rec && this.rec.abort(); } catch {}
      const rec = new SR(); this.rec = rec;
      rec.lang = this.lang; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
      rec.onresult = (e) => {
        let interim = '', final = '';
        for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) final += t; else interim += t; }
        if (interim.trim() && this.handlers.oninterim) this.handlers.oninterim(interim.trim());
        if (final.trim() && this.handlers.onfinal) this.handlers.onfinal(final.trim());
      };
      rec.onerror = (e) => { if (['not-allowed', 'service-not-allowed', 'audio-capture'].includes(e.error)) { this.on = false; this.handlers.onerror && this.handlers.onerror(e.error); } };
      rec.onend = () => { if (this.on && this.rec === rec) setTimeout(() => this._open(), 120); };
      try { rec.start(); } catch { setTimeout(() => this._open(), 300); }
    },
    stop() { this.on = false; try { this.rec && this.rec.abort(); } catch {} this.rec = null; },
  };

  // ---------- Sage: ask by voice; the answer appears as text, then it listens again ----------
  // target: { lang, send(question, hooks), playingText() -> text of the recording now playing (or ''), onheard(), onanswered() }
  const Sage = {
    state: 'idle', target: null, ui: null, gen: 0, abort: null,
    get active() { return this.state !== 'idle'; },
    start(target, ui) {
      this.stop(true);
      this.target = target; this.ui = ui;
      const ok = Listener.start(target.lang === 'en' ? 'en-US' : 'ar-EG', {
        oninterim: (t) => this._heard(t, false), onfinal: (t) => this._heard(t, true),
        onerror: (err) => { this.ui && this.ui.error(err); this.stop(); },
      });
      if (!ok) return false;
      this.set('listening'); return true;
    },
    set(state) { this.state = state; this.ui && this.ui.state(state); },
    _heard(text, final) {
      if (this.state === 'idle' || !this.target) return;
      const playing = this.target.playingText ? this.target.playingText() : '';
      if (playing && isEcho(text, playing)) return;                      // the recording coming back through the microphone
      if (playing && !final && text.split(/\s+/).filter(Boolean).length < 2) return;
      this.target.onheard && this.target.onheard();                       // e.g. the recording pauses
      if (this.state === 'thinking') this.interrupt();
      this.ui && this.ui.transcript(text, final);
      if (final) this.ask(text);
    },
    interrupt() { this.gen++; if (this.abort) { this.abort.abort(); this.abort = null; } if (this.state !== 'idle') this.set('listening'); },
    ask(question) {
      const gen = ++this.gen; this.abort = new AbortController();
      this.set('thinking');
      this.target.send(question, {
        signal: this.abort.signal,
        onDone: () => { if (gen === this.gen) { this.set('listening'); this.target.onanswered && this.target.onanswered(); } },
        onError: () => { if (gen === this.gen) this.set('listening'); },
      });
    },
    stop(silent) {
      this.gen++; Listener.stop();
      if (this.abort) { this.abort.abort(); this.abort = null; }
      this.state = 'idle';
      if (!silent && this.ui) this.ui.state('idle');
    },
  };

  // ---------- "I read": the page scrolls by itself ----------
  const AutoScroll = {
    on: false, paused: false, speed: 30, el: null, last: 0, acc: 0, onend: null, raf: 0,
    start(el, speed, onend) { this.el = el; this.speed = speed || this.speed; this.onend = onend; this.on = true; this.paused = false; this.last = performance.now(); this.acc = 0; cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(this.tick); },
    tick: (now) => {
      const S = AutoScroll; if (!S.on) return;
      const dt = Math.min(0.5, (now - S.last) / 1000); S.last = now;
      if (!S.paused) {
        S.acc += S.speed * dt;
        const step = Math.floor(S.acc);
        if (step >= 1) { S.acc -= step; S.el.scrollTop += step; }
        if (S.el.scrollTop + S.el.clientHeight >= S.el.scrollHeight - 2) { S.paused = true; S.onend && S.onend(); }
      }
      S.raf = requestAnimationFrame(S.tick);
    },
    stop() { this.on = false; cancelAnimationFrame(this.raf); },
  };

  // ---------- The picture beside voice questions: an old man with a white beard and a staff ----------
  const SAGE_SVG = `<svg class="sage-svg" viewBox="0 0 120 120" aria-hidden="true">
    <defs><radialGradient id="sageGlow" cx="50%" cy="45%" r="55%"><stop offset="0" stop-color="#fff3d0" stop-opacity=".9"/><stop offset="1" stop-color="#e9c46a" stop-opacity="0"/></radialGradient>
    <linearGradient id="sageRobe" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a3b22"/><stop offset="1" stop-color="#2e1d10"/></linearGradient></defs>
    <circle class="sage-aura" cx="60" cy="58" r="56" fill="url(#sageGlow)"/>
    <path class="sage-staff" d="M98 118 L98 40 Q98 30 90 30 Q84 31 86 37" fill="none" stroke="#8a5a2b" stroke-width="4" stroke-linecap="round"/>
    <path d="M30 118 Q32 80 60 72 Q88 80 90 118 Z" fill="url(#sageRobe)" stroke="#b8892b" stroke-width="1.2"/>
    <path d="M60 92 v12 M55 97 h10" stroke="#e9c46a" stroke-width="2.4" stroke-linecap="round"/>
    <g class="sage-head">
      <path d="M44 44 Q44 26 60 26 Q76 26 76 44 Q76 50 74 52 L46 52 Q44 50 44 44 Z" fill="#f2d6b8" stroke="#c9a27a" stroke-width="1"/>
      <path d="M44 46 Q41 36 47 32 Q46 40 48 46 Z M76 46 Q79 36 73 32 Q74 40 72 46 Z" fill="#f4f1ea" stroke="#d8d2c4" stroke-width=".8"/>
      <path d="M49 37 Q53 35 56 37 M64 37 Q67 35 71 37" fill="none" stroke="#f4f1ea" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M50.5 41 Q53 42.5 55.5 41 M64.5 41 Q67 42.5 69.5 41" fill="none" stroke="#5a3b22" stroke-width="1.4" stroke-linecap="round"/>
      <path d="M58 43 Q60 47 62 43" fill="none" stroke="#c9a27a" stroke-width="1.2"/>
      <path class="sage-beard" d="M45 47 Q46 56 50 62 Q52 72 56 80 Q58 86 60 90 Q62 86 64 80 Q68 72 70 62 Q74 56 75 47 Q70 52 66 50 Q60 48 54 50 Q50 52 45 47 Z" fill="#f7f4ee" stroke="#d8d2c4" stroke-width="1"/>
      <path d="M53 52 Q60 49 67 52" fill="none" stroke="#e8e3d8" stroke-width="2.6" stroke-linecap="round"/>
      <ellipse class="sage-mouth" cx="60" cy="55" rx="3" ry="1" fill="#7a4a35"/>
    </g>
  </svg>`;

  window.Speech = { Player, Listener, Sage, AutoScroll, isEcho, SAGE_SVG, get canListen() { return !!SR; } };
})();
