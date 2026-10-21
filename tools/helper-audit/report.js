// Writes the before / after tables of the Bible Helper audit (REPORT-tables.md) from the saved answers and the verdicts:
//   node tools/helper-audit/report.js
// before-builtin-*.json: the built-in answers before the change; after-builtin-*.json: after it (tools/helper-audit/run.js).
const fs = require('fs');
const path = require('path');

const dir = __dirname;
const load = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
const Q = load('questions.json');
const V = load('verdicts.json');
const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
const opening = (t) => cell(t.replace(/\*\*/g, '').replace(/^#+ /gm, '')).slice(0, 150) + (t.length > 150 ? '…' : '');

function table(set) {
  const after = load(`after-builtin-${set}.json`).rows;
  const before = fs.existsSync(path.join(dir, `before-builtin-${set}.json`)) ? load(`before-builtin-${set}.json`).rows : null;
  if (!before) return fresh(set, after);
  const count = (which) => { const c = { '✓': 0, '◐': 0, '✗': 0 }; for (const q of Q[set]) c[V[which][q.id][0]]++; return c; };
  const auto = (rows) => rows.filter(r => r.leadOk).length;
  const b = count('before'), a = count('after');
  const lines = [
    `| | Before | After |`, `|---|---|---|`,
    `| ✓ answered correctly in the opening | ${b['✓']} | ${a['✓']} |`,
    `| ◐ partly, or not first | ${b['◐']} | ${a['◐']} |`,
    `| ✗ wrong or not answered | ${b['✗']} | ${a['✗']} |`,
    `| automatic check: expected words in the first 400 letters | ${auto(before)}/${before.length} | ${auto(after)}/${after.length} |`,
    '',
    `| # | Question | Kind | Before (built-in) | After (built-in) | Opening of the answer now |`, `|---|---|---|---|---|---|`,
  ];
  for (const q of Q[set]) {
    const x = after.find(r => r.id === q.id);
    lines.push(`| ${q.id} | ${cell(q.q)} | ${q.kind} | ${V.before[q.id][0]} ${cell(V.before[q.id][1])} | ${V.after[q.id][0]} ${cell(V.after[q.id][1])} | ${opening(x.text)} |`);
  }
  return lines.join('\n');
}

// questions written after the work: no before, run once
function fresh(set, after) {
  const c = { '✓': 0, '◐': 0, '✗': 0 }; for (const q of Q[set]) c[V.after[q.id][0]]++;
  const lines = [`✓ ${c['✓']}, ◐ ${c['◐']}, ✗ ${c['✗']} of ${Q[set].length}; automatic check ${after.filter(r => r.leadOk).length}/${after.length}.`, '', '| # | Question | Kind | Answer (built-in) | Opening of the answer |', '|---|---|---|---|---|'];
  for (const q of Q[set]) { const x = after.find(r => r.id === q.id); lines.push(`| ${q.id} | ${cell(q.q)} | ${q.kind} | ${V.after[q.id][0]} ${cell(V.after[q.id][1])} | ${opening(x.text)} |`); }
  return lines.join('\n');
}

const out = `## The 30 questions\n\n${table('dev')}\n\n## 16 more questions\n\nWritten with the 30 and run before the change; run again midway, and the general faults they showed were fixed, so they are not a clean test.\n\n${table('heldout')}\n\n## 12 fresh questions\n\nWritten after the work was finished and run once; nothing was changed after.\n\n${table('fresh')}\n\n`;
// in REPORT.md, from "## The 30 questions" to the check's table
const file = path.join(dir, 'REPORT.md');
const md = fs.readFileSync(file, 'utf8');
const a = md.indexOf('## The 30 questions'), b = md.indexOf("## The AI answers' check");
fs.writeFileSync(file, a >= 0 && b > a ? md.slice(0, a) + out + md.slice(b) : md + '\n' + out);
console.log(out.split('\n').slice(0, 8).join('\n'));
