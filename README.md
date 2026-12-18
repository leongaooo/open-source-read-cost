# 开源仓库接手成本数据集

**78 个主流开源仓库，一个人读通核心代码要多久。**

接手一个陌生仓库之前，这个数没人给：GitHub 有 star、有 commit、有 LOC 插件，但没有一个地方回答「读明白它要几个小时」。这份数据集就是那个数。

数据可自由引用（CC BY 4.0），署个名就行。**唯一的要求：别把它当质量排名用**——它不是。

<details>
<summary><b>In English</b></summary>

**How long does it take one person to read the core of a popular open-source repo?**

78 mainstream JS/TS repos, measured as: core lines (tests, docs, build artifacts and `*.d.ts` excluded) ÷ 40 lines per minute. Median **93 minutes**, p90 **322 minutes**. `lukeed/clsx` takes 1 minute; `biomejs/biome` takes 7.5 hours.

Star count is a poor predictor (Spearman 0.40, n=77): lodash has 61k stars and 7.2 hours of reading; nanoid has 27k stars and 6.6 minutes.

- Dataset: this repo (`data/read-cost.json`, `data/read-cost.csv`), CC BY 4.0 — attribution + link required
- Live checker, free, no signup, runs in the browser: https://codedigger.leongao.me/appraise/
- Embeddable static charts (SVG, no scripts, no tracking): https://codedigger.leongao.me/embed/

Not a quality ranking. It measures size, maintenance activity and test volume only.

</details>

**[数据集主页](https://codedigger.leongao.me/dataset/)** · **[在线星图](https://codedigger.leongao.me/cards/map.html)** · **[逐仓判定卡](https://codedigger.leongao.me/cards/)** · **[现算任意仓库](https://codedigger.leongao.me/appraise/)**

---

![接手成本星图](chart.svg)

## 口径说明（重要）

「核心行数」= 仓库里承载实现的代码，排除测试、文档、构建产物、`.d.ts`、示例。**多包仓库（react、vue、next 这类 monorepo）取的是主体子树**（判定卡里写的「主体在 X」），所以这类仓库的读数**偏低**，不能当成全仓核心行数。

举例：`facebook/react` 在本数据集里是 17,537 行 / 7.3 小时（react-reconciler 子树）；整仓 `.js/.ts`（去测试、文档、示例、脚本）实测 326,118 行 / 1,478 个文件，体检页现算给的是整仓口径。两个数不矛盾，口径不同。

重算多包仓库的整仓口径是待办，完成前请按上句区分。

## 一眼看到的事

| | |
| --- | --- |
| 中位数 | **92.8 分钟**（p25 49.3 · p75 157.2 · p90 321.6） |
| 30 分钟内能读完 | **13 个**（clsx 1 分钟、nanoid 7 分钟、slugify 13 分钟…） |
| 1 小时内能读完 | **28 个** |
| 超过 4 小时 | **14 个**（biome 7.5h、react 7.3h、lodash 7.2h、solid 7.1h…） |
| 最便宜 / 最贵 | `lukeed/clsx` 1.1 分钟 ↔ `biomejs/biome` 449 分钟，**差 400 倍** |
| star 与读通时间的关系 | Pearson（log-log）**0.355**，Spearman **0.403**，n=77 |

**star 数和可读性几乎是两回事。** 取对数后相关系数 0.35，说明 star 只解释了约 12% 的差异（0.355²）。两个反例：

- `lodash` 61,289 star，读通要 7.2 小时
- `nanoid` 27,150 star，读通要 6.6 分钟

star 差 2.2 倍，阅读成本差 65 倍。star 反映的是**被依赖的程度**，不是**代码的复杂度**。

> 样本是人工挑选的 78 个主流仓库，不是随机抽样。去掉任意一条，系数会动 0.01–0.03。这个数只能当方向看，别当定理。

## 四象限

阈值：好读 = ≤ 30 分钟；还在动 = 180 天内有推送。

| 象限 | 含义 | 数量 | 怎么处理 |
| --- | --- | --- | --- |
| `start-here` | 好读 + 还在动 | 12 | 直接上，不用犹豫 |
| `worth-the-slog` | 难读 + 但在维护 | 62 | 值得忍：有人修 bug，读的东西明年还有效 |
| `minefield` | 难读 + 停更 | 2 | 想清楚：可能是别人不会再修的东西 |
| `easy-but-idle` | 好读 + 久未动 | 1 | 最容易被误判：好读 ≠ 省心 |

## 文件

```
data/read-cost.json   完整数据集（78 条 + 统计 + 口径）
data/read-cost.csv    同样的数据，给 Excel / pandas
chart.svg             上面那张散点图（纯 SVG，无外部依赖）
tools/build.mjs       生成脚本（零依赖，从码探卡库重建这三个文件）
tools/fetch-keypath-raw.mjs  入口复核：把 78 条 keyPath 原文缓存下来
tools/analyze-keypath.mjs    入口复核：离线判壳（re-export 占比 / 纯类型）
data/keypath-audit.json      复核结果：每条路径的行数、转发占比、判定
```

### 字段

| 字段 | 类型 | 含义 |
| --- | --- | --- |
| `repo` | string | `owner/name` |
| `stars` | int | GitHub star 数（采集时快照） |
| `files` / `lines` | int | 全仓文件数 / 全仓行数（含测试与文档） |
| `coreLines` | int | 排除测试、文档、构建产物、`*.d.ts` 后的核心行数 |
| `coreMinutes` | float | 读通核心代码的估算分钟数 = `coreLines ÷ 40` |
| `coreHours` | float | 同上，小时 |
| `pushedDays` | int | 距最近一次推送的天数 |
| `lastPushISO` | string | 由 `pushedDays` 推算的日期 |
| `shape` | string | `monorepo` / `library` / `app` 等结构类型 |
| `category` | string | 粗分类：framework / build / http / state / tool / db / time / test |
| `readCostLevel` | string | `under-30min` / `under-1h` / `under-4h` / `over-4h` |
| `quadrant` | string | 见上表 |
| `keyPath` | string | 建议先读的那个文件（78 条已逐条验证存在，2026-12-15） |
| `keyPathReview` | object | 只在发现入口指错时出现：`published`（当时发出去的路径）/ `read`（该读的路径）/ `why` / `verifiedAt`。**原值不覆盖**，订正单列 |
| `card` | string | 逐仓判定卡链接（五条判断都能点回源码行） |

## 口径（必读）

1. **核心行数**：排除 `test/`、`__tests__/`、`docs/`、`dist/`、`*.d.ts`、压缩产物后的行数。行数由「每个文件字节数 ÷ 33」折算，因为 GitHub 的 `git/trees` 接口不返回行数。
2. **读通时间**：`coreLines ÷ 40`（每分钟 40 行，含理解、不含调试）。**这是下限**，真动手改按 1.5–2 倍估。
3. **推送时间**：`pushed_at` 距今的天数。

### 它不能做什么

- **不是质量评分。** 一个仓库可以又难读又优秀（biome 是 Rust 写的，7.5 小时很正常）。
- **行数有偏差。** 字节折算对压缩产物、短行语言（Python 等）都会偏；`*.d.ts` 和压缩产物已排除，但边界靠规则划定。
- **超大仓库会被低估。** GitHub 文件树接口对超大仓库会截断（`truncated: true`），这类数字是下限。
- **「核心」是人判的。** 哪些目录算核心由一组规则决定，每张卡都写了出处路径，你可以逐条反驳。
- **样本不随机。** 78 个都是主流项目，不代表整个开源生态。

## 入口复核（2026-12-17）

`keyPath` 这个字段最容易出错：路径存在，不代表它里面是实现。

2026-12-17 把 78 条逐条拉下来读了原文（`tools/fetch-keypath-raw.mjs` 缓存、`tools/analyze-keypath.mjs` 判定），按三条判据筛：

1. **纯 re-export 占比** ≥ 60%，且文件不到 80 行 —— 转发壳。例：`TanStack/table` 的 `table-core/src/index.ts` 84 行，100% 是 `export * from`。
2. **只有类型**：有 `type` / `interface`，没有 `function` / `=>` / `class`。例：`unjs/ofetch` 的 `src/types.ts` 167 行，实现其实在 `src/fetch.ts`。
3. **文件自己承认**：`mobxjs/mobx` 的 `internal.ts` 开头写着「存在的唯一理由是打包顺序」，91% 的行是 re-export。

结果：**78 条路径全部存在（0 条 404），其中 5 条指向壳或类型文件**，已用 `keyPathReview` 标注：

| 仓库 | published | read |
| --- | --- | --- |
| `unjs/ofetch` | `src/types.ts` | `src/fetch.ts` |
| `axios/axios` | `index.js` | `lib/axios.js` |
| `mobxjs/mobx` | `packages/mobx/src/internal.ts` | `packages/mobx/src/mobx.ts` |
| `TanStack/table` | `packages/table-core/src/index.ts` | `packages/table-core/src/core/table/constructTable.ts` |
| `preactjs/preact` | `src/constants.js` | `src/diff/index.js` |

另有 4 条（`unjs/h3`、`vuejs/pinia`、`statelyai/xstate`、`solidjs/solid`）是包自身的公开入口 `index.ts`：不含实现，但「从公开面开始读」是合理选择，**没改**，只是标成 `barrel-entry` 写进 `data/keypath-audit.json`。

**存在性检查过了，内容没查过，等于没查。** 这次做完，至少这个字段可以拿出去被人顺着点。

## 复现

```bash
# 需要码探卡库的 web/cards/data.json 与 map.json
git clone https://github.com/leongaooo/codedigger.git
node tools/build.mjs ./codedigger
```

数据来自 GitHub REST API：`/repos/{owner}/{repo}`、`/git/trees/{branch}?recursive=1`。不 clone、不下载源码、不需要 token。

## 引用

```
Leongao (2026). Open Source Read Cost Dataset: how long it takes one person
to read the core of 78 popular repositories. https://github.com/leongaooo/open-source-read-cost
```

License: **CC BY 4.0**。用于文章、图、幻灯片、二次分析都可以，署名即可。

## 更新

数据是快照，star 与推送时间会变。重建一次 `tools/build.mjs` 就会刷新全部字段。
