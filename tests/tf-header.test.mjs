import assert from "node:assert";
import { createRequire } from "node:module";
const P = createRequire(import.meta.url)("../parser.js");

// Q40 pattern: header leaked between choices; real b must survive
let qs = P.parseTextToQuestions(
  "40. The nurse differentiates type 1 from type 2 diabetes because:\n" +
  "a) Type 1 always occurs in elderly patients\n" +
  "True False Questions\n" +
  "b) Type 1 always requires insulin from diagnosis\n" +
  "c) Type 2 always requires insulin from diagnosis\n" +
  "d) Type 2 occurs only in children\n" +
  "Part 2 — True/False Questions\n" +
  "1 Insulin is a hormone True\n2 Type 2 needs no diet False");
assert.equal(qs[0].choices.length, 4, JSON.stringify(qs[0]));
assert.match(qs[0].choices[1], /Type 1 always requires insulin/);
assert.ok(!qs.some(q => q.choices.some(c => /True False Questions/i.test(c))), "header in choices");
assert.equal(qs.filter(q => q.choices[0] === "True").length, 2, "TF section parsed");

// OCR merge: donor b = header, real option as extra -> restored
let merged = P.mergeOcrQuestions(
  [{ text: "The nurse differentiates type 1 from type 2 diabetes because", type: "objective", correctIndex: 1,
     choices: ["Type 1 always occurs in elderly patients", "True False Questions",
               "Type 2 always requires insulin from diagnosis", "Type 2 occurs only in children",
               "Type 1 always requires insulin from diagnosis"] }],
  [{ text: "The nurse differentiates type 1 from type 2 diabetes because", type: "objective", correctIndex: 1,
     choices: ["Type 1 always occurs in elderly patients", "—",
               "Type 2 always requires insulin from diagnosis", "Type 2 occurs only in children"],
     choiceLabels: ["a)", "", "c)", "d)"] }]);
assert.match(merged[0].choices[1], /Type 1 always requires insulin/, JSON.stringify(merged[0].choices));
assert.ok(!merged[0].choices.some(c => /True False Questions/i.test(c)));

// header appended to a choice is stripped
assert.equal(P.cleanChoiceText("Insulin from diagnosis True False Questions"), "Insulin from diagnosis");
console.log("✓ tf-header 3/3");
