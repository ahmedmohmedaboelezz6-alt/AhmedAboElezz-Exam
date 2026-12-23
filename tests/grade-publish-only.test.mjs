import assert from 'node:assert';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const L=createRequire(import.meta.url)('../logic.js');
// old quizzes (field present either way) and uploaded: grade hidden until publish
assert.equal(L.gradeVisible({published:false}),false);
assert.equal(L.gradeVisible({}),false);
assert.equal(L.gradeVisible(null),false);
assert.equal(L.gradeVisible({published:true}),true);
assert.equal('showGradeImmediately' in L.examEditFields({title:'x',durationMinutes:30}).fields,false);
const student=fs.readFileSync(new URL('../student.js',import.meta.url),'utf8');
const admin=fs.readFileSync(new URL('../admin.html',import.meta.url),'utf8');
assert.doesNotMatch(student,/showGradeImmediately|__localGrade|ensureUploadedGrades/);
assert.doesNotMatch(admin,/ShowGrade|الدرجة تظهر للطالب على طول/);
assert.match(student,/previewAllowed = reviewAllowed && published/);
console.log('grade-publish-only ok');
