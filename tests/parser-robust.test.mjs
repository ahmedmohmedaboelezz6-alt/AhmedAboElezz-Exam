import assert from 'node:assert'; import {createRequire} from 'node:module';
const P=createRequire(import.meta.url)('../parser.js');
const t=(name,txt,n,answers)=>{const qs=P.parseTextToQuestions(txt);assert.equal(qs.length,n,name+' count '+JSON.stringify(qs.map(q=>q.text)));if(answers)assert.deepEqual(qs.map(q=>q.correctIndex),answers,name+' answers');return qs};
t('merged numbered','1. What is 2+2? a) 3 b) 4 Answer: b 2. What is 3+3? a) 5 b) 6 Answer: b',2,[1,1]);
t('merged unnumbered','What is capital of Egypt? a) Cairo b) Giza What is capital of France? a) London b) Paris Answer: b',2,[-1,1]);
t('merged repeat lines','1. First?\na) one\nb) two\nSecond?\na) three\nb) four\nAnswer: b',2,[-1,1]);
t('highlight','1. Pick?\na) <mark>yes</mark>\nb) no\n2. Pick?\na) no\nb) <u>yes</u>',2,[0,1]);
t('crossed','1. Pick?\na) ~~x~~\nb) ~~y~~\nc) right\nd) ~~z~~',1,[2]);
t('tf','1. Water is wet True 2. Fire is cold False',2,[0,1]);
t('table','NO\tQUESTION\tA\tB\n1\tPick?\tx\ty',1,[-1]);
t('numbered choices','1. Pick?\n1) x\n2) y\nAnswer: 2',1,[1]);
t('roman','1. Pick?\ni) x\nii) y\nAnswer: ii',1,[1]);
const r=t('report','1. Pick?\na) x\nb) y\n3. Pick?\na) x\nb) y\nAnswer: a',2);
assert.deepEqual(r.report.missingNumbers,[2]); assert.deepEqual(r.report.missingAnswer,[1]);
console.log('parser-robust ok');
// جدول أعمدة PDF: رقم مرساة، سؤال عريض، 4 أعمدة اختيارات، الصح بخط مختلف
const item=(str,x,y,font='f1',w=40)=>({str,width:w,height:10,fontName:font,transform:[10,0,0,10,x,y]});
const tableItems=[];
[['1',458],['2',428],['3',398]].forEach(([n,y],r)=>{
  tableItems.push(item(n,28,y,'f2',6), item('Question text number '+n+' here?',78,y,'f3',200));
  [470,560,650,740].forEach((x,c)=>tableItems.push(item('choice'+n+'_'+c,x,y,c===r?'f9':'f5',50)));
});
const tableLines=P.pdfItemsToLines(tableItems,[]);
assert.equal(tableLines.length,3,'table rows '+JSON.stringify(tableLines));
const tableQs=P.parseTextToQuestions(tableLines.join('\n'));
assert.equal(tableQs.length,3,'table questions');
assert.deepEqual(tableQs.map(q=>q.correctIndex),[0,1,2],'table answers by font');
assert.deepEqual(tableQs.map(q=>q.choices.length),[4,4,4],'table choices');
console.log('parser-table ok');
