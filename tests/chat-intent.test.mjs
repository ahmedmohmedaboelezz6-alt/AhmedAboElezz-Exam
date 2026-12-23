import assert from "node:assert";
import { createRequire } from "node:module";
const req = createRequire(import.meta.url);
function makeEl(){return {style:{},classList:{add(){},remove(){},toggle(){}},appendChild(){},
 querySelectorAll:()=>[],querySelector:()=>null,setAttribute(){},addEventListener(){},
 dataset:{},children:[],insertBefore(){},remove(){}}}
globalThis.window = globalThis;
globalThis.localStorage = {getItem:()=>null,setItem(){}};
globalThis.addEventListener = ()=>{};
globalThis.matchMedia = ()=>({matches:false});
globalThis.document = {createElement:()=>makeEl(),head:makeEl(),body:makeEl(),
 getElementById:()=>null,querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){}};
globalThis.MutationObserver = class { observe(){} };
globalThis.requestIdleCallback = ()=>{};
req("../library.js");
req("../app.js");
const A = globalThis.ExamApp;
let passed = 0;
function check(name, fn){ return Promise.resolve().then(fn).then(()=>{passed++;console.log("✓",name)}); }

await check("التحية تترد طبيعي مش من المكتبة", async () => {
  assert.match(A.smallTalkAnswer("السلام عليكم"), /وعليكم السلام/);
  assert.equal(await A.libraryAnswer("السلام عليكم"), null);
});
await check("كلام اجتماعي", () => {
  assert.match(A.smallTalkAnswer("ازيك"), /تمام الحمد لله/);
  assert.match(A.smallTalkAnswer("شكرا"), /العفو/);
  assert.match(A.smallTalkAnswer("مع السلامة"), /مع السلامة/);
  assert.equal(A.smallTalkAnswer("السلام عليكم ازاي أحول 5 كيلومتر لميل؟"), null);
});
await check("تحويل 5 كيلومتر لميل بالخطوات", async () => {
  const a = await A.libraryAnswer("ازاي أحول 5 كيلومتر لميل؟");
  assert.match(a, /3\.11 ميل/);
  assert.match(a, /5000/);
  assert.match(a, /1609\.344/);
});
await check("متر مش بتتاخد من جوه كيلومتر", async () => {
  const a = await A.libraryAnswer("حول 1 كيلومتر لمتر");
  assert.match(a, /= 1000 متر/);
});
await check("معنى السلامة من المكتبة بنية واضحة", async () => {
  assert.match(await A.libraryAnswer("معنى السلامة"), /safety/);
});
await check("كلام عادي ما يفتحش المكتبة", async () => {
  assert.equal(await A.libraryAnswer("كلام عادي مالوش معنى هنا خالص"), null);
});
console.log(passed + " اختبار توجيه شات عدّى");
