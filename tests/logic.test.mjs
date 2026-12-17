import assert from "node:assert";
import { createRequire } from "node:module";
const L = createRequire(import.meta.url)("../logic.js");

let passed = 0;
function check(name, fn) { fn(); passed++; console.log("✓", name); }

check("الفرق من الأولى للرابعة", () => {
  assert.equal(L.levelLabel(1), "الفرقة الأولى");
  assert.equal(L.levelLabel(2), "الفرقة التانية");
  assert.equal(L.levelLabel(3), "الفرقة التالتة");
  assert.equal(L.levelLabel(4), "الفرقة الرابعة");
  assert.equal(L.validLevel(5), false);
  assert.equal(L.validLevel(""), false);
});

check("التسجيل لازم اسم وID وفرقة", () => {
  assert.match(L.validateRegistration("", "123", 1), /اسمك/);
  assert.match(L.validateRegistration("احمد محمد", "12", 1), /ID/);
  assert.match(L.validateRegistration("احمد محمد", "12510206", ""), /الفرقة/);
  assert.equal(L.validateRegistration("احمد محمد", "12510206", 2), "");
});

check("الإعدادات الافتراضية مفتوحة", () => {
  const s = L.normalizeSettings(null);
  assert.deepEqual(s, { uploadsEnabled: true, examsEnabled: true, questionsOnly: false, broadcastMessage: "" });
  assert.equal(L.examMode(s), "test");
});

check("قفل رفع الملفات", () => {
  assert.equal(L.canUpload({ uploadsEnabled: false }, {}), false);
  assert.equal(L.canUpload({ uploadsEnabled: true }, {}), true);
  assert.equal(L.canUpload({ uploadsEnabled: true }, { blocked: true }), false);
});

check("وقف الامتحانات", () => {
  const s = { examsEnabled: false, questionsOnly: false };
  assert.equal(L.examMode(s), "stopped");
  assert.equal(L.canTakeExam(s, {}), false);
  assert.equal(L.canViewQuestions(s, {}), false);
});

check("عرض أسئلة بس من غير اختبار", () => {
  const s = { examsEnabled: true, questionsOnly: true };
  assert.equal(L.examMode(s), "view-only");
  assert.equal(L.canTakeExam(s, {}), false);
  assert.equal(L.canViewQuestions(s, {}), true);
  // عرض الأسئلة وضع مستقل حتى لو الاختبارات موقوفة
  assert.equal(L.examMode({ examsEnabled: false, questionsOnly: true }), "view-only");
});

check("المحظور ما يختبرش ولا يرفع", () => {
  assert.equal(L.canTakeExam({}, { blocked: true }), false);
  assert.equal(L.canViewQuestions({ questionsOnly: true }, { blocked: true }), false);
});

check("إخراج الطالب برفع رقم الجلسة", () => {
  assert.equal(L.sessionState({ sessionVersion: 3 }, 3), "ok");
  assert.equal(L.sessionState({ sessionVersion: 4 }, 3), "kicked");
  assert.equal(L.sessionState({ sessionVersion: 4, blocked: true }, 3), "blocked");
  assert.equal(L.sessionState({}, 1), "ok"); // حساب قديم قبل v2
  assert.equal(L.sessionState(null, 1), "missing");
});

check("الرسائل الخاصة والجماعية", () => {
  assert.equal(L.messageVisibleTo({ targetType: "all" }, "u1"), true);
  assert.equal(L.messageVisibleTo({ targetType: "student", targetUid: "u1" }, "u1"), true);
  assert.equal(L.messageVisibleTo({ targetType: "student", targetUid: "u2" }, "u1"), false);
  assert.equal(L.messageVisibleTo(null, "u1"), false);
});

console.log("\nكل اختبارات المنطق نجحت:", passed);
