import assert from "node:assert";
import { createRequire } from "node:module";
const P = createRequire(import.meta.url)("../parser.js");
let passed = 0;
function check(name, fn) { fn(); passed++; console.log("✓", name); }
const H = "\uE001"; /* علامة التظليل من قارئ PDF */

check("Revision list questions are essay, model list hidden", () => {
  const qs = P.parseTextToQuestions([
    "Revision",
    "1- Classification of peptic ulcer?",
    `a. ${H}Gastric ulcer`, `b. ${H}Duodenal ulcer`, `c. ${H}Esophageal ulcer`,
    "2- Clinical manifestation of peptic ulcer?",
    "a. Pain", "b. Pyrosis", "c. Vomiting", "d. Anemia", "e. Nausea & anorexia",
    "3- Non Pharmacologic therapy for Peptic ulcer patient?",
    "a. Stress reduction and rest", "b. Smoking cessation", "c. Dietary modification"
  ].join("\n"));
  assert.equal(qs.length, 3);
  assert.ok(qs.every(q => q.type === "essay" && q.choices.length === 0));
});

check("all-highlighted list without Revision heading is essay", () => {
  const qs = P.parseTextToQuestions([
    "1- Types of diabetes mellitus?",
    `a. ${H}Type 1`, `b. ${H}Type 2`, `c. ${H}Gestational`
  ].join("\n"));
  assert.equal(qs.length, 1);
  assert.equal(qs[0].type, "essay");
});

check("true MCQ one highlighted of four stays objective", () => {
  const qs = P.parseTextToQuestions([
    "1. Which is a type of diabetes?",
    "a) Type 1", `b) ${H}Gestational`, "c) Type 2", "d) All of the above"
  ].join("\n"));
  assert.equal(qs[0].type, "objective");
  assert.equal(qs[0].choices.length, 4);
  assert.equal(qs[0].correctIndex, 1);
});

check("MCQ with Answer line stays objective even if list prompt", () => {
  const qs = P.parseTextToQuestions([
    "1. Classification of peptic ulcer includes:",
    "a) Gastric", "b) Duodenal", "c) Esophageal", "d) All of the above",
    "Answer: d"
  ].join("\n"));
  assert.equal(qs[0].type, "objective");
  assert.equal(qs[0].correctIndex, 3);
});

check("B. True/False Questions heading and 10.NoSpace numbering", () => {
  const qs = P.parseTextToQuestions([
    "B. True/False Questions (T/F)",
    "1. CHD is coronary artery disease. (True)",
    "2.Smoking is harmless. (False)",
    "Revision",
    "1- Causes of sinusitis?",
    "a. Infection", "b. Allergies", "c. Air pollution"
  ].join("\n"));
  assert.equal(qs.length, 3);
  assert.equal(qs[0].choices.join("/"), "True/False");
  assert.equal(qs[1].correctIndex, 1);
  assert.equal(qs[2].type, "essay");
});

console.log(passed + " passed");
