import assert from "node:assert";
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const L = require("../logic.js");
const P = require("../parser.js");
const index = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const student = fs.readFileSync(new URL("../student.js", import.meta.url), "utf8");
const rules = fs.readFileSync(
  new URL("../firestore-rules-exam.txt", import.meta.url), "utf8");

// Deliberately interleaved raw order.
const questions = [
  { text: "Essay 1", type: "essay", choices: [] },
  { text: "TF Arabic", type: "objective", choices: ["صح", "خطأ"] },
  { text: "MCQ 1", type: "objective", choices: ["a", "b", "c", "d"] },
  { text: "TF English", type: "objective", choices: ["False", "True"] },
  { text: "MCQ two choices", type: "objective", choices: ["Red", "Blue"] },
  { text: "Essay 2", type: "essay", choices: [] },
  { text: "TF section", type: "objective", choices: ["A", "B"],
    section: "True & False" },
];
assert.deepEqual(questions.map((q) => L.questionKind(q)),
  ["essay", "tf", "mcq", "tf", "mcq", "essay", "tf"]);
assert.deepEqual(L.questionKindCounts(questions),
  { all: 7, mcq: 2, tf: 3, essay: 2 });

// Exam order: 1 MCQ, 2 true/false, 3 essay.
assert.deepEqual(
  L.selectQuestions(questions, "file", 0).map((q) => [q.text, q.__displayNumber]),
  [["MCQ 1", 1], ["MCQ two choices", 2], ["TF Arabic", 3],
   ["TF English", 4], ["TF section", 5], ["Essay 1", 6], ["Essay 2", 7]],
);

// Type-only plus range: range is counted inside the chosen type.
assert.deepEqual(
  L.selectQuestions(questions, "file", 0, null, { from: 2, to: 3 }, "tf")
    .map((q) => [q.text, q.__displayNumber]),
  [["TF English", 2], ["TF section", 3]],
);
assert.deepEqual(
  L.selectQuestions(questions, "file", 0, null, null, "mcq").map((q) => q.text),
  ["MCQ 1", "MCQ two choices"],
);
assert.deepEqual(
  L.selectQuestions(questions, "file", 1, null, null, "essay").map((q) => q.text),
  ["Essay 1"],
);
// All-types range crosses MCQ -> TF -> essay on continuous numbering.
assert.deepEqual(
  L.selectQuestions(questions, "file", 0, null, { from: 2, to: 6 })
    .map((q) => q.__displayNumber),
  [2, 3, 4, 5, 6],
);

// MCQ + TF share one objective grade; essay is separate/manual, not counted.
const graded = P.gradeAnswers(
  [
    { type: "objective", choices: ["a", "b", "c"] },
    { type: "objective", choices: ["True", "False"] },
    { type: "essay", choices: [], marks: 5 },
  ],
  [1, 0, "my essay"],
  [1, 1, -2],
);
assert.equal(graded.score, 1);
assert.equal(graded.total, 2);
assert.equal(graded.essayTotal, 5);

// Result payload carries the chosen type; legacy payload strips it.
assert.equal(L.resultPayload({
  examId: "e", examTitle: "t", studentUid: "u", studentName: "طالب",
  universityId: "123", level: 1, answers: [0], selectionKind: "tf",
}).selectionKind, "tf");
assert.equal("selectionKind" in L.resultPayload({
  examId: "e", examTitle: "t", studentUid: "u", studentName: "طالب",
  universityId: "123", level: 1, answers: [0], selectionKind: "tf",
}, true), false);
assert.match(rules, /selectionKind.*\['all', 'mcq', 'tf', 'essay'\]/s);

// Mistakes retest: correct removed, wrong/unanswered kept to repeat.
const outcome = L.mistakesRetestOutcome(
  [
    { correctIndex: 1, keys: ["r1:0", "r2:0"] },
    { correctIndex: 0, keys: ["r1:1"] },
    { correctIndex: 2, keys: ["r1:2"] },
  ],
  [1, 1, -1],
);
assert.deepEqual(outcome.correctKeys, ["r1:0", "r2:0"]);
assert.deepEqual(outcome.wrongItems.map((x) => x.keys[0]), ["r1:1", "r1:2"]);

// UI wiring.
assert.match(index, /name="startQuestionKind" value="mcq"/);
assert.match(index, /name="startQuestionKind" value="tf"/);
assert.match(index, /name="startQuestionKind" value="essay"/);
assert.match(index, /الاختياري الأول، بعده صح\/غلط، وبعده المقالي/);
assert.match(index, /درجة الاختياري وصح\/غلط مع بعض/);
assert.match(index, /id="mistakesRetestBox"/);
assert.match(student, /✅ تأكيد عدم الأخطاء/);
assert.match(student, /function collectMistakeRetestItems/);
assert.match(student, /function checkMistakesRetest/);
assert.match(student, /selectionKind: currentExam\.__selectionKind/);

console.log("question-type-mistakes ok");

// All-questions display order must align back to original answer-key order.
const allSelected = L.selectQuestions(questions, "file", 0);
const allIndices = allSelected.map((q) => q.__origIndex);
assert.deepEqual(allIndices, [2, 4, 1, 3, 6, 0, 5]);
const displayAnswers = ["mcq1", "mcq2", "tf-ar", "tf-en", "tf-sec", "essay1", "essay2"];
assert.deepEqual(
  L.alignAnswersToOriginal(questions, allIndices, displayAnswers),
  ["essay1", "tf-ar", "mcq1", "tf-en", "mcq2", "essay2", "tf-sec"],
);
// Partial selection marks unselected objective -2 and essay not-selected.
assert.deepEqual(
  L.alignAnswersToOriginal(questions, [4, 1], [1, 0]),
  ["\u0000__not_selected__", 0, -2, -2, 1, "\u0000__not_selected__", -2],
);
// Pre-fix full-selection result stored in display order is repaired;
// new aligned result and partial result are untouched.
const oldResult = { answers: displayAnswers.slice(), questionIndices: allIndices,
  grade: 0, percent: 0, details: [{ chosen: 0, correct: 1 }] };
L.repairResultAnswers(oldResult);
assert.deepEqual(oldResult.answers,
  ["essay1", "tf-ar", "mcq1", "tf-en", "mcq2", "essay2", "tf-sec"]);
assert.equal(oldResult.grade, undefined);
assert.equal(oldResult.details, undefined);
const newResult = { answers: oldResult.answers.slice(), questionIndices: allIndices,
  answersAligned: true, grade: 5, details: [] };
L.repairResultAnswers(newResult);
assert.deepEqual(newResult.answers, oldResult.answers);
assert.equal(newResult.grade, 5);
const partialResult = { answers: [-2, 0, -2], questionIndices: [1] };
L.repairResultAnswers(partialResult);
assert.deepEqual(partialResult.answers, [-2, 0, -2]);
assert.equal(L.resultPayload({
  examId: "e", examTitle: "t", studentUid: "u", studentName: "طالب",
  universityId: "123", level: 1, answers: [0], answersAligned: true,
}).answersAligned, true);
assert.match(rules, /answersAligned/);
assert.match(student, /alignAnswersToOriginal/);
assert.match(student, /answersAligned: true/);
console.log("answer-alignment ok");
const style = fs.readFileSync(new URL("../style.css", import.meta.url), "utf8");
assert.match(style, /@media\(max-width:700px\)[\s\S]*\.tabs\{grid-auto-flow:row;grid-template-columns:repeat\(4/);
assert.match(style, /\.dulms-o\{min-height:52px/);
assert.match(style, /#mistakesRetestBox label/);
console.log("mobile-layout ok");

// Old partial-range result: answers stored only for selected 20-40 slice.
const rangeResult = { answers: [2,0,1], questionIndices: [19,20,21], grade: 0, details: [] };
L.repairResultAnswers(rangeResult);
assert.equal(rangeResult.answers.length, 22);
assert.deepEqual(rangeResult.answers.slice(19), [2,0,1]);
assert.equal(rangeResult.answers[0], -2);
assert.equal(rangeResult.grade, undefined);
// Missing answer key in an old exam never counts as a student mistake,
// and unselected questions never enter the total.
const P2 = (await import("../parser.js")).default || globalThis.ExamParser;
const graded2 = P2.gradeAnswers(
  [{type:"objective",choices:["a","b"]},{type:"objective",choices:["a","b"]},{type:"objective",choices:["a","b"]}],
  [0,1,0], [0,-1,1], [0,1]);
assert.equal(graded2.total, 1);
assert.equal(graded2.score, 1);
assert.equal(graded2.details[1].noAnswerKey, true);
assert.equal(graded2.details[2].skipped, true);
console.log("nutrition-grade-repair ok");
