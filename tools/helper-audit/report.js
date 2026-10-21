// Writes the tables of the Bible Helper audit into REPORT.md from the saved answers and the verdicts:
//   node tools/helper-audit/report.js
// before-builtin-*.json: the built-in answers before the first pass; after-builtin-*.json: after it (e167a22d);
// pass2-builtin-*.json: after the second pass, pass3-builtin-*.json: after the third (tools/helper-audit/run.js --out=…).
// verdicts.json: before / after / pass2 / pass3.
const fs = require('fs');
const path = require('path');

const dir = __dirname;
const has = (f) => fs.existsSync(path.join(dir, f));
const load = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
const Q = load('questions.json');
const V = load('verdicts.json');
const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
const opening = (t) => cell(t.replace(/\*\*/g, '').replace(/^#+ /gm, '')).slice(0, 150) + (t.length > 150 ? '…' : '');
const count = (set, which) => { const c = { '✓': 0, '◐': 0, '✗': 0 }; for (const q of Q[set]) c[V[which][q.id][0]]++; return c; };
const auto = (rows) => `${rows.filter(r => r.leadOk).length}/${rows.length}`;
const verdict = (which, id) => `${V[which][id][0]} ${cell(V[which][id][1])}`;

// the columns a set has: before (the first pass's starting point), after (the first pass), pass2, pass3 (the second and
// third passes)
function table(set) {
  const cols = [['before', 'Before'], ['after', 'First pass'], ['pass2', 'Second pass'], ['pass3', 'Third pass']].filter(([k]) => has(`${k}-builtin-${set}.json`) && Object.keys(V[k] || {}).length && Q[set].every(q => V[k][q.id]));
  const rows = Object.fromEntries(cols.map(([k]) => [k, load(`${k}-builtin-${set}.json`).rows]));
  const now = rows[cols[cols.length - 1][0]];
  const c = Object.fromEntries(cols.map(([k]) => [k, count(set, k)]));
  const lines = [
    `| | ${cols.map(x => x[1]).join(' | ')} |`, `|---|${cols.map(() => '---|').join('')}`,
    `| ✓ answered correctly in the opening | ${cols.map(([k]) => c[k]['✓']).join(' | ')} |`,
    `| ◐ partly, or not first | ${cols.map(([k]) => c[k]['◐']).join(' | ')} |`,
    `| ✗ wrong or not answered | ${cols.map(([k]) => c[k]['✗']).join(' | ')} |`,
    `| automatic check: expected words in the first 400 letters | ${cols.map(([k]) => auto(rows[k])).join(' | ')} |`,
    '',
    `| # | Question | Kind | ${cols.map(x => x[1]).join(' | ')} | Opening of the answer now |`, `|---|---|---|${cols.map(() => '---|').join('')}---|`,
  ];
  for (const q of Q[set]) {
    const x = now.find(r => r.id === q.id);
    lines.push(`| ${q.id} | ${cell(q.q)} | ${q.kind} | ${cols.map(([k]) => verdict(k, q.id)).join(' | ')} | ${opening(x.text)} |`);
  }
  return lines.join('\n');
}

// questions run once, with nothing changed after
function once(set, which) {
  const rows = load(`${which}-builtin-${set}.json`).rows;
  const c = count(set, which);
  const lines = [`✓ ${c['✓']}, ◐ ${c['◐']}, ✗ ${c['✗']} of ${Q[set].length}; automatic check ${auto(rows)}.`, '', '| # | Question | Kind | Answer (built-in) | Opening of the answer |', '|---|---|---|---|---|'];
  for (const q of Q[set]) { const x = rows.find(r => r.id === q.id); lines.push(`| ${q.id} | ${cell(q.q)} | ${q.kind} | ${verdict(which, q.id)} | ${opening(x.text)} |`); }
  return lines.join('\n');
}

const out = `## The 30 questions\n\n${table('dev')}\n\n## 16 more questions\n\nWritten with the 30 and run before the first pass; run again midway, and the general faults they showed were fixed, so they are not a clean test.\n\n${table('heldout')}\n\n## 12 fresh questions\n\nWritten after the first pass and run once then (the "First pass" column, a clean test). The second pass worked on their misses, so its column is not a clean test.\n\n${table('fresh')}\n\n## 12 more unseen questions (second set)\n\nWritten before the second pass changed anything (commit e99f0f6a), and run once when it was done (the "Second pass" column, a clean test). The third pass worked on their misses, so its column is not a clean test.\n\n${table('fresh2')}\n\n## 12 more unseen questions (third set)\n\nWritten before the third pass changed anything (commit 93048465), and run once when it was done; nothing was changed after.\n\n${has('pass3-builtin-fresh3.json') && Q.fresh3.every(q => V.pass3 && V.pass3[q.id]) ? once('fresh3', 'pass3') : '(not run yet)'}\n\n`;
// in REPORT.md, from "## The 30 questions" to the check's table
const file = path.join(dir, 'REPORT.md');
const md = fs.readFileSync(file, 'utf8');
const a = md.indexOf('## The 30 questions'), b = md.indexOf("## The AI answers' check");
fs.writeFileSync(file, a >= 0 && b > a ? md.slice(0, a) + out + md.slice(b) : md + '\n' + out);
console.log(out.split('\n').slice(0, 8).join('\n'));
