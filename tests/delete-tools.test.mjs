import assert from "node:assert";
import fs from "node:fs";
const student = fs.readFileSync(new URL("../student.js", import.meta.url), "utf8");
const app = fs.readFileSync(new URL("../app.js", import.meta.url), "utf8");
const rules = fs.readFileSync(new URL("../firestore-rules-exam.txt", import.meta.url), "utf8");
const index = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");

// حذف امتحاني بس + تأكيد + مسح مفتاح الإجابات معاه
assert.match(student, /isOwnUploadedExam/);
assert.match(student, /data-delete-exam/);
assert.match(student, /امسح امتحاني/);
assert.match(student, /batch\.delete\(db\.collection\("examAppAnswerKeys"\)/);
assert.match(student, /confirm\("تمسح امتحان/);
// تعديل/نسخ/تصدير امتحاني
for (const x of ["data-rename-exam","data-visibility-exam","data-duplicate-exam","data-export-exam"])
  assert.ok(student.includes(x), x);
// بحث وفلترة وترتيب
for (const x of ["examSearch","examFilter","examSort","examsCount"])
  assert.ok(index.includes(x) && student.includes(x), x);
// إحصائيات النتائج
assert.match(student, /ملخص نتايجك/);
// أدوات
for (const x of ["toolCalcBtn","toolGpaBtn","toolScoreBtn","toolUnitBtn","toolTimer25",
                 "toolExamDateBtn","toolNotes","toolTaskAdd","toolCardAdd","toolWords"])
  assert.ok(app.includes(x), x);
// قواعد: صاحب المرفوع بس يمسح ويعدّل، والإجباري لأ
assert.match(rules, /function examAppOwnUploadedData/);
assert.match(rules, /allow delete: if isAdmin\(\) \|\| examAppOwnUploadedData\(resource\.data\)/);
assert.match(rules, /data\.get\('mandatory', false\) != true/);
console.log("delete-tools ok");
