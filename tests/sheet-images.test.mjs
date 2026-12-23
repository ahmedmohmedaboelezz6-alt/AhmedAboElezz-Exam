import assert from "node:assert";
import { createRequire } from "node:module";
const req = createRequire(import.meta.url);
const P = req("../parser.js");
globalThis.window = globalThis;
const L = req("../logic.js");

// شيت مسائل (زي Sheet 1 دوائر): عنوان قسم + مسائل Find + سطور إجابة منقطة
const sheet = [
  "1. KVL & KCL",
  "1. Find v1 and v2 in the circuit shown",
  "------------------------------------------------------",
  "2. Find v1 and v2 in the circuit shown in figure",
  "------------------------------------------------------",
  "3. Find the currents and voltages in the circuit",
  "------------------------------------------------------",
  "4. Find v1, v2, and v3 in the circuit",
  "5. Find vx and v0 in the circuit shown in figure"
].join("\n");
const qs = P.parseTextToQuestions(sheet);
assert.equal(qs.length, 5);
assert.ok(qs.every(q => q.type === "essay"));
assert.equal(qs[0].section, "KVL & KCL");
assert.ok(!qs.some(q => q.text.includes("---")));

// مخلوط: اختياري يفضل اختياري ومسألة من غير اختيارات مقالي
const mix = P.parseTextToQuestions(
  "1. What is 2+2?\na) 3\nb) 4\nAnswer: b\n2. Find v1 in the circuit shown in figure");
assert.equal(mix[0].type, "objective");
assert.equal(mix[0].correctIndex, 1);
assert.equal(mix[1].type, "essay");

// مقالي بس: درجة المقال لوحدها ومافيش قسمة على صفر
const g = P.gradeAnswers(qs, ["a", "b", "c", "d", "e"], [-2, -2, -2, -2, -2]);
assert.equal(g.total, 0);
assert.equal(g.essayTotal, 5);
assert.equal(g.percent, 0);

// الصورة تعدي التجهيز للحفظ
qs.forEach(q => { q.image = "data:image/jpeg;base64,AAAA"; });
const ready = L.sanitizeReadyQuestions(qs);
assert.equal(ready.ready.length, 5);
assert.ok(ready.ready.every(q => q.image));

// مستطيل صورة مضمّنة في PDF
const rects = P.pdfImageRects([1, 2, 3, 4],
  [[1, 0, 0, 1, 0, 0], [220, 0, 0, 160, 340, 500], null, null],
  { save: 1, transform: 2, paintImageXObject: 3, restore: 4 }, 612, 792);
assert.deepEqual(rects, [{ x1: 340, y1: 500, x2: 560, y2: 660 }]);

console.log("✓ sheet-images: 5 essay + mixed + essay-only grade + image passthrough + pdf rect");
