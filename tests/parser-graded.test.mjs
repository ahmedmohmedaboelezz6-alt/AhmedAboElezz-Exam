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
