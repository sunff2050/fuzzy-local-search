(function () {
  "use strict";

  var sampleEpisodes = [
    {
      no: 1, title: "夏夜的第一架望远镜", date: "7月1日", seasonName: "第一卷 · 星空",
      meta: [{ k: "地点", x: "郊外天文台" }], footer: { 标签: "观星" },
      chapters: [{ title: "调试焦距", blocks: [
        { x: "傍晚的风吹过山坡，林小满把望远镜架在三脚架上，小心地旋转调焦旋钮。" },
        { x: "镜片里月亮的环形山一点点清晰起来，连远处陨石坑的阴影都能看清。" }
      ] }]
    },
    {
      no: 2, title: "月球车的轮子陷进沙里", date: "7月2日", seasonName: "第一卷 · 星空",
      meta: [{ k: "地点", x: "模拟火星基地" }], footer: { 标签: "工程" },
      chapters: [{ title: "沙坑脱困", blocks: [
        { x: "遥控月球车的左轮卡进了细沙，大家找来几块金属板垫在轮子下面。" },
        { x: "老师提醒我们，真正的月球表面覆盖着厚厚的月壤，和地球上的沙子不一样。" }
      ] }]
    },
    {
      no: 3, title: "指南针与地磁场", date: "7月3日", seasonName: "第一卷 · 星空",
      meta: [{ k: "地点", x: "科学教室" }], footer: { 标签: "磁学" },
      chapters: [{ title: "为什么总是指向南", blocks: [
        { x: "小满把指南针放在桌面上，发现红色的指针轻轻晃动几下后指向南方。" },
        { x: "原来地球本身就是一块巨大的磁体，指南针正是受到地磁场的作用。" }
      ] }]
    },
    {
      no: 4, title: "一块来自宇宙的陨石", date: "7月4日", seasonName: "第一卷 · 星空",
      meta: [{ k: "地点", x: "自然博物馆" }], footer: { 标签: "岩石" },
      chapters: [{ title: "沉甸甸的黑色石头", blocks: [
        { x: "展柜里放着一块黑乎乎的陨石，比同样大小的普通石头重得多。" },
        { x: "讲解员说它穿过大气层时表面被烧熔，形成了薄薄的熔壳。" }
      ] }]
    },
    {
      no: 5, title: "用星图认识夏季大三角", date: "7月5日", seasonName: "第一卷 · 星空",
      meta: [{ k: "地点", x: "郊外天文台" }], footer: { 标签: "观星" },
      chapters: [{ title: "三颗亮星", blocks: [
        { x: "夏季大三角由织女星、牛郎星和天津四组成，是夏天最容易辨认的标志。" },
        { x: "没有望远镜也没关系，肉眼顺着银河的方向就能找到它们。" }
      ] }]
    }
  ];

  var fieldLabels = { no: "编号", title: "标题", chapter: "章节", meta: "标签/元信息", body: "正文" };
  var index = TocSearch.buildIndex(sampleEpisodes);
  var input = document.getElementById("q");
  var info = document.getElementById("info");
  var list = document.getElementById("results");
  var timer = null;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function render(rawQ) {
    var t0 = performance.now();
    var r = TocSearch.search(index, rawQ);
    var ms = (performance.now() - t0).toFixed(1);

    if (r.mode === "idle") {
      info.className = "";
      info.textContent = "索引就绪（" + sampleEpisodes.length + " 条示例记录），开始输入吧。";
      list.innerHTML = "";
      return;
    }

    info.className = r.mode === "fuzzy" ? "fuzzy" : "";
    if (r.mode === "fuzzy") {
      info.textContent = "未找到完全相同的原文，已模糊匹配到 " + r.results.length + " 条相近内容（耗时 " + ms + " ms）";
    } else if (r.mode === "exact") {
      info.textContent = "精确命中 " + r.results.length + " 条记录（耗时 " + ms + " ms）";
    } else {
      info.textContent = "没有找到匹配内容（耗时 " + ms + " ms），可以换更短或容错更大的关键词试试。";
    }

    list.innerHTML = r.results.map(function (hit) {
      var sn = hit.snippet || "";
      var body = (hit.highStart >= 0 && hit.highEnd > hit.highStart && hit.highEnd <= sn.length)
        ? esc(sn.slice(0, hit.highStart)) + "<mark>" + esc(sn.slice(hit.highStart, hit.highEnd)) + "</mark>" + esc(sn.slice(hit.highEnd))
        : esc(sn);
      return '<li><div class="item-head"><span>#' + esc(hit.no) + " " + esc(hit.ep.title) + "</span>" +
        '<span class="badge' + (hit.fuzzy ? " fuzzy" : "") + '">' + (hit.fuzzy ? "模糊·" : "精确·") +
        esc(fieldLabels[hit.field] || hit.field) + "</span></div>" +
        '<div class="snippet">' + esc(hit.ep.chapters[0].title) + "：" + body + "</div></li>";
    }).join("");
  }

  input.addEventListener("input", function () {
    var v = input.value;
    if (timer) clearTimeout(timer);
    timer = setTimeout(function () { timer = null; render(v); }, 120);
  });

  document.getElementById("clear").addEventListener("click", function () {
    if (timer) clearTimeout(timer);
    input.value = "";
    render("");
    input.focus();
  });

  Array.prototype.forEach.call(document.querySelectorAll(".presets button"), function (btn) {
    btn.addEventListener("click", function () {
      input.value = btn.getAttribute("data-q");
      render(input.value);
    });
  });
})();
