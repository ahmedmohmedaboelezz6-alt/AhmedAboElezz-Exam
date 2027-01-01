import assert from "node:assert";
import fs from "node:fs";
const admin = fs.readFileSync(new URL("../admin.js", import.meta.url), "utf8");
const show = admin.slice(admin.indexOf("async function showStudent"), admin.indexOf("async function updateStudent"));
for (const needle of ["examAppFloosEntitlements","examAppFloosRequests","examAppExamAttempts",
  "ملفات أخطائه","التأكد من بياناته عندك","بطاقاته وطلباته","gradeAnswers",
  "مش دخول بحسابه"]) assert.ok(show.includes(needle), needle);
assert.ok(!show.includes("revealedCode"), "no secret codes in student profile");
assert.ok(!show.includes("signIn"), "no impersonation");
console.log("admin-student-profile ok");
