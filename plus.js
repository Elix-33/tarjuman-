/* ترجمان — plus.js : محرك ترجمة ذكي + شكل كتاب + تخصيص الخلفية */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var of = window.fetch.bind(window);
  var lsGet = function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  var lsSet = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  /* ========== 1) محرك الترجمة: Google ← MyMemory ← Lingva + Wiktionary ========== */
  var CK = "tarjuman:tcache:v2", C = lsGet(CK, {});
  var DK = "tarjuman:defcache:v1", DC = lsGet(DK, {});
  var AR = /[\u0600-\u06FF]/, P = {};

  function saveCache() {
    var ks = Object.keys(C);
    if (ks.length > 600) ks.slice(0, 150).forEach(function (k) { delete C[k]; });
    lsSet(CK, C);
  }
  function saveDefCache() {
    var ks = Object.keys(DC);
    if (ks.length > 400) ks.slice(0, 100).forEach(function (k) { delete DC[k]; });
    lsSet(DK, DC);
  }

  function T(url) {
    var c = new AbortController(), t = setTimeout(function () { c.abort(); }, 6500);
    return of(url, { signal: c.signal })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .finally(function () { clearTimeout(t); });
  }

  function good(t, src) { return !!t && AR.test(t) && t.trim().toLowerCase() !== src.toLowerCase(); }
  function nz(x) { return String(x).replace(/[\u064B-\u065F]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه"); }

  function tr(text) {
    text = (text || "").trim().slice(0, 450);
    if (!text) return Promise.resolve(null);
    var k = text.toLowerCase();
    if (C[k]) return Promise.resolve(C[k]);
    return P[k] || (P[k] = run(text, k).finally(function () { delete P[k]; }));
  }

  async function run(text, k) {
    if (navigator.onLine === false) {
      return { t: "لا يوجد اتصال بالإنترنت", a: [], offline: true };
    }
    var q = encodeURIComponent(text), r = null, i, d, t, a;
    for (i = 0; i < 2 && !r; i++) {
      try {
        d = await T("https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=ar&dt=t&dt=bd&q=" + q);
        t = (d[0] || []).map(function (x) { return x[0]; }).join("");
        if (good(t, text)) {
          a = [];
          (d[1] || []).forEach(function (g) {
            (g[1] || []).slice(0, 4).forEach(function (x) { if (AR.test(x)) a.push(x); });
          });
          r = { t: t, a: a.filter(function (x, j) { return x !== t && a.indexOf(x) === j; }).slice(0, 6) };
        }
      } catch (e) {}
      if (!r && i === 0) await new Promise(function (f) { setTimeout(f, 400); });
    }
    if (!r) try {
      var m = await T("https://api.mymemory.translated.net/get?q=" + q + "&langpair=en|ar");
      var mt = m && m.responseData && m.responseData.translatedText;
      if (good(mt, text) && !/MYMEMORY WARNING|INVALID|QUERY LENGTH/i.test(mt)) r = { t: mt, a: [] };
    } catch (e) {}
    if (!r) try {
      var l = await T("https://lingva.ml/api/v1/en/ar/" + q);
      if (l && good(l.translation, text)) r = { t: l.translation, a: [] };
    } catch (e) {}
    if (r) {
      // جلب الشرح الإنجليزي من Wiktionary إذا كانت كلمة واحدة
      if (!/\s/.test(text)) {
        var def = await getDef(text);
        if (def) r.def = def;
      }
      C[k] = r; saveCache();
    }
    return r;
  }

  async function getDef(word) {
    word = (word || "").trim().toLowerCase();
    if (!word || /\s/.test(word)) return "";
    if (DC[word] !== undefined) return DC[word];
    if (navigator.onLine === false) return "";
    try {
      var w = await T("https://en.wiktionary.org/api/rest_v1/page/definition/" + encodeURIComponent(word));
      var def = "";
      if (w && w.en && w.en[0] && w.en[0].definitions && w.en[0].definitions[0]) {
        var temp = document.createElement("div");
        temp.innerHTML = w.en[0].definitions[0].definition;
        def = (temp.textContent || temp.innerText || "").trim();
      }
      DC[word] = def; saveDefCache();
      return def;
    } catch (e) { return ""; }
  }

  // اختيار المعنى المناسب للسياق من ترجمة الجملة
  async function ctxMeaning(r, s) {
    if (!s || s.length < 6) return null;
    var rs = await tr(s); if (!rs) return null;
    var S = nz(rs.t), c = [r.t].concat(r.a || []), i, n;
    for (i = 0; i < c.length; i++) {
      n = nz(c[i]).trim();
      if (n.indexOf("ال") === 0) n = n.slice(2);
      if (n.length > 1 && S.indexOf(n) > -1) return c[i];
    }
    return null;
  }

  // اعتراض طلبات MyMemory في التطبيق
  window.fetch = function (u, o) {
    var s = String(u);
    if (s.indexOf("api.mymemory.translated.net/get") > -1) {
      var q = (new URL(s).searchParams.get("q") || "").trim();
      return tr(q).then(async function (r) {
        if (!r) r = { t: "تعذرت الترجمة", a: [] };
        if (selEl && selEl.textContent.toLowerCase() === q.toLowerCase()) {
          var c = await ctxMeaning(r, curSentence);
          if (c) r = { t: c, a: r.a, def: r.def };
        }
        return new Response(JSON.stringify({
          responseData: { translatedText: r.t },
          plusDef: r.def || "",
          plusAlts: r.a || []
        }), { status: 200 });
      });
    }
    return of(u, o);
  };

  /* ========== 2) شكل القارئ (مثل الكتاب) + تخصيص الخلفية ========== */
  var wrap = $("pdfReaderWrapper"), area = $("pdfTextArea");
  if (!wrap || !area) return;

  var css = document.createElement("style");
  css.textContent = [
    "#pdfReaderWrapper{--bg:#FFFFFF;--fg:#111111;--mut:#555555;--hl:rgba(14,124,134,.16);--bk:rgba(27,138,75,.22);--ln:#E2E2E2;--ac:#0E7C86;margin-top:14px;padding:0;border-radius:18px;background:var(--bg);border:1px solid var(--ln);overflow:hidden;position:relative;box-shadow:0 4px 20px rgba(0,0,0,.06)}",
    "#pdfReaderWrapper[data-rt=paper]{--bg:#FFFFFF;--fg:#111111;--mut:#555555;--ln:#E2E2E2;--ac:#0E7C86}",
    "#pdfReaderWrapper[data-rt=cream]{--bg:#FCFAF5;--fg:#1A1A1A;--mut:#666666;--ln:#E0DCD3;--ac:#8B5A2B}",
    "#pdfReaderWrapper[data-rt=sepia]{--bg:#EFE3CB;--fg:#3B2F1D;--mut:#7D6B4F;--ln:#D9C8A5;--ac:#7A4E12}",
    "#pdfReaderWrapper[data-rt=night]{--bg:#111619;--fg:#C8D0D4;--mut:#7F8F95;--ln:#26343A;--ac:#4FC3CC}",

    ".rd-bar{display:flex;align-items:center;gap:4px;padding:8px 10px;direction:ltr;border-bottom:1px solid var(--ln);position:relative;flex-wrap:wrap;background:var(--bg)}",
    ".rd-bar button{border:0;background:transparent;color:var(--fg);min-width:38px;height:36px;border-radius:10px;font-weight:600;font-size:15px;display:flex;align-items:center;justify-content:center}",
    ".rd-bar button:active{background:var(--hl)}",
    ".rd-bar .sp{flex:1}.rd-bar .pc{font-size:13px;color:var(--mut);padding:0 6px}",
    ".rd-prog{position:absolute;left:0;bottom:-1px;height:3px;width:0;background:var(--ac);transition:width .15s}",
    ".rd-color{width:30px;height:30px;border:2px solid var(--ln);border-radius:50%;padding:0;cursor:pointer;background:transparent;overflow:hidden;margin:0 2px}",

    /* تنسيق صفحة الكتاب مثل الصورة */
    "#pdfReaderWrapper .pdf-text-area{background:transparent;color:var(--fg);border:0;box-shadow:none;border-radius:0;margin:0;padding:36px 26px 60px;font-family:'Lora','Times New Roman',Georgia,serif;font-size:var(--fs,20px);line-height:1.85;text-align:justify;-webkit-hyphens:auto;hyphens:auto;max-height:none;height:calc(100vh - 250px);height:calc(100dvh - 250px);min-height:340px;overflow-y:auto;-webkit-overflow-scrolling:touch}",
    "#pdfReaderWrapper.sans .pdf-text-area{font-family:-apple-system,'Helvetica Neue',system-ui,sans-serif;line-height:1.75;text-align:justify}",
    "#pdfReaderWrapper .pdf-text-area p{text-indent:1.6em;margin:0 auto 0.9em;max-width:34em;width:100%}",
    "#pdfReaderWrapper .pdf-text-area p:first-child{text-indent:1.6em}",

    "#pdfReaderWrapper .pdf-word{display:inline;padding:0;border-radius:3px;-webkit-tap-highlight-color:transparent;transition:background .15s}",
    "#pdfReaderWrapper .pdf-word.in-bank{color:inherit;font-weight:inherit;border:0;background:linear-gradient(transparent 60%,var(--bk) 60%)}",
    "#pdfReaderWrapper .pdf-word.mastered-word{color:inherit;font-weight:inherit;border:0;background:linear-gradient(transparent 92%,var(--ac) 92%)}",
    "#pdfReaderWrapper .pdf-word.sel{background:var(--hl);box-shadow:0 0 0 3px var(--hl)}",

    ".bottom-sheet{max-width:720px;margin:0 auto;padding-bottom:calc(20px + env(safe-area-inset-bottom,0px));max-height:75vh;overflow-y:auto}",
    ".plus-alts{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin-top:8px}",
    ".plus-alts small{width:100%;text-align:center;color:var(--muted);font-size:13px}",
    ".plus-alts span{background:var(--accent-soft);color:var(--accent);padding:3px 12px;border-radius:99px;font-size:16px}",
    ".plus-def{font-size:15px;text-align:left;direction:ltr;margin-top:8px;padding:8px 12px;background:var(--paper);border-radius:8px;color:var(--ink);font-family:'Lora',Georgia,serif;font-style:italic;border-left:3px solid var(--accent)}",
    ".plus-sent{font-size:17px;text-align:center;border-top:1px dashed var(--line);padding-top:10px;margin-top:10px}",
    ".plus-sent small{display:block;direction:ltr;color:var(--muted);font-family:'Lora',Georgia,serif;font-style:italic;margin-bottom:6px;font-size:14px}"
  ].join("\n");
  document.head.appendChild(css);

  var st = lsGet("tarjuman:rd", { fs: 20, rt: "paper", sans: false, customBg: "" });
  if (!st.rt) st.rt = "paper";
  var themes = ["paper", "cream", "sepia", "night"], bookName = "";

  function apply() {
    wrap.dataset.rt = st.rt;
    wrap.classList.toggle("sans", !!st.sans);
    area.style.setProperty("--fs", st.fs + "px");

    if (st.customBg) {
      wrap.style.setProperty("--bg", st.customBg);
      var c = st.customBg.replace("#", "");
      if (c.length === 3) c = c.split("").map(function (x) { return x + x; }).join("");
      var r = parseInt(c.substr(0, 2), 16), g = parseInt(c.substr(2, 2), 16), b = parseInt(c.substr(4, 2), 16);
      var luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if (luma < 128) {
        wrap.style.setProperty("--fg", "#E7F1F3");
        wrap.style.setProperty("--mut", "#9AA8AE");
        wrap.style.setProperty("--ln", "#334");
      } else {
        wrap.style.setProperty("--fg", "#111111");
        wrap.style.setProperty("--mut", "#555555");
        wrap.style.setProperty("--ln", "#DDDDDD");
      }
    } else {
      wrap.style.removeProperty("--bg");
      wrap.style.removeProperty("--fg");
      wrap.style.removeProperty("--mut");
      wrap.style.removeProperty("--ln");
    }
    lsSet("tarjuman:rd", st);
  }

  function mk(label, fn, title) {
    var b = document.createElement("button");
    b.type = "button"; b.textContent = label; b.title = title; b.setAttribute("aria-label", title);
    b.addEventListener("click", fn); return b;
  }

  var bar = document.createElement("div"); bar.className = "rd-bar";
  var pc = document.createElement("span"); pc.className = "pc"; pc.textContent = "0%";
  var sp = document.createElement("span"); sp.className = "sp";
  var prog = document.createElement("i"); prog.className = "rd-prog";

  var colorPicker = document.createElement("input");
  colorPicker.type = "color";
  colorPicker.className = "rd-color";
  colorPicker.title = "تخصيص لون الخلفية";
  colorPicker.value = st.customBg || "#FFFFFF";
  colorPicker.addEventListener("input", function (e) {
    st.customBg = e.target.value;
    st.rt = "custom";
    apply();
  });

  bar.append(
    mk("A−", function () { st.fs = Math.max(14, st.fs - 1); apply(); }, "تصغير الخط"),
    mk("A+", function () { st.fs = Math.min(32, st.fs + 1); apply(); }, "تكبير الخط"),
    mk("Aa", function () { st.sans = !st.sans; apply(); }, "تبديل نوع الخط"),
    mk("◐", function () {
      st.customBg = "";
      var idx = themes.indexOf(st.rt);
      st.rt = themes[(idx + 1) % themes.length];
      colorPicker.value = st.rt === "paper" ? "#FFFFFF" : st.rt === "cream" ? "#FCFAF5" : st.rt === "sepia" ? "#EFE3CB" : "#111619";
      apply();
    }, "تبديل الثيمات"),
    colorPicker,
    sp, pc, prog
  );
  wrap.insertBefore(bar, area);
  apply();

  /* ========== 3) دمج الأسطر المقطوعة إلى فقرات + تقدم القراءة ========== */
  function normalizeParagraphs() {
    var ps = Array.prototype.slice.call(area.querySelectorAll(":scope > p"));
    if (ps.length < 2) return;
    var merged = [], i, cur, next, txt;
    for (i = 0; i < ps.length; i++) {
      cur = ps[i];
      txt = (cur.textContent || "").trim();
      if (!txt) { cur.remove(); continue; }
      // إذا كان السطر لا ينتهي بعلامة نهاية جملة وطوله طويل أو السطر التالي يبدأ بحرف صغير -> ندمجه مع التالي
      var endsSentence = /[.!?…:;"”’)]$/.test(txt);
      var nextTxt = (ps[i + 1] && ps[i + 1].textContent || "").trim();
      var nextStartsLower = /^[a-z]/.test(nextTxt);
      var endsHyphen = /[-–—]$/.test(txt);

      if (!endsSentence && (endsHyphen || nextStartsLower || txt.length > 55)) {
        if (endsHyphen) {
          // إزالة الشرطة من آخر عقدة نصية أو كلمة
          if (cur.lastChild && cur.lastChild.nodeType === 3) {
            cur.lastChild.textContent = cur.lastChild.textContent.replace(/[-–—]\s*$/, "");
          } else if (cur.lastChild && cur.lastChild.classList && cur.lastChild.classList.contains("pdf-word")) {
            cur.lastChild.textContent = cur.lastChild.textContent.replace(/[-–—]$/, "");
          }
        }
        if (ps[i + 1]) {
          cur.appendChild(document.createTextNode(" "));
          while (ps[i + 1].firstChild) cur.appendChild(ps[i + 1].firstChild);
          ps[i + 1].remove();
        }
      }
    }
  }

  var timer = null;
  area.addEventListener("scroll", function () {
    var max = area.scrollHeight - area.clientHeight, r = max > 0 ? area.scrollTop / max : 0;
    pc.textContent = Math.round(r * 100) + "%"; prog.style.width = (r * 100) + "%";
    clearTimeout(timer);
    timer = setTimeout(function () { if (bookName) lsSet("tarjuman:rdpos:" + bookName, r); }, 400);
  }, { passive: true });

  document.addEventListener("change", function (e) {
    if (e.target && e.target.id === "pdfFile" && e.target.files[0]) bookName = e.target.files[0].name;
  }, true);

  new MutationObserver(function () {
    if (!area.firstChild) return;
    normalizeParagraphs();
    if (!bookName) return;
    var r = lsGet("tarjuman:rdpos:" + bookName, 0);
    setTimeout(function () { area.scrollTop = r * (area.scrollHeight - area.clientHeight); }, 80);
  }).observe(area, { childList: true });

  /* ========== 4) لوحة الترجمة: معنى السياق + شرح إنجليزي + معاني أخرى + جملة ========== */
  var alts = document.createElement("div"); alts.className = "plus-alts";
  var defDiv = document.createElement("div"); defDiv.className = "plus-def"; defDiv.style.display = "none";
  var sent = document.createElement("div"); sent.className = "plus-sent"; sent.style.display = "none";
  var sentBtn = document.createElement("button");
  sentBtn.className = "btn"; sentBtn.type = "button"; sentBtn.textContent = "ترجمة الجملة";

  $("bsTranslation").after(alts, defDiv, sent);
  document.querySelector(".bs-actions").append(sentBtn);

  var selEl = null, curSentence = "";
  function sentenceOf(span) {
    var p = span.parentNode, off = 0, pos = 0, i, n, parts;
    for (i = 0; i < p.childNodes.length; i++) { n = p.childNodes[i]; if (n === span) break; off += n.textContent.length; }
    parts = p.textContent.match(/[^.!?]+[.!?]*\s*/g) || [p.textContent];
    for (i = 0; i < parts.length; i++) { if (off < pos + parts[i].length) return parts[i].trim(); pos += parts[i].length; }
    return p.textContent.trim();
  }

  area.addEventListener("click", async function (e) {
    var el = e.target.closest && e.target.closest(".pdf-word"); if (!el) return;
    if (selEl) selEl.classList.remove("sel");
    selEl = el; el.classList.add("sel");
    curSentence = sentenceOf(el);

    alts.textContent = "";
    defDiv.style.display = "none"; defDiv.textContent = "";
    sent.style.display = "none"; sentBtn.disabled = false;
    $("bsAddBtn").style.display = "none";

    // إذا كانت الكلمة موجودة في البنك، اعرض ترجمتها المحفوظة فوراً
    var bankWords = lsGet("tarjuman:words:v4", []) || [];
    var bw = bankWords.find(function (w) { return w && w.en && w.en.trim().toLowerCase() === el.textContent.trim().toLowerCase(); });

    var r = await tr(el.textContent);
    if (!r || selEl !== el) return;

    var c = await ctxMeaning(r, curSentence);
    if (selEl !== el) return;

    var mainMeaning = c || (bw ? bw.ar : r.t);
    $("bsTranslation").textContent = mainMeaning;

    // عرض الشرح الإنجليزي
    var defText = r.def || (bw && bw.def) || "";
    if (defText) {
      defDiv.textContent = defText;
      defDiv.style.display = "block";
    }

    // عرض معاني أخرى
    var others = (c ? [r.t].concat(r.a || []) : (r.a || [])).filter(function (x) { return x && x !== mainMeaning; });
    if (others.length) {
      var h = document.createElement("small"); h.textContent = "معاني أخرى:"; alts.append(h);
      others.forEach(function (x) {
        var b = document.createElement("span"); b.textContent = x; alts.append(b);
      });
    }

    // إذا لم تكن الكلمة في البنك، أظهر زر الإضافة
    if (!bw) {
      var addBtn = $("bsAddBtn");
      addBtn.style.display = "block";
      addBtn.disabled = false;
      addBtn.textContent = "إضافة للبنك";
      addBtn.onclick = function () {
        if (typeof addWordFromPdf === "function") {
          addWordFromPdf(el.textContent, mainMeaning, defText, el);
        }
      };
    }
  }, true);

  sentBtn.addEventListener("click", async function () {
    var s0 = curSentence; sentBtn.disabled = true;
    sent.style.display = "block"; sent.textContent = "جاري ترجمة الجملة...";
    var r = await tr(s0);
    if (s0 !== curSentence) return;
    sent.textContent = "";
    var en = document.createElement("small"); en.textContent = s0;
    sent.append(en, document.createTextNode(r ? r.t : "تعذّرت الترجمة، تأكد من الاتصال."));
    sentBtn.disabled = false;
  });

  var oc = window.closeBottomSheet;
  window.closeBottomSheet = function () {
    if (oc) oc();
    if (selEl) selEl.classList.remove("sel");
    selEl = null;
    alts.textContent = "";
    defDiv.style.display = "none";
    sent.style.display = "none";
  };
})();
