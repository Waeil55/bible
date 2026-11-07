// The phone's copy of the website's data layer (tools/static/static-api.js): it runs the server's own modules
// (bundled by scripts/build-engine.js) over the data files, for the Bible Helper's answers, the verse explanations,
// the daily readings of any date, the Synaxarium of any day and Bible search. No server is needed.
import { fetch as expoFetch } from 'expo/fetch';

import { enc, getJSON } from '../lib/api';
import { CONFIG } from '../lib/config';
import type { AppConfig, Book, Chapter, Lang, Readings, Synaxarium, VerseExplanation } from '../lib/types';
import modules from './modules.generated';

type Mod = Record<string, any>;

const lng = (l: string | undefined): Lang => (l === 'en' ? 'en' : 'ar');

let config: AppConfig | null = null;
let books: Book[] | null = null;
let booted: Promise<void> | null = null;
const chapters = new Map<string, Chapter>();
const comms = new Map<string, any>();
let searchDocs: any = null;

const plain = (html: string): string =>
  html.replace(/<br>/g, '\n').replace(/<\/(p|h3)>/g, '\n\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();

const bibleStub = {
  books: [] as Book[],
  getBook: (id: string) => bibleStub.books.find((b) => b.id === id) || null,
  getChapter: (id: string, c: number) => chapters.get(id + '.' + c) || null,
  publicBooks: () => bibleStub.books,
};
const commStub = {
  AUTHORS: {} as Record<string, unknown>,
  read: (lang: string, author: string, book: string, c: number) => {
    const m = comms.get(book + '.' + Number(c));
    const r = m && m[author] && m[author][lng(lang)];
    if (r && r.text == null) r.text = plain(r.html || '');
    return r || null;
  },
  fingerprint: () => (searchDocs ? searchDocs.fingerprint : ''),
  allArabic: function* () {},
  allEnglish: function* () {},
};
const fsStub = {
  existsSync: () => false,
  readFileSync: () => {
    throw new Error('no files here');
  },
  writeFileSync: () => {},
  statSync: () => ({ mtimeMs: 0 }),
  readdirSync: () => [],
};
class Anthropic {
  static BadRequestError = class extends Error {};
  constructor() {
    throw Object.assign(new Error('Claude is not available in the app'), { code: 'NO_API_KEY' });
  }
}
const processStub = { env: {} as Record<string, string | undefined> };
const stubs: Record<string, unknown> = {
  fs: fsStub,
  path: { join: (...a: string[]) => a.join('/') },
  './bible': bibleStub,
  './commentary': commStub,
  '@anthropic-ai/sdk': Anthropic,
};
const loaded: Record<string, { exports: unknown }> = {};
function req(name: string): any {
  if (name in stubs) return stubs[name];
  if (!loaded[name]) {
    const factory = modules[name];
    if (!factory) throw new Error(`engine: module ${name} is not bundled`);
    const m = { exports: {} as unknown };
    loaded[name] = m;
    factory(m, m.exports, req, '', processStub);
  }
  return loaded[name].exports;
}

async function commFile(book: string, c: number): Promise<any> {
  const k = book + '.' + Number(c);
  if (!comms.has(k)) {
    const f = await getJSON<any>(`commentary/${enc(book)}/${Number(c)}.json`);
    if (!f) return null;
    comms.set(k, f);
    if (comms.size > 60) {
      const first = comms.keys().next().value;
      if (first !== undefined) comms.delete(first);
    }
  }
  return comms.get(k);
}
async function chapterFile(book: string, c: number): Promise<Chapter | null> {
  const k = book + '.' + Number(c);
  if (!chapters.has(k)) {
    const f = await getJSON<Chapter>(`chapter/${enc(book)}/${Number(c)}.json`);
    if (!f) return null;
    chapters.set(k, f);
    if (chapters.size > 80) {
      const first = chapters.keys().next().value;
      if (first !== undefined) chapters.delete(first);
    }
  }
  return chapters.get(k) || null;
}

async function searchFor(q: string): Promise<Mod | null> {
  if (!searchDocs) {
    const docs = await getJSON<any>('search/docs.json');
    if (!docs) return null;
    docs.postings = {};
    searchDocs = docs;
    req('./search').__setIndex(searchDocs);
  }
  const s = req('./search');
  const shardOf = (t: string) => {
    let h = 0;
    for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0;
    return h % searchDocs.shards;
  };
  const need = [...new Set((s.__queryTerms(q) as string[]).map(shardOf))];
  const parts = await Promise.all(need.map((i) => getJSON<Record<string, unknown>>(`search/t/${i}.json`).catch(() => null)));
  for (const p of parts) if (p) Object.assign(searchDocs.postings, p);
  return s;
}

const verseLists: Record<string, Promise<{ b: string; c: number; v: number; t: string }[]>> = {};
const answerSource = {
  chapter: (b: string, c: number) => chapterFile(b, c),
  verses: (l: string) =>
    (verseLists[l] =
      verseLists[l] ||
      getJSON<[string, string, string[][]][]>(`bible-text/${lng(l)}.json`)
        .then((all) => {
          const out: { b: string; c: number; v: number; t: string }[] = [];
          for (const [b, , chs] of all || []) chs.forEach((vs, ci) => vs.forEach((t, vi) => { if (t) out.push({ b, c: ci + 1, v: vi + 1, t }); }));
          return out;
        })
        .catch(() => {
          delete verseLists[l];
          return [];
        })),
  commentary: async (l: string, a: string, b: string, c: number) => {
    await commFile(b, c);
    return commStub.read(l, a, b, c);
  },
  passages: async (q: string, o: any) => {
    const s = await searchFor(q);
    if (!s) return [];
    const top = s.query(q, { limit: o.chapters || 6, lang: o.lang }) as { book: string; chapter: number }[];
    await Promise.all(top.map((d) => commFile(d.book, d.chapter)));
    return s.passages(q, { ...o, read: commStub.read });
  },
  dict: (l: string) => getJSON(`dictionary/${lng(l)}.json`),
  dictEntry: (l: string, id: string) => getJSON(`dictionary/${lng(l)}/${enc(id)}.json`),
  dictMeta: (l: string) => getJSON(`dictionary-index/${lng(l)}/meta.json`),
  dictShard: (l: string, i: number) => getJSON(`dictionary-index/${lng(l)}/${i}.json`),
  libCatalog: (l: string) => getJSON(`library/${lng(l)}/catalog.json`),
  libMeta: (l: string) => getJSON(`library/${lng(l)}/index/meta.json`),
  libShard: (l: string, i: number) => getJSON(`library/${lng(l)}/index/${i}.json`),
  libBook: (l: string, id: string) => getJSON(`library/${lng(l)}/${enc(id)}/book.json`),
  libChapter: (l: string, id: string, n: number) => getJSON(`library/${lng(l)}/${enc(id)}/${Number(n)}.json`),
};

/** Loads the book list and the pastors' names, then the modules (they build their book-name tables when loaded). */
export function boot(): Promise<void> {
  if (!booted) {
    booted = (async () => {
      const [cfg, bks] = await Promise.all([getJSON<AppConfig>('config.json'), getJSON<Book[]>('books.json')]);
      if (!cfg || !bks) throw new Error('The Bible data could not be loaded. Check the connection and try again.');
      config = cfg;
      books = bks;
      bibleStub.books.splice(0, bibleStub.books.length, ...bks);
      Object.assign(commStub.AUTHORS, cfg.authors || {});
      req('./answer').setSource(answerSource);
    })().catch((e) => {
      booted = null;
      throw e;
    });
  }
  return booted;
}

export const getBooks = (): Book[] => books || [];
export const getConfig = (): AppConfig | null => config;
export const bookById = (id: string): Book | undefined => (books || []).find((b) => b.id === id);
export const authorName = (id: string, lang: Lang): string => {
  const a = config?.authors?.[id];
  return a ? (a.short ? a.short[lang] : a[lang]) : id;
};

export const loadChapter = (book: string, c: number) => chapterFile(book, c);

/** Each pastor's explanation of one verse (the part of the chapter's explanation that covers it). */
export async function verseExplanations(book: string, c: number, v: number): Promise<VerseExplanation[]> {
  await boot();
  const cm = await commFile(book, c);
  if (!cm) return [];
  const { segmentFor } = req('./verses');
  return Object.keys(commStub.AUTHORS)
    .filter((a) => cm[a])
    .map((a) => {
      const { ar, en } = cm[a];
      return {
        author: a,
        source: ar ? ar.source : null,
        ar: ar ? segmentFor(ar, v) : null,
        en: en ? segmentFor(en, v) : null,
        enSource: en ? { source: en.source, sourceName: en.sourceName } : null,
        hasChapter: { ar: Boolean(ar), en: Boolean(en) },
      };
    });
}

/** Every pastor's explanation of a whole chapter (0 = the book's introduction). */
export async function chapterExplanations(book: string, c: number) {
  await boot();
  const cm = await commFile(book, c);
  if (!cm) return [];
  return Object.keys(commStub.AUTHORS)
    .filter((a) => cm[a] && cm[a].ar)
    .map((a) => ({ author: a, ar: cm[a].ar, en: cm[a].en || null }));
}

/** Where a point of an answer comes from: a pastor's explanation, a Bible verse, a dictionary entry or a library book. */
export type HelperSource =
  | { kind?: undefined; author: string; book: string; chapter: number; verse?: number }
  | { kind: 'bible'; book: string; chapter: number; verse?: number }
  | { kind: 'dict'; lang: Lang; id: string; title: string }
  | { kind: 'library'; lang: Lang; id: string; n?: number; title: string; by?: string };
export interface HelperAnswer {
  text: string;
  sources: HelperSource[];
  engine: string;
  /** questions the reader may want to ask next (from the helper server's AI) */
  next?: string[];
  /** the connection was lost for good before the answer was finished: these are the words that came */
  cut?: boolean;
}

/**
 * What the helper server is doing before the words come: being reached (a server waking from sleep, or a slow line),
 * finding the verses, reading the pastors, writing.
 */
export type HelperStep = 'wake' | 'search' | 'read' | 'write';
/** How the reader wants answers: plain words, the usual answer, or a fuller study. */
export type AnswerStyle = 'simple' | 'normal' | 'deep';

type AskInput = {
  question: string; book?: string; chapter?: number; verse?: number | null; lang?: Lang; author?: string; history?: { role: string; content: string }[]; geminiKey?: string;
  /** false: never ask the helper server (the reader did not allow it, lib/consent.ts) */
  server?: boolean;
  /** the page the reader has open (lib/page.ts), so "explain this" is understood */
  page?: { title: string; text?: string };
  style?: AnswerStyle;
  onStatus?: (step: HelperStep) => void;
  /** the reader stopped the answer: nothing more is read, and the phone does not answer instead */
  signal?: AbortSignal;
};

// On a slow or unsteady line: the waits before asking again after the connection drops, how long a silent connection
// is given (the server sends a line at least every 10 s), how long the first reply may take (a free server waking from
// sleep takes about a minute), and when to stop trying.
const RETRY_WAITS = [1000, 2000, 4000, 6000, 8000];
const QUIET_MS = 30000;
const FIRST_REPLY_MS = 90000;
const GIVE_UP_MS = 4 * 60000;

/**
 * The answer written by the AI on the helper server (server.js /api/ask, EXPO_PUBLIC_HELPER_URL), whose key never
 * leaves that server. null when the server cannot be reached or does not answer, so the phone answers by itself.
 * The question goes with an id: when the connection drops (a weak signal, a change of network), it is asked again
 * with the id and the number of events already here, and the server sends the rest of the same answer (helper/server.js
 * runs), so a bad line costs a pause, not the answer. If the line never comes back, the words that came are kept (cut).
 */
async function askServer(q: AskInput, onDelta?: (text: string) => void): Promise<HelperAnswer | null> {
  if (!CONFIG.helperUrl) return null;
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  const body = { question: q.question, book: q.book, chapter: q.chapter, verse: q.verse, lang: q.lang, author: q.author, history: q.history || [], page: q.page, style: q.style && q.style !== 'normal' ? q.style : undefined, id };
  const started = Date.now();
  let events = 0;
  let text = '';
  let reached = false;
  let fin: { sources?: HelperSource[]; engine?: string; next?: string[] } | null = null;
  let failed = false;
  const take = (line: string) => {
    if (!line.startsWith('data:')) return; // (": ·" lines only say the server is still there)
    const ev = JSON.parse(line.slice(5));
    // the server was restarted and no longer had this answer: it is written again from the start
    if (ev.type === 'restart') {
      events = 0;
      text = '';
      onDelta?.('');
      return;
    }
    events++;
    if (ev.type === 'delta') {
      text += ev.text;
      onDelta?.(text);
    } else if (ev.type === 'status') q.onStatus?.(ev.step);
    else if (ev.type === 'done') fin = ev;
    else if (ev.type === 'error') failed = true;
  };
  // one try: 'end' (the answer, or the server's own error), 'again' (the line dropped or went silent), 'stop'
  const once = async (): Promise<'end' | 'again' | 'stop'> => {
    const ctrl = new AbortController();
    const stop = () => ctrl.abort();
    q.signal?.addEventListener('abort', stop);
    let quiet: ReturnType<typeof setTimeout> | undefined;
    const silence = (ms: number) => {
      clearTimeout(quiet);
      quiet = setTimeout(() => ctrl.abort(), ms);
    };
    // nothing yet after a few seconds: the reader is told the helper is being reached
    const waking = events ? undefined : setTimeout(() => q.onStatus?.('wake'), 3500);
    silence(reached ? QUIET_MS : FIRST_REPLY_MS);
    try {
      const res = await expoFetch(`${CONFIG.helperUrl}/api/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(q.geminiKey ? { 'x-gemini-key': q.geminiKey } : {}) },
        body: JSON.stringify({ ...body, resume: events }),
        signal: ctrl.signal,
      });
      clearTimeout(waking);
      // a refusal (too many questions, a bad request): the phone answers instead; a server starting up: again
      if (res.status >= 400 && res.status < 500) return 'end';
      if (!res.ok || !res.body) return 'again';
      // a server that cannot take an answer up again (an older one) writes it anew: so do the words here
      if (events && res.headers.get('x-resumable') !== '1') take(`data:${JSON.stringify({ type: 'restart' })}`);
      reached = true;
      silence(QUIET_MS);
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        silence(QUIET_MS);
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          take(buf.slice(0, i).trim());
          buf = buf.slice(i + 1);
        }
      }
      take(buf.trim());
      return fin || failed ? 'end' : 'again';
    } catch {
      return q.signal?.aborted ? 'stop' : 'again';
    } finally {
      clearTimeout(quiet);
      clearTimeout(waking);
      q.signal?.removeEventListener('abort', stop);
    }
  };
  for (let n = 0; ; n++) {
    const r = await once();
    if (r !== 'again' || n >= RETRY_WAITS.length || Date.now() - started > GIVE_UP_MS) {
      if (r === 'stop' || failed) return null;
      break;
    }
    await new Promise((ok) => setTimeout(ok, RETRY_WAITS[n]));
    if (q.signal?.aborted) return null;
  }
  const done = fin as { sources?: HelperSource[]; engine?: string; next?: string[] } | null;
  if (done && text.trim()) return { text: text.trim(), sources: done.sources || [], engine: done.engine || 'server', next: Array.isArray(done.next) ? done.next.filter((s) => typeof s === 'string').slice(0, 3) : [] };
  return text.trim() ? { text: text.trim(), sources: [], engine: 'server', next: [], cut: true } : null;
}

/**
 * The Bible Helper. With a helper server set up, its AI writes the answer from the stored explanations and verses;
 * otherwise (or offline) the answer comes from the stored explanations on the phone. Streamed through onDelta.
 */
/** Whether the helper server can paint a picture for shared verses (with its key, or the free AI Horde). */
let health: Promise<{ images?: boolean; imagesFast?: boolean; tools?: boolean; voice?: boolean } | null> | null = null;
function helperHealth() {
  if (!CONFIG.helperUrl) return Promise.resolve(null);
  health =
    health ||
    expoFetch(`${CONFIG.helperUrl}/health`)
      .then((r) => r.json() as Promise<{ images?: boolean; imagesFast?: boolean; tools?: boolean; voice?: boolean }>)
      .catch(() => {
        health = null; // asleep or offline: asked again next time
        return null;
      });
  return health;
}
export function picturesAvailable(): Promise<boolean> {
  return helperHealth().then((h) => Boolean(h && h.images));
}
/** Whether the helper server reads aloud with a human voice (its key may use a voice model). */
export function voiceAvailable(): Promise<boolean> {
  return helperHealth().then((h) => Boolean(h && h.voice));
}
/** The address of these words read aloud by the helper's human voice (an mp3 to play). */
export async function speechUrl(text: string, lang: Lang, signal?: AbortSignal): Promise<string> {
  const res = await expoFetch(`${CONFIG.helperUrl}/api/speech`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, lang }), signal });
  const j = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !j.url) throw new Error(j.error || `speech ${res.status}`);
  return CONFIG.helperUrl + j.url;
}
/** Whether the AI study tools (quiz, related verses, search by meaning) can be used: a helper with an AI engine. */
export function toolsAvailable(): Promise<boolean> {
  return helperHealth().then((h) => Boolean(h && h.tools));
}

/**
 * A picture painted by the helper's AI for these verses (English words and reference), as a data address. With the
 * server's own image model it comes in seconds; otherwise it waits its turn on the free AI Horde (onWait says how long).
 */
export async function makePicture(text: string, ref: string, onWait?: (w: { queue: number; wait: number }) => void, signal?: AbortSignal): Promise<string> {
  const res = await expoFetch(`${CONFIG.helperUrl}/api/image`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, ref }), signal });
  const j = (await res.json().catch(() => ({}))) as { image?: string; job?: string; error?: string };
  if (!res.ok) throw new Error(j.error || `picture ${res.status}`);
  if (j.image) return j.image;
  if (!j.job) throw new Error('picture: nothing came back');
  // asked every 4 seconds, for at most 8 minutes
  for (let i = 0; i < 120; i++) {
    await new Promise((ok) => setTimeout(ok, 4000));
    if (signal?.aborted) throw new Error('stopped');
    const r = await expoFetch(`${CONFIG.helperUrl}/api/image/${j.job}`, { signal });
    const c = (await r.json().catch(() => ({}))) as { done?: boolean; image?: string; queue?: number; wait?: number; error?: string };
    if (!r.ok) throw new Error(c.error || `picture ${r.status}`);
    if (c.done && c.image) return c.image;
    onWait?.({ queue: c.queue || 0, wait: c.wait || 0 });
  }
  throw new Error('picture: took too long');
}

/** The study tools of the helper server's AI (helper/server.js /api/tool). Errors carry a message to show. */
async function helperTool<T>(body: Record<string, unknown>): Promise<T> {
  if (!CONFIG.helperUrl) throw new Error('no helper');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 90000);
  try {
    const res = await expoFetch(`${CONFIG.helperUrl}/api/tool`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctrl.signal });
    const j = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (!res.ok) throw new Error(j.error || `helper ${res.status}`);
    return j;
  } finally {
    clearTimeout(timer);
  }
}
export interface QuizQuestion { q: string; options: string[]; answer: number; verse: number; why: string }
export interface FoundVerse { book: string; chapter: number; verse: number; text: string; why: string }
/** Five questions on a chapter, each answered by one of its verses (another seed: other questions). */
export const chapterQuiz = (book: string, chapter: number, lang: Lang, seed = 0) => helperTool<{ questions: QuizQuestion[] }>({ kind: 'quiz', book, chapter, lang, seed }).then((j) => j.questions);
/** The verses most closely related to one verse, each with why. */
export const relatedVerses = (book: string, chapter: number, verse: number, lang: Lang) => helperTool<{ verses: FoundVerse[] }>({ kind: 'related', book, chapter, verse, lang }).then((j) => j.verses);
/** Verses about what the reader describes in their own words ("I am afraid of the future"). */
export const versesByMeaning = (query: string, lang: Lang) => helperTool<{ verses: FoundVerse[] }>({ kind: 'meaning', query, lang }).then((j) => j.verses);

/**
 * Wakes the helper server early: a free server sleeps after about 15 minutes unused and takes up to a minute to start.
 * Called when the app opens or comes back, and when the helper is shown (at most once in five minutes).
 */
let wokenAt = 0;
export function wakeHelper(): void {
  if (!CONFIG.helperUrl || Date.now() - wokenAt < 5 * 60 * 1000) return;
  wokenAt = Date.now();
  health = null;
  void expoFetch(`${CONFIG.helperUrl}/health`).catch(() => {
    wokenAt = 0;
  });
}

export async function ask(q: AskInput, onDelta?: (text: string) => void): Promise<HelperAnswer> {
  const remote = q.server === false ? null : await askServer(q, onDelta);
  if (remote) return remote;
  if (q.signal?.aborted) return { text: '', sources: [], engine: 'stopped' };
  onDelta?.('');
  await boot();
  const question = q.question.trim().slice(0, 4000);
  const lang: Lang = q.lang || (/[؀-ۿ]/.test(question) ? 'ar' : 'en');
  const builtin = req('./builtin');
  if (q.book && q.chapter != null) await chapterFile(q.book, q.chapter).catch(() => null);
  const tv = builtin.targetVerse({ question, book: q.book, chapter: q.chapter, verse: q.verse });
  const want: [string, number][] = [];
  if (q.book && q.chapter != null) want.push([q.book, Number(q.chapter)]);
  if (tv) {
    want.push([tv.book, tv.chapter]);
    await chapterFile(tv.book, tv.chapter);
  }
  if (q.geminiKey) {
    for (const r of req('./refs').findRefs(question).slice(0, 4)) want.push([r.book, r.chapter]);
    const s = await searchFor(question);
    if (s) for (const l of new Set(['ar', lang])) for (const d of s.query(question, { limit: 12, lang: l })) want.push([d.book, d.chapter]);
  }
  await Promise.all(want.map(([b, c]) => commFile(b, c)));
  // A question about suicide, self-harm or abuse: the same fixed message as the helper's comes first (lib/safety.js).
  const crisis = req('./safety').crisis(question);
  let text = crisis ? `${req('./safety').message(crisis, lang)}\n\n---\n\n` : '';
  if (text) onDelta?.(text);
  const r = await req('./ai').answer(
    { question, book: q.book, chapter: q.chapter, verse: q.verse, lang, author: q.author, voice: false, history: q.history || [], geminiKey: q.geminiKey || undefined },
    (t: string) => {
      text += t;
      onDelta?.(text);
    },
  );
  return { text: crisis ? text : r.text || text, sources: r.sources || [], engine: r.engine || 'builtin' };
}

// ---------- Bible search (whole text, in Arabic or English) ----------
const normAr = (s: string) => s.replace(/[ً-ٰٟـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
const normEn = (s: string) => s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ');
interface IxVerse { book: string; testament: string; chapter: number; verse: number; text: string; n: string }
const verseIx: Record<string, Promise<IxVerse[]>> = {};
function verseIndex(l: Lang): Promise<IxVerse[]> {
  if (!verseIx[l]) {
    verseIx[l] = getJSON<[string, string, string[][]][]>(`bible-text/${l}.json`).then((all) => {
      const out: IxVerse[] = [];
      const norm = l === 'ar' ? normAr : normEn;
      for (const [book, testament, chs] of all || []) chs.forEach((vs, ci) => vs.forEach((text, vi) => out.push({ book, testament, chapter: ci + 1, verse: vi + 1, text, n: ' ' + norm(text || '') + ' ' })));
      return out;
    });
    verseIx[l].catch(() => delete verseIx[l]);
  }
  return verseIx[l];
}
export interface SearchHit { book: string; chapter: number; verse: number; text: string }
export async function searchBible(q: string, lang: Lang, testament: string | null, limit = 200): Promise<{ total: number; lang: Lang; results: SearchHit[] }> {
  const isAr = /[؀-ۿ]/.test(q) || lang === 'ar';
  const norm = isAr ? normAr : normEn;
  const phrases = [...q.matchAll(/"([^"]+)"|«([^»]+)»/g)].map((m) => norm(m[1] || m[2]).trim()).filter(Boolean);
  const words = norm(q.replace(/"[^"]+"|«[^»]+»/g, ' ')).split(/\s+/).filter((w) => w.length > 1);
  const l: Lang = isAr ? 'ar' : 'en';
  if (!words.length && !phrases.length) return { total: 0, lang: l, results: [] };
  const results: SearchHit[] = [];
  let total = 0;
  for (const v of await verseIndex(l)) {
    if (testament && v.testament !== testament) continue;
    if (!words.every((w) => v.n.includes(w)) || !phrases.every((p) => v.n.includes(p))) continue;
    total++;
    if (results.length < limit) results.push({ book: v.book, chapter: v.chapter, verse: v.verse, text: v.text });
  }
  return { total, lang: l, results };
}

/** Explanations that best match a question or words (chapter level). */
export async function searchExplanations(q: string, lang: Lang, limit = 20) {
  await boot();
  const s = await searchFor(q);
  return s ? (s.query(q, { limit, lang }) as { author: string; book: string; chapter: number; score: number }[]) : [];
}

// ---------- Coptic calendar, daily readings, Synaxarium ----------
const todayParts = () => {
  const t = new Date();
  return { y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate() };
};
export const coptic = () => req('./coptic');

export async function readings(lang: Lang, date?: string): Promise<Readings> {
  await boot();
  const C = coptic();
  const l = lng(lang);
  const g = (date && C.parseIso(date)) || todayParts();
  const iso: string = C.iso(g);
  const idx = await getJSON<{ range: { from: string; to: string }; days: Record<string, { key: string; r: number }> }>(`katameros/${l}/index.json`);
  if (idx && idx.days[iso]) {
    const f = await getJSON<Readings>(`katameros/${l}/${iso}.json`);
    if (f) return f;
  }
  const c = C.toCoptic(g);
  const out: Readings = {
    date: iso, weekday: C.weekday(g), coptic: { ...c, month: C.MONTHS[l][c.m - 1] },
    prev: C.iso(C.addDays(g, -1)), next: C.iso(C.addDays(g, 1)), range: idx ? idx.range : null, approx: null, title: '', items: [],
  };
  if (!idx) return out;
  // a date outside the downloaded years: the readings of the same Coptic day (the same weekday when possible)
  const same = Object.keys(idx.days).filter((d) => d !== iso && idx.days[d].r && idx.days[d].key === C.key(c));
  const from = same.find((d) => C.weekday(C.parseIso(d)) === C.weekday(g)) || same[0] || null;
  const f = from ? await getJSON<Readings>(`katameros/${l}/${from}.json`) : null;
  return f ? { ...out, approx: from, title: f.title, items: f.items } : out;
}

export async function synaxarium(lang: Lang, at: { date?: string; m?: number; d?: number }): Promise<Synaxarium | null> {
  await boot();
  const C = coptic();
  const l = lng(lang);
  const g = (at.date && C.parseIso(at.date)) || todayParts();
  const c = at.m && at.d ? { m: at.m, d: at.d } : C.toCoptic(g);
  const max = (mm: number) => (mm === 13 ? 6 : 30);
  if (!(c.m >= 1 && c.m <= 13 && c.d >= 1 && c.d <= max(c.m))) return null;
  const step = (k: number) => {
    let mm = c.m;
    let dd = c.d + k;
    if (dd < 1) { mm = mm === 1 ? 13 : mm - 1; dd = max(mm); } else if (dd > max(mm)) { mm = mm === 13 ? 1 : mm + 1; dd = 1; }
    return { m: mm, d: dd };
  };
  const s = await getJSON<{ heading: string; intro: string; saints: Synaxarium['saints'] }>(`synaxarium/${l}/${C.key(c)}.json`);
  const y = C.toCoptic(g).y;
  const civil = c.m === 13 && c.d > C.monthDays(y, 13) ? null : C.iso(C.fromCoptic({ y, ...c }));
  const cc = civil ? { ...c, y } : c;
  return {
    coptic: { ...cc, month: C.MONTHS[l][cc.m - 1] }, date: civil, prev: step(-1), next: step(1), months: C.MONTHS[l],
    heading: s ? s.heading : '', intro: s ? s.intro : '', saints: s ? s.saints : [],
  };
}

export const todayIso = (): string => coptic().iso(todayParts());
