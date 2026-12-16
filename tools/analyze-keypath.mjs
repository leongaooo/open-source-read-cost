import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '..');
const DIR = path.join(ROOT, 'data/keypath-raw');
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/read-cost.json'), 'utf8'));
const rows = [];
for (const r of data.repos) {
  const fn = r.repo.replace('/', '__') + '__' + r.keyPath.replace(/\//g, '_');
  const text = fs.readFileSync(path.join(DIR, fn), 'utf8');
  const lines = text.split('\n').map(l => l.trim()).filter(l => l && !/^(\/\/|\/\*|\*|#)/.test(l));
  const n = lines.length || 1;
  const stmt = lines.filter(l => /^(import\b|export\s+(\*|\{|\w))/.test(l) || /^module\.exports\s*=/.test(l) || /^const\s+\w+\s*=\s*require\(/.test(l)).length;
  const hasLogic = /=>|\bfunction\b|\bclass\b/.test(text);
  const typeOnly = !hasLogic && /^(export\s+)?(type|interface)\b/m.test(text);
  rows.push({ repo: r.repo, keyPath: r.keyPath, coreLines: r.coreLines, lines: n,
    stmtRatio: +(stmt / n).toFixed(2), hasLogic, typeOnly,
    verdict: typeOnly ? 'TYPES-ONLY' : (stmt / n >= 0.5 && n < 80) ? 'FORWARDER' : 'impl' });
}
rows.sort((a, b) => b.stmtRatio - a.stmtRatio || a.lines - b.lines);
fs.writeFileSync(path.join(ROOT, 'data/keypath-verdict.json'), JSON.stringify(rows, null, 2));
const bad = rows.filter(r => r.verdict !== 'impl');
console.log(`可疑 ${bad.length} / ${rows.length}`);
for (const b of bad) console.log(`${b.verdict.padEnd(10)} ${String(b.stmtRatio).padEnd(5)} ${String(b.lines).padStart(4)}行  ${b.repo} / ${b.keyPath}`);
console.log('\n接下来 6 条边缘项：');
rows.filter(r => r.verdict === 'impl').slice(0, 6).forEach(r => console.log(`${String(r.stmtRatio).padEnd(5)} ${String(r.lines).padStart(4)}行  ${r.repo} / ${r.keyPath}`));
