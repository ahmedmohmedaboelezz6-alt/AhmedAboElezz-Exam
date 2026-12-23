import assert from "node:assert";
import { createRequire} from "node:module";
const P = createRequire(import.meta.url)("../parser.js");

let passed = 0;
function check(name, fn) { fn(); passed++; console.log("✓", name);}
function one(text) {
const qs = P.parseTextToQuestions(text);
assert.equal(qs.length, 1, text);
return qs[0];
}

// علامات الصح بأنواعها
for (const mark of ["✓", "✔", "☑", "✅", "★", "●", "◉", "⬤"]) {
check("علامة " + mark, () => {
assert.equal(one(`1. Pick?\na) One\nb) Two ${mark}\nc) Three`).correctIndex, 1);
});
}
check("عريض وتحت خط", () => {
assert.equal(one("1. Pick?\na) **One**\nb) Two").correctIndex, 0);
assert.equal(one("1. Pick?\na) One\nb) __Two__").correctIndex, 1);
});
check("أقواس [x] و(x) و", () => {
assert.equal(one("1. Pick?\na) One\nb) [x] Two").correctIndex, 1);
assert.equal(one("1. Pick?\na) (x) One\nb) Two").correctIndex, 0);
assert.equal(one("1. Pick?\na) One\nb) 【Two】").correctIndex, 1);
});
check("سهم ونجمة", () => {
assert.equal(one("1. Pick?\na) One\n>> b) Two").correctIndex, 1);
assert.equal(one("1. Pick?\n* a) One\nb) Two").correctIndex, 0);
});
check("الإجابة: بأنواعها", () => {
assert.equal(one("١- سؤال؟\nأ) واحد\nب) اتنين\nالإجابة: ب").correctIndex, 1);
assert.equal(one("1. Q?\na) One\nb) Two\nAnswer: b").correctIndex, 1);
assert.equal(one("1. Q?\na) One\nb) Two\nRéponse: a").correctIndex, 0);
assert.equal(one("1. Q?\na) One\nb) Two\nAntwort: b").correctIndex, 1);
});
check("مفتاح إجابات في الآخر", () => {
const qs = P.parseTextToQuestions(
"1. Q1?\na) One\nb) Two\n2. Q2?\na) One\nb) Two\nAnswer key\n1-b 2-a");
assert.equal(qs[0].correctIndex, 1);
assert.equal(qs[1].correctIndex, 0);
});
check("حروف يونانية وروسية", () => {
assert.equal(one("1. Q?\nα) One\nβ) Two\nAnswer: β").correctIndex, 1);
assert.equal(one("1. Q?\nа) One\nб) Two\nОтвет: б").correctIndex, 1);
});
check("صح/غلط بلغات", () => {
assert.equal(one("1. Q?\na) True\nb) False\nAnswer: Vrai").correctIndex, 0);
assert.equal(one("1. Q?\na) True\nb) False\nAnswer: Falsch").correctIndex, 1);
});
console.log(passed + " اختبار علامات إجابة عدّى");
