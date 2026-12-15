// 生成接手成本数据集：data/read-cost.json、data/read-cost.csv、chart.svg
// 数据源：码探卡库的 web/cards/data.json（78 条，权威），类别取自 web/cards/map.json
// 用法：node tools/build.mjs <codedigger-dir>
// 依赖：无。纯 Node。
import fs from 'node:fs';
import path from 'node:path';

const CD = process.argv[2] || path.resolve('../../codedigger');
const cards = JSON.parse(fs.readFileSync(path.join(CD, 'web/cards/data.json'), 'utf8'));
const map = JSON.parse(fs.readFileSync(path.join(CD, 'web/cards/map.json'), 'utf8'));

const catOf = new Map(map.points.map((p) => [p.repo, p.cat]));
const quadOf = new Map(map.points.map((p) => [p.repo, p.coreMinutes, p.pushedDays]));

function isoDaysAgo(d) {
  if (d == null || !Number.isFinite(d)) return null;
  return new Date(Date.now() - d * 86400000).toISOString().slice(0, 10);
}
function levelOf(m) {
  if (m == null) return null;
  if (m <= 30) return 'under-30min';
  if (m <= 60) return 'under-1h';
  if (m <= 240) return 'under-4h';
  return 'over-4h';
}
function quadrantOf(m, d) {
  if (m == null || d == null) return 'unknown';
  const easy = m <= 30, active = d <= 180;
  if (easy && active) return 'start-here';
  if (!easy && active) return 'worth-the-slog';
  if (!easy && !active) return 'minefield';
  return 'easy-but-idle';
}

const rows = cards.repos
  .map((r) => {
    const ext = r.ext || {};
    const route = r.route || {};
    const mins = route.coreMinutes ?? null;
    return {
      repo: r.repo,
      stars: ext.stars ?? null,
      files: r.files ?? null,
      lines: r.lines ?? null,
      coreLines: route.coreLines ?? null,
      coreMinutes: mins == null ? null : Math.round(mins * 10) / 10,
      coreHours: mins == null ? null : Math.round((mins / 60) * 10) / 10,
      pushedDays: ext.pushedDays ?? null,
      lastPushISO: isoDaysAgo(ext.pushedDays),
      shape: r.shape || null,
      category: catOf.get(r.repo) ?? null,
      readCostLevel: levelOf(mins),
      quadrant: quadrantOf(mins, ext.pushedDays),
      keyPath: route.keyPath || null,
      card: r.card,
    };
  })
  .sort((a, b) => (a.coreMinutes ?? Infinity) - (b.coreMinutes ?? Infinity));

const stats = summarize(rows);

const payload = {
  name: 'open-source-read-cost',
  description: '78 个主流开源仓库的接手成本：一个人读通核心代码要多久',
  scope: '78 张判定卡，其中 77 个有完整的推送时间与星图坐标；chart.svg 画的是这 77 个。',
  version: 1,
  generatedAt: new Date().toISOString(),
  source: {
    project: 'https://codedigger.leongao.me/',
    repo: 'https://github.com/leongaooo/codedigger',
    cardsRulesVersion: cards.rulesVersion,
    cardUrl: 'https://codedigger.leongao.me/cards/<slug>.html',
  },
  license: 'CC BY 4.0',
  method: {
    coreLines: '排除测试、文档、构建产物、*.d.ts 后的代码行数；按每个文件字节数 ÷ 33 折算（GitHub 树接口不返回行数）。',
    coreMinutes: 'coreLines ÷ 40（每分钟精读行数，含理解、不含调试）。这是下限，真动手改按 1.5–2 倍估。',
    pushedDays: '距最近一次推送的天数。',
    caveat: [
      '行数由字节推算，对压缩产物、短行语言（Python 等）会偏。',
      '超大仓库的文件树会被 GitHub 接口截断（truncated），这类仓库的数字是下限。',
      '「核心」由一组人工规则划定，逐仓可核对，见每条 card 链接。',
      '这不是质量评分，只是「要花多少时间」。',
      '样本 78 条且是人工挑选的主流仓库，不是随机抽样，相关系数请当方向看。',
    ],
  },
  thresholds: { easyMinutes: 30, activeDays: 180 },
  stats,
  count: rows.length,
  repos: rows,
};

const OUT = path.resolve('data');
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'read-cost.json'), JSON.stringify(payload, null, 2));

const cols = ['repo', 'stars', 'files', 'lines', 'coreLines', 'coreMinutes', 'coreHours', 'pushedDays', 'lastPushISO', 'shape', 'category', 'readCostLevel', 'quadrant', 'keyPath', 'card'];
const csv = [cols.join(',')]
  .concat(rows.map((r) => cols.map((c) => csvCell(r[c])).join(',')))
  .join('\n');
fs.writeFileSync(path.join(OUT, 'read-cost.csv'), csv + '\n');

function csvCell(v) {
  if (v == null) return '';
  const s = String(v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function summarize(rows) {
  const mins = rows.map((r) => r.coreMinutes).filter((m) => m != null).sort((a, b) => a - b);
  const q = (p) => mins[Math.min(mins.length - 1, Math.max(0, Math.round(p * (mins.length - 1))))];
  const pairs = rows.filter((r) => r.stars > 0 && r.coreMinutes > 0);
  return {
    nWithCost: mins.length,
    medianMinutes: q(0.5),
    p25Minutes: q(0.25),
    p75Minutes: q(0.75),
    p90Minutes: q(0.9),
    minMinutes: mins[0],
    maxMinutes: mins[mins.length - 1],
    under30: mins.filter((m) => m <= 30).length,
    under60: mins.filter((m) => m <= 60).length,
    over240: mins.filter((m) => m > 240).length,
    correlation: {
      n: pairs.length,
      pearsonLogLog: round3(pearson(pairs.map((r) => Math.log10(r.stars)), pairs.map((r) => Math.log10(r.coreMinutes)))),
      spearman: round3(pearson(ranks(pairs.map((r) => r.stars)), ranks(pairs.map((r) => r.coreMinutes)))),
      note: '样本是人工挑选的主流仓库，不是随机抽样；去掉任意一条，系数会动 0.01–0.03。只当方向看。',
    },
    quadrants: rows.reduce((a, r) => ((a[r.quadrant] = (a[r.quadrant] || 0) + 1), a), {}),
    categories: rows.reduce((a, r) => ((a[r.category || 'unknown'] = (a[r.category || 'unknown'] || 0) + 1), a), {}),
  };
}
function round3(x) { return Math.round(x * 1000) / 1000; }
function ranks(v) {
  const idx = v.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]);
  const r = new Array(v.length);
  idx.forEach(([, i], pos) => (r[i] = pos + 1));
  return r;
}
function pearson(a, b) {
  const n = a.length;
  const ma = a.reduce((x, y) => x + y, 0) / n;
  const mb = b.reduce((x, y) => x + y, 0) / n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; num += x * y; da += x * x; db += y * y; }
  return num / Math.sqrt(da * db);
}

// ---------- 静态散点图 ----------
const pts = rows.filter((r) => r.coreMinutes > 0 && r.pushedDays != null);
const W = 1000, H = 620, PAD = 56;
const xsV = pts.map((p) => Math.log10(p.pushedDays + 1));
const ysV = pts.map((p) => Math.sqrt(p.coreMinutes));
const xMax = Math.max(...xsV) * 1.04 || 1, yMax = Math.max(...ysV) * 1.04 || 1;
const px = (v) => PAD + (v / xMax) * (W - PAD * 1.6);
const py = (v) => H - PAD - (v / yMax) * (H - PAD * 1.75);
const rOf = (s) => 2.6 + Math.sqrt(Math.max(0, s || 0)) / 42;
const CAT_COLOR = { framework: '#6fd3ff', build: '#b18cff', http: '#3ddc97', state: '#f5b453', tool: '#ff8f6b', db: '#7ee0c8', time: '#c9b2ff', test: '#9bb1b7', other: '#5d7f8c' };
const thX = Math.log10(180 + 1);

const dots = pts.map((p) => {
  const cx = px(Math.log10(p.pushedDays + 1)), cy = py(Math.sqrt(p.coreMinutes));
  return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${rOf(p.stars).toFixed(1)}" fill="${CAT_COLOR[p.category] || CAT_COLOR.other}" fill-opacity=".82" stroke="#070a0c" stroke-width=".6"><title>${esc(p.repo)} · ${fmtMin(p.coreMinutes)} · ${nf(p.stars)}★ · ${p.pushedDays} 天前推送</title></circle>`;
}).join('\n  ');

const labels = [
  { t: '首选：好读 + 还在动', x: px(0) + 10, y: py(0) - 12, a: 'start', c: '#3ddc97' },
  { t: '硬骨头：难读 + 还在动', x: px(0) + 10, y: py(yMax) + 24, a: 'start', c: '#f5b453' },
  { t: '雷区：难读 + 停更', x: px(xMax) - 10, y: py(yMax) + 24, a: 'end', c: '#e05d44' },
  { t: '省心：好读 + 久未动', x: px(xMax) - 10, y: py(0) - 12, a: 'end', c: '#6fd3ff' },
];

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="-apple-system,'PingFang SC','Helvetica Neue',Arial,sans-serif">
  <rect width="${W}" height="${H}" fill="#070a0c"/>
  <text x="${PAD}" y="32" fill="#e7eef1" font-size="17" font-weight="600">${pts.length} 个开源仓库的接手成本</text>
  <text x="${PAD}" y="52" fill="#8fa1a8" font-size="12">纵轴 读通核心代码要多久（√ 缩放）　横轴 多久没推送（log 缩放）　气泡 相对 star 数</text>
  <line x1="${px(thX)}" y1="${PAD * 0.75}" x2="${px(thX)}" y2="${H - PAD}" stroke="#243138" stroke-dasharray="4 4"/>
  <line x1="${PAD}" y1="${py(Math.sqrt(30))}" x2="${W - PAD * 0.6}" y2="${py(Math.sqrt(30))}" stroke="#243138" stroke-dasharray="4 4"/>
  <text x="${px(thX) + 6}" y="${H - PAD - 6}" fill="#5f7078" font-size="11">180 天</text>
  <text x="${PAD + 4}" y="${py(Math.sqrt(30)) - 8}" fill="#5f7078" font-size="11">30 分钟</text>
  ${labels.map((l) => `<text x="${l.x}" y="${l.y}" fill="${l.c}" font-size="12" text-anchor="${l.a}" opacity=".9">${l.t}</text>`).join('\n  ')}
  ${dots}
  <text x="${PAD}" y="${H - 16}" fill="#5f7078" font-size="11">data/read-cost.json · CC BY 4.0 · 卡库规则 v${cards.rulesVersion} · 生成于 ${payload.generatedAt.slice(0, 10)}</text>
</svg>
`;
fs.writeFileSync('chart.svg', svg);

function fmtMin(m) {
  if (m < 1) return '<1 分钟';
  if (m < 60) return Math.round(m) + ' 分钟';
  const h = m / 60;
  return (h < 10 ? h.toFixed(1) : Math.round(h)) + ' 小时';
}
function nf(n) { return Number(n || 0).toLocaleString('en-US'); }
function esc(s) { return String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])); }

console.log(JSON.stringify({ count: rows.length, stats }, null, 1));
