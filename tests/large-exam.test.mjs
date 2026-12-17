// ملف 300 سؤال: الحجم، التقسيم، التنظيف، ورسائل الخطأ الدقيقة
import { readFileSync } from "node:fs";
import assert from "node:assert";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const L = require("../logic.js");
const student = readFileSync(new URL("../student.js", import.meta.url), "utf8");
const common = readFileSync(new URL("../common.js", import.meta.url), "utf8");

let passed = 0;
function check(name, fn) { fn(); passed++; console.log("✓ " + name); }

function makeQuestions(count, textLength = 90, choiceLength = 38) {
  return Array.from({ length: count }, (_, i) => ({
    text: `${i + 1}. Microbiology is the study of organisms too small to be seen with the naked eye.`.padEnd(textLength, " x"),
    choices: [
      "Microbiology".padEnd(choiceLength, " a"),
      "The study of rocks".padEnd(choiceLength, " b"),
      "The study of visible large animals".padEnd(choiceLength, " c"),
      "The study of visible large plants".padEnd(choiceLength, " d")
    ],
    correctIndex: i % 4
  }));
}

check("300 سؤال عادي: مستند واحد وحجمه أقل بكتير من حد Firestore", () => {
  const questions = makeQuestions(300);
  const title = "Hardness_Test_300_Question_Bank_Solved (3)";
  const bytes = L.estimateExamBytes(title, questions, "طالب تجربة");
  console.log(`  حجم تقديري لمستند 300 سؤال + المفتاح: ${bytes} بايت (${(bytes / 1024).toFixed(1)}KB)`);
  assert.ok(bytes < 150 * 1024, `الحجم ${bytes}`);
  assert.ok(bytes < L.MAX_EXAM_DOC_BYTES);
  const chunks = L.chunkReadyQuestions(questions, title, "طالب تجربة");
  assert.equal(chunks.length, 1);
  assert.equal(chunks[0].length, 300);
});

check("أكتر من 500 سؤال يتقسم حسب حد القواعد", () => {
  const chunks = L.chunkReadyQuestions(makeQuestions(650), "امتحان كبير", "طالب");
  assert.deepEqual(chunks.map((c) => c.length), [500, 150]);
});

check("أسئلة ضخمة تتقسم بالحجم قبل حد المستند", () => {
  const questions = makeQuestions(300, 2500, 700);
  const chunks = L.chunkReadyQuestions(questions, "امتحان ضخم", "طالب");
  assert.ok(chunks.length > 1);
  chunks.forEach((chunk) => {
    assert.ok(L.estimateExamBytes("امتحان ضخم", chunk, "طالب") <= L.MAX_EXAM_DOC_BYTES || chunk.length === 1);
  });
  assert.equal(chunks.flat().length, 300);
});

check("التنظيف يشيل undefined والفراغات ويعيد ترقيم الإجابة الصح", () => {
  const sparse = [];
  sparse[1] = "اختيار ب";
  sparse[3] = "اختيار د";
  const { ready, missingAnswer } = L.sanitizeReadyQuestions([
    { text: " سؤال؟ ", choices: sparse, correctIndex: 3 },
    { text: "سؤال بلا إجابة؟", choices: ["أ", undefined, "ج"], correctIndex: -1 },
    { text: "إجابة بره الاختيارات؟", choices: ["أ", "ب"], correctIndex: 5 }
  ]);
  assert.equal(ready.length, 1);
  assert.deepEqual(ready[0].choices, ["اختيار ب", "اختيار د"]);
  assert.equal(ready[0].correctIndex, 1);
  assert.equal(missingAnswer, 2);
  assert.doesNotMatch(JSON.stringify(ready), /undefined|null/);
});

check("العنوان والاسم يتقصوا لحدود القواعد", () => {
  assert.equal(L.clampText("x".repeat(300), 140, "امتحان جديد").length, 140);
  assert.equal(L.clampText("y".repeat(200), 80, "طالب").length, 80);
  assert.equal(L.clampText("", 160, "امتحان جديد"), "امتحان جديد");
});

check("رسائل الخطأ عربية ودقيقة حسب المرحلة والسبب", () => {
  assert.match(L.uploadErrorMessage("extract", new Error("pdf failed")), /نقرأ الملف/);
  assert.match(L.uploadErrorMessage("profile", { code: "permission-denied" }), /حسابك مش مكتمل/);
  assert.match(L.uploadErrorMessage("save", { code: "permission-denied" }), /رفضت الحفظ/);
  assert.match(L.uploadErrorMessage("save", { code: "unavailable" }), /الاتصال قطع/);
  assert.match(L.uploadErrorMessage("save", { code: "invalid-argument" }), /أكبر من حد الحفظ/);
  assert.doesNotMatch(L.uploadErrorMessage("save", { code: "permission-denied" }), /معرفناش نجهّز الاختبار/);
});

check("الحفظ يصلّح ملف الطالب القديم ويعيد المحاولة عند قطع الاتصال", () => {
  assert.match(student, /ensureStudentProfileForUpload/);
  assert.match(student, /blocked: false,\s*sessionVersion: L\.sessionVersionOf\(old\)/);
  assert.match(student, /attempt < 3/);
  assert.match(student, /existing\.exists/);
  assert.match(student, /chunkReadyQuestions/);
  assert.match(student, /uploadErrorMessage\(stage, e\)/);
});

check("قارئ PDF: worker أولًا ورجوع للقراءة في الصفحة ويعرض التقدم", () => {
  assert.match(common, /runPdfAttempts/);
  assert.match(common, /name: "worker"/);
  assert.match(common, /name: "page"/);
  assert.match(common, /loadScript\(PDF_WORKER_SRC\)/);
  assert.doesNotMatch(common, /tesseract|cdn\.jsdelivr/);
  assert.match(student, /بنقرأ الملف… صفحة/);
});

console.log("\nكل اختبارات الامتحان الكبير نجحت: " + passed);
