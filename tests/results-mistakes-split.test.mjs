import assert from 'node:assert';
import fs from 'node:fs';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const js = fs.readFileSync(new URL('../student.js', import.meta.url), 'utf8');

// نتايجي: attempt cards only, no mistakes list inside it
const resultsTab = html.slice(html.indexOf('id="tab-results"'), html.indexOf('</section>', html.indexOf('id="tab-results"')));
assert.match(resultsTab, /نتايجي/);
assert.match(resultsTab, /id="resultsList"/);
assert.doesNotMatch(resultsTab, /mistakesList|قايمة أخطائي<\/h2>/);
assert.doesNotMatch(js, /\$\("mistakesList"\)/);

// attempt card like the screenshot
for (const re of [/Finished/, /👁 Preview/, /Attempt Number/, /Questions: /,
  /Start Time: /, /End Time: /, /Grade: /, /درجة المقال: /,
  /يعيد الامتحان \(محاولة جديدة\)/, /data-attempt-result/]) {
  assert.match(js, re);
}

// after Finish: same card in نتايجي, no wrong-question list
assert.match(js, /showAttemptCardAfterFinish\(finishedExam, finishedAnswers, finishedInfo\)/);
assert.match(js, /openTab\("results"\)/);
assert.doesNotMatch(js, /showAnswersAfterFinish|mistakesBoxHtml/);

// Preview shows review when tapped, without a mistakes box
assert.match(js, /data-preview/);
assert.match(js, /Preview — /);

// mistakes only in قايمة أخطائي, with delete one / delete all (local, confirmed)
assert.match(js, /\$\("mistakesPageList"\)/);
assert.match(js, /data-delete-mistake/);
assert.match(js, /data-clear-mistakes/);
assert.match(js, /examHiddenMistakes:/);
assert.match(js, /confirm\("تحذف الخطأ ده من قايمة أخطائي؟/);
assert.match(js, /confirm\("تحذف كل الأخطاء من قايمة أخطائي؟/);
assert.match(js, /نتيجتك ودرجتك مش هيتمسوا|نتايجك ودرجاتك مش هيتمسوا/);
// deleting a mistake never touches Firestore results
assert.doesNotMatch(js, /examAppResults"\)\.doc\([^)]*\)\.delete/);

console.log('results-mistakes-split ok');
