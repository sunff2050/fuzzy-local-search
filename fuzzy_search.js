/* 目录全文 + 模糊搜索（纯内存索引，ES5 UMD，无外部依赖） */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TocSearch = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var FIELD_RANK = { no: 5, title: 4, chapter: 3, meta: 2, body: 1 };
  var MAX_FUZZY_RESULTS = 80;

  function normalize(s) {
    var str = String(s == null ? "" : s), out = "";
    for (var i = 0; i < str.length; i++) {
      var code = str.charCodeAt(i);
      if (code === 0x3000) code = 0x20;
      else if (code >= 0xff01 && code <= 0xff5e) code -= 0xfee0;
      var ch = String.fromCharCode(code).toLowerCase();
      var c = ch.charCodeAt(0);
      if ((c >= 97 && c <= 122) || (c >= 48 && c <= 57) || (c >= 0x3400 && c <= 0x9fff)) out += ch;
    }
    return out;
  }

  function normWithMap(raw) {
    var out = "", map = [], mapEnd = [];
    for (var i = 0; i < raw.length; i++) {
      var code = raw.charCodeAt(i);
      if (code === 0x3000) code = 0x20;
      else if (code >= 0xff01 && code <= 0xff5e) code -= 0xfee0;
      var ch = String.fromCharCode(code).toLowerCase();
      var c = ch.charCodeAt(0);
      if ((c >= 97 && c <= 122) || (c >= 48 && c <= 57) || (c >= 0x3400 && c <= 0x9fff)) {
        out += ch;
        map.push(i);
        mapEnd.push(i + 1);
      }
    }
    return { n: out, map: map, mapEnd: mapEnd };
  }

  function metaText(ep) {
    var parts = [ep.date, ep.seasonName];
    (ep.meta || []).forEach(function (m) { parts.push(m.k, m.x); });
    Object.keys(ep.footer || {}).forEach(function (k) { parts.push(k, ep.footer[k]); });
    return parts.join(" ");
  }

  function buildIndex(episodes) {
    var recs = [];
    for (var i = 0; i < (episodes || []).length; i++) {
      var ep = episodes[i];
      var chapters = [];
      var allParts = [];
      (ep.chapters || []).forEach(function (ch) {
        var bodyRaw = (ch.blocks || []).map(function (b) { return b && typeof b.x === "string" ? b.x : ""; }).join("\n");
        var bm = normWithMap(bodyRaw);
        var tN = normalize(ch.title || "");
        var tm = normWithMap(ch.title || "");
        chapters.push({ title: ch.title || "", titleN: tN, titleMap: tm.map, titleMapEnd: tm.mapEnd, text: bodyRaw, n: bm.n, map: bm.map, mapEnd: bm.mapEnd });
        allParts.push(tN, bm.n);
      });
      var etm = normWithMap(ep.title || "");
      recs.push({
        ep: ep,
        noNum: Number(ep.no),
        titleRaw: String(ep.title || ""),
        titleMap: etm.map,
        titleMapEnd: etm.mapEnd,
        titleN: normalize(ep.title || ""),
        metaN: normalize(metaText(ep)),
        chapters: chapters,
        bodyAllN: allParts.join("")
      });
    }
    var corpus = recs.map(function (r) { return r.bodyAllN; }).join("|");
    return { records: recs, corpus: corpus };
  }

  function makeSnippet(ch, nStart, nEnd) {
    var pre = 18, post = 24;
    var wStart = Math.max(0, nStart - pre);
    var wEnd = Math.min(ch.n.length, Math.max(nEnd, nStart + 1) + post);
    if (wStart >= wEnd) wStart = Math.max(0, wEnd - 1);
    var rawStart = ch.map[wStart];
    var rawEnd = ch.mapEnd[wEnd - 1];
    var hiS = ch.map[nStart];
    var hiE = ch.mapEnd[Math.max(nStart, nEnd - 1)] !== undefined ? ch.mapEnd[nEnd - 1] : ch.mapEnd[ch.map.length - 1];
    if (rawStart == null || rawEnd == null || hiS == null || hiE == null) {
      return { snippet: "", highStart: -1, highEnd: -1 };
    }
    var prefix = wStart > 0 ? "…" : "";
    var suffix = wEnd < ch.n.length ? "…" : "";
    var snippet = prefix + ch.text.slice(rawStart, rawEnd) + suffix;
    return { snippet: snippet, highStart: hiS - rawStart + prefix.length, highEnd: hiE - rawStart + prefix.length };
  }

  function findExactInChapters(rec, t) {
    for (var i = 0; i < rec.chapters.length; i++) {
      var pos = rec.chapters[i].n.indexOf(t);
      if (pos >= 0) return { chIdx: i, pos: pos };
    }
    return null;
  }

  function matchTokenExact(rec, t) {
    if (/^\d+$/.test(t)) {
      return rec.noNum === Number(t) ? { field: "no", weight: 10000, chIdx: -1, pos: -1, nEnd: -1 } : null;
    }
    var best = null;
    function pick(field, weight, chIdx, pos, nEnd) {
      if (!best || weight > best.weight) best = { field: field, weight: weight, chIdx: chIdx, pos: pos, nEnd: nEnd };
    }
    var pTitle = rec.titleN.indexOf(t);
    if (pTitle >= 0) pick("title", 3000 + (t.length * 10), -2, pTitle, pTitle + t.length);
    for (var c = 0; c < rec.chapters.length; c++) {
      var tp = rec.chapters[c].titleN.indexOf(t);
      if (tp >= 0) { pick("chapter", 1500 + t.length * 10, c, tp, tp + t.length); break; }
    }
    if (rec.metaN.indexOf(t) >= 0) pick("meta", 800 + t.length * 5, -1, -1, -1);
    var body = findExactInChapters(rec, t);
    if (body) pick("body", 200 + t.length * 5, body.chIdx, body.pos, body.pos + t.length);
    return best;
  }

  // 在 textN 中用「2 分块鸽巢 + 编辑距离回溯」找与 q 编辑距离 <= maxD 的最佳片段
  function fuzzyInText(textN, q, maxD) {
    var L = q.length, n = textN.length;
    if (!L || !n) return null;
    var mid = Math.ceil(L / 2);
    var chunks = L >= 2 ? [q.slice(0, mid), q.slice(mid)] : [q];
    var W = L + 2 * maxD + 2;
    var best = null;
    var checked = 0, MAX_CHECKS = 600;
    var doneStarts = Object.create(null);

    function checkStart(s) {
      s = Math.max(0, Math.min(n - 1, s));
      if (doneStarts[s]) return;
      doneStarts[s] = 1;
      var win = textN.slice(s, s + W);
      var wlen = win.length;
      if (!wlen) return;
      checked++;
      var dp = new Array(L + 1), dh = new Array(L + 1), dir = new Array(L + 1);
      for (var i = 0; i <= L; i++) {
        dp[i] = new Array(wlen + 1);
        dh[i] = new Array(wlen + 1);
        dir[i] = new Array(wlen + 1);
        dp[i][0] = i; dh[i][0] = 0;
      }
      for (var j = 0; j <= wlen; j++) { dp[0][j] = 0; dh[0][j] = 0; }
      for (i = 1; i <= L; i++) {
        var rowMin = wlen + L;
        var qi = q.charCodeAt(i - 1);
        for (j = 1; j <= wlen; j++) {
          var same = qi === win.charCodeAt(j - 1);
          var c1 = dp[i - 1][j - 1] + (same ? 0 : 1), h1 = dh[i - 1][j - 1] + (same ? 1 : 0);
          var c2 = dp[i - 1][j] + 1, h2 = dh[i - 1][j];
          var c3 = dp[i][j - 1] + 1, h3 = dh[i][j - 1];
          var bc = c1, bh = h1, bd = 1;
          if (c2 < bc || (c2 === bc && h2 > bh)) { bc = c2; bh = h2; bd = 2; }
          if (c3 < bc || (c3 === bc && h3 > bh)) { bc = c3; bh = h3; bd = 3; }
          dp[i][j] = bc; dh[i][j] = bh; dir[i][j] = bd;
          if (bc < rowMin) rowMin = bc;
        }
        if (rowMin > maxD) return;
      }
      for (j = 1; j <= wlen; j++) {
        if (dp[L][j] > maxD) continue;
        var bi = L, bj = j;
        while (bi > 0) {
          var d = dir[bi][bj];
          if (d === 1) { bi--; bj--; }
          else if (d === 3) { bj--; }
          else { bi--; }
        }
        var start = s + bj, end = s + j;
        var dist = dp[L][j];
        var exactHits = dh[L][j];
        var spanLen = Math.max(1, end - start);
        var spanDiff = Math.abs(spanLen - L);
        if (!best || dist < best.dist || (dist === best.dist && (exactHits > best.exactHits || (exactHits === best.exactHits && (spanDiff < best.spanDiff || (spanDiff === best.spanDiff && spanLen > (best.end - best.start))))))) {
          best = { dist: dist, start: start, end: start + spanLen, exactHits: exactHits, spanDiff: spanDiff };
        }
      }
    }

    for (var c = 0; c < chunks.length && checked < MAX_CHECKS; c++) {
      var ch = chunks[c];
      if (!ch) continue;
      var off = c === 0 ? 0 : mid;
      var pos = textN.indexOf(ch, 0);
      while (pos >= 0 && checked < MAX_CHECKS) {
        for (var d = -maxD; d <= maxD && checked < MAX_CHECKS; d++) {
          checkStart(pos - off + d - maxD);
        }
        pos = textN.indexOf(ch, pos + 1);
      }
      if (best && best.dist === 0) return best;
    }
    return best;
  }

  function titleSnippet(raw, map, mapEnd, nStart, nEnd) {
    if (!map.length || nStart < 0 || nEnd <= nStart) return { snippet: raw, highStart: -1, highEnd: -1 };
    var hiS = map[nStart], hiE = mapEnd[Math.min(nEnd - 1, mapEnd.length - 1)];
    if (hiS == null || hiE == null) return { snippet: raw, highStart: -1, highEnd: -1 };
    return { snippet: raw, highStart: hiS, highEnd: hiE };
  }

  function matchTokenFuzzy(rec, t, maxD, freqOf) {
    var best = null;
    function consider(field, baseW, dist, freq, sn) {
      var score = baseW - dist * 150 + Math.min(40, freq || 0) * 12;
      if (!best || score > best.weight) best = { field: field, weight: score, sn: sn, dist: dist };
    }
    var ft = fuzzyInText(rec.titleN, t, maxD);
    if (ft) consider("title", 2500, ft.dist, freqOf(rec.titleN.slice(ft.start, ft.end)), titleSnippet(rec.titleRaw, rec.titleMap, rec.titleMapEnd, ft.start, ft.end));
    for (var c = 0; c < rec.chapters.length; c++) {
      var ch = rec.chapters[c];
      var fc = fuzzyInText(ch.titleN, t, maxD);
      if (fc) consider("chapter", 1300, fc.dist, freqOf(ch.titleN.slice(fc.start, fc.end)), titleSnippet(ch.title, ch.titleMap, ch.titleMapEnd, fc.start, fc.end));
      var fb = fuzzyInText(ch.n, t, maxD);
      if (fb) consider("body", 320, fb.dist, freqOf(ch.n.slice(fb.start, fb.end)), makeSnippet(ch, fb.start, fb.end));
    }
    if (t.length >= 3) {
      var fm = fuzzyInText(rec.metaN, t, maxD);
      if (fm) consider("meta", 650, fm.dist, 1, { snippet: "", highStart: -1, highEnd: -1 });
    }
    return best;
  }

  function search(index, rawQuery) {
    var raw = String(rawQuery == null ? "" : rawQuery);
    var tokens = raw.split(/[\s,，、;；]+/).map(normalize).filter(function (t) { return t.length > 0; });
    if (!tokens.length) return { mode: "idle", query: raw, results: [] };

    var exactList = [];
    for (var i = 0; i < index.records.length; i++) {
      var rec = index.records[i];
      var score = 0, primary = null, bodyHit = null, bestM = null, allOk = true;
      for (var t = 0; t < tokens.length; t++) {
        var m = matchTokenExact(rec, tokens[t]);
        if (!m) { allOk = false; break; }
        score += m.weight;
        if (!bestM || m.weight > bestM.weight) bestM = m;
        if (!primary || FIELD_RANK[m.field] > FIELD_RANK[primary]) primary = m.field;
        if (m.field === "body" && (!bodyHit || m.chIdx < bodyHit.chIdx)) bodyHit = m;
      }
      if (!allOk) continue;
      var sn = { snippet: "", highStart: -1, highEnd: -1 };
      var showM = (bestM && bestM.field !== "body" && bestM.field !== "meta" && bestM.field !== "no") ? bestM : bodyHit;
      if (showM && showM.field === "body" && showM.chIdx >= 0) {
        var ch = rec.chapters[showM.chIdx];
        sn = makeSnippet(ch, showM.pos, showM.nEnd);
      } else if (showM && showM.field === "title" && showM.chIdx === -2) {
        sn = titleSnippet(rec.titleRaw, rec.titleMap, rec.titleMapEnd, showM.pos, showM.nEnd);
      } else if (showM && showM.field === "chapter" && showM.chIdx >= 0) {
        var ch2 = rec.chapters[showM.chIdx];
        sn = titleSnippet(ch2.title, ch2.titleMap, ch2.titleMapEnd, showM.pos, showM.nEnd);
      }
      if (!sn.snippet) sn = { snippet: String(rec.ep.title || ""), highStart: -1, highEnd: -1 };
      exactList.push({
        no: rec.noNum, ep: rec.ep, score: score, field: primary, fuzzy: false,
        snippet: sn.snippet, highStart: sn.highStart, highEnd: sn.highEnd
      });
    }

    if (exactList.length) {
      exactList.sort(function (a, b) { return b.score - a.score || Number(a.no) - Number(b.no); });
      return { mode: "exact", query: raw, results: exactList };
    }

    var joinedLen = tokens.join("").length;
    if (joinedLen < 2) return { mode: "none", query: raw, results: [] };
    var maxD = joinedLen >= 6 ? 2 : 1;
    var fuzzyList = [];
    var freqCache = {};
    var corpus = index.corpus || "";
    function freqOf(sub) {
      if (!sub || sub.length < 2) return 1;
      if (Object.prototype.hasOwnProperty.call(freqCache, sub)) return freqCache[sub];
      var cnt = 0, pos = corpus.indexOf(sub, 0);
      while (pos >= 0 && cnt < 40) { cnt++; pos = corpus.indexOf(sub, pos + sub.length); }
      freqCache[sub] = cnt;
      return cnt;
    }
    for (i = 0; i < index.records.length; i++) {
      rec = index.records[i];
      var fScore = 0, fField = null, fSn = null, fOk = true;
      for (var k = 0; k < tokens.length; k++) {
        if (/^\d+$/.test(tokens[k])) { fOk = false; break; }
        var fm = matchTokenFuzzy(rec, tokens[k], tokens[k].length >= 6 ? 2 : 1, freqOf);
        if (!fm) { fOk = false; break; }
        fScore += fm.weight;
        if (!fField || fm.weight > fScore - fm.weight) { fField = fm.field; fSn = fm.sn; }
        else if (!fSn) { fSn = fm.sn; }
      }
      if (!fOk) continue;
      fSn = fSn || { snippet: String(rec.ep.title || ""), highStart: 0, highEnd: String(rec.ep.title || "").length };
      if (!fSn.snippet) fSn = { snippet: String(rec.ep.title || ""), highStart: -1, highEnd: -1 };
      fuzzyList.push({
        no: rec.noNum, ep: rec.ep, score: fScore, field: fField, fuzzy: true,
        snippet: fSn.snippet, highStart: fSn.highStart, highEnd: fSn.highEnd
      });
    }
    fuzzyList.sort(function (a, b) { return b.score - a.score || Number(a.no) - Number(b.no); });
    if (fuzzyList.length) {
      return { mode: "fuzzy", query: raw, results: fuzzyList.slice(0, MAX_FUZZY_RESULTS) };
    }
    return { mode: "none", query: raw, results: [] };
  }

  return { normalize: normalize, buildIndex: buildIndex, search: search };
});
