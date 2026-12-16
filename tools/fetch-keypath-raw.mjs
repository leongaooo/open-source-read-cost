// 把 78 条 keyPath 的原文缓存到本地，供离线判断
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
const TOKEN = execSync(`printf "protocol=https\\nhost=github.com\\n\\n" | git credential fill`)
  .toString().split('\n').find(l => l.startsWith('password=')).slice(9).trim();
const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'data/keypath-raw');
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/read-cost.json'), 'utf8'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
let ok = 0, miss = [];
for (const r of data.repos) {
  const fn = r.repo.replace('/', '__') + '__' + r.keyPath.replace(/\//g, '_');
  const dest = path.join(OUT, fn);
  if (fs.existsSync(dest)) { ok++; continue; }
  const url = `https://api.github.com/repos/${r.repo}/contents/${encodeURI(r.keyPath)}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/vnd.github.raw' } });
  if (!res.ok) { miss.push(`${r.repo}/${r.keyPath} -> ${res.status}`); await sleep(150); continue; }
  fs.writeFileSync(dest, await res.text());
  ok++;
  await sleep(150);
}
console.log(`缓存 ${ok} 个，缺失 ${miss.length}`);
miss.forEach(m => console.log('  缺 ', m));
