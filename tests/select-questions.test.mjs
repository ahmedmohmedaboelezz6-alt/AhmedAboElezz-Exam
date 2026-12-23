import assert from "node:assert";
import { createRequire } from "node:module";
const req = createRequire(import.meta.url);
const L = req("../logic.js");
const P = req("../parser.js");

let passed = 0;
function check(name, fn) { fn(); passed++; console.log("✓", name); }

const qs = [
  { type: "mcq", text: "Q1", choices: ["a", "b"], correctIndex: 0 },
  { type: "mcq", text: "Q2", choices: ["a", "b"], correctIndex: 1 },
  { type: "essay", text: "E1", choices: [], marks: 2 },
  { type: "mcq", text: "Q3", choices: ["a", "b"], correctIndex: 0 },
  { type: "essay", text: "E2", choices: [], marks: 3 }
];

check("أول N بالترتيب وترقيم متسلسل", () => {
  const out = L.selectQuestions(qs, "file", 3);
  assert.deepEqual(out.map((q) => q.text), ["Q1", "Q2", "E1"]);
  assert.deepEqual(out.map((q) => q.number), [1, 2, 3]);
  assert.deepEqual(out.map((q) => q.__origIndex), [0, 1, 2]);
});

check("الكل من غير عدد", () => {
  assert.equal(L.selectQuestions(qs, "file", 0).length, 5);
  assert.equal(L.selectQuestions(qs, "file", 99).length, 5);
});

check("العشوائي يلخبط الاختياري والمقالي كلٌّ في مكانه", () => {
  let seed = 0.1;
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  const out = L.selectQuestions(qs, "shuffle", 0, rnd);
  assert.equal(out.length, 5);
  assert.deepEqual(out.map((q) => q.type),
    ["mcq", "mcq", "essay", "mcq", "essay"]);
  assert.deepEqual(out.map((q) => q.number), [1, 2, 3, 4, 5]);
  assert.deepEqual(out.map((q) => q.__origIndex).sort(), [0, 1, 2, 3, 4]);
});

check("أول N ثم عشوائي: الاختيار من أول الملف", () => {
  const out = L.selectQuestions(qs, "shuffle", 2, () => 0);
  assert.deepEqual(out.map((q) => q.__origIndex).sort(), [0, 1]);
});

check("التصحيح يتجاهل غير المختار", () => {
  const key = [0, 1, -2, 0, -2];
  const answers = [0, -2, "\u0000__not_selected__", 1, "إجابة مقالي"];
  const g = P.gradeAnswers(qs, answers, key);
  assert.equal(g.total, 2);
  assert.equal(g.score, 1);
  assert.equal(g.essayTotal, 3);
  assert.equal(g.details[1].skipped, true);
  assert.equal(g.details[2].skipped, true);
});

check("حمولة النتيجة تحمل ترتيب الأسئلة المختارة", () => {
  const out = L.resultPayload({
    examId: "e", examTitle: "T", studentUid: "u", studentName: "طالب",
    universityId: "123", level: 1, answers: [0, -2], objectiveTotal: 1,
    essayTotal: 0, durationMinutes: 30, questionIndices: [2, 0]
  }, false);
  assert.deepEqual(out.questionIndices, [2, 0]);
  const legacy = L.resultPayload({ answers: [0], questionIndices: [1] }, true);
  assert.equal(legacy.questionIndices, undefined);
});

check("فحص الاكتمال يكشف الرقم الناقص", () => {
  const out = L.completenessCheck([
    { sourceNumber: 1 }, { sourceNumber: 2 }, { sourceNumber: 4 }]);
  assert.deepEqual(out.missing, [3]);
  const models = L.completenessCheck([
    { sourceNumber: 1 }, { sourceNumber: 2 },
    { sourceNumber: 1 }, { sourceNumber: 2 }]);
  assert.deepEqual(models.missing, []);
});

console.log(passed + " passed");
