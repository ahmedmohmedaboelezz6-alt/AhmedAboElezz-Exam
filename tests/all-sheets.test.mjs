import assert from "node:assert";
import fs from "node:fs";
import { createRequire } from "node:module";
const P = createRequire(import.meta.url)("../parser.js");
let passed = 0;
function check(name, fn) { fn(); passed++; console.log("✓", name); }

/* ملف All Electrical Circuits Sheets الحقيقي (33 صفحة): 8 أقسام
   مرقّمة، ترقيم الأسئلة بيبدأ من 1 في كل قسم، صيغ Using/Use/For،
   مسألة بأجزاء a/b/c، ونفس نص Thevenin/Norton مكرر برسومات مختلفة.
   كان بيطلع 17 بس وعنوان «8. Norton's theorem» ملزوق في آخر سؤال. */
check("all-sheets structure: sections, Using/Use/For, a/b/c parts, duplicates kept", () => {
  const qs = P.parseTextToQuestions([
    "Electrical Circuits Analysis Sheet",
    "1. KVL & KCL",
    "1. Find v1 and v2 in the circuit shown",
    "------------------------------",
    "2. Find vx and v0 in the circuit shown in figure",
    "Electrical Circuits Analysis Sheet",
    "2. Resistor Connections",
    "1. Find Req",
    "2. Find Rab",
    "3. Calculate Geq",
    "4.",
    "a. Find the no-load value of vo",
    "b. Find vo if RL = 15 KΩ",
    "c. How much power is dissipated in 25KΩ if the load terminals is short circuited.",
    "5. For the bridge network in Figure, find Rab and i.",
    "5. Use Δ to Y transformation to find v1 and v2",
    "3. Nodal Analysis",
    "1. using nodal analysis for the circuit obtain v1 and v2",
    "4. Mesh Analysis",
    "1. Using mesh analysis, find io",
    "5. Source transformation",
    "1. Use source transformation to find v.",
    "6. Superposition theorem",
    "1. using the superposition theorem, find vo in the circuit",
    "7. Thevenin's theorem",
    "1. Find thevenin's equivalent circuit at terminals a-b, then find i",
    "2. Find thevenin's equivalent circuit at terminals a-b",
    "3. Find thevenin's equivalent circuit at terminals a-b 8. Norton's theorem",
    "1. Find Norton's equivalent circuit at terminals a-b",
    "2. Find Norton's equivalent circuit at terminals a-b"
  ].join("\n"));
  assert.equal(qs.length, 17);
  assert.ok(qs.every(q => q.type === "essay"));
  assert.equal(qs.skippedEssay, 0);
  assert.equal(qs[0].section, "KVL & KCL");
  assert.equal(qs[2].section, "Resistor Connections");
  assert.match(qs[5].text, /\(a\) Find the no-load/);
  assert.match(qs[5].text, /\(c\) How much power/);
  assert.equal(qs[5].choices.length, 0);
  /* العنوان المتسرب اتشال من آخر سؤال Thevenin */
  assert.equal(qs[14].text, "Find thevenin's equivalent circuit at terminals a-b");
  assert.ok(!qs.some(q => /Norton's theorem/.test(q.text)));
  assert.ok(!qs.some(q => /Electrical Circuits Analysis/.test(q.text)));
  /* المكرر الحقيقي يفضل: Thevenin ثلاث مرات وNorton مرتين */
  assert.equal(qs.filter(q => /thevenin/i.test(q.text)).length, 3);
  assert.equal(qs.filter(q => /Norton/.test(q.text)).length, 2);
});

check("numbered topic heading line is a section, not a question", () => {
  const qs = P.parseTextToQuestions(
    "4. Find thevenin's equivalent circuit at terminals a-b\n" +
    "8. Norton's theorem\n" +
    "1. Find Norton's equivalent circuit at terminals a-b");
  assert.equal(qs.length, 2);
  assert.equal(qs[1].section, "Norton's theorem");
});

check("diagram wiring: one-question page with one embedded image attaches", () => {
  const common = fs.readFileSync(new URL("../common.js", import.meta.url), "utf8");
  assert.match(common, /targets\.length === 1 &&\s*\n\s*\(figRe\.test\(targets\[0\]\.text \|\| ""\) \|\| rects\.length === 1\)/);
  const extra = fs.readFileSync(new URL("../parser-extra.js", import.meta.url), "utf8");
  assert.ok(!/seen\[key\]/.test(extra), "AI dedupe must not drop repeated problems");
});

console.log(passed + " passed");
