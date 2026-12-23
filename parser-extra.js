/* مكتبة قراءة ملفات موسعة + استيراد إجابات ناقصة من النت
   يلفّ حول extractQuestionsFromFile الأصلية من غير ما يغيّر سلوكها
   للملفات اللي كانت شغالة (PDF/DOCX/XLSX/TXT/CSV/JSON). */
(function(){
"use strict";
var origExtract=window.extractQuestionsFromFile;
var origParse=window.ExamParser&&window.ExamParser.parseTextToQuestions;
function esc(s){return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}
/* تطبيع أنماط أسئلة إضافية قبل المحلل الأساسي:
   اختيارات بحروف عربية أ ب ج د، اختيارات مرقمة 1-4، صح/غلط عربي،
   أكمل الفراغ، توصيل، وسطر إجابة صريح. */
function normalizePatterns(text){
 var t=String(text||"").replace(/\r/g,"");
 var arMap={"أ":"a","ب":"b","ج":"c","د":"d","ه":"e","و":"f"};
 t=t.split("\n").map(function(line){
  var m=line.match(/^\s*([أبجدهو])\s*[\)\]\.\-:：]\s*(.+)$/);
  if(m)return arMap[m[1]]+") "+m[2];
  m=line.match(/^\s*([1-6])\s*[\)\]]\s+(.+)$/);
  if(m&&line.length<220)return "abcdef"[+m[1]-1]+") "+m[2];
  if(/^\s*(صح|صواب)\s*[\)\]\.]?\s*$/.test(line))return "a) True";
  if(/^\s*(غلط|خطأ|خطا)\s*[\)\]\.]?\s*$/.test(line))return "b) False";
  line=line.replace(/\(\s*([أبجدهو])\s*\)/g,function(_,c){return "("+arMap[c]+")"});
  line=line.replace(/\b(الإجابة|الاجابة|إجابة|Answer|Correct answer)\s*[:：]\s*([أبجدهو])\b/gi,function(_,k,c){return k+": "+arMap[c]});
  line=line.replace(/\b(الإجابة|الاجابة|إجابة|Answer|Correct answer)\s*[:：]\s*([1-6])\b/gi,function(_,k,c){return k+": "+"abcdef"[+c-1]});
  if(/_{3,}|\.{4,}/.test(line)&&!/essay|مقالي/i.test(line))line+=" (Essay)";
  return line;
 }).join("\n");
 return t;
}
function postProcess(questions){
 (questions||[]).forEach(function(q){
  if(!q||q.type==="essay")return;
  /* أكمل الفراغ من غير اختيارات كفاية يبقى مقالي بمجال إجابة */
  if(/_{3,}|\.{4,}|\(\s*\)/.test(q.text||"")&&(!q.choices||q.choices.length<2)){
   q.type="essay";q.choices=[];q.correctIndex=-2;
  }
  /* توصيل: سؤال فيه سهم/مطابقة ومن غير اختيارات يبقى مقالي */
  if(/(وصّل|وصل|طابق|matching|match the)/i.test(q.text||"")&&(!q.choices||q.choices.length<2)){
   q.type="essay";q.choices=[];q.correctIndex=-2;
  }
 });
 if(questions)questions.essayCount=questions.filter(function(q){return q.type==="essay"}).length;
 return questions;
}
if(origParse){
 window.ExamParser.parseTextToQuestions=function(text){
  var fillBlanks=[];
  var cleaned=String(text||"").split("\n").filter(function(line){
   if(/_{3,}|\.{4,}/.test(line)&&line.trim().length>5){
    fillBlanks.push({text:line.trim().replace(/^\d+[\).]\s*/,""),choices:[],correctIndex:-2,type:"essay"});
    return false;
   }
   return true;
  }).join("\n");
  var qs=origParse(normalizePatterns(cleaned));
  if(!qs||qs.length<2){
   var alt=origParse(String(text||""));
   if(alt&&(!qs||alt.length>qs.length))qs=alt;
  }
  qs=(qs||[]).concat(fillBlanks);
  return postProcess(qs);
 };
}
async function unzipText(buffer,pick){
 /* إعادة استخدام فك ZIP البسيط: نقرأ المدخلات المطلوبة بس */
 var view=new DataView(buffer),bytes=new Uint8Array(buffer),eocd=-1;
 for(var i=bytes.length-22;i>=0;i--)if(view.getUint32(i,true)===0x06054b50){eocd=i;break}
 if(eocd<0)throw new Error("zip-invalid");
 var count=view.getUint16(eocd+10,true),offset=view.getUint32(eocd+16,true),out=[];
 for(var n=0;n<count;n++){
  if(view.getUint32(offset,true)!==0x02014b50)break;
  var method=view.getUint16(offset+10,true),size=view.getUint32(offset+20,true);
  var nl=view.getUint16(offset+28,true),el=view.getUint16(offset+30,true),cl=view.getUint16(offset+32,true);
  var lo=view.getUint32(offset+42,true);
  var name=new TextDecoder().decode(bytes.slice(offset+46,offset+46+nl));
  if(pick(name)){
   var lnl=view.getUint16(lo+26,true),lel=view.getUint16(lo+28,true);
   var start=lo+30+lnl+lel,data=bytes.slice(start,start+size);
   if(method===8)data=new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
   out.push({name:name,text:new TextDecoder().decode(data)});
  }
  offset+=46+nl+el+cl;
 }
 return out;
}
function xmlText(xml){
 var doc=new DOMParser().parseFromString(xml,"text/xml");
 var nodes=doc.getElementsByTagName("*"),lines=[],cur=[];
 for(var i=0;i<nodes.length;i++){
  var ln=nodes[i].localName||"";
  if(ln==="t"||ln==="tab")cur.push(nodes[i].textContent||" ");
  if(ln==="p"||ln==="br"){if(cur.join("").trim())lines.push(cur.join(" "));cur=[]}
 }
 if(cur.join("").trim())lines.push(cur.join(" "));
 return lines.join("\n");
}
function htmlText(html){
 var doc=new DOMParser().parseFromString(html,"text/html");
 doc.querySelectorAll("script,style").forEach(function(x){x.remove()});
 doc.querySelectorAll("br,p,div,li,tr,h1,h2,h3,h4").forEach(function(x){x.appendChild(doc.createTextNode("\n"))});
 /* تظليل أصفر/أخضر في HTML = إجابة صح */
 doc.querySelectorAll("[style]").forEach(function(x){
  if(/background[^;]*(yellow|#ff0|#ffff00|lime|green|#0f0)/i.test(x.getAttribute("style")||""))
   x.textContent=(window.ExamParser.HIGHLIGHT_MARK||"★")+x.textContent;
 });
 doc.querySelectorAll("mark").forEach(function(x){x.textContent=(window.ExamParser.HIGHLIGHT_MARK||"★")+x.textContent});
 return (doc.body?doc.body.textContent:"")||"";
}
function rtfText(rtf){
 return String(rtf).replace(/\\par[d]?\b/g,"\n").replace(/\\'[0-9a-f]{2}/gi," ")
  .replace(/\\u(-?\d+)\??/g,function(_,n){return String.fromCharCode(+n<0?+n+65536:+n)})
  .replace(/\{\\\*[^}]*\}/g,"").replace(/\\[a-z]+-?\d* ?/gi,"").replace(/[{}]/g,"");
}
async function imageOcr(file,onProgress){
 if(!window.Tesseract)await window.loadScript("https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js");
 if(onProgress)onProgress(0,1,"بنقرأ الصورة بالتصوير (OCR)…");
 var worker=await window.Tesseract.createWorker("eng+ara");
 try{
  var res=await worker.recognize(file);
  if(onProgress)onProgress(1,1,"خلصت قراءة الصورة");
  return window.ExamParser.parseTextToQuestions(res.data.text||"");
 }finally{try{await worker.terminate()}catch(e){}}
}
/* ---------- استيراد إجابات ناقصة من النت ---------- */
function missingList(qs){
 return qs.map(function(q,i){return{q:q,i:i}}).filter(function(x){
  return x.q&&x.q.type!=="essay"&&x.q.choices&&x.q.choices.length>=2&&
   (x.q.correctIndex==null||x.q.correctIndex<0)&&x.q.choices.indexOf("—")<0;
 });
}
async function askAi(batch){
 var prompt="Answer each multiple-choice question. Reply ONLY with a JSON array of objects {\"n\":question number,\"answer\":choice letter a/b/c/d/e/f,\"confidence\":0-100}. If unsure, confidence below 50.\n\n"+
  batch.map(function(x,k){return (k+1)+". "+x.q.text+"\n"+x.q.choices.map(function(c,j){return "abcdef"[j]+") "+c}).join("\n")}).join("\n\n");
 var ctrl=new AbortController(),timer=setTimeout(function(){ctrl.abort()},45000);
 try{
  var res=await fetch("https://text.pollinations.ai/openai",{method:"POST",
   headers:{"Content-Type":"application/json"},signal:ctrl.signal,
   body:JSON.stringify({model:"openai",messages:[{role:"user",content:prompt}]})});
  if(!res.ok)throw new Error("ai-"+res.status);
  var data=await res.json();
  var text=(data.choices&&data.choices[0]&&data.choices[0].message&&data.choices[0].message.content)||"";
  var m=text.match(/\[[\s\S]*\]/);if(!m)throw new Error("ai-parse");
  return JSON.parse(m[0]);
 }finally{clearTimeout(timer)}
}
async function wikiFallback(x){
 try{
  var q=encodeURIComponent(String(x.q.text).slice(0,120));
  var res=await fetch("https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=3&srsearch="+q);
  var data=await res.json();
  var hits=((data.query||{}).search||[]).map(function(h){return (h.title+" "+h.snippet.replace(/<[^>]+>/g,"")).toLowerCase()}).join(" ");
  var best=-1,bestScore=0;
  x.q.choices.forEach(function(c,j){
   var words=String(c).toLowerCase().split(/\W+/).filter(function(w){return w.length>2});
   var score=words.filter(function(w){return hits.indexOf(w)>=0}).length;
   if(score>bestScore){bestScore=score;best=j}
  });
  return bestScore>0?{answer:"abcdef"[best],confidence:40,source:"Wikipedia"}:null;
 }catch(e){return null}
}
function reviewModal(imported,essayModels){
 return new Promise(function(resolve){
  if(!imported.length&&!essayModels.length)return resolve(true);
  var old=document.getElementById("answerImportModal");if(old)old.remove();
  var div=document.createElement("div");div.id="answerImportModal";div.className="submit-confirm-modal";
  div.innerHTML='<div class="submit-confirm-card"><h2>🌐 إجابات مستوردة من النت</h2>'+
   '<p class="muted small">الأسئلة دي ماكانش ليها إجابة في الملف، فجبناها من النت. راجعها وغيّر أي إجابة قبل ما تكمل، أو ارفضها وتفضل للإدارة.</p>'+
   '<div class="submit-confirm-scroll">'+imported.map(function(x,k){
     return '<div style="border-bottom:1px solid var(--border);padding:10px 0"><b>'+(x.i+1)+'. '+esc(x.q.text)+'</b>'+
     '<div class="muted small">مستوردة من النت · ثقة '+x.confidence+'٪ · '+esc(x.source)+'</div>'+
     '<select data-import-k="'+k+'">'+x.q.choices.map(function(c,j){
       return '<option value="'+j+'"'+(j===x.q.correctIndex?" selected":"")+'>'+"abcdef"[j]+") "+esc(c)+"</option>"}).join("")+"</select></div>";
   }).join("")+
   (essayModels.length?'<h3>إجابات نموذجية للمقالي (للإدارة بس، مش هتظهر للطالب)</h3>'+essayModels.map(function(m){
     return '<p class="muted small"><b>'+esc(m.q)+'</b><br>'+esc(m.a)+"</p>"}).join(""):"")+
   '</div><div class="row submit-confirm-actions"><button type="button" id="importAccept" class="gold">موافق، كمّل ✔</button>'+
   '<button type="button" id="importReject" class="ghost">ارفض المستورد</button></div></div>';
  document.body.appendChild(div);
  div.querySelector("#importAccept").onclick=function(){
   div.querySelectorAll("[data-import-k]").forEach(function(sel){
    var x=imported[+sel.dataset.importK];x.q.correctIndex=+sel.value;
   });
   div.remove();resolve(true);
  };
  div.querySelector("#importReject").onclick=function(){
   imported.forEach(function(x){x.q.correctIndex=-1;delete x.q.answerSource});
   div.remove();resolve(false);
  };
 });
}
async function importMissingAnswers(qs,onProgress){
 var missing=missingList(qs),imported=[],essayModels=[];
 if(missing.length){
  if(onProgress)onProgress(0,missing.length,"في "+missing.length+" سؤال من غير إجابة، بنجيب إجاباتهم من النت…");
  for(var s=0;s<missing.length;s+=5){
   var batch=missing.slice(s,s+5);
   try{
    var answers=await askAi(batch);
    answers.forEach(function(a){
     var x=batch[(a.n||1)-1];if(!x)return;
     var idx="abcdef".indexOf(String(a.answer||"").toLowerCase().charAt(0));
     if(idx>=0&&idx<x.q.choices.length){
      x.q.correctIndex=idx;x.q.answerSource="internet";
      imported.push({q:x.q,i:x.i,confidence:Math.round(a.confidence||60),source:"بحث ذكاء اصطناعي"});
     }
    });
   }catch(e){/* نكمل بالبديل */}
   for(var k=0;k<batch.length;k++){
    var x=batch[k];
    if(x.q.correctIndex==null||x.q.correctIndex<0){
     var w=await wikiFallback(x);
     if(w){x.q.correctIndex="abcdef".indexOf(w.answer);x.q.answerSource="internet";
      imported.push({q:x.q,i:x.i,confidence:w.confidence,source:w.source})}
    }
   }
   if(onProgress)onProgress(Math.min(s+5,missing.length),missing.length,"بنجيب الإجابات الناقصة من النت…");
  }
 }
 var essays=qs.filter(function(q){return q.type==="essay"}).slice(0,10);
 if(essays.length&&missing.length>0&&navigator.onLine){
  try{
   var prompt="Give a short model answer (2-4 lines each) for each essay question. Reply ONLY JSON array {\"n\":number,\"answer\":\"text\"}.\n\n"+
    essays.map(function(q,i){return (i+1)+". "+q.text}).join("\n");
   var res=await fetch("https://text.pollinations.ai/openai",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({model:"openai",messages:[{role:"user",content:prompt}]})});
   if(res.ok){var data=await res.json();
    var text=(data.choices[0].message.content||"").match(/\[[\s\S]*\]/);
    if(text)JSON.parse(text[0]).forEach(function(a){var q=essays[(a.n||1)-1];if(q)essayModels.push({q:q.text,a:a.answer})});
   }
  }catch(e){}
 }
 window.__essayModelAnswers=essayModels;
 await reviewModal(imported,essayModels);
 return qs;
}
window.extractQuestionsFromFile=async function(file,onProgress){
 var ext=(file.name.split(".").pop()||"").toLowerCase(),qs=null;
 if(["html","htm","mhtml"].indexOf(ext)>=0)qs=window.ExamParser.parseTextToQuestions(htmlText(await file.text()));
 else if(ext==="md"||ext==="markdown")qs=window.ExamParser.parseTextToQuestions((await file.text()).replace(/^#+\s*/gm,"").replace(/\*\*/g,""));
 else if(ext==="rtf")qs=window.ExamParser.parseTextToQuestions(rtfText(await file.text()));
 else if(ext==="xml")qs=window.ExamParser.parseTextToQuestions(xmlText(await file.text()));
 else if(ext==="pptx"){
  var slides=await unzipText(await file.arrayBuffer(),function(n){return /^ppt\/slides\/slide\d+\.xml$/.test(n)});
  slides.sort(function(a,b){return a.name.localeCompare(b.name,undefined,{numeric:true})});
  qs=window.ExamParser.parseTextToQuestions(slides.map(function(s){return xmlText(s.text)}).join("\n"));
 }
 else if(ext==="odt"||ext==="ods"||ext==="odp"){
  var parts=await unzipText(await file.arrayBuffer(),function(n){return n==="content.xml"});
  qs=window.ExamParser.parseTextToQuestions(parts.map(function(s){return xmlText(s.text)}).join("\n"));
 }
 else if(["png","jpg","jpeg","webp","bmp","gif","tif","tiff"].indexOf(ext)>=0)qs=await imageOcr(file,onProgress);
 else if(ext==="doc"){
  var buf=new Uint8Array(await file.arrayBuffer()),txt="";
  for(var i=0;i<buf.length;i++){var c=buf[i];if(c===10||c===13||(c>=32&&c<127))txt+=String.fromCharCode(c);else if(c>127)txt+=" "}
  qs=window.ExamParser.parseTextToQuestions(txt);
 }
 else qs=await origExtract(file,onProgress);
 qs=postProcess(qs||[]);
 try{qs=await importMissingAnswers(qs,onProgress)}catch(e){/* من غير نت تفضل للإدارة */}
 return qs;
};
window.ExamParserExtra={normalizePatterns:normalizePatterns,importMissingAnswers:importMissingAnswers,missingList:missingList};
})();
