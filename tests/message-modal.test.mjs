import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const logic = require('../logic.js');
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const student = readFileSync(new URL('../student.js', import.meta.url), 'utf8');
const style = readFileSync(new URL('../style.css', import.meta.url), 'utf8');

test('unseen messages queue oldest first, without dismissed or duplicates', () => {
  const messages = [
    { id: 'new', createdAt: { seconds: 30 } },
    { id: 'old', createdAt: { seconds: 10 } },
    { id: 'seen', createdAt: { seconds: 20 } },
    { id: 'old', createdAt: { seconds: 10 } }
  ];
  assert.deepEqual(
    logic.unseenMessages(messages, ['seen']).map((m) => m.id),
    ['old', 'new']
  );
});

test('broadcast message id is stable per text and changes with text', () => {
  assert.equal(logic.broadcastMessageId('تنبيه'), logic.broadcastMessageId(' تنبيه '));
  assert.notEqual(logic.broadcastMessageId('تنبيه'), logic.broadcastMessageId('تنبيه تاني'));
  assert.equal(logic.broadcastMessageId(''), '');
});

test('student page has a blocking modal closed only by X', () => {
  assert.match(index, /id="messageModal"[^>]*role="dialog"[^>]*aria-modal="true"/);
  assert.match(index, /id="messageModalClose"[^>]*aria-label="إغلاق الرسالة">×<\/button>/);
  assert.match(style, /\.message-modal\{[^}]*position:fixed;inset:0;z-index:100/);
  assert.match(student, /\$\("messageModalClose"\)\.onclick/);
  assert.match(student, /event\.key === "Escape"\) event\.preventDefault\(\)/);
  assert.doesNotMatch(student, /messageModal"\)\.onclick/);
});

test('dismissed messages persist per student and stay in messages list', () => {
  assert.match(student, /examMessagesDismissed:" \+ me\.uid/);
  assert.match(student, /markMessageDismissed\(activeMessage\.id\)/);
  assert.match(student, /\$\("messagesList"\)\.innerHTML/);
  assert.match(student, /queueMessages\(list, dismissed\)/);
  assert.match(student, /queueBroadcastMessage\(\)/);
});

test('multiple messages are shown one at a time', () => {
  assert.match(student, /activeMessage = messageQueue\.shift\(\)/);
  assert.match(student, /لسه فيه " \+ messageQueue\.length \+ " رسالة بعد دي/);
  assert.match(student, /if \(messageQueue\.length\) showNextMessage\(\)/);
});
