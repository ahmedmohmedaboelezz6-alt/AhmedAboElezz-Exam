// حماية المميزات: لو اترفعت ملفات قديمة فوق النسخة الجديدة، الفحص ده يقع.
// Feature guard: fails if old files are uploaded over the current site
// (as happened 2026-12-25, when index.html/student.js reverted to a
// pre-DULMS version and core features disappeared).
import { readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => readFileSync(join(root, f), "utf8");
const size = (f) => statSync(join(root, f)).size;

let failures = 0;
function check(label, ok) {
  console.log(`${ok ? "✅" : "❌"} ${label}`);
  if (!ok) failures++;
}
function has(file, ...markers) {
  const text = read(file);
  for (const m of markers) check(`${file} فيه «${m}»`, text.includes(m));
}
function lacks(file, ...markers) {
  const text = read(file);
  for (const m of markers) check(`${file} مفيهوش «${m}»`, !text.includes(m));
}

// أحجام دنيا: الملف القديم كان أصغر بكتير (index 9,887 وstudent 80,311)
const minSizes = {
  "index.html": 20000,
  "student.js": 150000,
  "admin.html": 15000,
  "admin.js": 70000,
  "app.js": 20000,
  "common.js": 25000,
  "parser.js": 50000,
  "logic.js": 40000,
  "style.css": 30000,
};
for (const [file, min] of Object.entries(minSizes)) {
  check(`${file} حجمه ${size(file)} ≥ ${min}`, size(file) >= min);
}

// شكل DULMS
has("style.css", "d9edf7");
has("index.html", "QUIZ INFO", "NAVIGATION INFO");
has("student.js", "Staus");

// العنوان والبراند
has("index.html", "المهندس احمد ابو العز", "النور", "منصة الامتحانات");

// فلوس
has("index.html", "فلوس", "تسجيل الدخول بالرقم السري");
has("student.js", "examAppFloosCards", "examAppFloosEntitlements");
has("admin.js", "examAppFloosRequests");

// صوتيات فوق وتشغيل جوه الصفحة
has("index.html", "صوتيات");
has("student.js", "تشغيل الصوت على طول");

// مشاركة ولينك قصير
has("student.js", "مشاركة", "noor.ahmedmohmedaboelezz6.workers.dev");

// نتايجي وأخطائي منفصلين
has("index.html", "نتايجي", "قايمة أخطائي");

// أزرار الانتقال بين الاختياري والمقالي
has("student.js", "انتقل إلى الاختياري", "انتقل إلى المقالي");

// اختيار نطاق الأسئلة قبل البدء (20–40 / 40–60) والأسئلة الفاضية
has("index.html", "من سؤال إلى سؤال", "startRangeFrom", "startRangeTo",
  "تحويل إلى أسئلة فاضية", "startQuestionKind", "صح/غلط بس",
  "mistakesRetestBox");
has("logic.js", "normalizeQuestionRange", "orderedQuestionIndices",
  "questionKind", "mistakesRetestOutcome");
has("student.js", "__selectionRange", "__selectionKind",
  "selectedQuestionsFromIndices", "تأكيد عدم الأخطاء");

// قراءة الملفات والذكاء الاصطناعي
has("common.js", "extractQuestionsFromFile");
has("student.js", "إعادة المحاولة بالذكاء الاصطناعي");
has("parser.js", "Revision");

// دخول تلقائي
has("index.html", "تسجيل خروج / تبديل طالب");
has("student.js", "examAppAutoLogin");

// مفيش دخول إدارة باين للطالب
lacks("index.html", "دخول الإدارة");
lacks("student.js", "دخول الإدارة");

if (failures) {
  console.error(`\n❌ حماية المميزات: ${failures} فحص وقع — غالبًا اترفعت ملفات قديمة.`);
  process.exit(1);
}
console.log("\n✅ كل المميزات الأساسية موجودة.");
