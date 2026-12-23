import assert from "node:assert";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const req = createRequire(import.meta.url);
const L = req("../logic.js");

let passed = 0;
function check(name, fn) { fn(); passed++; console.log("✓", name); }

check("إجابة سؤال 1 تفضل بعد إجابة سؤال 2", () => {
  let answers = [-1, -1, -1];
  answers = L.setAnswer(answers, 0, 1, 4);
  answers = L.setAnswer(answers, 1, 2, 4);
  assert.deepEqual(answers, [1, 2, -1]);
  assert.equal(L.answeredCount(answers), 2);
});

check("تغيير إجابة سؤال ما يمسحش الباقي", () => {
  let answers = [1, 2, 0];
  answers = L.setAnswer(answers, 1, 3, 4);
  assert.deepEqual(answers, [1, 3, 0]);
  assert.equal(L.answeredCount(answers), 3);
});

check("اسم radio فريد لكل سؤال في student.js", () => {
  const src = readFileSync(new URL("../student.js", import.meta.url), "utf8");
  assert.match(src, /radioName = "exam-q-" \+ String\(currentExam\.id\)/);
  assert.match(src, /name="' \+ radioName \+/);
  assert.doesNotMatch(src, /name="exam-q-"/);
});

console.log(passed + " passed");
