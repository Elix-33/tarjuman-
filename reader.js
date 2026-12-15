/* ترجمان — reader.js : قراءة بصفحات + مكتبة كتب محفوظة + سحب للتنقل */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var wrap = $("pdfReaderWrapper"), area = $("pdfTextArea");
  if (!wrap || !area || !window.renderPdfParagraphs) return;

  var LK = "tarjuman:lib:v1", MAX = 8, book = null;
  var lib = function () { try { return JSON.parse(localStorage.getItem(LK)) || []; } catch (e) { return []; } };
  var saveLib = function (l) { try { localStorage.setItem(LK, JSON.stringify(l)); } catch (e) {} };

  // الكتب نفسها تُحفظ في IndexedDB (مساحتها أكبر من localStorage)
  function idb(mode, fn) {
    return new Promise(function (res) {
      try {
        var q = indexedDB.open("tarjuman-books", 1);
        q.onupgradeneeded = function () { q.result.createObjectStore("b", { keyPath: "name" }); };
        q.onerror = function () { res(null); };
        q.onsuccess = function () {
          var t = q.result.transaction("b", mode), r = fn(t.objectStore("b"));
          t.oncomplete = function () { res(r ? r.result : true); };
          t.onerror = t.onabort = function () { res(null); };
        };
      } catch (e) { res(null); }
    });
  }

  var css = document.createElement("style");
  css.textContent = [
    ".rd-bar .pc,.rd-prog{display:none}",
    "#pdfReaderWrapper .pdf-text-area{height:calc(100vh - 320px);height:calc(100dvh - 320px)}",
    ".rd-nav{display:flex;align-items:center;gap:8px;padding:6px 12px;direction:ltr;border-top:1px solid var(--ln);background:var(--bg);color:var(--fg)}",
    ".rd-nav button{border:0;background:transparent;color:var(--fg);width:42px;height:40px;border-radius:10px;font-size:24px;line-height:1}",
    ".rd-nav button:active{background:var(--hl)}.rd-nav button:disabled{opacity:.3}",
    ".rd-nav input{flex:1;accent-color:var(--ac);min-width:0}",
    ".rd-nav span{font-size:13px;color:var(--mut);min-width:70px;text-align:center}",
    ".rd-endnext{display:block;margin:22px auto 0;border:1px solid var(--ln);background:transparent;color:var(--fg);padding:10px 22px;border-radius:12px;font-size:15px;font-family:var(--font);text-indent:0}",
    ".rd-endnext:disabled{opacity:.5}",
    ".lib{margin-top:14px}.lib h3{font-size:15px;color:var(--muted);margin:0 0 8px;font-weight:500}",
    ".lib-item{display:flex;align-items:center;gap:8px;padding:6px 8px 6px 12px;border:1px solid var(--line);background:var(--surface);border-radius:12px;margin-bottom:8px}",
    ".lib-open{flex:1;min-width:0;border:0;background:none;text-align:start;padding:6px 0;color:var(--ink)}",
    ".lib-open .t{unicode-bidi:plaintext;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    ".lib-open small{display:block;color:var(--muted);font-size:12px}"
  ].join("\n");
  document.head.appendChild(css);

  function mk(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt) e.textContent = txt; return e; }

  // ---------- شريط التنقل بين الصفحات ----------
  var nav = mk("div", "rd-nav"), prev = mk("button", "", "‹"), next = mk("button", "", "›"), lab = mk("span");
  var rng = mk("input"); rng.type = "range"; rng.min = 0; rng.value = 0;
  prev.type = next.type = "button";
  prev.setAttribute("aria-label", "الصفحة السابقة"); next.setAttribute("aria-label", "الصفحة التالية");
  nav.append(prev, rng, next, lab); wrap.appendChild(nav);
  prev.onclick = function () { show(book.i - 1); };
  next.onclick = function () { show(book.i + 1); };
  rng.addEventListener("input", function () { lab.textContent = (+rng.value + 1) + " / " + book.pages.length; });
  rng.addEventListener("change", function () { show(+rng.value); });

  function paginate(paras) {
    var out = [], cur = [], n = 0;
    paras.forEach(function (p) { cur.push(p); n += p.length; if (n > 1500) { out.push(cur); cur = []; n = 0; } });
    if (cur.length) out.push(cur);
    return out;
  }

  // ---------- عرض صفحة واحدة فقط (أخف بكثير على الآيفون من عرض الكتاب كله) ----------
  function show(i) {
    if (!book) return;
    i = Math.max(0, Math.min(book.pages.length - 1, i)); book.i = i;
    window.renderPdfParagraphs(book.pages[i]);
    var last = i >= book.pages.length - 1;
    var more = mk("button", "rd-endnext", last ? "نهاية الكتاب 🎉" : "الصفحة التالية ›");
    more.type = "button"; more.disabled = last;
    more.onclick = function () { show(book.i + 1); };
    area.appendChild(more);
    area.scrollTop = 0;
    setTimeout(function () { area.scrollTop = 0; }, 250); // بعد استعادة التمرير القديمة في plus.js
    rng.max = book.pages.length - 1; rng.value = i;
    lab.textContent = (i + 1) + " / " + book.pages.length;
    prev.disabled = i === 0; next.disabled = last;
    var l = lib(), e = l.filter(function (x) { return x.name === book.name; })[0];
    if (e) { e.page = i; e.t = Date.now(); saveLib(l); }
  }

  function open(name, paras, page) {
    book = { name: name, paras: paras, pages: paginate(paras), i: 0 };
    wrap.classList.remove("hidden-view");
    show(page || 0);
  }

  // يستدعيها index.html بعد استخراج النص من الـ PDF
  window.tarjumanOpenBook = function (name, paras) {
    var l = lib(), old = l.filter(function (x) { return x.name === name; })[0];
    var pages = paginate(paras).length;
    l = l.filter(function (x) { return x.name !== name; });
    l.unshift({ name: name, pages: pages, page: old ? Math.min(old.page, pages - 1) : 0, t: Date.now() });
    l.slice(MAX).forEach(function (x) { idb("readwrite", function (s) { return s.delete(x.name); }); });
    l = l.slice(0, MAX); saveLib(l);
    idb("readwrite", function (s) { return s.put({ name: name, paras: paras }); });
    open(name, paras, l[0].page);
    renderLib();
  };

  // ---------- مكتبة الكتب المحفوظة ----------
  var box = mk("div", "lib");
  $("viewPdf").querySelector(".card").after(box);

  function loadBook(name) {
    idb("readonly", function (s) { return s.get(name); }).then(function (r) {
      if (!r || !r.paras) { $("pdfProgress").textContent = "تعذّر فتح الكتاب المحفوظ، ارفع الملف مرة ثانية."; return; }
      var l = lib(), e = l.filter(function (x) { return x.name === name; })[0];
      open(name, r.paras, e ? e.page : 0);
      if (e) { saveLib([e].concat(l.filter(function (x) { return x !== e; }))); }
      renderLib();
      wrap.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function renderLib() {
    var l = lib(); box.textContent = "";
    if (!l.length) return;
    box.append(mk("h3", "", "كتبك المحفوظة"));
    l.forEach(function (b) {
      var row = mk("div", "lib-item"), o = mk("button", "lib-open"), d = mk("button", "spk del", "✕");
      o.type = d.type = "button"; d.title = "حذف من المكتبة";
      o.append(mk("div", "t", b.name.replace(/\.pdf$/i, "")), mk("small", "", "صفحة " + (b.page + 1) + " من " + b.pages));
      o.onclick = function () { loadBook(b.name); };
      d.onclick = function () {
        if (!confirm("حذف هذا الكتاب من المكتبة؟")) return;
        saveLib(lib().filter(function (x) { return x.name !== b.name; }));
        idb("readwrite", function (s) { return s.delete(b.name); });
        renderLib();
      };
      row.append(o, d); box.append(row);
    });
  }
  renderLib();

  // ---------- سحب يمين/يسار للتنقل ----------
  var sx = 0, sy = 0;
  area.addEventListener("touchstart", function (e) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  area.addEventListener("touchend", function (e) {
    var t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    if (book && Math.abs(dx) > 80 && Math.abs(dy) < 40 && String(window.getSelection()) === "") show(book.i + (dx < 0 ? 1 : -1));
  }, { passive: true });
})();
