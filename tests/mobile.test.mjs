// فحص ثابت لتوافق التليفون: عرض الشاشة، التنقل السفلي، أهداف اللمس، وعدم الفيض الأفقي
import { readFileSync } from "node:fs";
import assert from "node:assert";

const css = readFileSync(new URL("../style.css", import.meta.url), "utf8");
const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const admin = readFileSync(new URL("../admin.html", import.meta.url), "utf8");

let passed = 0;
function check(name, fn) { fn(); passed++; console.log("✓ " + name); }

check("viewport-fit=cover في الصفحتين", () => {
  assert.match(index, /viewport-fit=cover/);
  assert.match(admin, /viewport-fit=cover/);
});
check("كل صفحة ليها كلاس يميّزها", () => {
  assert.match(index, /<body class="student-page">/);
  assert.match(admin, /<body class="admin-page">/);
});
check("منع الفيض الأفقي", () => {
  assert.match(css, /overflow-x:clip/);
  assert.match(css, /overflow-wrap:anywhere/);
  assert.match(css, /\.row>\*\{flex:1 1 0;min-width:0\}/);
});
check("أهداف لمس كبيرة", () => {
  assert.match(css, /button\{[^}]*min-height:52px/);
  assert.match(css, /input,textarea,select\{[^}]*min-height:54px/);
  assert.match(css, /\.choice\{min-height:58px/);
});
check("تنقل سفلي ثابت على التليفون", () => {
  const mobile = css.slice(css.indexOf("@media(max-width:700px)"));
  assert.match(mobile, /\.tabs\{[^}]*position:fixed;top:auto;bottom:/);
  assert.match(mobile, /env\(safe-area-inset-bottom\)/);
  assert.match(mobile, /\.admin-page \.tabs\{grid-auto-flow:row;grid-template-columns:repeat\(3,1fr\)\}/);
});
check("بطاقات الطلبة والنتائج عمودية على التليفون", () => {
  const mobile = css.slice(css.indexOf("@media(max-width:700px)"));
  assert.match(mobile, /\.exam-item,\.result-item,\.student-item,\.message-item\{[^}]*flex-direction:column/);
  assert.match(mobile, /\.exam-item button,\.result-item button,\.student-item button,\.message-item button\{width:100%\}/);
});
check("إحصائيات لوحة التحكم عمودان", () => {
  const mobile = css.slice(css.indexOf("@media(max-width:700px)"));
  assert.match(mobile, /\.stat-grid\{grid-template-columns:1fr 1fr/);
});
check("مفيش عرض ثابت أكبر من شاشة تليفون صغيرة", () => {
  for (const m of css.matchAll(/(?:^|[;{])\s*(?:min-)?width:(\d+)px/g)) {
    assert.ok(Number(m[1]) <= 360, "عرض ثابت كبير: " + m[0]);
  }
});
check("كسر كاش v3 في الصفحتين", () => {
  assert.match(index, /style\.css\?v=3/);
  assert.match(admin, /style\.css\?v=3/);
  assert.doesNotMatch(index + admin, /\?v=2/);
});

console.log("\nكل اختبارات التليفون نجحت: " + passed);
