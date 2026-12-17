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
    descendants(doc, "p").forEach(function (p) {
      var line = "";
      descendants(p, "r").forEach(function (r) {
        var bold = descendants(r, "b").length > 0;
        /* إجابة متظللة في Word: w:highlight أو تظليل خلفية w:shd ملوّن */
        var highlighted = descendants(r, "highlight").some(function (h) {
          var v = h.getAttribute("w:val") || h.getAttribute("val") || "";
          return v && v !== "none";
        }) || descendants(r, "shd").some(function (sh) {
          var fill = (sh.getAttribute("w:fill") || sh.getAttribute("fill") || "").toUpperCase();
          return fill && fill !== "AUTO" && fill !== "FFFFFF" && fill !== "000000";
        });
        var text = descendants(r, "t").map(function (t) { return t.textContent; }).join("");
        if (descendants(r, "tab").length) text += " ";
        if (text) {
          line += (highlighted ? window.ExamParser.HIGHLIGHT_MARK : "") +
            (bold ? "**" + text + "**" : text);
        }
      });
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
          var lines = {};
          content.items.forEach(function (item) {
            var y = Math.round(item.transform[5]);
            var key = Object.keys(lines).find(function (k) { return Math.abs(+k - y) <= 3; }) || y;
            lines[key] = lines[key] || [];
            var bold = /bold/i.test(item.fontName || "");
            var marked = window.ExamParser.isPdfItemHighlighted(item, markRects);
            lines[key].push({ x: item.transform[4],
              text: (marked ? window.ExamParser.HIGHLIGHT_MARK : "") +
                (bold ? "**" + item.str + "**" : item.str) });
          });
          var pageLines = Object.keys(lines).sort(function (a, b) { return b - a; }).map(function (k) {
            var parts = lines[k];
            var arabic = parts.some(function (x) { return /[\u0600-\u06FF]/.test(x.text); });
            parts.sort(function (a, b) { return arabic ? b.x - a.x : a.x - b.x; });
            return parts.map(function (x) { return x.text; }).join(" ");
          });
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
