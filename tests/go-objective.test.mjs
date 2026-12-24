import assert from "node:assert";
import { readFileSync } from "node:fs";
const s = readFileSync(new URL("../student.js", import.meta.url), "utf8");
// زر الرجوع للاختياري موجود في عنوان جزء المقالي وتحت الأسئلة
assert.ok((s.match(/data-go-objective="1">انتقل إلى الاختياري/g) || []).length >= 2);
// بيظهر بس لو فيه أسئلة اختياري (امتحان مقالي بس = مفيش زر)
assert.ok(s.includes('examPhase === "essay" && L.objectiveCount(currentExam.questions)'));
// الضغط عليه يرجع لمرحلة الاختياري وأول سؤال اختياري
assert.ok(s.includes('querySelectorAll("[data-go-objective]")'));
assert.ok(s.includes('examPhase = "objective"'));
assert.ok(s.includes("firstObjective"));
// زر المقالي الأصلي لسه موجود (امتحان اختياري بس = مفيش زر مقالي من الأساس)
assert.ok(s.includes('data-go-essay="1">انتقل إلى المقالي'));
console.log("go-objective: ok");
