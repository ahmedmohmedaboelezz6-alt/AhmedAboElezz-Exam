import assert from "node:assert";
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const L = require("../logic.js");
const rules = fs.readFileSync(new URL("../firestore-rules-exam.txt", import.meta.url), "utf8");
const student = fs.readFileSync(new URL("../student.js", import.meta.url), "utf8");

// محاكاة بوابة إنشاء الامتحان/المفتاح في القواعد بعد الإصلاح:
// فلوس مقفولة = مفتوح؛ مفعّلة = خلاصة حالية أو خلاصة مكتوبة في نفس
// العملية (getAfter) فيها upload/all؛ من غير بطاقة = مرفوض.
function canCreateUpload({ floos, summary, summaryAfter }) {
  if (!floos) return true;
  const on = (s) => !!(s && (s.upload === true || s.all === true));
  return on(summary) || on(summaryAfter);
}
// tier1 بطاقته مفعّلة وخلاصته قديمة فاضية، والخلاصة بتتكتب مع الامتحان
assert.equal(canCreateUpload({ floos: true, summary: {}, summaryAfter: { upload: true, examsOwn: true } }), true);
// tier1 خلاصته سليمة أصلًا
assert.equal(canCreateUpload({ floos: true, summary: { upload: true }, summaryAfter: null }), true);
// من غير بطاقة رفع: مرفوض حتى لو عنده examsOwn
assert.equal(canCreateUpload({ floos: true, summary: { examsOwn: true }, summaryAfter: { examsOwn: true } }), false);
// فلوس مقفولة: الرفع زي ما هو
assert.equal(canCreateUpload({ floos: false, summary: null, summaryAfter: null }), true);

// القواعد فعلًا بتستخدم بوابة الإنشاء في الامتحان والمفتاح، وgetAfter للخلاصة
assert.equal((rules.match(/examAppFloosFeatureForCreate\('upload'\)/g) || []).length, 2);
assert.match(rules, /existsAfter\(\/databases\/\$\(database\)\/documents\/examAppFloosAccess/);
assert.match(rules, /getAfter\(\/databases\/\$\(database\)\/documents\/examAppFloosAccess/);
// حقول الامتحان المرفوع مسموحة في القواعد
for (const f of ["createdByUniversityId", "examSource", "visibility", "visibilityStudentIds"]) {
  assert.ok(rules.includes(`'${f}'`), f);
}
// الواجهة: مزامنة قبل الحفظ + خلاصة مع الامتحان + مرحلة في الخطأ
assert.match(student, /access-sync/);
assert.match(student, /floosAccessHealWrite/);
assert.match(student, /lastError\.stage = "save-exam"/);
assert.match(L.uploadErrorMessage("save-exam", { code: "permission-denied" }), /حفظ الامتحان نفسه \(permission-denied\)/);
assert.match(L.uploadErrorMessage("access-sync", { code: "permission-denied" }), /مزامنة بطاقة التفعيل/);

// 32 مقالي + 32 رسمة: التقسيم يخلي كل جزء تحت حد الحفظ
const img = "data:image/jpeg;base64," + "A".repeat(20000);
const qs = Array.from({ length: 32 }, (_, i) => ({
  text: "Find the equivalent circuit " + (i + 1), choices: [], type: "essay",
  correctIndex: -1, number: i + 1, section: "Thevenin", image: img
}));
const chunks = L.chunkReadyQuestions(qs, "6- All Electrical Circuits Sheets", "احمد");
assert.equal(chunks.flat().length, 32);
for (const c of chunks) {
  assert.ok(L.estimateExamBytes("6- All Electrical Circuits Sheets", c, "احمد") <= L.MAX_EXAM_DOC_BYTES + 20000);
}
// اسم/عنوان عربي طويل يتقص بالبايت لحد القواعد
assert.ok(Buffer.byteLength(L.clampTextBytes("أ".repeat(100), 80, "طالب")) <= 80);
assert.ok(Buffer.byteLength(L.clampTextBytes("امتحان ".repeat(60), 160, "امتحان")) <= 160);
console.log("upload-save ok");
