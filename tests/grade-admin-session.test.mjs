import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const student = readFileSync(new URL('../student.js', import.meta.url), 'utf8');
const admin = readFileSync(new URL('../admin.js', import.meta.url), 'utf8');
const common = readFileSync(new URL('../common.js', import.meta.url), 'utf8');

test('pending result shows grade dash at top, no real grade', () => {
  assert.match(student, /الدرجة: — · قيد المراجعة/);
  assert.match(student, /<div class="grade">الدرجة: —<\/div><h2>مراجعة إجاباتك<\/h2>/);
});
test('published result shows real grade', () => {
  assert.match(student, /الدرجة: ' \+ result\.grade/);
  assert.match(student, /r\.published === true/);
});
test('admin session persists locally, logout only manual', () => {
  assert.match(admin, /setPersistence\(firebase\.auth\.Auth\.Persistence\.LOCAL\)/);
  assert.match(admin, /getRedirectResult/);
  assert.match(admin, /\$\("adminLogout"\)\.onclick = function \(\) \{ auth\.signOut\(\); \};/);
});

test('admin auth is separate from student anonymous auth', () => {
  assert.match(common, /exam-admin/);
});
