// Built-in Bible Helper: answers with no AI and no internet. A question gets its answer first, quoted from the stored
// texts (the Bible, the pastors' explanations, the Bible dictionary, the church books), with where each sentence comes
// from (lib/answer.js); greetings and thanks get a short reply. verseNotes gives an AI engine the pastors' whole
// explanation of a verse to read.
const { books, getChapter } = require('./bible');
const commentary = require('./commentary');
const { segmentFor } = require('./verses');
const answerer = require('./answer');

const NAMES = () => Object.fromEntries(Object.entries(commentary.AUTHORS).map(([id, a]) => [id, a.short || a]));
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

// Greetings, thanks and the like are not questions about the Bible: they get a short reply, not a search.
const norm = (s) => s.toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const SMALL_TALK = [
  { kind: 'thanks', re: /^(thanks?( you)?( so much| a lot| very much)?|thx|ty|شكرا( جزيلا| ليك| لك| كتير)?|متشكر|ميرسي|merci|ربنا يباركك|ربنا يخليك)( .{0,12})?$/ },
  { kind: 'bye', re: /^(bye|goodbye|good night|see you|مع السلامه|سلام|باي|تصبح علي خير)( .{0,12})?$/ },
  { kind: 'hello', re: /^(hi+|hello+|hey+|hiya|yo|good (morning|afternoon|evening)|greetings|salam|مرحبا|اهلا( وسهلا)?|اهلين|هاي|السلام عليكم|سلام عليكم|صباح الخير|صباح النور|مساء الخير|مساء النور|ازيك|ازيكم|عامل ايه|اخبارك ايه|كيف حالك)( .{0,16})?$/ },
  { kind: 'pascha', re: /^(christ is risen|christos anesti|المسيح قام|اخرستوس انستي)( .{0,12})?$/ },
  { kind: 'ack', re: /^(ok|okay|k|yes|yeah|no|nope|cool|nice|great|good|تمام|طيب|حسنا|ماشي|اوكي|اوك|نعم|ايوه|لا|حلو|جميل)$/ },
  { kind: 'who', re: /^(who are you|what are you|what can you do|help|مين انت|من انت|انت مين|بتعمل ايه|ماذا تفعل|مساعده)( .{0,12})?$/ },
];
function smallTalk(question, L) {
  const q = norm(question); if (!q) return null;
  const hit = SMALL_TALK.find(s => s.re.test(q)); if (!hit) return null;
  const ask = L === 'ar'
    ? 'اسأل عن آية أو أصحاح أو موضوع، مثلًا: «اشرح يوحنا 3: 16» أو «من كاتب الرسالة إلى العبرانيين؟»'
    : 'Ask about a verse, a chapter or a subject, for example: "Explain John 3:16" or "Who wrote the Epistle to the Hebrews?"';
  if (hit.kind === 'thanks') return L === 'ar' ? 'العفو. ' + ask : 'You are welcome. ' + ask;
  if (hit.kind === 'bye') return L === 'ar' ? 'مع السلامة.' : 'Goodbye.';
  if (hit.kind === 'pascha') return L === 'ar' ? 'بالحقيقة قام.' : 'Truly He is risen.';
  return ask;
}

// The pastors' whole explanation of a verse, each in the question's language (what an AI engine is given to read).
// at: this exact verse ({ book, chapter, verse }) instead of the one the question names
function verseNotes({ question, book, chapter, verse, lang, author, at }) {
  const tv = at || answerer.targetVerse({ question, book, chapter, verse });
  if (!tv || !getChapter(tv.book, tv.chapter)) return '';
  const L = lang === 'en' ? 'en' : 'ar'; const N = NAMES(); const focus = author || namedPastor(question);
  const vtext = getChapter(tv.book, tv.chapter).verses[tv.verse - 1];
  const parts = vtext ? [`**${bookName(tv.book, L)} ${tv.chapter}:${tv.verse}** — ${vtext[L]}`] : [];
  for (const a of Object.keys(N).sort((x, y) => (y === focus) - (x === focus))) {
    let rec = commentary.read(L, a, tv.book, tv.chapter);
    let seg = rec && segmentFor(rec, tv.verse);
    // no explanation of this verse in English: the pastor's Arabic, for the AI to give faithfully in English
    let other = false;
    if (!seg && L === 'en') { rec = commentary.read('ar', a, tv.book, tv.chapter); seg = rec && segmentFor(rec, tv.verse); other = Boolean(seg); }
    if (!seg) continue;
    const span = seg.verses[0] === seg.verses[1] ? `${seg.verses[0]}` : `${seg.verses[0]}-${seg.verses[1]}`;
    parts.push(`**${N[a][L]} · ${bookName(tv.book, L)} ${tv.chapter}:${span}${other ? ' (his Arabic text)' : ''}**\n${toText(seg.html, 7000)}`);
  }
  return parts.length > 1 ? parts.join('\n\n') : '';
}

// The built-in answer. author: the pastor whose explanation the reader is asking about (his words come first).
// voice: the answer is spoken, so it is only the answer, short, with no headings (the sources still come back with it).
async function answer({ question, book, chapter, verse, lang, author, voice = false, trace, history = [] }) {
  const L = lang === 'en' ? 'en' : 'ar';
  const st = smallTalk(question, L);
  if (st) return { text: st, sources: [] };
  // "فسر" / "explain more" after a question about a verse: that verse, explained in this message's language
  const fu = await answerer.followUpVerse(question, history, L).catch(() => null);
  if (fu) return answerer.answer({ question: answerer.followUpQuestion(fu, L), book: fu.book, chapter: fu.chapter, verse: fu.verse, lang: L, author, voice, trace });
  return answerer.answer({ question, book, chapter, verse, lang: L, author, voice, trace });
}

module.exports = { answer, toText, targetVerse: answerer.targetVerse, verseNotes };
