import assert from 'node:assert';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const L=createRequire(import.meta.url)('../logic.js');
// immediate for all, old never-approved too, no toggle
assert.equal(L.gradeVisible({published:false}),true);
assert.equal(L.gradeVisible({}),true);
assert.equal(L.gradeVisible(null),false);
assert.equal('showGradeImmediately' in L.examEditFields({title:'x',durationMinutes:30}).fields,false);
const student=fs.readFileSync(new URL('../student.js',import.meta.url),'utf8');
const admin=fs.readFileSync(new URL('../admin.html',import.meta.url),'utf8');
const rules=fs.readFileSync(new URL('../firestore-rules-exam.txt',import.meta.url),'utf8');
assert.doesNotMatch(student,/showGradeImmediately/);
assert.doesNotMatch(admin,/ShowGrade|الدرجة تظهر للطالب على طول/);
assert.match(student,/ensureImmediateGrades/);
assert.match(student,/previewAllowed = reviewAllowed;/);
assert.doesNotMatch(student,/previewAllowed = reviewAllowed && published/);
assert.match(rules,/examAppAnswerKeys[\s\S]*allow get: if isAdmin\(\) \|\| examAppSignedIn\(\);/);
console.log('grade-immediate ok');
