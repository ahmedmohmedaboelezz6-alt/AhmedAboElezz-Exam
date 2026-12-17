// قراءة PDF: ملف حقيقي مولّد + فشل/تعليق worker والرجوع للقراءة في الصفحة
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const L = require("../logic.js");
const P = require("../parser.js");
const common = readFileSync(new URL("../common.js", import.meta.url), "utf8");

let passed = 0;
async function check(name, fn) { await fn(); passed++; console.log("✓ " + name); }

/* PDF حقيقي بسيط مولّد هنا: صفحتان، ٣ أسئلة اختيار من متعدد بإجاباتها */
function makePdf(pagesLines) {
  const objects = [];
  const pageIds = pagesLines.map((_, i) => 3 + i * 2);
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => id + " 0 R").join(" ")}] /Count ${pagesLines.length} >>`;
  pagesLines.forEach((lines, i) => {
    const pageId = pageIds[i], contentId = pageId + 1;
    const stream = ["BT /F1 14 Tf 50 780 Td 20 TL",
      ...lines.map((line) => `(${line.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)")}) Tj T*`),
      "ET"].join("\n");
    objects[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] ` +
      `/Contents ${contentId} 0 R /Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> >>`;
    objects[contentId] = `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`;
  });
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = Buffer.byteLength(pdf);
    pdf += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id++) {
    pdf += String(offsets[id]).padStart(10, "0") + " 00000 n \n";
  }
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, "latin1");
}

const pdfBuffer = makePdf([
  ["1. What is 2+2?", "A) 3", "B) 4", "Answer: B",
   "2. Which is a color?", "A) Red", "B) Table", "Answer: A"],
  ["3. Which is a fruit?", "A) Chair", "B) Apple", "Answer: B"]
]);

async function extractWithBundledPdfJs(buffer) {
  const pdfjsLib = require("../vendor/pdf.min.js");
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    fileURLToPath(new URL("../vendor/pdf.worker.min.js", import.meta.url));
  const task = pdfjsLib.getDocument({
    data: new Uint8Array(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength)),
    isEvalSupported: false, disableFontFace: true, useSystemFonts: true
  });
  try {
    const pdf = await task.promise;
    const pages = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      const lines = {};
      content.items.forEach((item) => {
        const y = Math.round(item.transform[5]);
        (lines[y] = lines[y] || []).push(item.str);
      });
      pages.push(Object.keys(lines).sort((a, b) => b - a)
        .map((y) => lines[y].join(" ")).join("\n"));
      page.cleanup();
    }
    return P.parseTextToQuestions(pages.join("\n"));
  } finally {
    await task.destroy();
  }
}

await check("PDF حقيقي مولّد يُقرأ بالقارئ المضمّن وتطلع أسئلته وإجاباته", async () => {
  const questions = await extractWithBundledPdfJs(pdfBuffer);
  assert.equal(questions.length, 3);
  assert.deepEqual(questions.map((q) => q.correctIndex), [1, 0, 1]);
});

await check("فشل worker يرجع تلقائيًا لقراءة الصفحة وينجح بنفس الملف", async () => {
  let fallbackFrom = "";
  const questions = await L.runPdfAttempts([
    { name: "worker", timeoutMs: 1000,
      run: async () => { throw new Error("worker exploded on samsung"); } },
    { name: "page", timeoutMs: 10000,
      run: () => extractWithBundledPdfJs(pdfBuffer) }
  ], { onFallback: (name) => { fallbackFrom = name; } });
  assert.equal(fallbackFrom, "worker");
  assert.equal(questions.length, 3);
});

await check("تعليق worker: المهلة تلغيه وترجع للصفحة", async () => {
  let cancelled = false;
  const started = Date.now();
  const questions = await L.runPdfAttempts([
    { name: "worker", timeoutMs: 60,
      run: (controls) => new Promise(() => {
        controls.onCancel(() => { cancelled = true; });
      }) },
    { name: "page", timeoutMs: 10000,
      run: () => extractWithBundledPdfJs(pdfBuffer) }
  ]);
  assert.equal(cancelled, true);
  assert.ok(Date.now() - started < 5000);
  assert.equal(questions.length, 3);
});

await check("التقدم heartbeat يمدّ المهلة فلا يقطع ملفًا كبيرًا شغال", async () => {
  const result = await L.runPdfAttempts([
    { name: "worker", timeoutMs: 80,
      run: async (controls) => {
        for (let i = 0; i < 5; i++) {
          await new Promise((r) => setTimeout(r, 40));
          controls.heartbeat();
        }
        return "done";
      } }
  ]);
  assert.equal(result, "done");
});

await check("كلمة السر والملف الممسوح أخطاء نهائية بلا إعادة، ورسالتها دقيقة", async () => {
  let pageTried = false;
  await assert.rejects(
    L.runPdfAttempts([
      { name: "worker", run: async () => {
          const e = new Error("No password given"); e.name = "PasswordException"; throw e; } },
      { name: "page", run: async () => { pageTried = true; return []; } }
    ]),
    (e) => /كلمة سر/.test(L.uploadErrorMessage("extract", e)));
  assert.equal(pageTried, false);
  assert.match(
    L.uploadErrorMessage("extract", { code: "pdf-scanned-no-text", message: "pdf-scanned-no-text" }),
    /صور ممسوحة/);
});

await check("فشل الطريقتين يعطي رسالة دقيقة بلا تحميل خارجي في الكود", async () => {
  await assert.rejects(
    L.runPdfAttempts([
      { name: "worker", timeoutMs: 30, run: () => new Promise(() => {}) },
      { name: "page", run: async () => { throw new Error("page reader failed"); } }
    ]),
    (e) => e.code === "pdf-read-failed" &&
      /لا بالطريقة السريعة ولا البديلة/.test(L.uploadErrorMessage("extract", e)));
  assert.doesNotMatch(common, /tesseract|cdn\.jsdelivr|https?:\/\//);
  assert.match(common, /buffer\.slice\(0\)/);
  assert.match(common, /بنقرأ الملف بطريقة تانية/);
});

console.log("\nكل اختبارات رجوع PDF نجحت: " + passed);
