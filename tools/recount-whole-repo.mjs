// 整仓口径重算：对多包仓库（monorepo）按「整仓核心代码」重新数行数
// 用法：node tools/recount-whole-repo.mjs [repo ...] [--cached /path/to/tarballs]
// 无参数时读 data/read-cost.json 里所有多包仓库（按卡片「多包仓库」标记推导：manual 列表）
// 输出：data/recount-whole.json，字段 { repo, files, lines, minutes, source }
//
// 计数规则（与体检页整仓口径一致，必须保持一致才能对外引用）：
//   只数 .js/.jsx/.ts/.tsx；排除 __tests__/test/tests/e2e/fixtures/__mocks__/
//   examples/example/docs/doc/website/scripts/build/dist/node_modules/playground；
//   排除 *.test.* / *.spec.* / *.d.ts；分钟数 = 行数 / 40。
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/read-cost.json'), 'utf8'));

const EXC_DIR = new Set(['__tests__', 'test', 'tests', 'e2e', 'fixtures', '__fixtures__', '__mocks__', 'mocks',
  'examples', 'example', 'docs', 'doc', 'website', 'scripts', 'build', 'dist', 'node_modules', 'playground',
  // v1.1 追加：生成物、本地化文案、注册表、类型/集成测试、快照
  'generated', '__generated__', '.generated', 'gen', 'locale', 'locales', 'i18n', 'registry', 'registries',
  '__snapshots__', 'snapshots', 'type-tests', 'typetests', 'integration-tests', 'integration_tests', 'benchmarks', 'bench']);
const EXC_FILE = [/\.test\./, /\.spec\./, /\.d\.ts$/, /\.generated\./, /\.min\./, /\.bundle\./, /^__generated/];
const CODE_EXT = /\.(js|jsx|ts|tsx)$/;

const args = process.argv.slice(2);
const cachedDir = (() => {
  const i = args.indexOf('--cached');
  if (i < 0) return null;
  const p = args[i + 1];
  args.splice(i, 2);
  return p;
})();

// 默认跑全部 78 条里整仓口径与子树口径差异明显的仓库；显式传参则只跑这些
const targets = args.length ? args : data.repos.map((r) => r.repo);

function countDir(dir) {
  let lines = 0, files = 0;
  const stack = [dir];
  while (stack.length) {
    const cur = stack.pop();
    let ents;
    try { ents = fs.readdirSync(cur, { withFileTypes: true }); } catch { continue; }
    for (const e of ents) {
      const p = path.join(cur, e.name);
      if (e.isDirectory()) {
        if (!EXC_DIR.has(e.name)) stack.push(p);
        continue;
      }
      if (!CODE_EXT.test(e.name)) continue;
      if (EXC_FILE.some((re) => re.test(e.name))) continue;
      try {
        const buf = fs.readFileSync(p);
        let n = 0;
        for (let i = 0; i < buf.length; i++) if (buf[i] === 10) n++;
        lines += n + (buf.length && buf[buf.length - 1] !== 10 ? 1 : 0);
        files++;
      } catch { /* 跳过读不了的 */ }
    }
  }
  return { lines, files };
}

function token() {
  try {
    const out = execSync(`printf "protocol=https\\nhost=github.com\\n\\n" | git credential fill`).toString();
    const line = out.split('\n').find((l) => l.startsWith('password='));
    return line ? line.slice(9).trim() : '';
  } catch { return ''; }
}

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'recount-'));
const out = [];

for (const repo of targets) {
  const slug = repo.replace('/', '-');
  const prev = data.repos.find((r) => r.repo === repo);
  const prevLines = prev?.coreLines ?? null;
  let tgz = null;

  if (cachedDir) {
    const hit = fs.readdirSync(cachedDir).find((f) => f.startsWith(slug + '-') && f.endsWith('.tgz'));
    if (hit) tgz = path.join(cachedDir, hit);
  }
  if (!tgz) {
    tgz = path.join(TMP, slug + '.tgz');
    const url = `https://api.github.com/repos/${repo}/tarball`;
    const tk = token();
    execSync(`curl -sL -m 300 ${tk ? `-H "Authorization: Bearer ${tk}"` : ''} -o "${tgz}" "${url}"`, { stdio: 'ignore' });
  }

  const extract = path.join(TMP, slug);
  fs.mkdirSync(extract, { recursive: true });
  try {
    execSync(`tar -xzf "${tgz}" -C "${extract}"`, { stdio: 'ignore' });
  } catch { console.error(`解压失败 ${repo}`); continue; }

  const inner = fs.readdirSync(extract, { withFileTypes: true }).find((e) => e.isDirectory());
  if (!inner) { console.error(`包内无目录 ${repo}`); continue; }

  const { lines, files } = countDir(path.join(extract, inner.name));
  const minutes = Math.round((lines / 40) * 10) / 10;
  out.push({ repo, files, lines, minutes, subtreeLines: prevLines,
    ratio: prevLines ? Math.round((lines / prevLines) * 10) / 10 : null });
  console.log(`${repo.padEnd(32)} 整仓 ${String(lines).padStart(8)} 行  ${String(Math.round(minutes/60*10)/10).padStart(6)} 小时` +
    (prevLines ? `   子树 ${prevLines} 行（×${Math.round((lines / prevLines) * 10) / 10}）` : ''));
}

fs.writeFileSync(path.join(ROOT, 'data/recount-whole.json'), JSON.stringify({ generatedAt: new Date().toISOString(), rows: out }, null, 2));
console.log(`\n写入 data/recount-whole.json（${out.length} 条）`);