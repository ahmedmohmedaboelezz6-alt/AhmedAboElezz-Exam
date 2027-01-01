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
// عناوين QUIZ/MIDTERM ما تتلزقش في آخر اختيار، وسؤال جدول من غير اختيارات = مقالي
const hq=t('quiz heading','1\tPick one?\tx\ty\tz\tw\nQUIZ 1\n2\tPick two?\tx\ty\tz\tw\nMIDTERM\n3\tExplain the edge length value is:',3);
assert.equal(hq[0].choices[3],'w','heading not in choice');
assert.equal(hq[2].type,'essay','stem-only table row essay');
// خلايا ملفوفة فوق رقم السؤال وتحته: مركز الخلية عند الرقم
const wItems=[];
const wRow=(n,y,stem,choices,ans)=>{wItems.push(item(String(n),28,y,'f2',6),item(stem,78,y,'f3',200));
  choices.forEach((lines,c)=>lines.forEach((txt,li)=>wItems.push(item(txt,[470,560,650,740][c],y+(lines.length-1)*7-li*14,c===ans?'f9':'f5',50))));};
wRow(1,400,'First question here?',[['alpha'],['beta'],['gamma'],['delta']],0);
wRow(2,360,'Second question here?',[['one','two','three'],['red'],['green'],['blue']],1);
wRow(3,320,'Third question here?',[['north'],['south'],['east'],['west']],2);
const wQs=P.parseTextToQuestions(P.pdfItemsToLines(wItems,[]).join('\n'));
assert.equal(wQs.length,3,'wrapped table count');
assert.equal(wQs[1].choices[0],'one two three','wrapped cell whole '+JSON.stringify(wQs.map(q=>q.choices)));
assert.equal(wQs[0].choices[0],'alpha','wrapped not stolen upward');
assert.deepEqual(wQs.map(q=>q.correctIndex),[0,1,2],'wrapped answers');
console.log('parser-perfect ok');
// أصعب صح/غلط غير متوقع
t('tf paren TF','1) Earth flat. (F)\n2) Water wet. (T)\n3) Ice hot. [False]',3,[1,0,1]);
t('tf arabic ghalat','1. الشمس تشرق شرقا (صح)\n2. النار باردة. غلط',2,[0,1]);
t('tf slash marks','1. Alpha. True ✓ / False\n2. Beta. True / False ✓\n3. Gamma. **True** / False\n4. Delta. True / <u>False</u>',4,[0,1,0,1]);
t('tf table','NO\tQUESTION\tTRUE\tFALSE\n1\tSky blue\t✓\t\n2\tSky green\t\t✓',2,[0,1]);
t('tf key end','1. A vowel.\n2. B vowel.\nAnswer Key: 1-T 2-F',2,[0,1]);
t('tf answer letters','1. One. Answer: T\n2. Two. Answer: F',2,[0,1]);
t('tf reversed choices','1. Sky blue\nFalse\nTrue ✓\n2. Sky green\nFalse ✓\nTrue',2,[1,0]);
t('tf html','<ol><li>Sky blue <mark>True</mark></li><li>Sky green <mark>False</mark></li></ol>',2,[0,1]);
t('tf roman','I. Sky blue True\nII. Sky green False',2,[0,1]);
t('mcq braces circled','Q#1: Pick color\n[A] red\n{B} blue ✓\n(C) green\nD- yellow\nQ#2 Pick animal: ① cat ② dog ★ ③ bird',2,[1,1]);
console.log('parser-hardest ok');
// الشكل بالظبط: نقط بين الحاجات وسطور فاضية واختيارات رموز بس
const exact=P.parseTextToQuestions('1. The capital is ............ .\nsecond  line ......\n\nthird ... paragraph\n........................\na) Cairo....\nb) ____________\nc) - - - - -\nd) * * * *\nAnswer: a\n2. Fill ...... blank\n3. Value 3.14 ... 2.71\na) x . . . y\nb) ........\nAnswer: a');
assert.equal(exact.length,3,'exact count');
assert.equal(exact[0].text,'The capital is ............ .\nsecond  line ......\n\nthird ... paragraph\n........................','dots/blank lines exact: '+JSON.stringify(exact[0].text));
assert.deepEqual(exact[0].choices,['Cairo....','____________','- - - - -','* * * *'],'symbol choices exact');
assert.equal(exact[1].type,'essay','fill blank essay in order');
assert.equal(exact[2].choices[1],'........','dots choice');
assert.ok(P.formatMathHtml('a ........ b\n\nc ......').includes('........'),'dots in display html');
console.log('parser-exact-shape ok');
// إحالة الشكل كلمة كاملة: paragraphs/photograph مش graph
assert.equal(P.isFigureReference('What is the purpose of the body paragraphs in a persuasive essay?'),false,'paragraphs not graph');
assert.equal(P.isFigureReference('A photograph is shown'),true,'shown whole word');
assert.equal(P.isFigureReference('Use the graph below'),true,'graph whole word');
assert.equal(P.isFigureReference('In the figure, find Req'),true,'figure');
console.log('parser-figure-reference ok');
// نجمة زخرفية قبل كل الاختيارات + ✔ للصح، وأقسام تعريفات/قوائم/تصحيح
const star=t('star bullets','MCQ\n1) Pick?\n★ A) x\n★ B) y ✔\n★ C) z\n★ D) w\n2) Sky blue\n★ A) True\n★ B) False ✔\n3) Peritoneal statement here.\n★ True\n★ False ✔\n4) Which can distort?\n★ A) Proper\n★ B) Calibrated\n★ C) Shoes\n★ D) Edema ✔\n5) Mid-arm is used to estimate:\n★ A) Fat\n★ B) Muscle ✔\n★ C) Bone\n★ D) Hydration\n6) Two columns?\n★ A) Normal ★ C) Underweight\n★ B) High ★ D) Increased ✔',6,[1,1,1,3,1,3]);
assert.deepEqual(star[5].choices,['Normal','High','Underweight','Increased'],'two-column labels trusted');
const secs=t('essay sections','Correct the False Statements\n1) BMI is enough. → False\nCorrection: Muscle wasting may exist.\nDefinitions\n1) Define: MAC.\nMid-arm circumference measurement.\nList Questions\n1) List FOUR goals.\n● Goal one.\n● Goal two.',3);
assert.deepEqual(secs.map(q=>q.type),['essay','essay','essay'],'essay sections type');
assert.ok(secs.every(q=>q.modelAnswer),'essay sections model answers');
console.log('parser-star-sections ok');
// أي رمز قبل الإجابة: المتكرر زخرفة، الوحيد/المميز علامة صح
t('diamond bullets','1) Pick?\n◆ A) x\n◆ B) y ✔\n◆ C) z\n◆ D) w',1,[1]);
t('varied bullets','1) Pick?\n◆ A) x\n■ B) y ✔\n▲ C) z\n✿ D) w',1,[1]);
t('dash bullets','1) Pick?\n- A) x\n- B) y ✔\n- C) z\n- D) w',1,[1]);
t('unique plus','1) Pick?\nA) x\n+ B) y\nC) z\nD) w',1,[1]);
t('paren star bullets','1) Pick?\n(★) A) x\n(★) B) y ✔\n(★) C) z',1,[1]);
t('star after all','1) Pick?\nA) x ★\nB) y ★ ✔\nC) z ★\nD) w ★',1,[1]);
t('bullet no label','1) Pick?\n◆ x\n◆ y ✔\n◆ z\n◆ w',1,[1]);
t('bullet unique star','1) Pick?\n◆ x\n◆ y\n★ z\n◆ w',1,[2]);
t('tf diamond','1) Sky blue\n◆ True\n◆ False ✔',1,[1]);
t('tf unique diamond','1) Sky blue\n◆ True\nFalse',1,[0]);
t('color varied','1) Pick?\n🔴 A) x\n🟢 B) y ✔\n🔵 C) z\n🟡 D) w',1,[1]);
t('color unique','1) Pick?\nA) x\n🟢 B) y\nC) z',1,[1]);
t('inline diamond','1) Pick? ◆ A) x ◆ B) y ✔ ◆ C) z ◆ D) w',1,[1]);
t('symbol after label','1) Pick?\nA) ◆ x\nB) ◆ y ✔\nC) ◆ z\nD) ◆ w',1,[1]);
t('table symbols','1\tPick?\t◆ x\t◆ y ✔\t◆ z\t◆ w',1,[1]);
t('checkbox labels','1) Pick?\n☐ A) x\n☑ B) y\n☐ C) z',1,[1]);
t('check decorative','1) Pick?\n✓ A) x\n✓ B) y\n✓ C) z\nAnswer: b',1,[1]);
const neg=t('signed choices','1) Pick?\nA) -5\nB) -4 ✔\nC) +3\nD) +4',1,[1]);
assert.deepEqual(neg[0].choices,['-5','-4','+3','+4'],'signed choices exact');
console.log('parser-symbol-marks ok');
// جدول صح/غلط: عبارة | A. True/B. False | Correct answer + تصحيح ملفوف
const tfTable=t('tf answer table',[
'LECTURE 1 – Nutrition','PART A – MULTIPLE CHOICE QUESTIONS',
'1. Pick?','A. 0 g','B. 5 g','C. 100 g','D. About 25–30 g.','Correct answer: D. About 25–30 g.',
'PART B – TRUE / FALSE','Statement\tOptions\tCorrect answer',
'Food: It provides nutrients needed for\tA. True\tA. TRUE','energy and health.\tB. False',
'Nutrient: A medicine\tA. True\tB. FALSE — Correction: A','B. False\tsubstance in food',
'for energy and growth',
'Applied Nutrition – Level 2 | Condensed Exam Bank\t4',
'LECTURE 2 – Assessment','PART A – MULTIPLE CHOICE QUESTIONS',
'1. Next?','A. x','B. y','Correct answer: B'
].join('\n'),4,[3,0,1,1]);
assert.deepEqual(tfTable[0].choices,['0 g','5 g','100 g','About 25–30 g.'],'gram unit not choice g');
assert.deepEqual(tfTable[1].choices,['True','False'],'tf table choices');
assert.equal(tfTable[2].modelAnswer,'A substance in food for energy and growth','tf correction model answer');
console.log('parser-tf-answer-table ok');
// تظليل قبل True/False اختيارًا: العلامة ما تضيعش (MAT Q39)
t('tf highlighted false choice','39\tMiller indices are same.\tTRUE\t\uE001FALSE',1,[1]);
t('tf highlighted true choice','1. Sky is blue statement.\n\uE001True\nFalse',1,[0]);
t('tf checked false choice','1. Sky is green statement.\nTrue\n✓False',1,[1]);
// اختيار صح بخط مختلف عن باقي الاختيارات في PDF (English Two)
const fontItem=(str,x,y,font)=>({str,width:60,height:10,fontName:font,transform:[10,0,0,10,x,y]});
const fontItems=[fontItem('1- Pick one?',10,500,'stem'),
  fontItem('a- wrong one',10,480,'wrong'),fontItem('b- right one',10,460,'stem'),
  fontItem('c- wrong two',10,440,'wrong'),fontItem('d- wrong three',10,420,'wrong')];
const fontQs=P.parseTextToQuestions(P.pdfItemsToLines(fontItems,[]).join('\n'));
assert.equal(fontQs.length,1,'minority font count');
assert.equal(fontQs[0].correctIndex,1,'minority font answer '+JSON.stringify(fontQs[0]));
console.log('parser-answer-audit ok');
