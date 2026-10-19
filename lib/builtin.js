// Built-in Bible Helper: answers from the stored explanations with no AI and no internet.
// It finds the verse or the passages that match the question and returns the pastors' own words,
// with the pastor and chapter named for each one.
const { books, getChapter } = require('./bible');
const commentary = require('./commentary');
const search = require('./search');
const { findRefs } = require('./refs');
const { segmentFor } = require('./verses');

const NAMES = Object.fromEntries(Object.entries(commentary.AUTHORS).map(([id, a]) => [id, a.short || a]));
// The pastor a question names ("ماذا قال البابا شنوده…", "what does Fr. Malaty say…"), if any.
function namedPastor(q) {
  const t = String(q || '').toLowerCase();
  return Object.keys(commentary.AUTHORS).find(id => (commentary.AUTHORS[id].aka || []).some(w => t.includes(w))) || null;
}
const bookName = (id, lang) => { const b = books.find(x => x.id === id); return b ? b[lang] : id; };

// HTML fragment -> readable text with **bold** headings and blank lines between paragraphs.
function toText(html, max = 7000) {
  let t = html
    .replace(/<h3>([\s\S]*?)<\/h3>/g, (m, x) => `\n\n**${x.replace(/<[^>]+>/g, '').trim()}**\n`)
    .replace(/<b>([\s\S]*?)<\/b>/g, (m, x) => (x.trim() ? `**${x.trim()}**` : ''))
    .replace(/<br>/g, '\n').replace(/<\/p>/g, '\n\n').replace(/<[^>]+>/g, '')
    .replace(/\*\*\s*\*\*/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  if (t.length > max) t = t.slice(0, t.lastIndexOf('\n', max) > max * 0.6 ? t.lastIndexOf('\n', max) : max) + '\n\n[…]';
  return t;
}

// Which verse is the question about? The selected verse, or "verse 5" / "الآية 5" / "John 3:16".
function targetVerse({ question, book, chapter, verse }) {
  const all = findRefs(question);
  const refs = all.filter(r => r.verse);
  if (refs.length) return { book: refs[0].book, chapter: refs[0].chapter, verse: refs[0].verse };
  const m = question.match(/(?:\bverses?\s*|\bv\.\s*|الآية\s*|الاية\s*|آية\s*|اية\s*|عدد\s*)(\d{1,3})/i);
  // "verse 16 of John 3" / "الآية 16 من يوحنا 3": the verse number and the chapter are written apart
  if (m && all.length) return { book: all[0].book, chapter: all[0].chapter, verse: Number(m[1]) };
  if (m && book && chapter) return { book, chapter: Number(chapter), verse: Number(m[1]) };
  // the verse the reader selected, only when the question is about it ("this verse" / "هذه الآية")
  if (verse && book && chapter && /\bthis verse\b|\bthe verse\b|هذه الآية|هذه الاية|الآية دي|الاية دي/i.test(question)) return { book, chapter: Number(chapter), verse: Number(verse) };
  return null;
}

// Greetings, thanks and the like are not questions about the Bible: they get a short reply, not a search.
const norm = (s) => s.toLowerCase().replace(/[ًٌٍَُِّْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const SMALL_TALK = [
  { kind: 'thanks', re: /^(thanks?( you)?( so much| a lot| very much)?|thx|ty|شكرا( جزيلا| ليك| لك| كتير)?|متشكر|ميرسي|merci|ربنا يباركك|ربنا يخليك)( .{0,12})?$/ },
  { kind: 'bye', re: /^(bye|goodbye|good night|see you|مع السلامه|سلام|باي|تصبح علي خير)( .{0,12})?$/ },
  { kind: 'hello', re: /^(hi+|hello+|hey+|hiya|yo|good (morning|afternoon|evening)|greetings|salam|مرحبا|اهلا( وسهلا)?|اهلين|هاي|السلام عليكم|سلام عليكم|صباح الخير|صباح النور|مساء الخير|مساء النور|ازيك|ازيكم|عامل ايه|اخبارك ايه|كيف حالك)( .{0,16})?$/ },
  { kind: 'pascha', re: /^(christ is risen|christos anesti|المسيح قام|اخرستوس انستي)( .{0,12})?$/ },
  { kind: 'ack', re: /^(ok|okay|k|yes|yeah|no|nope|cool|nice|great|good|تمام|طيب|حسنا|ماشي|اوكي|اوك|نعم|ايوه|لا|حلو|جميل)$/ },
  { kind: 'who', re:/^(who are you|what are you|what can you do|help|مين انت|من انت|انت مين|بتعمل ايه|ماذا تفعل|مساعده)( .{0,12})?$/ },
];
function smallTalk(question, L) {
  const q = norm(question); if (!q) return null;
  const hit = SMALL_TALK.find(s => s.re.test(q)); if (!hit) return null;
  const ask = L === 'ar'
    ? 'اسأل عن آية أو أصحاح أو موضوع، مثلًا: «اشرح يوحنا 3: 16» أو «ما معنى أنا هو الكرمة الحقيقية؟»'
    : 'Ask about a verse, a chapter or a subject, for example: "Explain John 3:16" or "What does I am the true vine mean?"';
  if (hit.kind === 'thanks') return L === 'ar' ? 'العفو. ' + ask : 'You are welcome. ' + ask;
  if (hit.kind === 'bye') return L === 'ar' ? 'مع السلامة.' : 'Goodbye.';
  if (hit.kind === 'pascha') return L === 'ar' ? 'بالحقيقة قام.' : 'Truly He is risen.';
  return ask;
}

// author: the pastor whose explanation the reader is asking about (his words come first).
// voice: the answer is spoken, so it is shorter (fewer, shorter passages) and is only the answer:
// no opening line and no headings (the sources still come back with it).
// A written answer is kept short too: each pastor's explanation of a verse is cut at a paragraph after ~1100 letters,
// and a general question gets at most three passages, one per pastor and chapter.
// full: the whole explanation of a verse (what an AI engine is given to read).
function answer({ question, book, chapter, verse, lang, author, voice = false, full = false }) {
  const focus = author || namedPastor(question);
  const L = lang === 'en' ? 'en' : 'ar';
  const parts = []; const sources = [];
  const say = (ar, en) => (L === 'ar' ? ar : en);
  const st = smallTalk(question, L);
  if (st) return { text: st, sources: [] };

  const tv = targetVerse({ question, book, chapter, verse });
  if (tv && getChapter(tv.book, tv.chapter)) {
    const ref = `${bookName(tv.book, L)} ${tv.chapter}:${tv.verse}`;
    const vtext = getChapter(tv.book, tv.chapter).verses[tv.verse - 1];
    if (vtext && !voice) parts.push(`**${ref}** — ${L === 'ar' ? vtext.ar : vtext.en}`);
    for (const author of Object.keys(NAMES).sort((a, b) => (b === focus) - (a === focus))) {
      // each language from its own edition only: Arabic and English are never mixed
      const rec = commentary.read(L, author, tv.book, tv.chapter);
      const seg = rec && segmentFor(rec, tv.verse);
      if (!seg) continue;
      if (voice && sources.length >= 2) break;
      if (!full && sources.length >= 3) break; // three pastors at most (the one being read comes first)
      const span = seg.verses[0] === seg.verses[1] ? `${seg.verses[0]}` : `${seg.verses[0]}-${seg.verses[1]}`;
      parts.push(voice ? toText(seg.html, 900) : `**${NAMES[author][L]} · ${bookName(tv.book, L)} ${tv.chapter}:${span}**\n${toText(seg.html, full ? 7000 : 1100)}`);
      sources.push({ author, book: tv.book, chapter: tv.chapter, why: 'verse' });
    }
    if (sources.length) return { text: parts.join('\n\n'), sources };
  }

  // General question: the best matching passages (in the question's language first, then the other one).
  const read = (lg, a, b, c) => commentary.read(lg, a, b, c);
  let hits = search.passages(question, { lang: L, limit: voice ? 2 : 6, read });
  // Asked from under one pastor's explanation: his matching passages come first.
  // (asked by name: his matching passages in any book)
  if (focus) {
    const only = author && book && chapter != null ? { author, book, chapter } : { author: focus };
    const mine = search.passages(question, { lang: L, limit: 2, read, only });
    hits = mine.concat(hits.filter(h => !mine.some(m => m.html === h.html)));
  }
  // Prefer passages from the chapter the reader has open when they match the question.
  const here = (h) => (h.book === book && h.chapter === Number(chapter) ? 2 : 0) + (h.author === focus ? 1 : 0);
  if (book && chapter != null) hits.sort((a, b) => here(b) - here(a) || b.score - a.score);
  // one passage per pastor and chapter, three at most (two when spoken)
  hits = hits.filter((h, i) => hits.findIndex(x => x.author === h.author && x.book === h.book && x.chapter === h.chapter) === i).slice(0, voice ? 2 : 3);
  if (!hits.length) {
    return {
      text: say('لم أجد تفسيرًا يجيب عن هذا. جرّب كلمات أخرى، أو اذكر الآية، مثلًا: «اشرح يوحنا 3: 16».',
        'I could not find an explanation that answers this. Try other words, or name the verse, for example: "Explain John 3:16".'),
      sources: [],
    };
  }
  for (const h of hits) {
    const label = `${NAMES[h.author][L]} · ${bookName(h.book, L)} ${h.chapter === 0 ? (L === 'ar' ? '(مقدمة السفر)' : '(introduction)') : h.chapter}`;
    parts.push(voice ? toText(h.html, 700) : `**${label}**\n${toText(h.html, 1200)}`);
    if (!sources.some(s => s.author === h.author && s.book === h.book && s.chapter === h.chapter)) sources.push({ author: h.author, book: h.book, chapter: h.chapter, why: 'search' });
  }
  return { text: parts.join('\n\n'), sources };
}

module.exports = { answer, toText, targetVerse };
