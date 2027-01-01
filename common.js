/* مشترك بين صفحة الطلبة ولوحة التحكم */
(function () {
  "use strict";
  /* لوحة التحكم لها جلسة Firebase منفصلة عن دخول الطالب المجهول على نفس الجهاز */
  var isAdminPage = /admin\.html$/.test(location.pathname);
  var app = firebase.initializeApp(window.FIREBASE_CONFIG, isAdminPage ? "exam-admin" : "[DEFAULT]");
  window.db = app.firestore();
  window.auth = app.auth();
  /* كاش Firestore الدائم (IndexedDB): الفتحات اللي بعد أول مرة تعرض
     البيانات المحفوظة على طول وتتحدّث من الشبكة في الخلفية، بدل
     انتظار الشبكة في كل فتح. synchronizeTabs عشان تبويبات كتير
     ما تتعارضش، ولو المتصفح رفض (وضع خاص/تبويب قديم) نكمل عادي. */
  try {
    window.db.enablePersistence({ synchronizeTabs: true })
      .catch(function () { /* الكاش مش متاح: الشبكة تشتغل زي ما هي */ });
  } catch (e) { /* نفس اللي فوق */ }
  /* تشغيل شغل غير عاجل وقت فراغ المتصفح بدل ما يزاحم أول عرض */
  window.whenIdle = function (fn, timeout) {
    if (window.requestIdleCallback) requestIdleCallback(fn, { timeout: timeout || 2500 });
    else setTimeout(fn, 350);
  };
  /* كاش محلي خفيف للعرض الفوري (stale-while-revalidate):
     نعرض المحفوظ الأول وبعدين نحدّث من Firestore في الخلفية. */
  window.dataCache = {
    read: function (key) {
      try {
        var raw = localStorage.getItem("examDataCache:" + key);
        if (!raw) return null;
        var box = JSON.parse(raw);
        return box && box.data !== undefined ? box : null;
      } catch (e) { return null; }
    },
    write: function (key, data) {
      try {
        var raw = JSON.stringify({ at: Date.now(), data: data });
        if (raw.length > 1500000) return; /* ما نملاش تخزين الجهاز */
        localStorage.setItem("examDataCache:" + key, raw);
      } catch (e) { /* التخزين مليان/ممنوع: الكاش اختياري */ }
    }
  };

  window.$ = function (id) { return document.getElementById(id); };
  window.esc = function (s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  };
  window.toast = function (msg, isError) {
    var stack = document.querySelector(".toast-stack");
    if (!stack) {
      stack = document.createElement("div");
      stack.className = "toast-stack";
      stack.setAttribute("aria-live", "polite");
      document.body.appendChild(stack);
    }
    while (stack.children.length >= 3) stack.firstElementChild.remove();
    var t = document.createElement("div");
    t.className = "toast" + (isError ? " error" : "");
    t.textContent = msg;
    stack.appendChild(t);
    setTimeout(function () { t.classList.add("show"); }, 10);
    setTimeout(function () { t.remove(); }, 4200);
  };
  window.fmtDate = function (ts) {
    try {
      var d = ts && ts.toDate ? ts.toDate()
        : ts && typeof ts.seconds === "number" ? new Date(ts.seconds * 1000)
        : new Date(ts);
      return d.toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short" });
    } catch (e) { return ""; }
  };

  var scriptLoads = {};
  function loadScript(src) {
    if (scriptLoads[src]) return scriptLoads[src];
    scriptLoads[src] = new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      var timer = setTimeout(function () {
        delete scriptLoads[src];
        var err = new Error("script-load-timeout: " + src);
        err.code = "script-load-timeout";
        reject(err);
      }, 30000);
      s.src = src;
      s.onload = function () { clearTimeout(timer); resolve(); };
      s.onerror = function () {
        clearTimeout(timer);
        delete scriptLoads[src];
        var err = new Error("script-load-failed: " + src);
        err.code = "script-load-failed";
        reject(err);
      };
      document.head.appendChild(s);
    });
    return scriptLoads[src];
  }
  window.loadScript = loadScript;

  /* ---------- فك ZIP بسيط لـ DOCX/XLSX بلا مكتبات ---------- */
  async function unzipEntries(buffer) {
    var view = new DataView(buffer), bytes = new Uint8Array(buffer);
    var eocd = -1;
    for (var i = bytes.length - 22; i >= 0; i--) {
      if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error("zip-invalid");
    var count = view.getUint16(eocd + 10, true);
    var offset = view.getUint32(eocd + 16, true);
    var entries = {};
    for (var n = 0; n < count; n++) {
      if (view.getUint32(offset, true) !== 0x02014b50) break;
      var method = view.getUint16(offset + 10, true);
      var compSize = view.getUint32(offset + 20, true);
      var nameLen = view.getUint16(offset + 28, true);
      var extraLen = view.getUint16(offset + 30, true);
      var commentLen = view.getUint16(offset + 32, true);
      var localOffset = view.getUint32(offset + 42, true);
      var name = new TextDecoder().decode(bytes.slice(offset + 46, offset + 46 + nameLen));
      var localNameLen = view.getUint16(localOffset + 26, true);
      var localExtraLen = view.getUint16(localOffset + 28, true);
      var dataStart = localOffset + 30 + localNameLen + localExtraLen;
      var comp = bytes.slice(dataStart, dataStart + compSize);
      entries[name] = { method: method, comp: comp };
      offset += 46 + nameLen + extraLen + commentLen;
    }
    return entries;
  }
  async function entryText(entry) {
    if (!entry) return "";
    var data = entry.comp;
    if (entry.method === 8) {
      var stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      data = new Uint8Array(await new Response(stream).arrayBuffer());
    }
    return new TextDecoder().decode(data);
  }
  function xmlDoc(xml) { return new DOMParser().parseFromString(xml, "text/xml"); }
  function localName(el) { return el.localName || el.tagName.split(":").pop(); }
  function descendants(el, name) {
    return Array.prototype.filter.call(el.getElementsByTagName("*"), function (x) {
      return localName(x) === name;
    });
  }

  async function extractDocx(buffer) {
    var entries = await unzipEntries(buffer);
    var xml = await entryText(entries["word/document.xml"]);
    if (!xml) throw new Error("docx-empty");
    var doc = xmlDoc(xml), lines = [];
    function child(el, name) {
      return Array.prototype.find.call(el.childNodes || [], function (x) {
        return x.nodeType === 1 && localName(x) === name;
      }) || null;
    }
    function children(el, name) {
      return Array.prototype.filter.call(el.childNodes || [], function (x) {
        return x.nodeType === 1 && localName(x) === name;
      });
    }
    function runText(r) {
      var bold = descendants(r, "b").length > 0;
      var highlighted = descendants(r, "highlight").some(function (h) {
        var v = h.getAttribute("w:val") || h.getAttribute("val") || "";
        return v && v !== "none";
      }) || descendants(r, "shd").some(function (sh) {
        var fill = (sh.getAttribute("w:fill") || sh.getAttribute("fill") || "").toUpperCase();
        return fill && fill !== "AUTO" && fill !== "FFFFFF" && fill !== "000000";
      });
      var vert = descendants(r, "vertAlign").map(function (v) {
        return v.getAttribute("w:val") || v.getAttribute("val") || "";
      })[0] || "";
      var text = descendants(r, "t").map(function (t) { return t.textContent; }).join("");
      if (descendants(r, "tab").length) text += " ";
      if (!text) return "";
      if (vert === "superscript") text = "^{" + text + "}";
      if (vert === "subscript") text = "_{" + text + "}";
      return (highlighted ? window.ExamParser.HIGHLIGHT_MARK : "") +
        (bold ? "**" + text + "**" : text);
    }
    function nodeText(el) {
      if (!el || el.nodeType !== 1) return "";
      var name = localName(el);
      if (name === "r") return runText(el);
      if (name === "f") { // كسر Word OMML
        return "\\(\\frac{" + nodeText(child(el, "num")) + "}{" +
          nodeText(child(el, "den")) + "}\\)";
      }
      if (name === "sSup") return nodeText(child(el, "e")) + "^{" + nodeText(child(el, "sup")) + "}";
      if (name === "sSub") return nodeText(child(el, "e")) + "_{" + nodeText(child(el, "sub")) + "}";
      if (name === "sSubSup") {
        return nodeText(child(el, "e")) + "_{" + nodeText(child(el, "sub")) +
          "}^{" + nodeText(child(el, "sup")) + "}";
      }
      if (name === "rad") { // جذر
        var deg = nodeText(child(el, "deg"));
        return "\\sqrt" + (deg ? "[" + deg + "]" : "") + "{" + nodeText(child(el, "e")) + "}";
      }
      if (name === "nary") { // تكامل/مجموع بحدود
        var chr = descendants(el, "chr").map(function (c) {
          return c.getAttribute("m:val") || c.getAttribute("val") || "";
        })[0] || "∫";
        var sub = nodeText(child(el, "sub")), sup = nodeText(child(el, "sup"));
        return chr + (sub ? "_{" + sub + "}" : "") + (sup ? "^{" + sup + "}" : "") +
          nodeText(child(el, "e"));
      }
      if (name === "limLow" || name === "limUpp") {
        return nodeText(child(el, "e")) + (name === "limLow" ? "_{" : "^{") +
          nodeText(child(el, "lim")) + "}";
      }
      if (name === "d") { // أقواس
        var beg = descendants(el, "begChr").map(function (c) {
          return c.getAttribute("m:val") || c.getAttribute("val") || "(";
        })[0] || "(";
        var endChr = descendants(el, "endChr").map(function (c) {
          return c.getAttribute("m:val") || c.getAttribute("val") || ")";
        })[0] || ")";
        return beg + children(el, "e").map(nodeText).join("") + endChr;
      }
      return Array.prototype.map.call(el.childNodes || [], nodeText).join("");
    }
    descendants(doc, "p").forEach(function (p) {
      var line = Array.prototype.map.call(p.childNodes || [], nodeText).join("");
      if (line.trim()) lines.push(line.trim());
    });
    window.__lastExtractedText = lines.join("\n");
    return window.ExamParser.parseTextToQuestions(lines.join("\n"));
  }

  async function extractXlsx(buffer) {
    var entries = await unzipEntries(buffer);
    var shared = [];
    if (entries["xl/sharedStrings.xml"]) {
      var sdoc = xmlDoc(await entryText(entries["xl/sharedStrings.xml"]));
      shared = descendants(sdoc, "si").map(function (si) {
        return descendants(si, "t").map(function (t) { return t.textContent; }).join("");
      });
    }
    var sheetName = Object.keys(entries).filter(function (k) {
      return /^xl\/worksheets\/sheet\d+\.xml$/.test(k);
    }).sort()[0];
    if (!sheetName) throw new Error("xlsx-empty");
    var doc = xmlDoc(await entryText(entries[sheetName]));
    var rows = descendants(doc, "row").map(function (row) {
      return descendants(row, "c").map(function (c) {
        var type = c.getAttribute("t");
        if (type === "inlineStr") {
          return descendants(c, "t").map(function (t) { return t.textContent; }).join("");
        }
        var v = descendants(c, "v")[0];
        if (!v) return "";
        return type === "s" ? (shared[parseInt(v.textContent, 10)] || "") : v.textContent;
      });
    });
    return window.ExamParser.rowsToQuestions(rows);
  }

  /* ---------- PDF بقارئ مضمّن مع التطبيق، بلا أي تحميل خارجي ----------
     المحاولة الأولى worker حقيقي (أخف على الواجهة)، ولو فشل أو علّق على
     جهاز مثل Samsung Browser نرجع تلقائيًا لقراءة في الصفحة نفسها بتحميل
     ملف الـworker كسكريبت محلي — وهي الطريقة التي نجحت أصلًا على التليفون. */
  var PDF_LIB_SRC = "vendor/pdf.min.js?v=6";
  var PDF_WORKER_SRC = "vendor/pdf.worker.min.js?v=6";
  function pdfWorkerUrl() {
    try { return new URL(PDF_WORKER_SRC, document.baseURI).href; }
    catch (e) { return PDF_WORKER_SRC; }
  }
  async function ensurePdfLib(mode) {
    if (!window.pdfjsLib) await loadScript(PDF_LIB_SRC);
    if (!window.pdfjsLib) throw new Error("pdf-lib-missing");
    if (mode === "page" && !(window.pdfjsWorker && window.pdfjsWorker.WorkerMessageHandler)) {
      await loadScript(PDF_WORKER_SRC);
      if (!(window.pdfjsWorker && window.pdfjsWorker.WorkerMessageHandler)) {
        throw new Error("pdf-page-reader-missing");
      }
    }
    if (window.pdfjsLib.GlobalWorkerOptions) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl();
    }
  }
  var TESSERACT_SRC = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
  /* OCR سريع وثابت على التليفون:
     - لغة واحدة على قد الملف (إنجليزي بس لو مافيش عربي) بدل eng+ara دايمًا،
       لأن تحميل العربي مع الإنجليزي بيبطّأ ويلخبط قراءة الإنجليزي.
     - عرض صورة مستهدف ~1350px (أدق من scale=2 على A4 ولسه خفيف).
     - عاملان بالتوازي على الأجهزة متعددة الأنوية، وكل صفحة تتحرر
       صورتها فورًا عشان الذاكرة ما تفرقعش في ملف 31 صفحة.
     - نتيجة كل صفحة تتخزن في sessionStorage: لو الصفحة وقعت أو
       اتقفلت، إعادة رفع نفس الملف تكمّل من اللي خلص مش من الصفر.
     - صفحة تفشل تتعاد مرة بدقة أقل، ولو فشلت تاني تتسجل في
       failedPages واللي بينادي يعرض رسالة واضحة بدل الاختفاء الصامت. */
  function ocrCacheKey(fileKey, lang, page) {
    return "exam-ocr-v3:" + fileKey + ":" + lang + ":" + page;
  }
  function ocrCacheGet(key) {
    try { return sessionStorage.getItem(key); } catch (e) { return null; }
  }
  function ocrCacheSet(key, value) {
    try { sessionStorage.setItem(key, value); }
    catch (e) {
      try {
        Object.keys(sessionStorage).filter(function (k) {
          return k.indexOf("exam-ocr-") === 0 && k !== key;
        }).forEach(function (k) { sessionStorage.removeItem(k); });
        sessionStorage.setItem(key, value);
      } catch (e2) { /* الكاش اختياري */ }
    }
  }
  async function ocrPdfPages(pdf, onProgress, heartbeat, opts) {
    opts = opts || {};
    if (!window.Tesseract) await loadScript(TESSERACT_SRC);
    if (!window.Tesseract) throw new Error("ocr-lib-missing");
    var sample = String(opts.textSample || "");
    /* لغة الملف: اختيار الطالب من قائمة الرفع، أو كشف تلقائي من خط
       النص (عربي/روسي/يوناني/عبري/صيني...)، وبيانات اللغة تتحمل
       من CDN عند الحاجة بس عشان الرفع يفضل سريع */
    var lang;
    if (window.__examOcrLang && window.__examOcrLang !== "auto") {
      lang = window.__examOcrLang;
    } else if (window.detectExamOcrLang && sample.replace(/\s/g, "").length >= 40) {
      lang = window.detectExamOcrLang(sample);
    } else {
      var arabic = (sample.match(/[\u0600-\u06FF]/g) || []).length;
      var letters = (sample.match(/[A-Za-z\u0600-\u06FF]/g) || []).length;
      lang = (!letters || arabic > 20 && arabic / letters > 0.02)
        ? "eng+ara" : "eng";
    }
    var total = pdf.numPages;
    var pages = new Array(total);
    var done = 0, failedPages = [];
    var queue = [], startedAt = Date.now();
    for (var p = 1; p <= total; p++) {
      if (opts.skipPages && opts.skipPages[p]) { pages[p - 1] = ""; done++; continue; }
      var cached = opts.fileKey ? ocrCacheGet(ocrCacheKey(opts.fileKey, lang, p)) : null;
      if (cached != null) { pages[p - 1] = cached; done++; }
      else queue.push(p);
    }
    function report() {
      heartbeat();
      var eta = "";
      if (done > 0 && done < total) {
        var remain = Math.round((Date.now() - startedAt) / done * (total - done) / 1000);
        eta = remain > 5 ? " · باقي حوالي " + (remain >= 60 ? Math.ceil(remain / 60) + " دقيقة" : remain + " ثانية") : "";
      }
      if (onProgress) onProgress(done, total,
        "بنقرأ الملف بالتصوير (OCR)… خلّصنا " + done + " من " + total + " صفحة" + eta);
    }
    report();
    if (!queue.length) return { text: pages.join("\n"), failedPages: [] };
    var cores = Number(navigator.hardwareConcurrency) || 2;
    var mem = Number(navigator.deviceMemory) || 4;
    var workerCount = Math.min(queue.length, mem < 3 ? 1 : cores >= 8 ? 4 : cores >= 4 ? 3 : cores >= 2 ? 2 : 1);
    var workers = [];
    var heartbeatTimer = setInterval(heartbeat, 5000);
    async function makeWorker() {
      return window.Tesseract.createWorker(lang);
    }
    async function recognizePage(worker, pageNo, scaleFactor) {
      var page = await pdf.getPage(pageNo);
      var canvas = document.createElement("canvas");
      try {
        var base = page.getViewport({ scale: 1 });
        var targetW = total > 40 || mem < 3 ? 1150 : total <= 10 ? 1500 : 1350;
        var scale = Math.min(2.6, Math.max(1.4, targetW / base.width)) * scaleFactor;
        var viewport = page.getViewport({ scale: scale });
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        await page.render({ canvasContext: canvas.getContext("2d"),
          viewport: viewport }).promise;
        var timer = null;
        var result = await Promise.race([
          worker.recognize(canvas),
          new Promise(function (_, reject) {
            timer = setTimeout(function () {
              var err = new Error("ocr-page-timeout");
              err.code = "ocr-page-timeout";
              reject(err);
            }, 120000);
          })
        ]).finally(function () { clearTimeout(timer); });
        return result && result.data ? result.data.text : "";
      } finally {
        canvas.width = 0; canvas.height = 0;
        if (page.cleanup) page.cleanup();
      }
    }
    try {
      for (var w = 0; w < workerCount; w++) workers.push(await makeWorker());
      var next = 0;
      await Promise.all(workers.map(async function (worker, wi) {
        while (next < queue.length) {
          var pageNo = queue[next++];
          try {
            pages[pageNo - 1] = await recognizePage(worker, pageNo, 1);
          } catch (firstError) {
            /* عامل ممكن يكون مات من الذاكرة: نبدّله ونعيد الصفحة أخف */
            try { await worker.terminate(); } catch (e) {}
            try {
              worker = workers[wi] = await makeWorker();
              pages[pageNo - 1] = await recognizePage(worker, pageNo, 0.8);
            } catch (secondError) {
              pages[pageNo - 1] = "";
              failedPages.push(pageNo);
            }
          }
          if (pages[pageNo - 1] && opts.fileKey) {
            ocrCacheSet(ocrCacheKey(opts.fileKey, lang, pageNo), pages[pageNo - 1]);
          }
          done++;
          report();
          /* نفَس للواجهة والذاكرة بين الصفحات */
          await new Promise(function (resolve) { setTimeout(resolve, 0); });
        }
      }));
    } finally {
      clearInterval(heartbeatTimer);
      await Promise.all(workers.map(async function (worker) {
        try { await worker.terminate(); } catch (e) {}
      }));
    }
    if (failedPages.length >= total) {
      var err = new Error("ocr-failed");
      err.code = "ocr-failed";
      err.failedPages = failedPages;
      throw err;
    }
    return { text: pages.join("\n"), failedPages: failedPages };
  }
  async function extractPdfOnce(buffer, onProgress, mode, controls, fileKey) {
    controls = controls || {};
    var heartbeat = controls.heartbeat || function () {};
    await ensurePdfLib(mode);
    heartbeat();
    /* تحميل مكتبة OCR بدري بالتوازي مع قراءة طبقة النص */
    loadScript(TESSERACT_SRC).catch(function () {});
    /* نسخة جديدة لكل محاولة: الـworker قد ينقل/يفصل الـbuffer الأصلي */
    var data = new Uint8Array(buffer.slice(0));
    var loadingTask = window.pdfjsLib.getDocument({
      data: data, isEvalSupported: false,
      disableFontFace: true, useSystemFonts: true
    });
    if (controls.onCancel) {
      controls.onCancel(function () {
        try { loadingTask.destroy(); } catch (e) {}
      });
    }
    loadingTask.onProgress = function () { heartbeat(); };
    var pdf = null;
    try {
      pdf = await loadingTask.promise;
      heartbeat();
      var pagesText = [], pageImageRects = [], pageSizes = [], pageAnchors = [];
      for (var p = 1; p <= pdf.numPages; p++) {
        var page = await pdf.getPage(p);
        try {
          var content = await page.getTextContent();
          /* إجابة متظللة بالأصفر أو معلّمة بخط/دائرة أو تعليق تظليل:
             نجيب مستطيلات العلامات ونعلّم النص اللي جواها. لو فشلت
             الخطوة دي نكمّل بالنص بس بدل ما القراءة كلها تقع. */
          var markRects = [];
          try {
            var ops = await page.getOperatorList();
            markRects = window.ExamParser.pdfHighlightRects(
              ops.fnArray, ops.argsArray, window.pdfjsLib.OPS);
            var anns = await page.getAnnotations();
            markRects = markRects.concat(window.ExamParser.pdfAnnotationRects(anns));
            var vp0 = page.getViewport({ scale: 1 });
            pageSizes[p - 1] = { w: vp0.width, h: vp0.height };
            pageImageRects[p - 1] = window.ExamParser.pdfImageRects(
              ops.fnArray, ops.argsArray, window.pdfjsLib.OPS, vp0.width, vp0.height);
          } catch (markError) { markRects = []; pageImageRects[p - 1] = []; }
          heartbeat();
          /* إعادة بناء الأسطر من الإحداثيات: كسور وأسس ومسافات زي الملف */
          var pageLines = window.ExamParser.pdfItemsToLines(content.items, markRects);
          pagesText.push(pageLines.join("\n"));
          /* أماكن بدايات الأسئلة في الصفحة عشان كل صورة تروح لسؤالها */
          pageAnchors[p - 1] = (content.items || []).filter(function (item) {
            var str = String(item && item.str || "").trim();
            /* رقم سؤال لوحده «7.» أو مع نص، مش قيمة عشرية «11.2 Ω» */
            return /^\d{1,4}\s*[\).]$/.test(str) ||
              /^\d{1,4}\s*[\).]\s+\D/.test(str) ||
              /^question\s*\(\d+\)\s*:/i.test(str);
          }).map(function (item) {
            return { y: item.transform[5], x: item.transform[4],
                     head: /^question\s*\(/i.test(String(item.str || "").trim()) };
          }).sort(function (a, b) { return b.y - a.y; });
          /* عنوان «Question (1): Choose…» فوق أسئلة مرقّمة مش سؤال:
             شيله عشان المراسي تقابل الأسئلة. لوحده (مقالي) يفضل. */
          if (pageAnchors[p - 1].length > 1 && pageAnchors[p - 1][0].head) {
            pageAnchors[p - 1] = pageAnchors[p - 1].slice(1);
          }
        } finally {
          if (page.cleanup) page.cleanup();
        }
        heartbeat();
        if (onProgress) onProgress(p, pdf.numPages);
        /* نفَس للواجهة بين الصفحات عشان ملف كبير ما يجمّدش التليفون */
        if (p % 5 === 0) await new Promise(function (resolve) { setTimeout(resolve, 0); });
      }
      /* ترويسة/تذييل متكرر في كل صفحة (اسم المادة/الشيت) مش سؤال:
         نشيل السطر اللي بيظهر في نص الصفحات على الأقل ومش سؤال/اختيار */
      if (pagesText.length > 1) {
        var lineCount = {};
        pagesText.forEach(function (pt) {
          var seen = {};
          pt.split("\n").forEach(function (ln) {
            var k = ln.trim();
            if (k && !seen[k]) { seen[k] = 1; lineCount[k] = (lineCount[k] || 0) + 1; }
          });
        });
        var repeatAt = Math.max(2, Math.ceil(pagesText.length / 2));
        pagesText = pagesText.map(function (pt) {
          return pt.split("\n").filter(function (ln) {
            var k = ln.trim();
            return !(lineCount[k] >= repeatAt && k.length < 120 &&
              !/^\s*(?:سؤال|question|q)?\s*[\(\[]?\s*[A-Za-z]?\d{1,4}\s*[\)\]\.\-:：]/i.test(k) &&
              !/^\s*[\(\[]?\s*[a-hA-Hأبجدهوزح]\s*[\)\]\.\-:：]/.test(k) &&
              /* سطر إجابة متكرر («Answer: b» في كل صفحة) مش تذييل:
                 حذفه كان بيضيّع إجابات adult. وكذا True/False وCorrect answer */
              !/^(?:correct\s+answer|final\s+answer|answer|ans|key|model\s+answer|solution|الإجابة|الاجابة|إجابة|اجابة|الحل)\s*[:：\-]/i.test(k) &&
              !/^(?:true|false|صح|خطأ|غلط)$/i.test(k));
          }).join("\n");
        });
      }
      var text = pagesText.join("\n");
      window.__lastExtractedText = text;
      var questions = window.ExamParser.parseTextToQuestions(text);
      /* ملفات زي بنك الأسئلة: الإجابة الصح والمقالي مرسومين كخطوط/صور
         بره طبقة النص، فالاختيار الصح يضيع والمقالي ما يظهرش خالص.
         نكتشف ده (اختيار ناقص «—» أو ذكر Essay من غير مقالي مقروء أو
         صفحات بلا نص) ونقرأ الصفحات بـOCR، وندمج مع طبقة النص. */
      var needsOcr = questions.some(function (q) {
          return q.type !== "essay" && (q.correctIndex < 0 ||
            (q.choices || []).indexOf("—") >= 0);
        }) || (/essay|short answer/i.test(text) &&
          !questions.some(function (q) { return q.type === "essay"; })) ||
        pagesText.some(function (t) { return t.replace(/\s/g, "").length < 40; }) ||
        (!questions.length && text.replace(/\s/g, "").length >= 40);
      if (needsOcr) {
        var ocrResult;
        try {
          var skipPages = {};
          pagesText.forEach(function (pt, pi) {
            if (pt.replace(/\s/g, "").length < 200) return;
            if (/essay|short answer|مقالي/i.test(pt)) return;
            var pq = window.ExamParser.parseTextToQuestions(pt);
            if (pq.length && pq.every(function (q) {
              return q.type === "essay" || (q.correctIndex >= 0 &&
                (q.choices || []).indexOf("—") < 0);
            })) skipPages[pi + 1] = true;
          });
          ocrResult = await ocrPdfPages(pdf, onProgress, heartbeat,
            { textSample: text, fileKey: fileKey, skipPages: skipPages });
        } catch (ocrError) {
          /* ممنوع الاختفاء الصامت أو عمل امتحان صح/غلط بس: الاختياري
             إجابته المتظللة بره طبقة النص، فمن غير OCR هيضيع كله.
             نرمي خطأ واضح والمستخدم يعيد الرفع فيكمّل من الكاش. */
          var failed = new Error("ocr-failed");
          failed.code = "ocr-failed";
          throw failed;
        }
        if (ocrResult.failedPages && ocrResult.failedPages.length) {
          var incomplete = new Error("ocr-incomplete:" +
            ocrResult.failedPages.join(","));
          incomplete.code = "ocr-incomplete";
          incomplete.failedPages = ocrResult.failedPages;
          throw incomplete;
        }
        window.__lastExtractedText = text + "\n" + (ocrResult.text || "");
        var ocrQuestions = window.ExamParser.parseTextToQuestions(ocrResult.text);
        var merged = window.ExamParser.mergeOcrQuestions(ocrQuestions, questions);
        var scoreOf = function (list) {
          return list.length * 2 + list.filter(function (q) {
            return q.type === "essay" ||
              (q.correctIndex >= 0 && (q.choices || []).indexOf("—") < 0);
          }).length;
        };
        if (merged.length && scoreOf(merged) >= scoreOf(questions)) {
          questions = merged;
        }
      }
      /* صور الأسئلة: نقصّ رسمة كل صفحة ونربطها بسؤالها (دايرة/شكل/جدول)
         مضغوطة، بسقف حجم يحمي مستند Firestore. فشل الصور ما يبوّظش الرفع */
      try {
        var filteredRects = window.ExamParser.filterFigureRects(pageImageRects, pageSizes);
        var totalRects = filteredRects.reduce(function (n, r) { return n + (r ? r.length : 0); }, 0);
        if (questions.length && totalRects <= 80) {
          /* الشكل يتلزق بس لو السؤال بيحيل لشكل فعلًا؛ كلمة circuit
             لوحدها (سؤال حسابي عن دايرة) مش معناها فيه رسمة */
          var figRe = { test: function (t) {
            return window.ExamParser.isFigureReference(t);
          } };
          var pageHOf = function (pi) { return (pageSizes[pi] && pageSizes[pi].h) || 792; };
          var rectOk = function (r, pi) {
            /* صورة بحجم الصفحة كلها مش رسمة سؤال */
            return (r.y2 - r.y1) <= pageHOf(pi) * 0.45;
          };
          var pageQs = pagesText.map(function (pt) {
            return window.ExamParser.parseTextToQuestions(pt);
          });
          var plan = []; // {q, page, rect}
          var usedQ = new Set();
          pageQs.forEach(function (pqs, pi) {
            var rects = filteredRects[pi] || [];
            if (!rects.length || !pqs.length) return;
            var targets = [];
            pqs.forEach(function (pq) {
              var match = questions.find(function (q) {
                return !usedQ.has(q) && pq.number && q.number === pq.number &&
                  String(q.text || "").slice(0, 40) === String(pq.text || "").slice(0, 40);
              }) || questions.find(function (q) {
                return !usedQ.has(q) && pq.number && q.number === pq.number;
              }) || questions.find(function (q) {
                /* مقالي بلا رقم مصدر (Question (2):) يتربط بنصه */
                return !usedQ.has(q) &&
                  String(q.text || "").slice(0, 40) === String(pq.text || "").slice(0, 40);
              });
              if (match) { usedQ.add(match); targets.push(match); }
            });
            if (!targets.length) return;
            var anchors = pageAnchors[pi] || [];
            rects = rects.filter(function (r) { return rectOk(r, pi); });
            if (!rects.length) return;
            if (anchors.length === targets.length) {
              window.ExamParser.assignFigureRects(rects,
                targets.map(function (q, i) { return { q: q, y: anchors[i].y }; })
                  .filter(function (a) { return figRe.test(a.q.text || ""); }))
                .forEach(function (a) {
                  if (!plan.some(function (x) { return x.q === a.q; })) {
                    plan.push({ q: a.q, page: pi + 1, rect: a.rect });
                  }
                });
            } else if (targets.length === 1 &&
                (figRe.test(targets[0].text || "") || rects.length === 1)) {
              /* صفحة بسؤال واحد وصورة مضمّنة واحدة (شيتات الدواير:
                 كل صفحة مسألة + رسمتها، ونصها «Find Req» من غير كلمة
                 figure): الصورة دي رسمة السؤال، واللوجو المتكرر
                 اتفلتر أصلًا في filterFigureRects */
              /* سؤال واحد وصور كتير: الشكل اللي تحت السؤال، مش اللوجو فوق */
              var anchorY = anchors.length ? anchors[0].y : null;
              var below = anchorY == null ? rects
                : rects.filter(function (r) { return r.y2 <= anchorY + 6; });
              var pick = (below.length ? below : rects)[0];
              if (pick) plan.push({ q: targets[0], page: pi + 1, rect: pick });
            } else {
              var list = targets.filter(function (q) { return figRe.test(q.text || ""); });
              list.forEach(function (q, i) {
                if (rects[i]) plan.push({ q: q, page: pi + 1, rect: rects[i] });
              });
            }
          });
          /* شكل مرسوم بخطوط (مش صورة مضمّنة): نقصّ منطقة الصفحة
             اللي تحت السؤال لحد السؤال اللي بعده، فالشكل يظهر برضه */
          pageQs.forEach(function (pqs, pi) {
            var anchors = pageAnchors[pi] || [];
            var size = pageSizes[pi] || { w: 612, h: 792 };
            pqs.forEach(function (pq, qi) {
              if (!figRe.test(pq.text || "")) return;
              /* اختياراته اتقرت نص: قصّ المنطقة هيجيب الاختيارات
                 والسؤال اللي بعده كصورة، فممنوع. الرسمة المضمّنة
                 الحقيقية بتتلزق فوق من rects الصور، مش من هنا */
              if ((pq.choices || []).filter(function (c) {
                return c && c !== "—";
              }).length >= 2) return;
              var match = questions.find(function (q) {
                return pq.number && q.number === pq.number &&
                  String(q.text || "").slice(0, 40) === String(pq.text || "").slice(0, 40);
              }) || questions.find(function (q) {
                return pq.number && q.number === pq.number;
              }) || questions.find(function (q) {
                return String(q.text || "").slice(0, 40) ===
                  String(pq.text || "").slice(0, 40);
              });
              if (!match || match.image ||
                  plan.some(function (x) { return x.q === match; })) return;
              /* من غير مرساة مضبوطة لنفس السؤال ما نقصّش: القصّ
                 الغلط بيجيب أسئلة تانية جوه الصورة */
              if (anchors.length !== pqs.length || !anchors[qi]) return;
              var anchorY = anchors[qi].y;
              var nextY = anchors[qi + 1] ? anchors[qi + 1].y + 24 : 54;
              var top = anchorY - 16;
              /* سقف ارتفاع القصّ: الرسمة تحت سؤالها على طول،
                 مش باقي الصفحة */
              var bottom = Math.max(nextY, top - Math.min(220, size.h * 0.28));
              if (top - bottom < 70) return;
              plan.push({ q: match, page: pi + 1, rect: {
                x1: 36, x2: size.w - 36, y1: bottom, y2: top } });
            });
          });
        var budget = 650 * 1024;
          for (var pli = 0; pli < plan.length && budget > 0; pli++) {
            var item = plan[pli];
            if (item.q.image) continue;
            var pg = await pdf.getPage(item.page);
            try {
              var size = pageSizes[item.page - 1] || { w: 612, h: 792 };
              var scale = Math.min(2.2, 1400 / size.w);
              var viewport = pg.getViewport({ scale: scale });
              var canvas = document.createElement("canvas");
              canvas.width = Math.ceil(viewport.width);
              canvas.height = Math.ceil(viewport.height);
              var ctx = canvas.getContext("2d");
              ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
              await pg.render({ canvasContext: ctx, viewport: viewport }).promise;
              var pad = 8;
              var sx = Math.max(0, (item.rect.x1 - pad) * scale);
              var sy = Math.max(0, (size.h - item.rect.y2 - pad) * scale);
              var sw = Math.min(canvas.width - sx, (item.rect.x2 - item.rect.x1 + pad * 2) * scale);
              var sh = Math.min(canvas.height - sy, (item.rect.y2 - item.rect.y1 + pad * 2) * scale);
              if (sw > 30 && sh > 20) {
                /* تشذيب الفراغ الأبيض: الصورة على قد الرسمة بس */
                try {
                  var px = ctx.getImageData(Math.floor(sx), Math.floor(sy),
                    Math.floor(sw), Math.floor(sh));
                  var d = px.data, iw = px.width, ih = px.height;
                  var minX = iw, minY = ih, maxX = -1, maxY = -1;
                  for (var yy = 0; yy < ih; yy += 2) {
                    for (var xx = 0; xx < iw; xx += 2) {
                      var o = (yy * iw + xx) * 4;
                      if (d[o] < 242 || d[o + 1] < 242 || d[o + 2] < 242) {
                        if (xx < minX) minX = xx;
                        if (xx > maxX) maxX = xx;
                        if (yy < minY) minY = yy;
                        if (yy > maxY) maxY = yy;
                      }
                    }
                  }
                  if (maxX > minX + 20 && maxY > minY + 12) {
                    var tpad = 10;
                    sx += Math.max(0, minX - tpad);
                    sy += Math.max(0, minY - tpad);
                    sw = Math.min(sw, maxX - minX + tpad * 2);
                    sh = Math.min(sh, maxY - minY + tpad * 2);
                  }
                } catch (trimError) { /* من غير تشذيب أحسن من مفيش */ }
                var outW = Math.min(plan.length > 20 ? 720 : 900, Math.round(sw));
                var outH = Math.max(1, Math.round(sh * outW / sw));
                if (outH > 700) { outW = Math.round(outW * 700 / outH); outH = 700; }
                var out = document.createElement("canvas");
                out.width = outW; out.height = outH;
                var octx = out.getContext("2d");
                octx.fillStyle = "#fff"; octx.fillRect(0, 0, out.width, out.height);
                octx.drawImage(canvas, sx, sy, sw, sh, 0, 0, out.width, out.height);
                var url = out.toDataURL("image/jpeg", plan.length > 20 ? 0.62 : 0.82);
                if (url.length > 160 * 1024) url = out.toDataURL("image/jpeg", 0.62);
                if (url.length <= budget) { item.q.image = url; budget -= url.length; }
                out.width = 0; out.height = 0;
              }
              canvas.width = 0; canvas.height = 0;
            } finally { if (pg.cleanup) pg.cleanup(); }
            heartbeat();
          }
        }
      } catch (imgError) { /* الأسئلة من غير صور أحسن من رفع يقع */ }
      if (!questions.length && text.replace(/\s/g, "").length < 40) {
        var scanned = new Error("pdf-scanned-no-text");
        scanned.code = "pdf-scanned-no-text";
        throw scanned;
      }
      return questions;
    } finally {
      try { await loadingTask.destroy(); } catch (e) {}
    }
  }
  async function extractPdf(buffer, onProgress, fileKey) {
    var pageReaderLoaded = !!(window.pdfjsWorker && window.pdfjsWorker.WorkerMessageHandler);
    var attempts = pageReaderLoaded
      ? [{ name: "page", timeoutMs: 60000,
           run: function (controls) { return extractPdfOnce(buffer, onProgress, "page", controls, fileKey); } }]
      : [
          { name: "worker", timeoutMs: 30000,
            run: function (controls) { return extractPdfOnce(buffer, onProgress, "worker", controls, fileKey); } },
          { name: "page", timeoutMs: 60000,
            run: function (controls) { return extractPdfOnce(buffer, onProgress, "page", controls, fileKey); } }
        ];
    return window.ExamLogic.runPdfAttempts(attempts, {
      onFallback: function () {
        if (onProgress) onProgress(0, 0, "بنقرأ الملف بطريقة تانية على الجهاز…");
      }
    });
  }

  /* رفع من رابط GitHub: blob يتحول raw، وraw/gist زي ما هو */
  window.githubRawUrl = function (url) {
    var u = String(url || "").trim();
    var m = u.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/);
    if (m) return "https://raw.githubusercontent.com/" + m[1] + "/" + m[2] + "/" + m[3] + "/" + m[4];
    if (/^https:\/\/(raw\.githubusercontent\.com|gist\.githubusercontent\.com)\//.test(u)) return u;
    return null;
  };
  window.extractQuestionsFromGitHubUrl = async function (url, onProgress) {
    var raw = window.githubRawUrl(url);
    if (!raw) throw new Error("github-url-invalid");
    var res = await fetch(raw);
    if (!res.ok) throw new Error("github-fetch-failed");
    var blob = await res.blob();
    var name = decodeURIComponent(raw.split("/").pop() || "questions.txt").split("?")[0];
    if (!/\.[a-z0-9]+$/i.test(name)) name += ".txt";
    var file = new File([blob], name, { type: blob.type });
    return window.extractQuestionsFromFile(file, onProgress);
  };

  window.extractQuestionsFromFile = async function (file, onProgress) {
    var ext = (file.name.split(".").pop() || "").toLowerCase();
    if (ext === "txt") return window.ExamParser.parseTextToQuestions(await file.text());
    if (ext === "csv" || ext === "tsv") {
      return window.ExamParser.rowsToQuestions(window.ExamParser.parseDelimited(await file.text()));
    }
    if (ext === "json") return window.ExamParser.jsonToQuestions(JSON.parse(await file.text()));
    var buffer = await file.arrayBuffer();
    if (ext === "pdf") return extractPdf(buffer, onProgress,
      [file.name, file.size, file.lastModified || 0].join("|"));
    if (ext === "docx") return extractDocx(buffer);
    if (ext === "xlsx") return extractXlsx(buffer);
    throw new Error("unsupported-format");
  };
})();
