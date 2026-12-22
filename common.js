/* مشترك بين صفحة الطلبة ولوحة التحكم */
(function () {
  "use strict";
  /* لوحة التحكم لها جلسة Firebase منفصلة عن دخول الطالب المجهول على نفس الجهاز */
  var isAdminPage = /admin\.html$/.test(location.pathname);
  var app = firebase.initializeApp(window.FIREBASE_CONFIG, isAdminPage ? "exam-admin" : "[DEFAULT]");
  window.db = app.firestore();
  window.auth = app.auth();

  window.$ = function (id) { return document.getElementById(id); };
  window.esc = function (s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  };
  window.toast = function (msg, isError) {
    var t = document.createElement("div");
    t.className = "toast" + (isError ? " error" : "");
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { t.classList.add("show"); }, 10);
    setTimeout(function () { t.remove(); }, 4200);
  };
  window.fmtDate = function (ts) {
    try {
      var d = ts && ts.toDate ? ts.toDate() : new Date(ts);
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
  async function ocrPdfPages(pdf, onProgress, heartbeat) {
    if (!window.Tesseract) await loadScript(TESSERACT_SRC);
    if (!window.Tesseract) throw new Error("ocr-lib-missing");
    var worker = await window.Tesseract.createWorker("eng+ara");
    try {
      var pages = [];
      for (var p = 1; p <= pdf.numPages; p++) {
        heartbeat();
        if (onProgress) onProgress(p, pdf.numPages,
          "بنقرأ الملف بالتصوير (OCR)… صفحة " + p + " من " + pdf.numPages);
        var page = await pdf.getPage(p);
        try {
          var viewport = page.getViewport({ scale: 2 });
          var canvas = document.createElement("canvas");
          canvas.width = Math.ceil(viewport.width);
          canvas.height = Math.ceil(viewport.height);
          await page.render({ canvasContext: canvas.getContext("2d"),
            viewport: viewport }).promise;
          var result = await worker.recognize(canvas);
          pages.push(result && result.data ? result.data.text : "");
        } finally {
          if (page.cleanup) page.cleanup();
        }
        heartbeat();
      }
      return pages.join("\n");
    } finally {
      try { await worker.terminate(); } catch (e) {}
    }
  }
  async function extractPdfOnce(buffer, onProgress, mode, controls) {
    controls = controls || {};
    var heartbeat = controls.heartbeat || function () {};
    await ensurePdfLib(mode);
    heartbeat();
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
      var pagesText = [];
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
          } catch (markError) { markRects = []; }
          heartbeat();
          /* إعادة بناء الأسطر من الإحداثيات: كسور وأسس ومسافات زي الملف */
          var pageLines = window.ExamParser.pdfItemsToLines(content.items, markRects);
          pagesText.push(pageLines.join("\n"));
        } finally {
          if (page.cleanup) page.cleanup();
        }
        heartbeat();
        if (onProgress) onProgress(p, pdf.numPages);
        /* نفَس للواجهة بين الصفحات عشان ملف كبير ما يجمّدش التليفون */
        if (p % 5 === 0) await new Promise(function (resolve) { setTimeout(resolve, 0); });
      }
      var text = pagesText.join("\n");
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
        try {
          var ocrText = await ocrPdfPages(pdf, onProgress, heartbeat);
          var ocrQuestions = window.ExamParser.parseTextToQuestions(ocrText);
          window.ExamParser.mergeOcrQuestions(ocrQuestions, questions);
          var scoreOf = function (list) {
            return list.length * 2 + list.filter(function (q) {
              return q.type === "essay" || q.correctIndex >= 0;
            }).length;
          };
          if (ocrQuestions.length && scoreOf(ocrQuestions) >= scoreOf(questions)) {
            questions = ocrQuestions;
          }
        } catch (ocrError) { /* نكمّل بطبقة النص بدل ما القراءة كلها تقع */ }
      }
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
  async function extractPdf(buffer, onProgress) {
    var pageReaderLoaded = !!(window.pdfjsWorker && window.pdfjsWorker.WorkerMessageHandler);
    var attempts = pageReaderLoaded
      ? [{ name: "page", timeoutMs: 60000,
           run: function (controls) { return extractPdfOnce(buffer, onProgress, "page", controls); } }]
      : [
          { name: "worker", timeoutMs: 30000,
            run: function (controls) { return extractPdfOnce(buffer, onProgress, "worker", controls); } },
          { name: "page", timeoutMs: 60000,
            run: function (controls) { return extractPdfOnce(buffer, onProgress, "page", controls); } }
        ];
    return window.ExamLogic.runPdfAttempts(attempts, {
      onFallback: function () {
        if (onProgress) onProgress(0, 0, "بنقرأ الملف بطريقة تانية على الجهاز…");
      }
    });
  }

  window.extractQuestionsFromFile = async function (file, onProgress) {
    var ext = (file.name.split(".").pop() || "").toLowerCase();
    if (ext === "txt") return window.ExamParser.parseTextToQuestions(await file.text());
    if (ext === "csv" || ext === "tsv") {
      return window.ExamParser.rowsToQuestions(window.ExamParser.parseDelimited(await file.text()));
    }
    if (ext === "json") return window.ExamParser.jsonToQuestions(JSON.parse(await file.text()));
    var buffer = await file.arrayBuffer();
    if (ext === "pdf") return extractPdf(buffer, onProgress);
    if (ext === "docx") return extractDocx(buffer);
    if (ext === "xlsx") return extractXlsx(buffer);
    throw new Error("unsupported-format");
  };
})();
