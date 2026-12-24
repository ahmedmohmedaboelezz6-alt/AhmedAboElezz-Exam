import assert from "node:assert";
import { createRequire } from "node:module";
const P = createRequire(import.meta.url)("../parser.js");
let passed = 0;
function check(name, fn) { fn(); passed++; console.log("✓", name); }

/* ملف FINAL QUESTION BANK ENGLISH TWO: بعد Q121 قسم Essay Writing
   بموضوعات A-D ومقالات نموذجية كانت بتتلزق في اختيارات Q121 */
check("essay writing section does not contaminate last MCQ", () => {
  const qs = P.parseTextToQuestions([
    "119. What is the purpose of a concluding sentence in a persuasive essay?",
    "A) To summarize the main idea of a paragraph",
    "B) __To provide evidence to support the writer's argument__",
    "C) To introduce the topic and provide background information",
    "D) To clarify the essay",
    "121. What is the purpose of a call to action in a persuasive essay?",
    "A) To encourage the reader to take action",
    "B) To provide evidence to support the writer's argument",
    "C) To introduce the topic and provide background information",
    "D) To conclude the essay",
    "Essay Writing",
    "A- Film stars and music celebrities may earn a great deal of money and live in luxurious",
    "surroundings, but many of them lead unhappy lives. Do you agree?",
    "Newspapers and magazines are full of stories about famous people and the wonderful lifestyles that they enjoy every day.",
    "B- Some people think that professional athletes make good role models for young people. Discuss both views and give your own opinion.",
    "People everywhere like watching sports and many top athletes are admired throughout their countries by young fans."
  ].join("\n"));
  assert.equal(qs.length, 4);
  assert.equal(qs[0].choices.length, 4);
  assert.equal(qs[0].correctIndex, 1); /* underlined answer preserved */
  assert.deepEqual(qs[1].choices, [
    "To encourage the reader to take action",
    "To provide evidence to support the writer's argument",
    "To introduce the topic and provide background information",
    "To conclude the essay"
  ]);
  assert.ok(!qs.some(q => q.choices.some(c => /Film stars|Essay Writing|surroundings/.test(c))));
  assert.equal(qs[2].type, "essay");
  assert.match(qs[2].text, /Film stars/);
  assert.ok(!/Newspapers and magazines/.test(qs[2].text)); /* model essay excluded */
  assert.equal(qs[3].type, "essay");
});
check("passage paragraph after complete MCQ is not a choice continuation", () => {
  const qs = P.parseTextToQuestions([
    "1. What is the main idea?",
    "A) One", "B) Two", "C) Three", "D) Four",
    "This is a long reading passage paragraph that talks about famous people and their wonderful lifestyles in great detail here.",
    "2. What is the purpose of a hook?",
    "A) To grab attention", "B) Evidence", "C) Introduce", "D) Conclude"
  ].join("\n"));
  assert.equal(qs.length, 2);
  assert.deepEqual(qs[0].choices, ["One", "Two", "Three", "Four"]);
});
console.log(passed + " passed");
