'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const TocSearch = require(path.resolve(__dirname, '..', 'fuzzy_search.js'));

function mkEp(no, title, bodyText, extra) {
  return Object.assign({
    no: no,
    title: title,
    date: '10月1日',
    seasonName: '第一卷 · 星夜',
    meta: [{ k: '标签', x: '国旗' }],
    footer: { 徽章: '星星徽章' },
    chapters: [
      { title: '第一章 开头', blocks: [{ x: bodyText }] }
    ]
  }, extra || {});
}

test('归一化：大小写、全半角、空格与标点都抹平', () => {
  assert.equal(TocSearch.normalize('  ABCａｂｃ１２３，流星！\u3000望远镜 '), 'abcabc123流星望远镜');
});

test('空查询返回 idle 且不带结果', () => {
  const idx = TocSearch.buildIndex([mkEp(1, '甲', '乙')]);
  const r = TocSearch.search(idx, '   ');
  assert.equal(r.mode, 'idle');
  assert.equal(r.results.length, 0);
});

test('正文整句跨标点可搜', () => {
  const eps = [
    mkEp(301, '阳台上的小流星', '8月5日，天刚擦黑，南京城里的暑气还没散。'),
    mkEp(2, '别的故事', '今天去公园玩。')
  ];
  const idx = TocSearch.buildIndex(eps);
  const r = TocSearch.search(idx, '南京城里的暑气');
  assert.equal(r.mode, 'exact');
  assert.equal(r.results.length, 1);
  const it = r.results[0];
  assert.equal(it.no, 301);
  assert.equal(it.field, 'body');
  assert.equal(it.fuzzy, false);
  assert.ok(it.snippet.includes('南京城里的暑气'), it.snippet);
  assert.ok(it.highStart >= 0 && it.highEnd > it.highStart && it.highEnd <= it.snippet.length);
  assert.equal(it.snippet.slice(it.highStart, it.highEnd), '南京城里的暑气');
});

test('摘要高亮偏移在原文含空格/标点/换行时也准确（映射回原文字符）', () => {
  const body = '第一行：A, B 与 中文。\n第二段：宝贝，今天 看到了——望 远镜（新买的）！';
  const idx = TocSearch.buildIndex([mkEp(5, '普通标题', body)]);
  const r = TocSearch.search(idx, '望远镜');
  assert.equal(r.mode, 'exact');
  assert.equal(r.results.length, 1);
  const it = r.results[0];
  const seg = it.snippet.slice(it.highStart, it.highEnd);
  assert.equal(seg.replace(/[^望远镜]/g, ''), '望远镜');
  assert.ok(seg.includes('望') && seg.includes('镜'));
});

test('多关键词空格分隔按 AND 匹配，不要求紧挨着', () => {
  const eps = [
    mkEp(1, '流星下的夜晚', '小航举起望远镜看星空。'),
    mkEp(2, '流星雨', '今晚只有流星雨，没有别的东西。'),
    mkEp(3, '旧镜子', '那是一台旧望远镜。')
  ];
  const idx = TocSearch.buildIndex(eps);
  const r = TocSearch.search(idx, '流星 望远镜');
  assert.equal(r.mode, 'exact');
  assert.deepEqual(r.results.map(x => x.no), [1]);
});

test('纯数字只精确匹配编号，不把正文里所有数字都捞进来', () => {
  const eps = [mkEp(1, '第一条', '这里有100个苹果和1只鸟'), mkEp(2, '第二条', '数字100和12345')];
  const idx = TocSearch.buildIndex(eps);
  const r1 = TocSearch.search(idx, '001');
  assert.equal(r1.mode, 'exact');
  assert.equal(r1.results.length, 1);
  assert.equal(r1.results[0].no, 1);
  assert.equal(r1.results[0].field, 'no');
});

test('标题命中优先于正文命中，meta/footer/卷名仍能命中', () => {
  const eps = [
    mkEp(10, '普通故事', '大家都在说望远镜的话题。'),
    mkEp(11, '望远镜的秘密', '内容无关。')
  ];
  const idx = TocSearch.buildIndex(eps);
  const r = TocSearch.search(idx, '望远镜');
  assert.equal(r.results.length, 2);
  assert.equal(r.results[0].no, 11);
  assert.equal(r.results[0].field, 'title');
  const r2 = TocSearch.search(idx, '星星徽章');
  assert.equal(r2.results.length, 2);
  assert.equal(r2.results[0].field, 'meta');
});

test('模糊兜底：错别字「望眼镜」在零精确命中时找到「望远镜」', () => {
  const eps = [mkEp(7, '夏夜看星星', '小航举起望远镜，对准了月亮。'), mkEp(8, '完全无关', '今天吃面条。')];
  const idx = TocSearch.buildIndex(eps);
  const r = TocSearch.search(idx, '望眼镜');
  assert.equal(r.mode, 'fuzzy');
  assert.ok(r.results.length >= 1);
  assert.equal(r.results[0].no, 7);
  assert.equal(r.results[0].fuzzy, true);
  assert.ok(r.results[0].snippet.includes('望远镜'));
  assert.equal(r.results[0].snippet.slice(r.results[0].highStart, r.results[0].highEnd).length, 3);
});

test('精确命中存在时绝不混入模糊结果', () => {
  const eps = [mkEp(7, '夏夜看星星', '小航举起望远镜看天。'), mkEp(8, '望远镜直接命中', '望远镜在这。')];
  const idx = TocSearch.buildIndex(eps);
  const exact = TocSearch.search(idx, '望远镜');
  assert.equal(exact.mode, 'exact');
  assert.ok(exact.results.every(x => x.fuzzy === false));
  assert.ok(exact.results.some(x => x.no === 8));
});

test('特殊正则字符与 emoji 查询不崩溃、不误伤全部记录', () => {
  const idx = TocSearch.buildIndex([mkEp(1, '普通', '正文'), mkEp(2, '星*号 [测试]', '内容')]);
  const r = TocSearch.search(idx, '*[\\');
  assert.ok(r.mode === 'idle' || r.mode === 'none' || r.mode === 'exact');
  const r2 = TocSearch.search(idx, '[测试]');
  assert.equal(r2.results.length, 1);
  assert.equal(r2.results[0].no, 2);
});

test('模糊召回：漏字「望镜」优先框出完整「望远镜」', () => {
  const idx = TocSearch.buildIndex([mkEp(7, '夏夜看星星', '小航举起望远镜看天。'), mkEp(8, '眼镜铺', '他推了推眼镜。')]);
  const r = TocSearch.search(idx, '望镜');
  assert.equal(r.mode, 'fuzzy');
  const it = r.results.find(x => x.no === 7);
  assert.ok(it, '应召回望远镜所在记录');
  assert.ok(it.snippet.slice(it.highStart, it.highEnd).includes('望远镜'), it.snippet);
});

test('精确章节名命中也返回带高亮的章节标题摘要', () => {
  const idx = TocSearch.buildIndex([mkEp(20, '普通标题', '正文无关', { chapters: [{ title: '第五章 望远镜里的月亮', blocks: [{ x: '无关内容' }] }] })]);
  const r = TocSearch.search(idx, '望远镜');
  assert.equal(r.mode, 'exact');
  assert.equal(r.results[0].field, 'chapter');
  assert.equal(r.results[0].snippet.slice(r.results[0].highStart, r.results[0].highEnd), '望远镜');
});
