// 审计 78 仓数据集的 keyPath：读文件内容，判断它是「实现」还是「转发壳/纯类型」
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const TOKEN = execSync(`printf "protocol=https\\nhost=github.com\\n\\n" | git credential fill`)
  .toString().split('\n').find(l => l.startsWith('password=')).slice(9).trim();
const ROOT = path.resolve(import.meta.dirname, '..');
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/read-cost.json'), 'utf8'));
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function raw(repo, file) {
  const url = `https://api.github.com/repos/${repo}/contents/${encodeURI(file)}`;
  const r = await fetch(url, { headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/vnd.github.raw' } });
  if (!r.ok) return { status: r.status };
  const t = await r.text();
  return { status: 200, text: t };
}

function classify(text, keyPath) {
  const lines = text.split('\n').filter(l => l.trim() && !/^\s*(\/\/|\/\*|\*|#)/.test(l.trim()));
  const n = lines.length || 1;
  const reexport = lines.filter(l =>
    /^\s*export\s+(\*|\{[^}]*\})\s+from\b/.test(l) ||
    /^\s*export\s+\{[^}]*\}\s*;?\s*$/.test(l) ||
    /^\s*module\.exports\s*=\s*require\(/.test(l) ||
    /^\s*export\s+\*\s*as\s+/.test(l)
  ).length;
  const onlyTypes = lines.every(l => /^\s*(export\s+)?(import\s+)?type\b/.test(l) || /^\s*(export\s+)?interface\b/.test(l) || /^\s*export\s+type\s+/.test(l) || /^\s*export\s+\{[^}]*\}\s+from/.test(l));
  return {
    lines: n,
    reexportRatio: +(reexport / n).toFixed(2),
    forwarder: reexport / n >= 0.6,
    onlyTypes,
  };
}

const out = [];
for (const r of data.repos) {
  let res;
  try { res = await raw(r.repo, r.keyPath); } catch (e) { res = { status: 'err' }; }
  let c = null;
  if (res.status === 200) c = classify(res.text, r.keyPath);
  const flag =
    res.status === 404 ? 'missing' :
    res.status !== 200 ? `http-${res.status}` :
    c.onlyTypes ? 'types-only' :
    c.forwarder ? 'forwarder' : 'ok';
  out.push({ repo: r.repo, keyPath: r.keyPath, coreLines: r.coreLines, bytes: res.text ? res.text.length : null, ...(c || {}), flag });
  if (out.length % 20 === 0) console.log(`  ...${out.length}/78`);
  await sleep(150);
}

fs.writeFileSync(path.join(ROOT, 'data/keypath-audit.json'), JSON.stringify(out, null, 2));
const bad = out.filter(x => x.flag !== 'ok');
console.log(`\n合计 ${out.length}，可疑 ${bad.length}`);
for (const b of bad) console.log(`${b.flag.padEnd(12)} ${b.repo} / ${b.keyPath} | ${b.lines} 行，转发占比 ${b.reexportRatio}`);
console.log('\n转发占比最高的 8 条（0.3 以上都值得看一眼）：');
out.filter(x => x.flag === 'ok' && x.reexportRatio >= 0.3).sort((a, b) => b.reexportRatio - a.reexportRatio).slice(0, 8)
  .forEach(x => console.log(`${x.reexportRatio}  ${x.repo} / ${x.keyPath} (${x.lines} 行)`));
