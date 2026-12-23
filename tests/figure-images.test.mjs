import assert from "node:assert";
import { createRequire } from "node:module";
const P = createRequire(import.meta.url)("../parser.js");

let passed = 0;
function check(name, fn) { fn(); passed++; console.log("✓", name); }

/* نمط صورة أحمد: Model A سؤال 1، لوجو جامعة دلتا في الترويسة
   ورسمة الدايرة تحت السؤال على اليمين، والإجابة الصح تحتها خط */
check("Model A Q1: السالب يفضل والصح المعلّم", () => {
  const qs = P.parseTextToQuestions([
    "Answer the following Questions: [Model A]",
    "Question (1): Choose the correct answer (10 MARKS)",
    "1. From the shown figure, find the current i0",
    "(a) 2 A (b) __1.33 A__ (c) 6.45 A (d) -8.4 A"
  ].join("\n"));
  assert.equal(qs.length, 1);
  assert.match(qs[0].text, /From the shown figure/);
  assert.deepEqual(qs[0].choices, ["2 A", "1.33 A", "6.45 A", "-8.4 A"]);
  assert.equal(qs[0].correctIndex, 1);
});

check("تنظيف الاختيار ما يمسحش السالب", () => {
  assert.equal(P.cleanChoiceText("-8.4 A"), "-8.4 A");
  assert.equal(P.cleanChoiceText("−8.4 A"), "-8.4 A");
  assert.equal(P.cleanChoiceText("- 8.4 A"), "- 8.4 A");
});

check("اللوجو في الترويسة يتشال ورسمة الدايرة تفضل", () => {
  const logo = { x1: 250, y1: 760, x2: 350, y2: 820 };
  const circuit = { x1: 330, y1: 300, x2: 540, y2: 430 };
  const out = P.filterFigureRects([[logo, circuit]], [{ w: 595, h: 842 }]);
  assert.deepEqual(out[0], [circuit]);
});

check("صورة متكررة بنفس المكان في كل الصفحات تتشال", () => {
  const logo = { x1: 250, y1: 700, x2: 350, y2: 780 };
  const fig1 = { x1: 100, y1: 300, x2: 300, y2: 420 };
  const fig2 = { x1: 100, y1: 200, x2: 300, y2: 320 };
  const out = P.filterFigureRects(
    [[logo, fig1], [logo, fig2]], [{ w: 595, h: 842 }, { w: 595, h: 842 }]);
  assert.deepEqual(out, [[fig1], [fig2]]);
});

check("صور كتير في صفحة: كل واحدة لأقرب سؤال فوقها بترتيب الملف", () => {
  const q1 = { text: "Q1" }, q2 = { text: "Q2" };
  const figTop = { x1: 330, y1: 520, x2: 540, y2: 640 };
  const figBottom = { x1: 330, y1: 180, x2: 540, y2: 300 };
  const out = P.assignFigureRects([figBottom, figTop],
    [{ q: q1, y: 680 }, { q: q2, y: 340 }]);
  const byRect = new Map(out.map((a) => [a.rect, a.q]));
  assert.equal(byRect.get(figTop), q1);
  assert.equal(byRect.get(figBottom), q2);
});

check("ترتيب الأسئلة زي الملف", () => {
  const qs = P.parseTextToQuestions([
    "1. First figure question?",
    "(a) 1 (b) -2",
    "2. Second question?",
    "(a) 3 (b) 4",
    "3. Third question?",
    "(a) 5 (b) 6"
  ].join("\n"));
  assert.deepEqual(qs.map((q) => q.text),
    ["First figure question?", "Second question?", "Third question?"]);
  assert.equal(qs[0].choices[1], "-2");
});

console.log(passed + " passed");

check("سؤال أكمل الفراغ مع شكل يفضل بنصه الكامل", () => {
  const qs = P.parseTextToQuestions([
    "1. The equivalent resistance for the circuit in figure,",
    "Rap is ............, given that all resistors are in ohms",
    "(a) 2 ohm (b) -4 ohm (c) 6 ohm (d) 8 ohm"
  ].join("\n"));
  assert.equal(qs.length, 1);
  assert.match(qs[0].text, /equivalent resistance/);
  assert.match(qs[0].text, /given that all resistors/);
  assert.equal(qs[0].choices[1], "-4 ohm");
});
