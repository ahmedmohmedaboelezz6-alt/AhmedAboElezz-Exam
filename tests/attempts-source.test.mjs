import assert from 'node:assert';
import {createRequire} from 'node:module';
const L=createRequire(import.meta.url)('../logic.js');
// uploaded: unlimited attempts; grade only after admin publish
const up={examSource:'upload',mandatoryAttempts:1,showGradeImmediately:false,reviewEnabled:false};
assert.equal(L.attemptsLimit(up),null);
assert.equal(L.gradeVisible({published:false}),false);
assert.equal(L.gradeVisible({published:true}),true);
assert.equal(L.reviewEnabled(up),false);
// existing uploaded (no source, student level) unlimited
assert.equal(L.attemptsLimit({createdByLevel:2,mandatoryAttempts:1}),null);
// admin mandatory: set limit + toggle respected
const adm={examSource:'admin',mandatory:true,mandatoryAttempts:3,showGradeImmediately:false};
assert.equal(L.attemptsLimit(adm),3);
assert.equal(L.gradeVisible({}),false);
// old admin (mandatory, level 0) keeps limit even if mandatory later off
assert.equal(L.attemptsLimit({mandatory:false,createdByLevel:0,mandatoryAttempts:2}),2);
assert.equal(L.examEditFields({title:'x',mandatory:true,durationMinutes:30,mandatoryAttempts:2}).fields.examSource,'admin');
console.log('attempts-source ok');
