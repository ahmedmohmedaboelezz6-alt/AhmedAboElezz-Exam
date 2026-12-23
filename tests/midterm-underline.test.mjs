import assert from "node:assert";
import { createRequire } from "node:module";
const P = createRequire(import.meta.url)("../parser.js");

let passed = 0;
function check(name, fn) { fn(); passed++; console.log("✓", name); }

/* نمط ملف أحمد الحقيقي: Electrical Circuit Midterm Model A
   سؤال 7 اختياراته في سطر واحد بـΩ والصح مسطّر والرسمة تحت الاختيارات،
   وبعده سؤالان مقاليان بعنوان Question (2)/(3) */
check("Q7 Rab: اختياري بـΩ والصح المسطّر c", () => {
  const qs = P.parseTextToQuestions([
    "Question (1): Choose the correct answer (10 MARKS)",
    "7. The equivalent resistance for the circuit in figure, Rab is …………," ,
    "(a) 18.3 Ω (b) 22.5 Ω " + P.HIGHLIGHT_MARK + "(c) 11.2 Ω (d) 150 Ω",
    "8. A 1.1-kW heater operates at a current of 10 A. What is the voltage?",
    "(a) 11 kV (b) 1100 V " + P.HIGHLIGHT_MARK + "(c) 110 V (d) 11 V"
  ].join("\n"));
  assert.equal(qs.length, 2);
  assert.equal(qs[0].type, "objective");
  assert.deepEqual(qs[0].choices, ["18.3 Ω", "22.5 Ω", "11.2 Ω", "150 Ω"]);
  assert.equal(qs[0].correctIndex, 2);
  assert.equal(qs[1].correctIndex, 2);
  assert.deepEqual(qs[1].choices, ["11 kV", "1100 V", "110 V", "11 V"]);
});

check("حرف V بتاع الفولت مش علامة صح", () => {
  const qs = P.parseTextToQuestions([
    "3. Find Vx in the circuit shown in figure",
    "(a) 5V " + P.HIGHLIGHT_MARK + "(b) 20V (c) 24V (d) -15 V"
  ].join("\n"));
  assert.equal(qs[0].correctIndex, 1);
  assert.deepEqual(qs[0].choices, ["5V", "20V", "24V", "-15 V"]);
});

check("السؤالان المقاليان بعنوان Question (2)/(3) ما يضيعوش", () => {
  const qs = P.parseTextToQuestions([
    "10. Voltage division is necessary for parallel resistance circuits",
    "(a) True " + P.HIGHLIGHT_MARK + "(b) False",
    "2 | P a g e",
    P.HIGHLIGHT_MARK + "Question (2): (5 MARKS)",
    "Using Nodal analysis for the circuit shown in figure, find the node voltages.",
    "3 | P a g e",
    P.HIGHLIGHT_MARK + "Question (3): (5 MARKS)",
    "Using Mesh analysis, determine i in the following circuit."
  ].join("\n"));
  assert.equal(qs.length, 3);
  assert.equal(qs[0].correctIndex, 1);
  assert.deepEqual(qs[0].choices, ["True", "False"]);
  assert.equal(qs[1].type, "essay");
  assert.match(qs[1].text, /Nodal analysis/);
  assert.equal(qs[1].marks, 5);
  assert.equal(qs[2].type, "essay");
  assert.match(qs[2].text, /Mesh analysis/);
});

check("خط أسود تحت اختيار = تسطير، وخط الكسر يفضل كسر", () => {
  const item = (str, x, y, w) => ({ str, width: w, height: 12,
    transform: [12, 0, 0, 12, x, y], fontName: "Times" });
  const lines = P.pdfItemsToLines([
    item("(a) 18.3 Ω", 84, 558, 54), item("(b) 22.5 Ω", 213, 558, 54),
    item("(c) 11.2 Ω", 325, 558, 54), item("(d) 150 Ω", 446, 558, 54)
  ], [{ x1: 322, y1: 392 + 163, x2: 368, y2: 393 + 163, kind: "fraction" }]);
  assert.equal(lines.length, 1);
  assert.ok(lines[0].indexOf(P.HIGHLIGHT_MARK + "(c)") >= 0, lines[0]);
});

console.log(passed + " passed");
