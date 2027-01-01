import assert from "node:assert";
import fs from "node:fs";
const index = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const student = fs.readFileSync(new URL("../student.js", import.meta.url), "utf8");
assert.match(index, /تحويل إلى أسئلة فاضية/);
assert.match(index, /id="emptyFileInput"/);
assert.match(index, /id="emptyDownloadBtn"/);
assert.match(student, /function toEmptyQuestions/);
assert.match(student, /data-tab="empty"|"empty"/);
// The empty conversion must not carry answer fields into its output objects.
const fn = student.slice(student.indexOf("function toEmptyQuestions"), student.indexOf("function emptyHtmlEscape"));
assert.doesNotMatch(fn, /correctIndex|modelAnswer/);
assert.match(student, /emptyQuestionsHtml/);
console.log("empty-questions ok");
