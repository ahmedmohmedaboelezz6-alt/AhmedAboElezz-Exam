// الإجابات الصح لا تظهر قبل الاختبار ولا أثناءه؛ بعد التسليم فقط، والدرجة بعد موافقة الأدمن
import { readFileSync } from "node:fs";
import assert from "node:assert";

const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const student = readFileSync(new URL("../student.js", import.meta.url), "utf8");

let passed = 0;
function check(name, fn) { fn(); passed++; console.log("✓ " + name); }

check("مفيش شاشة مراجعة ولا زر حفظ منفصل في صفحة الطلبة", () => {
  assert.doesNotMatch(index, /reviewBox|reviewList|saveExamBtn|مراجعة الأسئلة/);
  assert.doesNotMatch(student, /renderReview|saveExamBtn|reviewQuestions/);
});

check("الرفع يحفظ الامتحان والمفتاح منفصلين تلقائيًا في عملية واحدة", () => {
  assert.match(student, /batch\.set\(examRef/);
  assert.match(student, /examAppAnswerKeys"\)\.doc\(examRef\.id\)/);
  assert.match(student, /await batch\.commit\(\)/);
  // مستند الامتحان نفسه بلا إجابات صح
  const examDoc = student.slice(student.indexOf("batch.set(examRef"), student.indexOf("batch.set(db.collection(\"examAppAnswerKeys\")"));
  assert.doesNotMatch(examDoc, /correctIndex|correct:/);
});

check("بعد الحفظ ينتقل مباشرة لاختيار وقت الاختبار في نفس الامتحان", () => {
  assert.match(student, /openTab\("exams"\);\s*var mode = L\.examMode\(settings\);\s*if \(mode === "test"\) askDuration\(savedExam\.id\);/);
});

check("التحكم محفوظ: عرض الأسئلة بس يفتح عرضًا بلا إجابات، والموقوف لا يبدأ", () => {
  assert.match(student, /else if \(mode === "view-only"\) viewQuestions\(savedExam\.id\);/);
  const view = student.slice(student.indexOf("function viewQuestions"), student.indexOf("$(\"closeViewBtn\")"));
  assert.doesNotMatch(view, /correct|✓/);
});

check("أثناء الاختبار لا تعليم للإجابة الصح، الاختيار المحدد فقط", () => {
  const render = student.slice(student.indexOf("function renderQuestion"), student.indexOf("$(\"prevBtn\")"));
  assert.doesNotMatch(render, /correct|✓ الصح/);
  assert.match(render, /answers\[qIndex\] === i \? " selected"/);
});

check("الإجابات الصح تظهر بعد التسليم فقط ومن غير درجة رسمية", () => {
  assert.match(student, /showAnswersAfterFinish\(currentExam, answers\.slice\(\)\)/);
  const fn = student.slice(student.indexOf("function showAnswersAfterFinish"), student.indexOf("/* ---------- النتائج"));
  assert.match(fn, /بعد ما خلّصت الاختبار/);
  assert.match(fn, /الدرجة الرسمية لسه قيد مراجعة الإدارة/);
  assert.match(fn, /الدرجة: —/);
  assert.doesNotMatch(fn, /result\.grade|\.percent|الدرجة: [0-9]/);
  // لا تُستدعى إلا من نجاح التسليم
  assert.equal((student.match(/showAnswersAfterFinish\(/g) || []).length, 2); // التعريف + الاستدعاء
});

check("أسئلة بلا إجابة مكتشفة: تنبيه بالعدد فقط ولا تدخل الاختبار", () => {
  assert.match(student, /var sanitized = L\.sanitizeReadyQuestions\(extracted\);/);
  assert.match(student, /سؤال من غير إجابة مكتشفة ما دخلش الاختبار/);
});

check("النص الملصق يتمسح بعد الحفظ فلا تبقى الإجابات ظاهرة", () => {
  assert.match(student, /\$\("pasteText"\)\.value = ""/);
  assert.doesNotMatch(index, /الإجابة الصحيحة: ب/);
});

check("الدرجة والمراجعة الرسمية بعد موافقة الأدمن كما هي", () => {
  assert.match(student, /r\.published === true/);
  assert.match(student, /قيد المراجعة/);
  assert.match(student, /if \(!result \|\| !result\.published\) return;/);
});

console.log("\nكل اختبارات إخفاء الإجابات نجحت: " + passed);
