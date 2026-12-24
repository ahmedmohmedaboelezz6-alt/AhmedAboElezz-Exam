import assert from "node:assert";
import fs from "node:fs";
import { createRequire } from "node:module";
const P = createRequire(import.meta.url)("../parser.js");
let passed = 0;
function check(name, fn) { fn(); passed++; console.log("✓", name); }

/* Sheet 7 الحقيقي: عنوان Model Answer Key + أسئلة Q:/Answer:/ترجمة،
   ترقيم ناقص ومكرر — كان بيطلع صفر لأن العنوان اتفهم مفتاح إجابات */
check("Model Answer Key sheet: Q:/Answer:/translation, numbering gaps", () => {
  const qs = P.parseTextToQuestions([
    "Delta University for Science and Technology   Materials Science",
    "Faculty of Engineering   Lecture 10 — Model Answer Key",
    "SHEET 7: SOLIDIFICATION",
    "Questions + Model Answers (English & Arabic Translation)",
    "PART A: SOLIDIFICATION & SINGLE CRYSTALS",
    "1. Q: Define the solidification process and state the two main steps.",
    "Answer: Solidification is casting molten metal so it transforms from liquid to solid.",
    "الترجمة: التجمد هو عملية صب المعدن المنصهر.",
    "2. Q: What is a grain refiner, and why is it added?",
    "Answer: An additive that increases nucleation sites, producing smaller grains.",
    "4. Q: Compare defects in terms of: (a) Lattice distortion, (b) Density.",
    "Answer: Vacancies distort inward. (a) Lattice distortion: local inward distortion.",
    "(b) Effect on density: vacancies decrease density.",
    "4. Q: Distinguish between: (a) Porosity vs. Cavitation, (b) Inclusions vs. Precipitates.",
    "Answer:",
    "(a) Porosity vs. Cavitation: both are voids.",
    "(b) Inclusions vs. Precipitates: inclusions are foreign slag."
  ].join("\n"));
  assert.equal(qs.length, 4);
  assert.ok(qs.every(q => q.type === "essay"));
  assert.ok(!qs.some(q => /Answer:|الترجمة|casting molten/.test(q.text)));
  assert.match(qs[3].text, /\(b\) Inclusions/);
});

check("MCQ answer key table still works", () => {
  const qs = P.parseTextToQuestions(
    "1. Capital of Egypt?\na) Alexandria\nb) Cairo\nc) Giza\n" +
    "2. 2+2?\na) 3\nb) 4\nAnswer Key\n1-b 2-b");
  assert.equal(qs.length, 2);
  assert.equal(qs[0].correctIndex, 1);
  assert.equal(qs[1].correctIndex, 1);
});

check("AI extraction wiring: all formats, progress, retry, raw text kept", () => {
  const extra = fs.readFileSync(new URL("../parser-extra.js", import.meta.url), "utf8");
  const common = fs.readFileSync(new URL("../common.js", import.meta.url), "utf8");
  const student = fs.readFileSync(new URL("../student.js", import.meta.url), "utf8");
  assert.match(extra, /الذكاء الاصطناعي بيطلّع الأسئلة/);
  assert.match(extra, /Model Answer Key \/ sheet style/);
  assert.match(extra, /tooFew/);
  assert.match(extra, /__lastExtractedText/);
  assert.match(extra, /ai-quota/);
  assert.match(common, /__lastExtractedText = text/);
  assert.match(student, /إعادة المحاولة بالذكاء الاصطناعي/);
});

console.log(passed + " passed");
