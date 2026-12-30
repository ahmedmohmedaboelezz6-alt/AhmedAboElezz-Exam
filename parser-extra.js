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
  if(/^\s*(صح|صواب|true|vrai|wahr|verdadero|vero|doğru|верно|prawda|verdadeiro|waar)\s*[\)\]\.]?\s*$/i.test(line))return "a) True";
  if(/^\s*(غلط|خطأ|خطا|false|faux|falsch|falso|yanlış|неверно|fałsz|onwaar)\s*[\)\]\.]?\s*$/i.test(line))return "b) False";
  var circ=line.match(/^\s*([①②③④⑤⑥⑦⑧])\s*(.+)$/);
  if(circ)return "abcdefgh"["①②③④⑤⑥⑦⑧".indexOf(circ[1])]+") "+circ[2];
  var roman=line.match(/^\s*(i{1,3}|iv|v|vi{1,3})\s*[\)\.]\s+(.+)$/i);
  if(roman&&line.length<220)return "abcdefgh"[{i:0,ii:1,iii:2,iv:3,v:4,vi:5,vii:6,viii:7}[roman[1].toLowerCase()]]+") "+roman[2];
  line=line.replace(/\[\s*[xX]\s*\]\s*/g,"✓ ").replace(/\(\s*[xX]\s*\)\s*/g,"✓ ")
    .replace(/[✗✘❌]/g,"").replace(/\s+[✗✘×]\s*$/,"");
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
  var skippedBefore=(qs&&qs.skippedEssay)||0;
  qs=(qs||[]).concat(fillBlanks);
  qs.skippedEssay=skippedBefore;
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
 doc.querySelectorAll("mark,u,ins").forEach(function(x){x.textContent=(window.ExamParser.HIGHLIGHT_MARK||"★")+x.textContent});
 doc.querySelectorAll("b,strong").forEach(function(x){
   if(x.textContent.trim().length>1&&x.textContent.trim().length<220)
     x.textContent="**"+x.textContent+"**";});
 doc.querySelectorAll("[style]").forEach(function(x){
  if(/background[^;]*(pink|orange|blue|red|cyan|magenta|#f0f|#0ff|#00f|#f00|rgb\(255,\s*255,\s*0\))/i.test(x.getAttribute("style")||""))
   x.textContent=(window.ExamParser.HIGHLIGHT_MARK||"★")+x.textContent;
  if(/text-decoration[^;]*underline|font-weight\s*:\s*(bold|[6-9]00)/i.test(x.getAttribute("style")||"")&&x.textContent.trim().length<220)
   x.textContent="**"+x.textContent+"**";
 });
 return (doc.body?doc.body.textContent:"")||"";
}
function rtfText(rtf){
 return String(rtf).replace(/\\par[d]?\b/g,"\n").replace(/\\'[0-9a-f]{2}/gi," ")
  .replace(/\\u(-?\d+)\??/g,function(_,n){return String.fromCharCode(+n<0?+n+65536:+n)})
  .replace(/\{\\\*[^}]*\}/g,"").replace(/\\[a-z]+-?\d* ?/gi,"").replace(/[{}]/g,"");
}
/* مكتبة لغات قراءة الملفات: لغات OCR بتتحمل بياناتها من CDN عند
   الحاجة بس (lazy)، والاختيار من قائمة الرفع أو كشف تلقائي من خط النص */
var OCR_LANGS=[
 ["auto","🌐 كشف تلقائي"],["ara","العربية"],["eng","English"],["fra","Français"],
 ["deu","Deutsch"],["spa","Español"],["ita","Italiano"],["por","Português"],
 ["nld","Nederlands"],["rus","Русский"],["ukr","Українська"],["tur","Türkçe"],
 ["fas","فارسی"],["urd","اردو"],["heb","עברית"],["ell","Ελληνικά"],
 ["pol","Polski"],["ces","Čeština"],["slk","Slovenčina"],["hun","Magyar"],
 ["ron","Română"],["bul","Български"],["srp","Српски"],["hrv","Hrvatski"],
 ["slv","Slovenščina"],["dan","Dansk"],["swe","Svenska"],["nor","Norsk"],
 ["fin","Suomi"],["isl","Íslenska"],["gle","Gaeilge"],["cym","Cymraeg"],
 ["cat","Català"],["eus","Euskara"],["glg","Galego"],["lav","Latviešu"],
 ["lit","Lietuvių"],["est","Eesti"],["mkd","Македонски"],["sqi","Shqip"],
 ["aze","Azərbaycan"],["kaz","Қазақша"],["kir","Кыргызча"],["uzb","O'zbek"],
 ["tgk","Тоҷикӣ"],["pus","پښتو"],["snd","سنڌي"],["hin","हिन्दी"],
 ["ben","বাংলা"],["tam","தமிழ்"],["tel","తెలుగు"],["kan","ಕನ್ನಡ"],
 ["mal","മലയാളം"],["mar","मराठी"],["nep","नेपाली"],["sin","සිංහල"],
 ["tha","ไทย"],["lao","ລາວ"],["khm","ខ្មែរ"],["mya","မြန်မာ"],
 ["vie","Tiếng Việt"],["ind","Bahasa Indonesia"],["msa","Bahasa Melayu"],
 ["tgl","Tagalog"],["swa","Kiswahili"],["amh","አማርኛ"],["hau","Hausa"],
 ["yor","Yorùbá"],["ibo","Igbo"],["som","Soomaali"],["chi_sim","中文简体"],
 ["chi_tra","中文繁體"],["jpn","日本語"],["kor","한국어"],["mon","Монгол"],
 ["kat","ქართული"],["hye","Հայերեն"],["bel","Беларуская"],["mlt","Malti"],
 ["lat","Latina"],["grc","Ἑλληνική (قديم)"],["san","संस्कृतम्"],["yid","ייִדיש"]];
window.ExamOcrLangs=OCR_LANGS;
function detectOcrLang(sample){
 var t=String(sample||"");
 var counts={
  ara:(t.match(/[\u0600-\u06FF]/g)||[]).length,
  rus:(t.match(/[\u0400-\u04FF]/g)||[]).length,
  ell:(t.match(/[\u0370-\u03FF]/g)||[]).length,
  heb:(t.match(/[\u0590-\u05FF]/g)||[]).length,
  chi_sim:(t.match(/[\u4E00-\u9FFF]/g)||[]).length,
  jpn:(t.match(/[\u3040-\u30FF]/g)||[]).length,
  kor:(t.match(/[\uAC00-\uD7AF]/g)||[]).length,
  hin:(t.match(/[\u0900-\u097F]/g)||[]).length,
  tha:(t.match(/[\u0E00-\u0E7F]/g)||[]).length,
  eng:(t.match(/[A-Za-z]/g)||[]).length};
 var best="eng",bestN=0;
 Object.keys(counts).forEach(function(k){if(counts[k]>bestN){bestN=counts[k];best=k}});
 if(best!=="eng"&&counts.eng>bestN*0.25)return best+"+eng";
 if(best==="ara"&&counts.eng>20)return "ara+eng";
 return bestN?best:"eng+ara";
}
window.detectExamOcrLang=detectOcrLang;
function chosenOcrLang(sample){
 var sel=window.__examOcrLang||"auto";
 return sel&&sel!=="auto"?sel:detectOcrLang(sample);
}
/* ترميزات نص: UTF-8/16 وWindows-1256 العربي و1252 وغيرها */
function decodeText(buffer){
 var b=new Uint8Array(buffer);
 if(b[0]===0xFF&&b[1]===0xFE)return new TextDecoder("utf-16le").decode(b);
 if(b[0]===0xFE&&b[1]===0xFF)return new TextDecoder("utf-16be").decode(b);
 var utf8=new TextDecoder("utf-8",{fatal:false}).decode(b);
 var bad=(utf8.match(/\uFFFD/g)||[]).length;
 if(bad>Math.max(4,utf8.length*0.01)){
  var ar=new TextDecoder("windows-1256").decode(b);
  var arCount=(ar.match(/[\u0600-\u06FF]/g)||[]).length;
  if(arCount>10)return ar;
  return new TextDecoder("windows-1252").decode(b);
 }
 return utf8;
}
window.decodeExamText=decodeText;
async function imageOcr(file,onProgress){
 if(!window.Tesseract)await window.loadScript("https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js");
 if(onProgress)onProgress(0,1,"بنقرأ الصورة بالتصوير (OCR)…");
 var worker=await window.Tesseract.createWorker(chosenOcrLang(""));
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
/* سرعة الاستيراد: دفعات متوازية، مهلة قصيرة، سقف زمني كلي،
   تخطي فوري عند نفاد الحد اليومي، كاش على الجهاز، وزرار تخطي
   عشان الرفع ما يعلّقش أبدًا على النت. */
var AI_BATCH=8,AI_WORKERS=3,AI_TIMEOUT_MS=12000,IMPORT_DEADLINE_MS=30000;
function answerCacheKey(x){
 var s=String(x.q.text||"")+"|"+(x.q.choices||[]).join("|"),h=5381;
 for(var i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))>>>0;
 return "k"+h.toString(36)+"_"+s.length;
}
function readAnswerCache(){
 try{return JSON.parse(localStorage.getItem("exam-answer-cache-v1")||"{}")}catch(e){return{}}
}
function writeAnswerCache(cache){
 try{
  var keys=Object.keys(cache);
  if(keys.length>600)keys.slice(0,keys.length-600).forEach(function(k){delete cache[k]});
  localStorage.setItem("exam-answer-cache-v1",JSON.stringify(cache));
 }catch(e){}
}
function abortableFetch(state,url,options,timeoutMs){
 var ctrl=new AbortController();
 var left=state?state.deadline-Date.now():timeoutMs;
 var ms=Math.max(1000,Math.min(timeoutMs,left));
 var timer=setTimeout(function(){ctrl.abort()},ms);
 if(state)state.controllers.add(ctrl);
 options=options||{};options.signal=ctrl.signal;
 return fetch(url,options).finally(function(){
  clearTimeout(timer);if(state)state.controllers.delete(ctrl);
 });
}
async function askAi(batch,state){
 var prompt="Answer each multiple-choice question. Reply ONLY with a JSON array of objects {\"n\":question number,\"answer\":choice letter a/b/c/d/e/f,\"confidence\":0-100}. If unsure, confidence below 50.\n\n"+
  batch.map(function(x,k){return (k+1)+". "+x.q.text+"\n"+x.q.choices.map(function(c,j){return "abcdef"[j]+") "+c}).join("\n")}).join("\n\n");
 var res=await abortableFetch(state,"https://text.pollinations.ai/openai",{method:"POST",
  headers:{"Content-Type":"application/json"},
  body:JSON.stringify({model:"openai-fast",messages:[{role:"user",content:prompt}]})},AI_TIMEOUT_MS);
 if(res.status===402||res.status===429){state.quota=true;throw new Error("ai-quota")}
 if(!res.ok)throw new Error("ai-"+res.status);
 var data=await res.json();
 var text=(data.choices&&data.choices[0]&&data.choices[0].message&&data.choices[0].message.content)||"";
 if(/quota|rate.?limit|api.?key/i.test(text)){state.quota=true;throw new Error("ai-quota")}
 var m=text.match(/\[[\s\S]*\]/);if(!m)throw new Error("ai-parse");
 return JSON.parse(m[0]);
}
async function wikiFallback(x,state){
 try{
  var q=encodeURIComponent(String(x.q.text).slice(0,120));
  var res=await abortableFetch(state,
   "https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=3&srsearch="+q,
   {},4000);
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
function showSkipButton(state){
 hideSkipButton();
 var b=document.createElement("button");
 b.id="skipAnswerImport";b.type="button";b.textContent="كمّل من غيرها ⏭";
 b.style.cssText="position:fixed;left:50%;transform:translateX(-50%);bottom:96px;z-index:9999;"+
  "background:#b45309;color:#fff;border:0;border-radius:999px;padding:12px 22px;"+
  "font-size:16px;font-weight:700;box-shadow:0 4px 16px rgba(0,0,0,.4);cursor:pointer";
 b.onclick=function(){
  state.cancelled=true;
  state.controllers.forEach(function(c){try{c.abort()}catch(e){}});
  hideSkipButton();
 };
 document.body.appendChild(b);
}
function hideSkipButton(){
 var b=document.getElementById("skipAnswerImport");if(b)b.remove();
}
async function importMissingAnswers(qs,onProgress){
 var missing=missingList(qs),imported=[],essayModels=[];
 window.__essayModelAnswers=essayModels;
 if(!missing.length)return qs;
 if(!navigator.onLine){
  if(onProgress)onProgress(0,missing.length,"مفيش نت، هنكمّل من غير الإجابات الناقصة");
  return qs;
 }
 var state={cancelled:false,quota:false,controllers:new Set(),
  deadline:Date.now()+IMPORT_DEADLINE_MS,done:0,total:missing.length};
 function progress(){
  if(onProgress)onProgress(Math.min(state.done,state.total),state.total,
   "بنجيب الإجابات الناقصة من النت… "+Math.min(state.done,state.total)+" من "+state.total);
 }
 showSkipButton(state);
 try{
  progress();
  /* كاش الجهاز الأول: نفس السؤال ما يتسألش مرتين */
  var cache=readAnswerCache(),pending=[];
  missing.forEach(function(x){
   var hit=cache[answerCacheKey(x)];
   if(hit&&hit.idx>=0&&hit.idx<x.q.choices.length){
    x.q.correctIndex=hit.idx;x.q.answerSource="internet";
    imported.push({q:x.q,i:x.i,confidence:hit.confidence||60,source:"كاش الجهاز"});
    state.done++;
   }else pending.push(x);
  });
  progress();
  /* دفعات متوازية بدل واحدة ورا التانية */
  var batches=[];
  for(var s=0;s<pending.length;s+=AI_BATCH)batches.push(pending.slice(s,s+AI_BATCH));
  var nextBatch=0;
  async function aiWorker(){
   while(nextBatch<batches.length&&!state.cancelled&&!state.quota&&Date.now()<state.deadline){
    var batch=batches[nextBatch++];
    try{
     var answers=await askAi(batch,state);
     answers.forEach(function(a){
      var x=batch[(a.n||1)-1];if(!x)return;
      var idx="abcdef".indexOf(String(a.answer||"").toLowerCase().charAt(0));
      if(idx>=0&&idx<x.q.choices.length&&
         (x.q.correctIndex==null||x.q.correctIndex<0)){
       x.q.correctIndex=idx;x.q.answerSource="internet";
       var conf=Math.round(a.confidence||60);
       imported.push({q:x.q,i:x.i,confidence:conf,source:"بحث ذكاء اصطناعي"});
       cache[answerCacheKey(x)]={idx:idx,confidence:conf};
      }
     });
    }catch(e){/* quota بيوقف الكل، وغيره نكمل بالبديل */}
    state.done+=batch.length;progress();
   }
  }
  await Promise.all([aiWorker(),aiWorker(),aiWorker()]);
  writeAnswerCache(cache);
  /* ويكيبيديا بالتوازي للي لسه من غير إجابة، جوه نفس السقف الزمني */
  var rest=pending.filter(function(x){return x.q.correctIndex==null||x.q.correctIndex<0});
  if(rest.length&&!state.cancelled&&Date.now()<state.deadline){
   var nextWiki=0;
   async function wikiWorker(){
    while(nextWiki<rest.length&&!state.cancelled&&Date.now()<state.deadline){
     var x=rest[nextWiki++];
     var w=await wikiFallback(x,state);
     if(w&&!state.cancelled){
      x.q.correctIndex="abcdef".indexOf(w.answer);x.q.answerSource="internet";
      imported.push({q:x.q,i:x.i,confidence:w.confidence,source:w.source});
      cache[answerCacheKey(x)]={idx:x.q.correctIndex,confidence:w.confidence};
     }
    }
   }
   await Promise.all([wikiWorker(),wikiWorker(),wikiWorker(),wikiWorker()]);
   writeAnswerCache(cache);
  }
  /* إجابات نموذجية للمقالي: اختيارية وبمهلة، وما تعلّقش الرفع */
  var essays=qs.filter(function(q){return q.type==="essay"}).slice(0,10);
  if(essays.length&&!state.cancelled&&!state.quota&&Date.now()<state.deadline-2000){
   try{
    var prompt="Give a short model answer (2-4 lines each) for each essay question. Reply ONLY JSON array {\"n\":number,\"answer\":\"text\"}.\n\n"+
     essays.map(function(q,i){return (i+1)+". "+q.text}).join("\n");
    var res=await abortableFetch(state,"https://text.pollinations.ai/openai",{method:"POST",
     headers:{"Content-Type":"application/json"},
     body:JSON.stringify({model:"openai-fast",messages:[{role:"user",content:prompt}]})},8000);
    if(res.ok){var data=await res.json();
     var text=((data.choices[0].message.content)||"").match(/\[[\s\S]*\]/);
     if(text)JSON.parse(text[0]).forEach(function(a){var q=essays[(a.n||1)-1];if(q)essayModels.push({q:q.text,a:a.answer})});
    }
   }catch(e){}
  }
 }finally{hideSkipButton()}
 if(state.cancelled){
  if(onProgress)onProgress(state.done,state.total,"كمّلنا من غير باقي الإجابات الناقصة");
  return qs;
 }
 if(state.quota&&onProgress)
  onProgress(state.done,state.total,"حد النت اليومي خلص، كمّلنا باللي جبناه");
 await reviewModal(imported,essayModels);
 return qs;
}

/* تنظيم بالذكاء الاصطناعي لما الأنماط تفشل: النص الخام يتقسم
   دفعات ويرجع JSON أسئلة منظمة، من غير اختراع إجابات */
async function aiStructureText(text,onProgress){
 var raw=String(text||"").trim();
 window.__lastExtractedText=raw;
 if(raw.length<40)return [];
 if(!navigator.onLine){var off=new Error("ai-offline");off.code="ai-offline";throw off}
 /* دفعات على حدود الأسطر عشان السؤال ما يتقطعش في النص */
 var chunks=[],cur="";
 raw.split("\n").forEach(function(line){
  if(cur.length+line.length>5200&&cur){chunks.push(cur);cur=""}
  cur+=line+"\n";
 });
 if(cur.trim())chunks.push(cur);
 chunks=chunks.slice(0,16);
 var out=[],seen={},lastError=null;
 for(var c=0;c<chunks.length;c++){
  if(onProgress)onProgress(c,chunks.length,
   "الذكاء الاصطناعي بيطلّع الأسئلة… جزء "+(c+1)+" من "+chunks.length);
  var got=null;
  for(var attempt=0;attempt<2&&!got;attempt++){
   try{
    var ctrl=new AbortController(),timer=setTimeout(function(){ctrl.abort()},30000);
    var res=await fetch("https://text.pollinations.ai/openai",{method:"POST",signal:ctrl.signal,
     headers:{"Content-Type":"application/json"},
     body:JSON.stringify({model:"openai-fast",messages:[{role:"user",content:
      "Extract EVERY exam question from this text, in file order. Split merged questions: if two questions are in one line/paragraph or choice letters restart (a after b/c/d), they are separate questions. Table rows (NO QUESTION A B C D) are one question per row with column choices. Reply ONLY a JSON array: "+
      "[{\"n\":1,\"text\":\"question\",\"choices\":[\"a\",\"b\"],\"correctIndex\":0,\"type\":\"objective\"}] "+
      "For essay questions also return modelAnswer with the model answer/solution from the text if present (empty string if none). "+
      "Rules: (1) Model Answer Key / sheet style: each numbered problem (e.g. '1. Q: ...') followed by 'Answer:'/'Solution:' and possibly an Arabic translation (الترجمة) is ONE essay question: text = the question only, type essay, choices [], correctIndex -1; NEVER include the model answer or its translation in the question. "+
      "(2) MCQ with an answer key table or marked answer: type objective, choices in order, correctIndex = the keyed/marked choice. "+
      "(3) correctIndex -1 if the correct answer is not marked in the text; never guess or invent questions/answers beyond the text. "+
      "(4) Keep symbols, numbers, minus signs and units exact. n = the question number printed in the file if any.\n\n"+chunks[c]}]})});
    clearTimeout(timer);
    if(res.status===402||res.status===429){var qe=new Error("ai-quota");qe.code="ai-quota";throw qe}
    if(!res.ok)throw new Error("ai-"+res.status);
    var data=await res.json();
    var content=String(((data.choices||[])[0]||{}).message&&data.choices[0].message.content||"");
    if(/quota|rate.?limit|api.?key/i.test(content)){var qe2=new Error("ai-quota");qe2.code="ai-quota";throw qe2}
    var m=content.match(/\[[\s\S]*\]/);if(!m)throw new Error("ai-parse");
    got=JSON.parse(m[0]);
   }catch(e){
    lastError=e;
    if(e&&e.code==="ai-quota")break;
    await new Promise(function(r){setTimeout(r,800)});
   }
  }
  if(!got){
   /* جزء فشل: اللي طلع قبل كده يفضل، ونكمّل باقي الأجزاء */
   if(lastError&&lastError.code==="ai-quota")break;
   continue;
  }
  got.forEach(function(q){
   if(!q||!q.text)return;
   var qtext=String(q.text).replace(/^\s*(?:q|question|سؤال)\s*[:：\-]\s*/i,"").trim();
   /* من غير حذف مكرر: نفس نص المسألة بيتكرر فعلًا في شيتات
      (Find thevenin's… أربع مرات برسومات مختلفة)، والدفعات
      مش متداخلة فالمكرر هنا سؤال حقيقي تاني */
   if(!qtext)return;
   var choices=Array.isArray(q.choices)?q.choices.map(String).filter(Boolean):[];
   var item;
   if(q.type==="essay"||choices.length<2)
    item={text:qtext,choices:[],correctIndex:-1,type:"essay",modelAnswer:String(q.modelAnswer||"").slice(0,4000)};
   else item={text:qtext,choices:choices,
     correctIndex:(typeof q.correctIndex==="number"&&q.correctIndex>=0&&q.correctIndex<choices.length)?q.correctIndex:-1,
     type:"objective"};
   if(q.n&&+q.n>0){item.number=+q.n;item.sourceNumber=+q.n}
   out.push(item);
  });
  if(onProgress)onProgress(c+1,chunks.length,
   "الذكاء الاصطناعي بيطلّع الأسئلة… طلع "+out.length+" سؤال لحد دلوقتي");
 }
 if(!out.length&&lastError)throw lastError;
 return postProcess(out);
}
window.extractQuestionsFromFile=async function(file,onProgress){
 var ext=(file.name.split(".").pop()||"").toLowerCase(),qs=null;
 if(["html","htm","mhtml","xhtml"].indexOf(ext)>=0)qs=window.ExamParser.parseTextToQuestions(htmlText(decodeText(await file.arrayBuffer())));
 else if(["md","markdown","org","wiki","tex","latex","log","ini","yaml","yml","srt","vtt"].indexOf(ext)>=0)
  qs=window.ExamParser.parseTextToQuestions(decodeText(await file.arrayBuffer())
   .replace(/^#+\s*/gm,"").replace(/\\textbf\{([^}]+)\}/g,"**$1**")
   .replace(/\\underline\{([^}]+)\}/g,"**$1**").replace(/\\[a-zA-Z]+\{([^}]*)\}/g,"$1"));
 else if(ext==="rtf")qs=window.ExamParser.parseTextToQuestions(rtfText(decodeText(await file.arrayBuffer())));
 else if(ext==="xml")qs=window.ExamParser.parseTextToQuestions(xmlText(decodeText(await file.arrayBuffer())));
 else if(ext==="epub"){
  var chapters=await unzipText(await file.arrayBuffer(),function(n){return /\.(xhtml|html|htm)$/i.test(n)});
  chapters.sort(function(a,b){return a.name.localeCompare(b.name,undefined,{numeric:true})});
  qs=window.ExamParser.parseTextToQuestions(chapters.map(function(c){return htmlText(c.text)}).join("\n"));
 }
 else if(ext==="txt"||ext==="text")qs=window.ExamParser.parseTextToQuestions(decodeText(await file.arrayBuffer()));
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
 /* صفر أو قليل جدًا = الذكاء الاصطناعي يطلّع الأسئلة من النص الخام
    (طبقة نص PDF أو OCR أو أي صيغة)، مش طريق مسدود */
 var rep=qs.report||{}, objCount=rep.objective||0;
 var tooFew=qs.length<2||((qs.skippedEssay||0)>=4&&(qs.skippedEssay||0)>qs.length/2)||
  (objCount>=4&&(rep.missingAnswer||[]).length>objCount/2)||
  ((rep.duplicateNumbers||[]).length>=3);
 if(tooFew){
  var rawText=window.__lastExtractedText||"";
  if(rawText.replace(/\s/g,"").length<40&&
     ["txt","text","md","markdown","html","htm","rtf","xml","csv","json","log","tex","latex","yaml","yml","srt","vtt","org","wiki"].indexOf(ext)>=0){
   try{rawText=decodeText(await file.arrayBuffer())}catch(e){}
  }
  if(rawText.replace(/\s/g,"").length>=40){
   try{
    var aiQs=await aiStructureText(rawText,onProgress);
    var aiAnswered=aiQs.filter(function(q){return q.type!=="essay"&&q.correctIndex>=0}).length;
    var curAnswered=qs.filter(function(q){return q.type!=="essay"&&q.correctIndex>=0}).length;
    if(aiQs.length>qs.length||(aiQs.length===qs.length&&aiAnswered>curAnswered))qs=aiQs;
   }catch(e){
    window.__lastAiExtractError=e&&e.code?e.code:"ai-failed";
    if(onProgress)onProgress(0,0,e&&e.code==="ai-quota"
     ?"حد الذكاء الاصطناعي اليومي خلص، دوس إعادة المحاولة بعد شوية"
     :"الذكاء الاصطناعي ما قدرش يطلّع الأسئلة دلوقتي، دوس إعادة المحاولة");
   }
  }
 }
 try{qs=await importMissingAnswers(qs,onProgress)}catch(e){/* من غير نت تفضل للإدارة */}
 return qs;
};
window.ExamParserExtra={aiStructureText:aiStructureText,normalizePatterns:normalizePatterns,importMissingAnswers:importMissingAnswers,missingList:missingList,ocrLangs:OCR_LANGS,detectOcrLang:detectOcrLang,decodeText:decodeText};
})();
