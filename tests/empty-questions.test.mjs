import assert from "node:assert";
import fs from "node:fs";
const index = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const student = fs.readFileSync(new URL("../student.js", import.meta.url), "utf8");
const common = fs.readFileSync(new URL("../common.js", import.meta.url), "utf8");
for (const id of ["emptyFileInput","emptyDownloadBtn","emptyDownloadTxtBtn","emptyPrintBtn",
  "emptyCopyBtn","emptyKind","emptyFrom","emptyTo","emptySearch","emptyEssayLines",
  "emptyShuffleChoices","emptyShuffleQuestions","emptyNameHeader"])
  assert.match(index, new RegExp('id="' + id + '"'), id);
assert.match(index, /data-empty-range="20-40"/);
assert.match(student, /function toEmptyQuestions/);
assert.match(student, /orderedQuestionIndices\(emptyAllQuestions, kind\)/);
assert.match(student, /emptyQuestionsText/);
assert.match(student, /printEmptyQuestions/);
// The empty conversion must not carry answer fields into its output objects.
const fn = student.slice(student.indexOf("function toEmptyQuestions"), student.indexOf("function emptyShuffle"));
assert.doesNotMatch(fn, /correctIndex|modelAnswer/);
// Repeated Answer lines are not page footers (adult answers).
assert.match(common, /correct\\s\+answer\|final\\s\+answer\|answer/);
console.log("empty-questions ok");
