/* ترجمان — plus.js : محرك ترجمة مجاني متعدد المصادر + شكل جديد لقارئ القصص */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var of = window.fetch.bind(window);
  var lsGet = function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  var lsSet = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  /* ========== 1) محرك الترجمة: Google (مجاني) ← MyMemory ← Lingva، مع كاش ========== */
  var CK = "tarjuman:tcache:v1", C = lsGet(CK, {});
  function saveCache() {
    var ks = Object.keys(C);
    if (ks.length > 600) ks.slice(0, 150).forEach(function (k) { delete C[k]; });
    lsSet(CK, C);
  }
  function T(url) {
    var c = new AbortController(), t = setTimeout(function () { c.abort(); }, 7000);
    return of(url, { signal: c.signal })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .finally(function () { clearTimeout(t); });
  }
  async function tr(text) {
    text = (text || "").trim(); if (!text) return null;
    var k = text.toLowerCase(); if (C[k]) return C[k];
    var q = encodeURIComponent(text), r = null, def = "";
    
    try {
      var d = await T("https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=ar&dt=t&dt=bd&q=" + q);
      var t = (d[0] || []).map(function (x) { return x[0]; }).join("");
      if (t) {
        var a = [];
        (d[1] || []).forEach(function (g) { (g[1] || []).slice(0, 3).forEach(function (x) { a.push(x); }); });
        r = { t: t, a: a.filter(function (x, i) { return x !== t && a.indexOf(x) === i; }).slice(0, 5) };
      }
    } catch (e) {}
    
    if (!r) try {
      var m = await T("https://api.mymemory.translated.net/get?q=" + q + "&langpair=en|ar");
      var mt = m && m.responseData && m.responseData.translatedText;
      if (mt && !/MYMEMORY WARNING|INVALID|QUERY LENGTH/i.test(mt)) r = { t: mt, a: [] };
    } catch (e) {}
    
    if (!r) try {
      var l = await T("https://lingva.ml/api/v1/en/ar/" + q);
      if (l && l.translation) r = { t: l.translation, a: [] };
    } catch (e) {}

    // جلب الشرح الإنجليزي من Wiktionary
    try {
      var w = await T("https://en.wiktionary.org/api/rest_v1/page/definition/" + q);
      if (w && w.en && w.en[0] && w.en[0].definitions[0]) {
         var temp = document.createElement("div");
         temp.innerHTML = w.en[0].definitions[0].definition;
         def = temp.textContent || temp.innerText;
      }
    } catch(e) {}

    if (r) {
      r.def = def;
      C[k] = r; saveCache();
    } else if (def) {
      r = { t: "غير متوفر", a: [], def: def };
      C[k] = r; saveCache();
    }
    return r;
  }
  
  // يعترض طلبات MyMemory القديمة في التطبيق ويمررها للمحرك الجديد
  window.fetch = function (u, o) {
    var s = String(u);
    if (s.indexOf("api.mymemory.translated.net/get") > -1) {
      var q = new URL(s).searchParams.get("q");
      return tr(q).then(function (r) {
        return new Response(JSON.stringify({ 
          responseData: { translatedText: r ? r.t : "" },
          plusDef: r ? r.def : "",
          plusAlts: r ? r.a : []
        }), { status: r ? 200 : 502 });
      });
    }
    return of(u, o);
  };

  /* ========== 2) شكل القارئ ========== */
  var css = document.createElement("style");
  css.textContent = [
    "#pdfReaderWrapper{--bg:#F5F8F7;--fg:#1E2B2E;--mut:#6A7B7F;--hl:rgba(14,124,134,.16);--bk:rgba(27,138,75,.24);--ln:#D5E0E0;--ac:#0E7C86;margin-top:14px;padding:0;border-radius:22px;background:var(--bg);border:1px solid var(--ln);overflow:hidden;position:relative}",
    "#pdfReaderWrapper[data-rt=sepia]{--bg:#EFE3CB;--fg:#3B2F1D;--mut:#7D6B4F;--hl:rgba(120,80,20,.18);--bk:rgba(60,110,40,.26);--ln:#D9C8A5;--ac:#7A4E12}",
    "#pdfReaderWrapper[data-rt=night]{--bg:#111619;--fg:#C8D0D4;--mut:#7F8F95;--hl:rgba(79,195,204,.22);--bk:rgba(85,208,138,.24);--ln:#26343A;--ac:#4FC3CC}",
    ".rd-bar{display:flex;align-items:center;gap:4px;padding:8px 10px;direction:ltr;border-bottom:1px solid var(--ln);position:relative}",
    ".rd-bar button{border:0;background:transparent;color:var(--fg);min-width:42px;height:38px;border-radius:10px;font-weight:600;font-size:16px}",
    ".rd-bar button:active{background:var(--hl)}",
    ".rd-bar .sp{flex:1}.rd-bar .pc{font-size:13px;color:var(--mut);padding:0 8px}",
    ".rd-prog{position:absolute;left:0;bottom:-1px;height:3px;width:0;background:var(--ac);transition:width .15s}",
    "#pdfReaderWrapper .pdf-text-area{background:transparent;color:var(--fg);border:0;box-shadow:none;border-radius:0;margin:0;padding:26px 22px 48px;font-size:var(--fs,19px);line-height:1.85;text-align:left;-webkit-hyphens:auto;hyphens:auto;max-height:none;height:calc(100vh - 240px);height:calc(100dvh - 240px);min-height:320px;overflow-y:auto;-webkit-overflow-scrolling:touch}",
    "#pdfReaderWrapper.sans .pdf-text-area{font-family:-apple-system,'Helvetica Neue',system-ui,sans-serif;line-height:1.75}",
    "#pdfReaderWrapper .pdf-text-area p{text-indent:0;max-width:34em;margin:0 auto 1.25em}",
    "#pdfReaderWrapper .pdf-word{display:inline;padding:0;border-radius:4px;-webkit-tap-highlight-color:transparent;transition:background .15s}",
    "#pdfReaderWrapper .pdf-word.in-bank{color:inherit;font-weight:inherit;border:0;background:linear-gradient(transparent 58%,var(--bk) 58%)}",
    "#pdfReaderWrapper .pdf-word.mastered-word{color:inherit;font-weight:inherit;border:0;background:linear-gradient(transparent 90%,var(--ac) 90%)}",
    "#pdfReaderWrapper .pdf-word.sel{background:var(--hl);box-shadow:0 0 0 3px var(--hl)}",
    ".bottom-sheet{max-width:720px;margin:0 auto;padding-bottom:calc(20px + env(safe-area-inset-bottom,0px));max-height:75vh;overflow-y:auto}",
    ".plus-alts{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin-top:10px}",
    ".plus-alts span{background:var(--accent-soft);color:var(--accent);padding:3px 12px;border-radius:99px;font-size:17px}",
    ".plus-def{font-size:16px;text-align:left;direction:ltr;margin-top:10px;padding:10px;background:var(--paper);border-radius:8px;color:var(--ink);font-family:'Lora',Georgia,serif;font-style:italic;border-left:3px solid var(--accent)}",
    ".plus-sent{font-size:18px;text-align:center;border-top:1px dashed var(--line);padding-top:10px;margin-top:10px}",
    ".plus-sent small{display:block;direction:ltr;color:var(--muted);font-family:'Lora',Georgia,serif;font-style:italic;margin-bottom:6px;font-size:15px}"
  ].join("\n");
  document.head.appendChild(css);

  var wrap = $("pdfReaderWrapper"), area = $("pdfTextArea");
  var st = lsGet("tarjuman:rd", { fs: 19, rt: "mist", sans: false });
  var themes = ["mist", "sepia", "night"], bookName = "";

  function apply() {
    wrap.dataset.rt = st.rt;
    wrap.classList.toggle("sans", !!st.sans);
    area.style.setProperty("--fs", st.fs + "px");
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
  bar.append(
    mk("A−", function () { st.fs = Math.max(15, st.fs - 1); apply(); }, "تصغير الخط"),
    mk("A+", function () { st.fs = Math.min(30, st.fs + 1); apply(); }, "تكبير الخط"),
    mk("Aa", function () { st.sans = !st.sans; apply(); }, "تبديل نوع الخط"),
    mk("◐", function () { st.rt = themes[(themes.indexOf(st.rt) + 1) % 3]; apply(); }, "تبديل لون الصفحة"),
    sp, pc, prog
  );
  wrap.insertBefore(bar, area);
  apply();

  // تقدّم القراءة + حفظ مكانك لكل كتاب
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
    if (!area.firstChild || !bookName) return;
    var r = lsGet("tarjuman:rdpos:" + bookName, 0);
    setTimeout(function () { area.scrollTop = r * (area.scrollHeight - area.clientHeight); }, 60);
  }).observe(area, { childList: true });

  /* ========== 3) لوحة الترجمة: شرح إنجليزي + معاني متعددة + ترجمة الجملة ========== */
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
    
    // إخفاء المحتوى القديم
    alts.textContent = ""; 
    defDiv.style.display = "none"; defDiv.textContent = "";
    sent.style.display = "none"; sentBtn.disabled = false;
    $("bsTranslation").textContent = "جاري البحث...";
    
    var w = el.textContent, r = await tr(w);
    if (!r || $("bsWord").textContent !== w) return;
    
    // عرض الترجمة العربية
    $("bsTranslation").textContent = r.t;
    
    // عرض الشرح الإنجليزي
    if (r.def) {
      defDiv.textContent = r.def;
      defDiv.style.display = "block";
    }
    
    // عرض المعاني المتعددة (البدائل)
    r.a.forEach(function (x) { var s = document.createElement("span"); s.textContent = x; alts.append(s); });
  });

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
    alts.textContent = "";
    defDiv.style.display = "none";
    sent.style.display = "none";
  };
})();