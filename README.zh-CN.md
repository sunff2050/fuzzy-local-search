🌐 [English](README.md) | **简体中文**

# Fuzzy Local Search

> 一个零依赖、纯前端的轻量级容错模糊搜索算法。  
> 精确优先，模糊兜底；命中可解释，高亮可定位。

[![license](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](./fuzzy_search.js)
[![size](https://img.shields.io/badge/size-13.4KB_(gzip_4.1KB)-brightgreen.svg)](./fuzzy_search.js)

---

## 这是什么

`Fuzzy Local Search` 是一个面向浏览器本地 JS 的**容错子串定位与多字段记录搜索算法**。

它解决的问题很具体：

> 用户输入一个短查询词，可能错 1 个字、漏 1 个字、多 1 个字；  
> 在长文本里找到**最相似的真实片段**，返回原文位置，并支持高亮。

它不是通用搜索引擎，不是语义搜索，也不是向量检索。  
它只做一件事：**在本地文本中，做可解释的容错局部匹配**。

---

## 核心亮点

### 1. 零依赖、纯前端、单文件

- 不依赖后端、不依赖分词库、不依赖 Web Worker；
- 单个 JS 文件（`fuzzy_search.js`，原始约 13.4 KB，gzip 后约 4.1 KB）即可引入；
- ES5 UMD 导出：浏览器 `<script>` 全局变量 `TocSearch` 与 Node `require()` 都支持；
- 不操作 DOM，可与原生 JS / Vue / React 任意前端搭配。

### 2. 精确优先，模糊兜底

- 正常情况下走精确子串匹配，速度快、误报少；
- 只有精确结果为 0 时，才触发模糊搜索；
- 日常搜索保持精确，错字场景提供救场，返回 `mode` 与 `fuzzy` 标志方便 UI 区分标注。

### 3. 命中可解释，高亮可定位

- 返回的不只是“哪条记录命中”；
- 还返回原文中真实存在的相似片段 `snippet` 及其高亮区间 `[highStart, highEnd)`；
- 例如输入「望眼镜」，高亮的是原文里的「望远镜」。

### 4. 归一化完整，位置不丢

- 全角/半角、大小写、标点、空格统一处理；
- 内部维护归一化下标到原文下标的映射（`map` / `mapEnd`）；
- 原文里有空格、标点、换行时，返回的 `highStart`/`highEnd` 依然指向**未清洗的原文下标**。

### 5. 局部模糊匹配，不是整段对齐

- 允许跳过文本头部无关内容（`dp[0][j] = 0`）；
- 适合“长文本里包含一个短查询词”的场景；
- 窗口 DP + 行最小值剪枝，非候选窗口前几行就提前中止。

### 6. 轻量但工程考虑完整

- 分块鸽巢粗筛候选位置（原生 `indexOf`）；
- 限窗双目标动态规划（编辑距离优先，原字命中数次之）；
- 多终点回溯与片段裁决；
- `MAX_CHECKS = 600`、词频统计封顶 40 并缓存、模糊结果上限 80 条等性能护栏。

---

## 为什么不用 ES / 第三方库

| 方案 | 适用场景 | 本算法的差异 |
|---|---|---|
| Elasticsearch fuzzy | 服务端、海量数据、词项级容错 | 本算法是纯前端、子串级局部匹配，无分词噪声 |
| Fuse.js | 通用前端模糊搜索 | 本算法强调精确优先与原文片段级高亮，中文 2–6 字短词做了专门护栏 |
| 后端搜索接口 | 大数据、复杂排序 | 本算法零后端、零网络、毫秒级本地响应 |

如果你的场景是：

- 数据量不大；
- 纯前端本地搜索；
- 查询词较短；
- 需要高亮原文片段；
- 不想引入后端和分词依赖；

那么这个算法就是为它设计的。

---

## 快速开始

> 本包**未发布到 npm 公共仓库**，请直接用 `<script>` 引入文件、从 GitHub 下载，或通过 git 地址安装。

### 方式一：浏览器 `<script>` 引入（零构建）

```html
<script src="fuzzy_search.js"></script>
<script>
  var episodes = [
    {
      no: 1,
      title: "如何观测望远镜",
      chapters: [{ title: "观测入门", blocks: [{ x: "使用天文望远镜观测星空。" }] }]
    },
    {
      no: 2,
      title: "望远镜选购指南",
      chapters: [{ title: "入门款推荐", blocks: [{ x: "入门级望远镜推荐与保养。" }] }]
    }
  ];

  var index = TocSearch.buildIndex(episodes); // 索引只建一次，缓存在内存中复用
  var result = TocSearch.search(index, "望眼镜");

  console.log(result.mode);              // "fuzzy"（精确为 0 自动兜底）
  console.log(result.results[0].fuzzy);  // true（每条记录自身的模糊标志）
  // 第一条结果：snippet = "如何观测望远镜", highStart = 4, highEnd = 7（正好框出「望远镜」）
</script>
```

### 方式二：Node / CommonJS

```bash
git clone https://github.com/sunff2050/fuzzy-local-search.git
# 或通过 npm 从 git 地址安装：
# npm install github:sunff2050/fuzzy-local-search
```

```js
const TocSearch = require('./fuzzy_search.js'); // 若通过 npm git 安装则 require('fuzzy-local-search')

const episodes = [
  {
    no: 1,
    title: '如何观测望远镜',
    chapters: [{ title: '观测入门', blocks: [{ x: '使用天文望远镜观测星空。' }] }]
  },
  {
    no: 2,
    title: '望远镜选购指南',
    chapters: [{ title: '入门款推荐', blocks: [{ x: '入门级望远镜推荐与保养。' }] }]
  }
];

const index = TocSearch.buildIndex(episodes);
const result = TocSearch.search(index, '望眼镜');

console.log(result.mode);                 // "fuzzy"
const first = result.results[0];
console.log(first.snippet.slice(first.highStart, first.highEnd)); // "望远镜"
```

### 输入防抖 + 安全高亮渲染示例

模块本身不做输入节流，由调用方对输入框做 100–150ms 防抖；拼 HTML 时**先转义文本、只拼固定 `<mark>` 标签**防 XSS：

```js
function esc(s) {
  return String(s).replace(/[&<>"']/g, function (ch) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
  });
}

function renderHighlight(item) {
  var sn = item.snippet || '';
  if (item.highStart < 0 || item.highEnd <= item.highStart || item.highEnd > sn.length) {
    return esc(sn);
  }
  return esc(sn.slice(0, item.highStart)) +
    '<mark>' + esc(sn.slice(item.highStart, item.highEnd)) + '</mark>' +
    esc(sn.slice(item.highEnd));
}

// input.addEventListener('input', e => { clearTimeout(t); t = setTimeout(() => runSearch(e.target.value), 120); });
```

完整可交互示例见 [`examples/index.html`](./examples/index.html)，**直接用浏览器双击打开即可运行**（也可开启 GitHub Pages 在线预览）。

---

## 核心能力

### 文本归一化

`TocSearch.normalize(text)` 返回归一化后的**字符串**：

- 全角空格 `U+3000` → 半角空格；
- 全角 ASCII `U+FF01`–`U+FF5E` → 转半角；
- 英文字母统一小写；
- 只保留汉字（`\u3400`–`\u9FFF`）、`a-z`、`0-9`，其余空格、标点、符号丢弃。

```js
TocSearch.normalize('  ABCａｂｃ１２３，流星！\u3000望远镜 ');
// => 'abcabc123流星望远镜'
```

内部另用 `normWithMap(raw)` 同步生成 `map` 与 `mapEnd` 数组，把归一化区间精确映射回原文下标。

### 多词查询

- 按 `/[\s,，、;；]+/` 切分，再逐个归一化、去掉空串得到 `tokens`；
- 每个 token 都必须命中记录，逻辑 **AND**；
- 多词不要求相邻，也不要求同字段；
- 各 token 得分相加作为总相关度。

### 纯数字保护

- `/^\d+$/` 的纯数字 token 只匹配记录的编号字段 `no`（`Number(token)` 精确相等，`001` 等价于 `1`）；
- 不扫正文里的数字子串，不参与模糊匹配，避免把全库含数字的段落都捞出来。

### 模糊触发条件

| 条件 | 规则 |
|---|---|
| 触发时机 | 精确搜索总命中数 = 0 |
| 最小长度 | 所有 token 拼接后的归一化总长 ≥ 2 |
| 单 token 容错 `maxD` | 按**每个 token 自身长度**：`t.length >= 6 ? 2 : 1`（不拿多词拼接总长放宽单 token） |
| 标签/meta 字段模糊 | 仅当 `t.length >= 3` 才参与模糊 |
| 纯数字 token | 模糊阶段直接跳过，不兜底 |

### 核心算法三步法

1. **分块鸽巢粗筛**：查询词对半切块，用原生 `indexOf` 找候选位置，反推起点并去重，单字段最多细算 600 个窗口；
2. **限窗双目标 DP**：宽度 `W = L + 2*maxD + 2` 的窗口内做半全局编辑距离，先比代价 `c`、同代价再比原字命中数 `h`，每行最小值 > `maxD` 立即剪枝；
3. **多终点回溯裁决**：遍历末行所有 `<= maxD` 的终点回溯，按 `dist` → `exactHits` → `spanDiff` → `spanLen` 四级优先级选出最优片段。

### 打分排序

```text
score = baseW(field) - 150 * dist + 12 * min(40, freq)
```

- 模糊字段基础权重：标题 2500 / 子标题 1300 / 标签 meta 650 / 正文 320；
- 精确命中基础权重：编号 10000 / 标题 3000+ / 子标题 1500+ / 标签 meta 800+ / 正文 200+（另按词长微调）；
- 编辑距离惩罚：错得越多，排得越后；
- 语料词频加分：用 `|` 分隔各记录正文统计候选片段频次，高频真词压过低频近形组合（片段长度 < 2 默认频次 1）；
- 最终按总分降序、同分按 `no` 升序排列，模糊结果最多取前 80 条。

---

## 使用场景

### 适合

- **本地文档 / 故事书 / FAQ / 笔记搜索**：用户打错一个字也能找到；
- **商品标题 / 菜单 / 配置项搜索**：精确优先，错字兜底；
- **通讯录 / 组织架构搜索**：姓名、部门、标签容错；
- **前端知识库 / 帮助中心**：零后端、零依赖；
- **需要高亮原文片段的搜索**：返回真实位置，可解释；
- **中短查询词**：中文 2–10 字词效果最佳；
- **中小型数据集**：内存缓存索引，输入防抖即可（实测数百集长篇正文建索引与查询均在毫秒级）。

### 不适合

- 语义搜索、同义词、拼音首字母、词干扩展；
- 长句子实体识别、品牌层级消歧；
- 海量数据、分布式检索、复杂相关性排序；
- 1 字查询的模糊匹配；
- 2 字短词的大范围模糊（默认只容 1 次错）；
- 需要把规格、人群、编号都作为必选业务条件的复杂筛选（本算法仅对纯数字 `no` 做硬过滤）。

---

## API 概览

模块只导出 3 个方法（浏览器挂在 `window.TocSearch`，Node 为 `module.exports`）：

```js
const { normalize, buildIndex, search } = TocSearch;
```

### `buildIndex(episodes)`

对记录数组构建内存索引，返回内部索引对象（请缓存复用，不要修改其字段）。

输入记录结构约定如下（多出的业务字段不影响索引，原样通过 `result.ep` 返回）：

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `no` | number | 建议 | 记录编号；纯数字查询只在这里精确匹配；同分排序依据 |
| `title` | string | 建议 | 标题，参与精确与模糊匹配 |
| `chapters` | array | 建议 | 子章节数组：`[{ title: "章节标题", blocks: [{ x: "正文段落" }] }]` |
| `date` / `seasonName` | string | 否 | 拼入 `meta` 字段参与匹配 |
| `meta` | array | 否 | `[{ k: "键", x: "值" }]`，拼入 `meta` 字段 |
| `footer` | object | 否 | 任意键值对（如标签、徽章），拼入 `meta` 字段 |

> 若你的数据是扁平的 `{ id, title, body }`，只需映射一层即可：
> `{ no: d.id, title: d.title, chapters: [{ title: '', blocks: [{ x: d.body }] }] }`。

### `search(index, rawQuery)`

```ts
type SearchMode = 'idle' | 'exact' | 'fuzzy' | 'none';
type FieldKey = 'no' | 'title' | 'chapter' | 'meta' | 'body';

interface SearchItem {
  no: number;        // 记录编号
  ep: object;        // 原始记录对象引用（可直接取详情数据）
  score: number;     // 相关度得分（仅用于内部排序参考）
  field: FieldKey;   // 最佳命中字段
  fuzzy: boolean;    // 是否模糊命中（建议 UI 显示「模糊匹配」标签）
  snippet: string;   // 原文上下文摘要（或标题原文）
  highStart: number; // snippet 内高亮起点（含）；无高亮时为 -1
  highEnd: number;   // snippet 内高亮终点（不含）
}

interface SearchResponse {
  mode: SearchMode;
  query: string;     // 原始查询串
  results: SearchItem[];
}
```

- `rawQuery` 为空白时返回 `mode: "idle"`、`results: []`；
- 有精确结果时只返回精确结果，`mode: "exact"`，每条 `fuzzy: false`；
- 精确为 0 且满足模糊门槛时返回 `mode: "fuzzy"`，每条 `fuzzy: true`；
- 都没有时返回 `mode: "none"`、`results: []`。

### `normalize(text)`

`normalize(text: unknown): string` —— 仅返回归一化字符串（详见上文「文本归一化」）。

### 关于底层 `fuzzyInText` 的说明

源码内部另有 `fuzzyInText(textN, q, maxD)`（局部模糊匹配核心）和 `normWithMap(raw)`（归一化+映射表），当前**未挂载到对外导出对象**上：

- 它们接收和返回的下标都是**归一化串上的下标**，直接对外暴露容易让调用方误当原文下标使用；
- 常规业务直接用 `search()` 拿到的 `snippet` + `highStart`/`highEnd` 已是原文下标，开箱即用；
- 如需只做单文本片段定位，可在 `fuzzy_search.js` 中找到 `fuzzyInText` 自行包装（注意先对 `text` 做归一化或自行映射下标）。

---

## 参数调优

所有可调参数集中在单文件 `fuzzy_search.js` 内：

| 想调什么 | 代码位置 | 当前值 |
|---|---|---|
| 模糊结果上限 | 顶部 `MAX_FUZZY_RESULTS` | 80 |
| 最小模糊触发长度 | `search()` 内 `joinedLen < 2` | 2 |
| 单 token 容错 `maxD` | `search()` 内 `tokens[k].length >= 6 ? 2 : 1` | ≥6 字容 2 次，其余 1 次 |
| 候选窗口细算上限 | `fuzzyInText()` 内 `MAX_CHECKS` | 600 |
| 字段模糊基础权重 | `matchTokenFuzzy()` 内 `consider(...)` 的 `baseW` | 2500 / 1300 / 650 / 320 |
| 距离惩罚与词频权重 | `matchTokenFuzzy()` 内 `consider()` 的 `score` 公式 | `baseW - dist*150 + min(40,freq)*12` |

### 误报太多

- 收紧 `maxD`（例如全部固定为 1，把 `>= 6 ? 2 : 1` 改为 `1`）；
- 提高词频权重（把 `12` 调大）或提高距离惩罚（把 `150` 调大）；
- 要求 `exactHits / query.length` 达到阈值；
- 2 字短词直接关闭模糊（例如触发模糊前要求某个 token 长度 ≥ 3）。

### 漏字召回不足

- 把 `maxD` 分档阈值从 6 调到 4 或 5；
- 检查 `MAX_CHECKS = 600` 是否在高频块场景下提前截断；
- 检查分块是否切到了极高频单字（如「的」「我」）。

### 中文 vs 英文

- 中文单字信息量大，2–4 字词差 1 字通常已很具体；
- 英文单词字符间相关性弱，5 字母词差 2 字母容易变成另一个真词；
- 英文场景建议按 `L * 0.2 ~ 0.3` 比例设定容错，并配合词干/拼音扩展另行设计。

---

## 性能与复杂度

设字段长度 `N`、查询词长度 `L`、容错 `maxD`、窗口宽度 `W = L + 2*maxD + 2`：

| 阶段 | 开销 | 说明 |
|---|---|---|
| 归一化与索引 | `O(N)` 一次性 | 文档建一次缓存，后续复用 |
| 块定位 | 原生 `indexOf` | 受 `MAX_CHECKS` 与 `dist === 0` 提前结束约束 |
| 窗口 DP | 最坏 `O(L*W)` | 行最小值超 `maxD` 立即中止，多数窗口前几行即剪枝 |
| 回溯与词频 | `O(L)` + 封顶缓存 | 词频封顶 40 次且单次查询内缓存 |

前端工程建议：

- 索引对象在内存中缓存，进入页面只建一次；
- 输入框 100–150ms 防抖；
- 结果上限 80 条兜底；
- 不需要 Web Worker 也能保持毫秒级响应。

---

## 已知局限

1. **不理解语义与同义词**：字符级编辑距离，救不了“望远镜 vs 天文镜”；
2. **不知道用户心里的真词**：只保证字长得像，必须标注“模糊”并展示高亮，把最终选择权交给用户；
3. **极短查询词不适合模糊**：拼接总长 < 2 直接放弃；
4. **短品牌/实体层级消歧需业务规则**：共享前缀只能弱加分，不能保证选中同一实体；
5. **不是对称的“两个词相似度”函数**：本算法面向“短查询词在长文本里找局部片段”，两词整体相似度比较需另行封装；
6. **同分平局保留先出现者**：同一字段内距离与命中数都相同时，保留在原文中先出现的片段。

---

## 设计原则

- **精确优先、模糊兜底**：精确有结果时不混入近形噪音；
- **结果必须可解释**：返回真实片段位置，支持高亮与摘要；
- **轻量但不简陋**：零依赖，但保留粗筛、剪枝、缓存等工程护栏；
- **把选择权交给用户**：低置信度时展示候选并明确标注模糊，不静默替用户决定。

---

## 目录结构

```text
fuzzy-local-search/
├── fuzzy_search.js              # 全部核心算法（单文件 UMD，ES5，零依赖）
├── 模糊搜索算法说明.md           # 算法原理、映射与复杂度详解
├── examples/
│   ├── index.html               # 可直接双击打开的浏览器演示页
│   └── demo.js
├── test/
│   └── fuzzy_search.test.js     # 基于 node:test 的单元测试（无需外部数据）
├── package.json
├── README.md
└── LICENSE
```

## 本地测试

需要 Node.js ≥ 18（使用内置测试运行器 `node:test`，零测试依赖）：

```bash
node --test test/fuzzy_search.test.js
# 或
npm test
```

## 贡献

欢迎提 Issue 和 PR。尤其欢迎：

- 更多语言/场景的归一化规则；
- 性能基准与真实数据集测试；
- 短词保护与实体消歧的改进方案；
- 文档与示例补充。

## License

[MIT](./LICENSE)
