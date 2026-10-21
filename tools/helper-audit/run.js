// Asks the Bible Helper the audit questions (questions.json) and saves its answers, to see whether it answers what was asked.
//   node tools/helper-audit/run.js [--engine=builtin|gemini|openai|anthropic] [--set=dev|heldout|all] [--out=file.json]
// An engine with a key reads it from the environment (GEMINI_API_KEY, OPENAI_API_KEY, ANTHROPIC_API_KEY).
// Each answer is checked automatically: does its opening (the first 400 letters) hold the expected words?
// That check is only a first look; the report (report.js) also carries the verdict read by a person.
const fs = require('fs');
const path = require('path');

const arg = (k, d) => { const a = process.argv.find(x => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const engine = arg('engine', 'builtin');
const set = arg('set', 'dev');
const out = path.resolve(arg('out', path.join(__dirname, `answers-${engine}-${set}.json`)));
process.env.AI_PROVIDER = engine;

const ai = require('../../lib/ai');
const Q = JSON.parse(fs.readFileSync(path.join(__dirname, 'questions.json'), 'utf8'));
const list = set === 'all' ? [...Q.dev, ...Q.heldout] : Q[set];

// Arabic without diacritics and with one form of alef / ya / ta marbuta; English in lower case
const norm = (s) => String(s).toLowerCase().replace(/[ً-ْٰـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
const plain = (s) => s.replace(/\*\*/g, '').replace(/^#+ /gm, '').replace(/\s+/g, ' ').trim();
const holds = (text, groups) => groups.every(g => g.some(w => norm(text).includes(norm(w))));

(async () => {
  const rows = [];
  for (const item of list) {
    const t0 = Date.now();
    let r;
    try { r = await ai.answer({ question: item.q, book: item.book, chapter: item.chapter, verse: item.verse }); }
    catch (e) { r = { text: '', error: e.message }; }
    const text = r.text || '';
    const lead = plain(text).slice(0, 400);
    const row = { id: item.id, kind: item.kind, q: item.q, engine: r.engine || engine, model: r.model || null, ms: Date.now() - t0,
      leadOk: holds(lead, item.expect), anyOk: holds(text, item.expect), lead, text, sources: r.sources || [], error: r.error || r.fallback || null };
    rows.push(row);
    console.log(`${String(item.id).padStart(3)} ${row.leadOk ? 'LEAD' : row.anyOk ? 'BODY' : '----'} ${row.ms}ms  ${item.q}\n      ${lead.slice(0, 160)}`);
  }
  fs.writeFileSync(out, JSON.stringify({ engine, set, at: new Date().toISOString(), rows }, null, 1));
  const n = rows.length;
  console.log(`\n${engine}/${set}: answer in the opening ${rows.filter(r => r.leadOk).length}/${n}, anywhere ${rows.filter(r => r.anyOk).length}/${n}  -> ${path.relative(process.cwd(), out)}`);
})();
