import assert from "node:assert";
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const L = require("../logic.js");
const index = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const student = fs.readFileSync(new URL("../student.js", import.meta.url), "utf8");

// 30 objective + 10 essay, deliberately interleaved in the raw file order:
// continuous student numbering is objective 1..30, then essay 31..40.
const questions = [];
for (let i = 1; i <= 30; i++) {
  questions.push({ text: `Objective ${i}`, type: "mcq", choices: ["a", "b"] });
  if (i <= 10) questions.push({ text: `Essay ${i}`, type: "essay", choices: [] });
}
assert.deepEqual(
  L.orderedQuestionIndices(questions).map((i) => questions[i].text),
  [
    ...Array.from({ length: 30 }, (_, i) => `Objective ${i + 1}`),
    ...Array.from({ length: 10 }, (_, i) => `Essay ${i + 1}`),
  ],
);

// Ahmed's examples: 20-40 crosses objective -> essay, 40-60 clamps at the end.
const range2040 = L.selectQuestions(questions, "file", 0, null, { from: 20, to: 40 });
assert.equal(range2040.length, 21);
assert.deepEqual(range2040.map((q) => q.__displayNumber),
  Array.from({ length: 21 }, (_, i) => i + 20));
assert.equal(range2040[0].text, "Objective 20");
assert.equal(range2040[10].text, "Objective 30");
assert.equal(range2040[11].text, "Essay 1");
assert.equal(range2040[11].__displayNumber, 31);
assert.equal(range2040.at(-1).text, "Essay 10");

const range4060 = L.selectQuestions(questions, "file", 0, null, { from: 40, to: 60 });
assert.deepEqual(range4060.map((q) => [q.text, q.__displayNumber]),
  [["Essay 10", 40]]);

assert.equal(L.normalizeQuestionRange(40, 41, 60), null);
assert.equal(L.normalizeQuestionRange(40, 30, 20), null);
assert.equal(L.normalizeQuestionRange(40, 0, 20), null);
assert.deepEqual(L.normalizeQuestionRange(40, 20, 40),
  { from: 20, to: 40, count: 21 });

// Existing modes still work on the same continuous numbering.
assert.deepEqual(
  L.selectQuestions(questions, "file", 3).map((q) => q.text),
  ["Objective 1", "Objective 2", "Objective 3"],
);
assert.equal(L.selectQuestions(questions, "file", 0).length, 40);

// Shuffle inside a range keeps every original number and original index.
const shuffled = L.selectQuestions(questions, "shuffle", 0, () => 0,
  { from: 20, to: 40 });
assert.deepEqual(
  shuffled.map((q) => q.__displayNumber).sort((a, b) => a - b),
  Array.from({ length: 21 }, (_, i) => i + 20),
);
assert.equal(new Set(shuffled.map((q) => q.__origIndex)).size, 21);

// UI + resume wiring.
assert.match(index, /value="range"> من سؤال إلى سؤال/);
assert.match(index, /id="startRangeFrom"/);
assert.match(index, /id="startRangeTo"/);
assert.match(index, /data-start-range="20-40"/);
assert.match(index, /data-start-range="40-60"/);
assert.match(student, /selectionRange: currentExam\.__selectionRange/);
assert.match(student, /L\.selectQuestions\(fullQuestions, selOrder, selCount, null, selRange, selKind\)/);
assert.match(student, /selectedQuestionsFromIndices\(fullQuestions, selIndices, selKind\)/);

// Upload screen offers the same range (Ahmed's screenshot only had first-N).
assert.match(index, /name="questionCountMode" value="range"> من سؤال إلى سؤال/);
assert.match(index, /id="questionRangeFrom"/);
assert.match(index, /id="questionRangeTo"/);
assert.match(index, /data-upload-range="20-40"/);
assert.match(index, /data-upload-range="40-60"/);
assert.match(student, /L\.normalizeQuestionRange\(uploadKindTotal,/);
assert.match(student, /uploadSelection\.order, uploadSelection\.count, null, uploadRange,/);
assert.match(index, /name="uploadQuestionKind" value="mcq"> اختياري بس/);
assert.match(index, /name="uploadQuestionKind" value="tf"> صح\/غلط بس/);
assert.match(index, /name="uploadQuestionKind" value="essay"> مقالي بس/);
assert.match(student, /questionKindCounts\(sanitized\.ready\)\[uploadSelection\.kind\]/);
assert.match(student, /uploadSelection\.kind\);/);

console.log("question-range ok");
