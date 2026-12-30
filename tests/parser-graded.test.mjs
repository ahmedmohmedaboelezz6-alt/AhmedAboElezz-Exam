import assert from 'node:assert'; import {createRequire} from 'node:module';
const P=createRequire(import.meta.url)('../parser.js');
const t=(lvl,name,txt,n,answers)=>{const qs=P.parseTextToQuestions(txt);assert.equal(qs.length,n,`L${lvl} ${name} count `+JSON.stringify(qs.map(q=>q.text)));if(answers)assert.deepEqual(qs.map(q=>q.correctIndex),answers,`L${lvl} ${name} answers`);return qs};
// L1 easy plain
t(1,'plain','1. What is 2+2?\na) 3\nb) 4\nAnswer: b\n2. Sky color?\na) blue\nb) green\nAnswer: a',2,[1,0]);
// L2 generic institution header/footer + page numbers (any university/faculty/subject)
t(2,'generic header','XYZ UNIVERSITY\nFaculty of Engineering\nMechanics Bank Page 1 of 2\n1. Force unit?\na) newton\nb) joule\nAnswer: a\nXYZ UNIVERSITY\nFaculty of Engineering\nMechanics Bank Page 2 of 2\n2. Energy unit?\na) newton\nb) joule\nAnswer: b',2,[0,1]);
// L3 header glued to choice / question tail, any institution
const g=t(3,'glued header','1. Pick?\na) x\nb) y | ABC UNIVERSITY FOR SCIENCE\nAnswer: b\n2. Pick?\na) x\nb) y Fundamentals of Chemistry Page 3 of 9\nAnswer: a',2,[1,0]);
assert.ok(!/UNIVERSITY|Fundamentals/.test(JSON.stringify(g)),'glued header stripped '+JSON.stringify(g));
// L4 list-prompt essay generic (any subject list, highlighted a/b/c)
const lp=t(4,'generic list essay','1. Advantages of solar power:\na) clean ✓\nb) renewable ✓\nc) quiet ✓\n2. Steps of titration:\na) rinse ✓\nb) fill ✓\nc) read ✓\n3. Pick?\na) x\nb) y\nAnswer: a',3);
assert.deepEqual(lp.map(q=>q.type),['essay','essay','objective'],'list prompts essay '+JSON.stringify(lp.map(q=>q.type)));
// L5 mixed hardest: merged + tf + table + dots + key at end
t(5,'mixed','1. A is a vowel (T) 2. B is a vowel (F)\n3\tPick?\tx\ty\tz\tw\n4. Fill ...... here\nAnswer Key: 3-c',4,[0,1,2,-1]);
// L6 similar-but-new: different institution, subject, section names
t(6,'new similar','QRS Institute of Technology\nDepartment of Physics\n1. Speed unit?\na) m/s\nb) kg\nAnswer: a\nQRS Institute of Technology\nDepartment of Physics\n2. Mass unit?\na) m/s\nb) kg\nAnswer: b',2,[0,1]);
console.log('parser-graded ok');
// L7 blank underscores mid-sentence, exact place
const blank=t(7,'blank underscores','77- These potatoes are ______, without using chemicals.\nA. recycled\nB. refreshed\nC. biodegradable\nD. organic\nAnswer: D',1,[3]);
assert.ok(blank[0].text.includes('are ______, without'),'underscores exact '+blank[0].text);
const blank2=t(7,'blank wide gap','77- These potatoes are                     , without using chemicals.\nA. recycled\nB. refreshed\nC. biodegradable\nD. organic\nAnswer: D',1,[3]);
assert.ok(blank2[0].text.includes('are ______, without'),'wide gap becomes blank '+blank2[0].text);
// pdf blank underline rect, no text above it
const bItem=(str,x,y,w=60)=>({str,width:w,height:11,fontName:'f1',transform:[11,0,0,11,x,y]});
const bLines=P.pdfItemsToLines([
  bItem('77- These potatoes are',40,500,150), bItem(', without using chemicals.',300,500,160),
  bItem('A. recycled',60,480,80), bItem('B. refreshed',60,465,80),
  bItem('C. biodegradable',60,450,100), bItem('D. organic',60,435,80)
],[{x1:200,y1:497,x2:290,y2:498.5,kind:'underline'}]);
const bQs=P.parseTextToQuestions(bLines.join('\n'));
assert.equal(bQs.length,1,'pdf blank count '+JSON.stringify(bLines));
assert.ok(/are _{4,}, without/.test(bQs[0].text),'pdf blank underscores in place '+bQs[0].text);
console.log('parser-blank ok');
// L8 blank before word: drivers stays whole, a/an stays inline (not fraction/subscript)
const drv=P.formatMathHtml('Strict laws ought to be imposed on irresponsible; ______ drivers who are on drugs');
assert.ok(drv.includes('______ drivers'),'blank+drivers whole '+drv);
assert.ok(!/<sub>|<sup>/.test(drv),'no subscript d '+drv);
const drv2=P.formatMathHtml('______drivers who are on drugs');
assert.ok(drv2.includes('______ drivers'),'glued blank spaced '+drv2);
const aan=P.formatMathHtml('made him a/an ______ in cardiovascular surgeries');
assert.ok(aan.includes('a/an'),'a/an inline '+aan);
assert.ok(!aan.includes('math-frac'),'a/an not fraction '+aan);
assert.ok(P.formatMathHtml('and/or he/she true/false').includes('and/or'),'alternatives inline');
assert.ok(P.formatMathHtml('dy/dx = 2x').includes('math-frac'),'dy/dx still fraction');
assert.ok(P.formatMathHtml('x_1 + y_{p}').includes('<sub>'),'real subscript kept');
console.log('parser-blank-display ok');
