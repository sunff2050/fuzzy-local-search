🌐 **English** | [简体中文](README.zh-CN.md)

# Fuzzy Local Search

> A zero-dependency, pure front-end, lightweight fuzzy search algorithm with typo tolerance.  
> Exact match first, fuzzy as fallback; hits are explainable, highlights are locatable.

[![license](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](./fuzzy_search.js)
[![size](https://img.shields.io/badge/size-13.4KB_(gzip_4.1KB)-brightgreen.svg)](./fuzzy_search.js)

---

## What this is

`Fuzzy Local Search` is a **typo-tolerant substring localization and multi-field record search algorithm** for local JavaScript in the browser.

The problem it solves is very specific:

> The user types a short query that may have one character wrong, one character missing, or one character extra;  
> find the **most similar real fragment** inside a long text, return its position in the original text, and support highlighting.

It is not a general-purpose search engine, not semantic search, and not vector retrieval.  
It does one thing only: **explainable, typo-tolerant local matching inside local text**.

---

## Core highlights

### 1. Zero dependencies, pure front-end, single file

- No backend, no tokenizer library, no Web Worker dependency;
- one JS file is all you need (`fuzzy_search.js`, roughly 13.4 KB raw, about 4.1 KB gzipped);
- ES5 UMD export: works both as a browser `<script>` global `TocSearch` and through Node `require()`;
- it never touches the DOM, so it pairs with vanilla JS / Vue / React alike.

### 2. Exact first, fuzzy as fallback

- Normal queries take the exact substring path: fast, with few false positives;
- fuzzy search is triggered only when the exact result count is 0;
- everyday searching stays exact while typo cases get a safety net; `mode` and the `fuzzy` flag make it easy for the UI to label the difference.

### 3. Hits are explainable, highlights are locatable

- The response is not just "which record matched";
- it also returns the similar fragment `snippet` that actually exists in the source text, plus its highlight range `[highStart, highEnd)`;
- for example, querying "望眼镜" (a misspelling of "telescope") highlights "望远镜" — the correct form present in the source.

### 4. Complete normalization, positions never lost

- Full-width/half-width characters, case, punctuation and spaces are all handled uniformly;
- a mapping from normalized indices back to source indices is maintained internally (`map` / `mapEnd`);
- when the source text contains spaces, punctuation or newlines, the returned `highStart`/`highEnd` still point into the **raw, uncleaned text**.

### 5. Local fuzzy matching, not whole-string alignment

- Irrelevant content at the head of the text may be skipped (`dp[0][j] = 0`);
- suited to the "a long text contains a short query" case;
- windowed DP with row-minimum pruning: non-candidate windows abort within the first few rows.

### 6. Lightweight, but with complete engineering considerations

- Chunked pigeonhole screening of candidate positions (native `indexOf`);
- bounded-window two-objective dynamic programming (edit distance first, exact-source-character hits second);
- multi-endpoint backtracking and snippet adjudication;
- performance guardrails such as `MAX_CHECKS = 600`, word-frequency counting capped at 40 and cached, and a cap of 80 fuzzy results.

---

## Why not Elasticsearch / a third-party library

| Option | Where it fits | How this algorithm differs |
|---|---|---|
| Elasticsearch fuzzy | Server-side, massive data, term-level typo tolerance | This algorithm is pure front-end, substring-level local matching, with no tokenization noise |
| Fuse.js | General-purpose front-end fuzzy search | This algorithm stresses exact-first matching and source-fragment-level highlighting, with dedicated guardrails for 2–6 character Chinese queries |
| Backend search API | Large data, complex ranking | This algorithm has zero backend, zero network, millisecond local responses |

If your situation is:

- the data volume is not large;
- search happens locally in the front end;
- queries are short;
- you need the source fragment highlighted;
- you do not want a backend or a tokenization dependency;

then this algorithm was designed for it.

---

## Quick start

> This package is **not published to the public npm registry** — load the file with a `<script>` tag, download it from GitHub, or install it from the git URL.

### Option 1: browser `<script>` tag (zero build)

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

  var index = TocSearch.buildIndex(episodes); // build the index once, then reuse it from memory
  var result = TocSearch.search(index, "望眼镜");

  console.log(result.mode);              // "fuzzy" (auto fallback when the exact path returns 0)
  console.log(result.results[0].fuzzy);  // true (the per-record fuzzy flag)
  // first result: snippet = "如何观测望远镜", highStart = 4, highEnd = 7 (framing "望远镜" exactly)
</script>
```

### Option 2: Node / CommonJS

```bash
git clone https://github.com/sunff2050/fuzzy-local-search.git
# or install from the git URL with npm:
# npm install github:sunff2050/fuzzy-local-search
```

```js
const TocSearch = require('./fuzzy_search.js'); // if installed from the git URL via npm, use require('fuzzy-local-search')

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

### Input debouncing + safe highlight rendering example

The module does no input throttling itself; debounce the input field by 100–150 ms on the caller side. When assembling HTML, **escape the text first and only ever concatenate a fixed `<mark>` tag** to prevent XSS:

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

A complete interactive demo lives in [`examples/index.html`](./examples/index.html), and **you can just double-click it and open it in a browser** (you can also enable GitHub Pages for an online preview).

---

## Core capabilities

### Text normalization

`TocSearch.normalize(text)` returns the normalized **string**:

- ideographic space `U+3000` → half-width space;
- full-width ASCII `U+FF01`–`U+FF5E` → converted to half-width;
- Latin letters are lowercased uniformly;
- only CJK characters (`\u3400`–`\u9FFF`), `a-z` and `0-9` are kept; all other spaces, punctuation and symbols are discarded.

```js
TocSearch.normalize('  ABCａｂｃ１２３，流星！\u3000望远镜 ');
// => 'abcabc123流星望远镜'
```

Internally the module also uses `normWithMap(raw)` to build the `map` and `mapEnd` arrays at the same time, mapping each normalized range precisely back to source indices.

### Multi-word queries

- Split on `/[\s,，、;；]+/`, then normalize each piece and drop empty strings to get `tokens`;
- every token must hit the record: logical **AND**;
- multiple words need neither be adjacent nor match within the same field;
- the scores of the individual tokens are summed into the overall relevance.

### Pure-number protection

- A purely numeric token (`/^\d+$/`) only matches the record number field `no` (exact equality on `Number(token)`, so `001` equals `1`);
- digit substrings in body text are not scanned and do not take part in fuzzy matching, which prevents pulling in every paragraph in the corpus that contains a number.

### Fuzzy trigger conditions

| Condition | Rule |
|---|---|
| When it triggers | Total exact-search hit count = 0 |
| Minimum length | Normalized total length of all tokens concatenated ≥ 2 |
| Per-token tolerance `maxD` | Based on **each token's own length**: `t.length >= 6 ? 2 : 1` (concatenating several words never loosens the limit for a single token) |
| Fuzzy on label/meta fields | Only participates when `t.length >= 3` |
| Pure-number tokens | Skipped outright in the fuzzy phase, never fallen back on |

### The three-step core algorithm

1. **Chunked pigeonhole screening**: the query is split into halves, native `indexOf` finds candidate positions, start points are derived backwards and de-duplicated, and at most 600 windows are computed in detail per field;
2. **Bounded-window two-objective DP**: semi-global edit distance inside a window of width `W = L + 2*maxD + 2`, comparing cost `c` first and exact-character hit count `h` on ties, with immediate pruning as soon as a row minimum exceeds `maxD`;
3. **Multi-endpoint backtracking and adjudication**: backtrack from every endpoint in the last row whose value is `<= maxD`, then pick the best snippet using the four-level priority `dist` → `exactHits` → `spanDiff` → `spanLen`.

### Scoring and ranking

```text
score = baseW(field) - 150 * dist + 12 * min(40, freq)
```

- Fuzzy field base weights: title 2500 / subtitle 1300 / label meta 650 / body 320;
- Exact hit base weights: number 10000 / title 3000+ / subtitle 1500+ / label meta 800+ / body 200+ (further adjusted by word length);
- Edit-distance penalty: the more mismatches, the later it ranks;
- Corpus word-frequency bonus: the body text of every record is joined with `|` to count candidate-fragment frequency, so high-frequency real words beat low-frequency look-alike combinations (fragments shorter than 2 characters default to frequency 1);
- The final list is sorted by total score descending, ties broken by `no` ascending, and at most the first 80 fuzzy results are kept.

---

## Use cases

### A good fit

- **Local documents / story books / FAQ / note search**: a single mistyped character still finds it;
- **Product titles / menus / configuration items**: exact first, typos covered;
- **Contacts / org-chart search**: tolerance on names, departments and labels;
- **Front-end knowledge bases / help centers**: zero backend, zero dependencies;
- **Search that must highlight the source fragment**: real positions returned, explainable;
- **Short to medium queries**: Chinese words of 2–10 characters work best;
- **Small and medium-sized data sets**: the index is cached in memory and input debouncing is enough (measured: building the index and querying several hundred episodes of long body text stays in the millisecond range).

### Not a good fit

- Semantic search, synonyms, pinyin initials, stemming expansion;
- entity recognition in long sentences, brand hierarchy disambiguation;
- massive data, distributed retrieval, complex relevance ranking;
- fuzzy matching for 1-character queries;
- wide fuzzy matching on 2-character short words (only 1 error tolerated by default);
- complex filtering where specifications, audience and codes must all be mandatory business conditions (this algorithm hard-filters only the pure-number `no`).

---

## API overview

The module exports only 3 methods (attached to `window.TocSearch` in the browser, `module.exports` in Node):

```js
const { normalize, buildIndex, search } = TocSearch;
```

### `buildIndex(episodes)`

Builds an in-memory index over an array of records and returns the internal index object (cache and reuse it; do not modify its fields).

The expected input record structure is as follows (extra business fields do not affect the index and are passed straight through in `result.ep`):

| Field | Type | Required | Description |
|---|---|---|---|
| `no` | number | Recommended | Record number; pure-number queries match exactly here only; tie-break key for ranking |
| `title` | string | Recommended | Title, participates in both exact and fuzzy matching |
| `chapters` | array | Recommended | Array of sub-chapters: `[{ title: "chapter title", blocks: [{ x: "body paragraph" }] }]` |
| `date` / `seasonName` | string | No | Concatenated into the `meta` field and matched |
| `meta` | array | No | `[{ k: "key", x: "value" }]`, concatenated into the `meta` field |
| `footer` | object | No | Arbitrary key/value pairs (labels, badges, etc.), concatenated into the `meta` field |

> If your data is flat, `{ id, title, body }`, a single mapping layer is enough:
> `{ no: d.id, title: d.title, chapters: [{ title: '', blocks: [{ x: d.body }] }] }`.

### `search(index, rawQuery)`

```ts
type SearchMode = 'idle' | 'exact' | 'fuzzy' | 'none';
type FieldKey = 'no' | 'title' | 'chapter' | 'meta' | 'body';

interface SearchItem {
  no: number;        // record number
  ep: object;        // reference to the original record (its detail fields are available directly)
  score: number;     // relevance score (internal ordering reference only)
  field: FieldKey;   // best-matching field
  fuzzy: boolean;    // fuzzy hit (suggest showing a "fuzzy match" badge in the UI)
  snippet: string;   // context snippet from the source text (or the title itself)
  highStart: number; // inclusive highlight start inside snippet; -1 when there is none
  highEnd: number;   // exclusive highlight end inside snippet
}

interface SearchResponse {
  mode: SearchMode;
  query: string;     // original query string
  results: SearchItem[];
}
```

- A blank `rawQuery` returns `mode: "idle"` and `results: []`;
- when exact results exist, only they are returned, with `mode: "exact"` and `fuzzy: false` on every item;
- when there are 0 exact hits and the fuzzy thresholds are met, `mode: "fuzzy"` is returned with `fuzzy: true` on every item;
- when neither produces anything, `mode: "none"` and `results: []` are returned.

### `normalize(text)`

`normalize(text: unknown): string` — returns only the normalized string (see "Text normalization" above).

### Notes on the underlying `fuzzyInText`

The source additionally contains `fuzzyInText(textN, q, maxD)` (the local fuzzy matching core) and `normWithMap(raw)` (normalization + index map); at present they are **not attached to the exported object**:

- The indices they accept and return are **indices into the normalized string**, so exposing them directly makes it easy for callers to mistake them for source indices;
- for ordinary use, the `snippet` plus `highStart`/`highEnd` you get from `search()` are already source indices, ready to use;
- if you only need to locate a match within a single text fragment, find `fuzzyInText` in `fuzzy_search.js` and wrap it yourself (note that `text` must be normalized first, or you map the indices yourself).

---

## Parameter tuning

All tunable parameters live inside the single file `fuzzy_search.js`:

| What you want to tune | Where in the code | Current value |
|---|---|---|
| Fuzzy result cap | `MAX_FUZZY_RESULTS` at the top | 80 |
| Minimum fuzzy trigger length | `joinedLen < 2` inside `search()` | 2 |
| Per-token tolerance `maxD` | `tokens[k].length >= 6 ? 2 : 1` inside `search()` | ≥6 characters tolerate 2 errors, otherwise 1 |
| Candidate window computation cap | `MAX_CHECKS` inside `fuzzyInText()` | 600 |
| Field fuzzy base weights | the `baseW` in `consider(...)` inside `matchTokenFuzzy()` | 2500 / 1300 / 650 / 320 |
| Distance penalty and word-frequency weight | the `score` formula in `consider()` inside `matchTokenFuzzy()` | `baseW - dist*150 + min(40,freq)*12` |

### Too many false positives

- Tighten `maxD` (for example pin it to 1 by changing `>= 6 ? 2 : 1` to `1`);
- raise the word-frequency weight (increase `12`) or the distance penalty (increase `150`);
- require `exactHits / query.length` to reach a threshold;
- switch fuzzy off for 2-character short words entirely (for example require at least one token of length ≥ 3 before triggering fuzzy).

### Too little recall for missing characters

- Lower the `maxD` tier threshold from 6 to 4 or 5;
- check whether `MAX_CHECKS = 600` truncates early in high-frequency block scenarios;
- check whether the blocks were cut on extremely high-frequency single characters (such as 「的」 or 「我」).

### Chinese vs English

- A Chinese character carries a lot of information, so 1 differing character in a 2–4 character word is usually already very specific;
- letters within an English word correlate weakly, so 2 differing letters in a 5-letter word easily turn it into another real word;
- for English, set the tolerance as a ratio around `L * 0.2 ~ 0.3` and design stemming/pinyin expansion separately.

---

## Performance and complexity

Let the field length be `N`, the query length `L`, the tolerance `maxD`, and the window width `W = L + 2*maxD + 2`:

| Stage | Cost | Notes |
|---|---|---|
| Normalization and indexing | `O(N)` one time | Build once per document and reuse the cache afterwards |
| Block location | native `indexOf` | Constrained by `MAX_CHECKS` and the early exit on `dist === 0` |
| Window DP | `O(L*W)` worst case | Aborts as soon as a row minimum exceeds `maxD`; most windows are pruned in the first few rows |
| Backtracking and word frequency | `O(L)` + capped cache | Frequency counting is capped at 40 and cached within a single query |

Front-end engineering recommendations:

- cache the index object in memory and build it only once per page entry;
- debounce the input field by 100–150 ms;
- keep the cap of 80 results as a fallback;
- millisecond responses are achievable without a Web Worker.

---

## Known limitations

1. **No understanding of semantics or synonyms**: character-level edit distance cannot bridge "望远镜 vs 天文镜";
2. **It does not know the word the user has in mind**: it only guarantees that the characters look alike, so you must label results as "fuzzy" and show the highlight, leaving the final choice to the user;
3. **Very short queries are not suited to fuzzy**: a concatenated total length below 2 gives up outright;
4. **Hierarchy disambiguation for short brands/entities needs business rules**: a shared prefix can only be given a weak bonus and cannot guarantee selecting the same entity;
5. **It is not a symmetric "similarity between two words" function**: this algorithm targets "finding a local fragment of a short query inside a long text"; comparing overall similarity between two words needs its own wrapper;
6. **Score ties keep the earlier occurrence**: within the same field, when both distance and hit count are equal, the fragment appearing earlier in the source text is kept.

---

## Design principles

- **Exact first, fuzzy as fallback**: look-alike noise is never mixed in while exact results exist;
- **Results must be explainable**: real fragment positions are returned, supporting highlighting and summaries;
- **Lightweight but not crude**: zero dependencies, yet screening, pruning and caching guardrails are all retained;
- **Hand the choice to the user**: at low confidence, show candidates and clearly label them as fuzzy instead of silently deciding for the user.

---

## Directory structure

```text
fuzzy-local-search/
├── fuzzy_search.js              # all core logic (single-file UMD, ES5, zero dependencies)
├── 模糊搜索算法说明.md           # algorithm rationale, character mapping and complexity in depth
├── examples/
│   ├── index.html               # browser demo you can open with a double-click
│   └── demo.js
├── test/
│   └── fuzzy_search.test.js     # unit tests on node:test (no external data needed)
├── package.json
├── README.md
└── LICENSE
```

## Local testing

Requires Node.js ≥ 18 (uses the built-in test runner `node:test`, zero test dependencies):

```bash
node --test test/fuzzy_search.test.js
# or
npm test
```

## Contributing

Issues and PRs are welcome. Especially:

- normalization rules for more languages/scenarios;
- performance benchmarks and real data set tests;
- improvements to short-word protection and entity disambiguation;
- additional documentation and examples.

## License

[MIT](./LICENSE)
