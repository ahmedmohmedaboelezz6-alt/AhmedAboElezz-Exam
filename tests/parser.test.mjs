import assert from "node:assert";
import { createRequire } from "node:module";
const P = createRequire(import.meta.url)("../parser.js");

let passed = 0;
function check(name, fn) { fn(); passed++; console.log("✓", name); }

// ١- عربي بسطر الإجابة الصحيحة
check("عربي + الإجابة الصحيحة", () => {
  const qs = P.parseTextToQuestions(
    "١- ما عاصمة مصر؟\nأ) الإسكندرية\nب) القاهرة\nج) الجيزة\nالإجابة الصحيحة: ب\n" +
    "٢- كم عدد أيام الأسبوع؟\nأ) خمسة\nب) سبعة\nالإجابة: ب");
  assert.equal(qs.length, 2);
  assert.equal(qs[0].correctIndex, 1);
  assert.equal(qs[1].correctIndex, 1);
});

// ٢- علامة صح وخط عريض
check("✓ وعريض", () => {
  const qs = P.parseTextToQuestions(
    "1. Which is a color?\nA) **Red**\nB) Table\n" +
    "2. Which is a fruit?\nA) Chair\nB) Apple ✓");
  assert.equal(qs[0].correctIndex, 0);
  assert.equal(qs[1].correctIndex, 1);
  assert.equal(qs[0].choices[0], "Red");
});

// ٣- مفتاح إجابات في آخر الملف
check("مفتاح إجابات", () => {
  const qs = P.parseTextToQuestions(
    "١- سؤال أول؟\nأ) واحد\nب) اتنين\nج) تلاتة\n٢- سؤال تاني؟\nأ) واحد\nب) اتنين\n" +
    "مفتاح الإجابات\n١- ج\n٢- أ");
  assert.equal(qs.length, 2);
  assert.equal(qs[0].correctIndex, 2);
  assert.equal(qs[1].correctIndex, 0);
});

// ٤- اختيارات في سطر واحد
check("اختيارات في سطر واحد", () => {
  const qs = P.parseTextToQuestions("١- اختار الصح: أ) الأول ب) التاني ج) التالت\nالإجابة الصحيحة: ج");
  assert.equal(qs.length, 1);
  assert.equal(qs[0].choices.length, 3);
  assert.equal(qs[0].correctIndex, 2);
});

// ٥- CSV
check("CSV", () => {
  const qs = P.rowsToQuestions(P.parseDelimited(
    "السؤال,اختيار١,اختيار٢,اختيار٣,الإجابة\nما عاصمة مصر؟,الإسكندرية,القاهرة,الجيزة,ب"));
  assert.equal(qs.length, 1);
  assert.equal(qs[0].correctIndex, 1);
});

// ٦- JSON
check("JSON", () => {
  const qs = P.jsonToQuestions([{ question: "2+2؟", choices: ["3", "4"], correctAnswer: "ب" }]);
  assert.equal(qs[0].correctIndex, 1);
});

// ٧- حساب الدرجة
check("الدرجات", () => {
  const g = P.gradeAnswers([{}, {}, {}], [1, 0, -1], [1, 1, 2]);
  assert.equal(g.score, 1);
  assert.equal(g.total, 3);
  assert.equal(g.percent, 33.3);
  assert.deepEqual(g.details.map(d => d.ok), [true, false, false]);
});

// ٨- إجابة بالنص الكامل
check("إجابة بالنص", () => {
  const qs = P.parseTextToQuestions("١- ما عاصمة مصر؟\nأ) الإسكندرية\nب) القاهرة\nالإجابة الصحيحة: القاهرة");
  assert.equal(qs[0].correctIndex, 1);
});

// ٩- الأسئلة المقالية تتخطى
check("تخطي المقالي", () => {
  const qs = P.parseTextToQuestions(
    "١- اشرح أسباب الثورة بالتفصيل؟\n" +
    "٢- ما عاصمة مصر؟\nأ) الإسكندرية\nب) القاهرة\nالإجابة الصحيحة: ب\n" +
    "٣- ناقش دور النيل في الزراعة؟");
  assert.equal(qs.length, 1);
  assert.equal(qs.skippedEssay, 2);
});

console.log("\nكل الاختبارات نجحت:", passed);
