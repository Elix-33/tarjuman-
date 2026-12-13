/* ترجمان — plus.js : محرك ترجمة + شكل كتاب + تخصيص الألوان */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var of = window.fetch.bind(window);
  var lsGet = function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  var lsSet = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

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
    
    if (navigator.onLine === false) {
      return { t: "غير متصل", a: [], def: "أنت غير متصل بالإنترنت. لا يمكن جلب ترجمة جديدة." };
    }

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

  /* ========== 2) شكل القارئ وتخصيص الخلفية ========== */
  var css = document.createElement("style");
  css.textContent = [
    "#pdfReaderWrapper{--bg:#F5F8F7;--fg:#1E2B2E;--mut:#6A7B7F;--hl:rgba(14,124,134,.16);--bk:rgba(27,138,75,.24);--ln:#D5E0E0;--ac:#0E7C86;margin-top:14px;padding:0;border-radius:22px;background:var(--bg);border:1px solid var(--ln);overflow:hidden;position:relative}",
    /* الثيمات الافتراضية */
    "#pdfReaderWrapper[data-rt=paper]{--bg:#FCFAF5;--fg:#1A1A1A;--mut:#666;--ln:#E0DCD3;--ac:#8B5A2B}",
    "#pdfReaderWrapper[data-rt=sepia]{--bg:#EFE3CB;--fg:#3B2F1D;--mut:#7D6B4F;--ln:#D9C8A5;--ac:#7A4E12}",
    "#pdfReaderWrapper[data-rt=night]{--bg:#111619;--fg:#C8D0D4;--mut:#7F8F95;--ln:#26343A;--ac:#4FC3CC}",
    
    ".rd-bar{display:flex;align-items:center;gap:4px;padding:8px 10px;direction:ltr;border-bottom:1px solid var(--ln);position:relative;flex-wrap:wrap}",
    ".rd-bar button{border:0;background:transparent;color:var(--fg);min-width:36px;height:36px;border-radius:10px;font-weight:600;font-size:16px;display:flex;align-items:center;justify-content:center}",
    ".rd-bar button:active{background:var(--hl)}",
    ".rd-bar .sp{flex:1}.rd-bar .pc{font-size:13px;color:var(--mut);padding:0 8px}",
    ".rd-prog{position:absolute;left:0;bottom:-1px;height:3px;width:0;background:var(--ac);transition:width .15s}",
    
    /* شكل الكتاب */
    "#pdfReaderWrapper .pdf-text-area{background:transparent;color:var(--fg);border:0;box-shadow:none;border-radius:0;margin:0;padding:26px 22px 48px;font-family:'Lora',Georgia,serif;font-size:var(--fs,19px);line-height:1.9;text-align:justify;-webkit-hyphens:auto;hyphens:auto;max-height:none;height:calc(100vh - 280px);height:calc(100dvh - 280px);min-height:320px;overflow-y:auto;-webkit-overflow-scrolling:touch}",
    
    /* إزاحة الفقرة الأولى (مثل الصورة) */
    "#pdfReaderWrapper .pdf-text-area p{text-indent:1.5em; margin:0 auto 1.2em; width:100%;max-width:36em;}",
    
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
  var st = lsGet("tarjuman:rd", { fs: 19, rt: "paper", customBg: "" });
  var themes = ["paper", "sepia", "night"], bookName = "";

  function apply() {
    wrap.dataset.rt = st.rt;
    area.style.setProperty("--fs", st.fs + "px");
    
    // تطبيق اللون المخصص إذا وجد
    if (st.customBg) {
      wrap.style.setProperty("--bg", st.customBg);
      // إذا كان اللون غامقاً نجعل النص أبيض
      var c = st.customBg.replace('#', '');
      if(c.length === 3) c = c.split('').map(function(x){return x+x}).join('');
      var r = parseInt(c.substr(0, 2), 16), g = parseInt(c.substr(2, 2), 16), b = parseInt(c.substr(4, 2), 16);
      var luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if (luma < 128) {
        wrap.style.setProperty("--fg", "#E7F1F3");
        wrap.style.setProperty("--ln", "#333");
      } else {
        wrap.style.setProperty("--fg", "#1E2B2E");
        wrap.style.setProperty("--ln", "#D5E0E0");
      }
    } else {
      wrap.style.removeProperty("--bg");
      wrap.style.removeProperty("--fg");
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
  
  // أداة اختيار اللون
  var colorPicker = document.createElement("input");
  colorPicker.type = "color";
  colorPicker.title = "تخصيص لون الخلفية";
  colorPicker.style.cssText = "width:28px;height:28px;padding:0;border:none;border-radius:50%;cursor:pointer;background:transparent;margin:0 4px;";
  colorPicker.value = "#FCFAF5"; // اللون الافتراضي (ورق)
  
  colorPicker.addEventListener("input", function(e) {
    st.customBg = e.target.value;
    st.rt = "custom"; // إلغاء الثيمات الجاهزة
    apply();
  });

  bar.append(
    mk("A−", function () { st.fs = Math.max(14, st.fs - 1); apply(); }, "تصغير الخط"),
    mk("A+", function () { st.fs = Math.min(32, st.fs + 1); apply(); }, "تكبير الخط"),
    mk("◐", function () { 
      st.customBg = "";
      st.rt = themes[(themes.indexOf(st.rt) + 1) % 3];
      colorPicker.value = st.rt === "paper" ? "#FCFAF5" : st.rt === "sepia" ? "#EFE3CB" : "#111619";
      apply(); 
    }, "تبديل الثيمات الجاهزة"),
    colorPicker,
    sp, pc, prog
  );
  wrap.insertBefore(bar, area);
  apply();

  // تقدّم القراءة + حفظ مكانك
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

  /* ========== 3) لوحة الترجمة ========== */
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
    $("bsTranslation").textContent = "جاري البحث...";
    
    var w = el.textContent, r = await tr(w);
    if (!r || $("bsWord").textContent !== w) return;
    
    $("bsTranslation").textContent = r.t;
    
    if (r.def) {
      defDiv.textContent = r.def;
      defDiv.style.display = "block";
    }
    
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