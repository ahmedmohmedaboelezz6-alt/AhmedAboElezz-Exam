/* برنامج موبايل: تثبيت PWA + تنقل سفلي + قسم المكتبة والأدوات */
(function(){
"use strict";
var css=document.createElement("style");
css.textContent=
".lib-chips{display:flex;gap:8px;overflow-x:auto;padding:6px 2px 12px;scrollbar-width:none}"+
".lib-chip{flex:0 0 auto;min-height:42px;padding:9px 14px;border-radius:999px;background:rgba(255,255,255,.07);font-size:14px}"+
".lib-chip.active{background:linear-gradient(135deg,var(--accent),var(--accent2))}"+
".lib-grid{display:grid;grid-template-columns:1fr;gap:10px}@media(min-width:640px){.lib-grid{grid-template-columns:1fr 1fr}}"+
".lib-item{text-align:right;background:rgba(255,255,255,.06);border:1px solid var(--border);border-radius:16px;padding:14px;min-height:64px}"+
".lib-item b{display:block;font-size:15px;overflow-wrap:anywhere}.lib-item small{color:var(--muted);display:block;margin-top:4px;overflow-wrap:anywhere}"+
".lib-flash{background:rgba(20,184,166,.13);border:1px solid var(--border);border-radius:18px;padding:22px;text-align:center;font-size:21px;font-weight:800;margin:12px 0;overflow-wrap:anywhere}"+
".lib-result{font-size:19px;font-weight:800;text-align:center;padding:12px;overflow-wrap:anywhere}"+
".lib-count{font-size:22px;font-weight:900;color:var(--gold);text-align:center}"+
".bottom-nav{display:none}"+
"@media(max-width:820px){.bottom-nav{display:flex;position:fixed;bottom:0;right:0;left:0;z-index:60;background:rgba(10,18,34,.96);backdrop-filter:blur(12px);border-top:1px solid var(--border);padding:6px 4px calc(6px + env(safe-area-inset-bottom))}"+
".bottom-nav button{flex:1;background:none;min-height:54px;padding:4px 2px;font-size:12px;border-radius:12px;color:var(--muted)}"+
".bottom-nav button span{display:block;font-size:21px}.bottom-nav button.active{color:#fff;background:rgba(20,184,166,.22)}"+
"body{padding-bottom:76px}.tabs{overflow-x:auto;flex-wrap:nowrap;scrollbar-width:none}.tabs button{flex:0 0 auto}}"+
".install-banner{display:flex;gap:10px;align-items:center;justify-content:space-between;background:linear-gradient(135deg,rgba(232,193,90,.22),rgba(20,184,166,.2));border:1px solid var(--gold);border-radius:18px;padding:14px;margin:14px 0}";
document.head.appendChild(css);
/* قسم المكتبة */
function ensureLibraryTab(){
 if(document.getElementById("tab-library"))return;
 var app=document.getElementById("app");if(!app)return;
 var sec=document.createElement("section");
 sec.id="tab-library";sec.className="card hidden";
 sec.innerHTML="<h2>📚 المكتبة</h2>"+
  "<p class='muted small' id='libCount' style='text-align:center'>المكتبة شغالة جوه المساعد الذكي: اسأله «ازاي أحول من كذا لكذا» أو عن مصطلح أو قانون أو نصيحة تمريض، وهيرد عليك منها على طول.</p>"+
  "<button type='button' id='libToChat' style='width:100%'>🤖 اسأل المساعد الذكي</button>";
 var results=document.getElementById("tab-results");
 app.insertBefore(sec,results||null);
 var toChat=document.getElementById("libToChat");
 if(toChat)toChat.onclick=function(){openAssistant()};
 var tabs=document.querySelector(".tabs");
 if(tabs){var b=document.createElement("button");b.dataset.tab="library";b.textContent="📚 المكتبة والأدوات";
  tabs.appendChild(b);b.onclick=function(){openLibrary()}}
 var side=document.querySelector(".dulms-shell-side nav");
 if(side){var sb=document.createElement("button");sb.type="button";sb.dataset.shellTab="library";
  sb.innerHTML="📚 المكتبة والأدوات <small>Library & Tools</small>";side.appendChild(sb);
  sb.onclick=function(){openLibrary();window.scrollTo({top:0,behavior:"smooth"})}}
}
var libLoaded=false;
var libDataPromise=null;
function loadLibraryData(){
 if(window.ExamLibrary)return Promise.resolve(window.ExamLibrary);
 if(libDataPromise)return libDataPromise;
 libDataPromise=new Promise(function(resolve){
  var s=document.createElement("script");s.src="library.js?v=1";
  s.onload=function(){resolve(window.ExamLibrary||null)};
  s.onerror=function(){libDataPromise=null;resolve(null)};
  document.head.appendChild(s);});
 return libDataPromise;
}
function openLibrary(){
 ensureLibraryTab();ensureAssistantTab();
 loadLibraryData().then(function(lib){
  var c=document.getElementById("libCount");
  if(c&&lib)c.textContent="المكتبة فيها "+lib.count.toLocaleString("ar-EG")+
   " ميزة شغالة جوه المساعد الذكي: اسأله «ازاي أحول من كذا لكذا» أو عن مصطلح أو قانون أو نصيحة تمريض.";
 });
 openAssistant();
}
document.addEventListener("click",function(e){
 var b=e.target.closest&&e.target.closest(".tabs button,[data-shell-tab]");
 if(b&&(b.dataset.tab||b.dataset.shellTab)!=="library"){
  var lib=document.getElementById("tab-library");if(lib)lib.classList.add("hidden");
  var as=document.getElementById("tab-assistant");if(as&&(b.dataset.tab||b.dataset.shellTab)!=="assistant")as.classList.add("hidden");
  syncBottom(b.dataset.tab||b.dataset.shellTab);
 }
},true);
/* تنقل سفلي للموبايل */
var bottomItems=[["exams","📝","الامتحانات"],["library","📚","المكتبة"],["assistant","🤖","مساعد ذكي"],["upload","📤","رفع ملف"],["results","🏆","نتايجي"]];
var bottom=document.createElement("nav");bottom.className="bottom-nav";bottom.setAttribute("aria-label","تنقل البرنامج");
bottom.innerHTML=bottomItems.map(function(x){return '<button type="button" data-bottom="'+x[0]+'"><span>'+x[1]+"</span>"+x[2]+"</button>"}).join("");
document.body.appendChild(bottom);
function syncBottom(name){bottom.querySelectorAll("[data-bottom]").forEach(function(b){b.classList.toggle("active",b.dataset.bottom===name)})}
bottom.querySelectorAll("[data-bottom]").forEach(function(b){b.onclick=function(){
 if(b.dataset.bottom==="library"){openLibrary();window.scrollTo({top:0,behavior:"smooth"});return}
 if(b.dataset.bottom==="assistant"){openAssistant();window.scrollTo({top:0,behavior:"smooth"});return}
 var tab=document.querySelector('.tabs button[data-tab="'+b.dataset.bottom+'"]');
 if(tab)tab.click();syncBottom(b.dataset.bottom);window.scrollTo({top:0,behavior:"smooth"});
}});
syncBottom("exams");
/* تثبيت البرنامج */
var deferred=null;
window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();deferred=e;showInstall()});
function showInstall(){
 if(localStorage.getItem("examInstallDismissed")||document.getElementById("installBanner"))return;
 if(window.matchMedia("(display-mode: standalone)").matches)return;
 var main=document.querySelector("main");if(!main)return;
 var div=document.createElement("div");div.id="installBanner";div.className="install-banner";
 div.innerHTML="<div><b>📱 ثبّت البرنامج على موبايلك</b><div class='muted small'>هيفتح زي أي برنامج، وبسرعة ومن غير متصفح.</div></div>"+
  "<div style='display:flex;gap:8px'><button type='button' id='installBtn'>ثبّت البرنامج</button>"+
  "<button type='button' id='installClose' class='ghost narrow'>بعدين</button></div>";
 main.insertBefore(div,main.children[1]||null);
 document.getElementById("installClose").onclick=function(){localStorage.setItem("examInstallDismissed","1");div.remove()};
 document.getElementById("installBtn").onclick=async function(){
  if(deferred){deferred.prompt();await deferred.userChoice;deferred=null;div.remove()}
  else alert("من قائمة المتصفح (⋮) اختار «إضافة إلى الشاشة الرئيسية» أو «تثبيت التطبيق».");
 };
}
setTimeout(showInstall,4000);
/* خدمة العمل دون اتصال + كاش المكتبات عشان الرفع يبقى أسرع */
if("serviceWorker" in navigator){
 window.addEventListener("load",function(){navigator.serviceWorker.register("sw.js").catch(function(){})});
}
/* تحميل مسبق خفيف لمكتبات القراءة وقت الخمول */
function preload(){
 ["vendor/pdf.min.js?v=6"].forEach(function(src){
  var l=document.createElement("link");l.rel="prefetch";l.href=src;document.head.appendChild(l)});
}
if("requestIdleCallback" in window)requestIdleCallback(preload,{timeout:8000});else setTimeout(preload,6000);

/* ===== مساعد ذكي: شات بيجاوب على أسئلة المذاكرة وأي سؤال عام =====
   غير «اقتراح عمل للمطور» اللي هو كلام مع المهندس احمد نفسه. */
var chatCss=document.createElement("style");
chatCss.textContent=
".ai-chat{display:flex;flex-direction:column;gap:10px;max-height:52dvh;overflow:auto;padding:6px 2px}"+
".ai-msg{max-width:88%;padding:12px 14px;border-radius:18px;line-height:1.75;white-space:pre-wrap;overflow-wrap:anywhere}"+
".ai-msg.me{align-self:flex-start;background:linear-gradient(135deg,var(--accent),var(--accent2));color:#fff;border-bottom-right-radius:6px}"+
".ai-msg.bot{align-self:flex-end;background:rgba(255,255,255,.08);border:1px solid var(--border);border-bottom-left-radius:6px}"+
".ai-row{display:flex;gap:8px;margin-top:10px}.ai-row textarea{flex:1;min-height:54px}"+
".ai-row button{flex:0 0 auto}";
document.head.appendChild(chatCss);
var aiHistory=[],aiVoice=false;
function ensureAssistantTab(){
 if(document.getElementById("tab-assistant"))return;
 var app=document.getElementById("app");if(!app)return;
 var sec=document.createElement("section");
 sec.id="tab-assistant";sec.className="card hidden";
 sec.innerHTML="<h2>🤖 مساعد ذكي</h2>"+
  "<p class='muted small'>اسألني في المذاكرة أو أي سؤال عام، وهجاوبك بالمصري. ده مساعد آلي، غير «اقتراح عمل للمطور» اللي بتكلم فيه المهندس احمد نفسه.</p>"+
  "<div class='lib-chips' id='aiChips'></div>"+
  "<div class='ai-chat' id='aiChat'><div class='ai-msg bot'>أهلًا بيك 👋 أنا المساعد الذكي. اسألني مثلًا: اشرح لي قانون أوم، أو ترجم كلمة، أو احسب 15% من 200.</div></div>"+
  "<div class='ai-row'><textarea id='aiInput' placeholder='اكتب سؤالك هنا…'></textarea>"+
  "<button type='button' id='aiMic' class='secondary' aria-label='اتكلم بصوتك'>🎤</button>"+
  "<button type='button' id='aiSend'>ابعت</button></div>"+
  "<div class='ai-row'><button type='button' id='aiVoiceToggle' class='ghost' style='flex:1'>🔇 الرد الصوتي مقفول</button></div>";
 var results=document.getElementById("tab-results");
 app.insertBefore(sec,results||null);
 var tabs=document.querySelector(".tabs");
 if(tabs){var b=document.createElement("button");b.dataset.tab="assistant";b.textContent="🤖 مساعد ذكي";
  tabs.appendChild(b);b.onclick=function(){openAssistant()}}
 var side=document.querySelector(".dulms-shell-side nav");
 if(side){var sb=document.createElement("button");sb.type="button";sb.dataset.shellTab="assistant";
  sb.innerHTML="🤖 مساعد ذكي <small>AI Assistant</small>";side.appendChild(sb);
  sb.onclick=function(){openAssistant();window.scrollTo({top:0,behavior:"smooth"})}}
 var chips=["ازاي أحول 5 كيلومتر لميل؟","نصيحة تمريض عن قرح الفراش","اشرح لي قانون أوم ببساطة","احسب 15% من 200","ترجم كلمة nursing","ازاي أذاكر قبل الامتحان؟"];
 var chipBox=document.getElementById("aiChips");
 chips.forEach(function(c){var b=document.createElement("button");b.type="button";b.className="lib-chip";b.textContent=c;
  b.onclick=function(){document.getElementById("aiInput").value=c;sendAi()};chipBox.appendChild(b)});
 document.getElementById("aiSend").onclick=sendAi;
 document.getElementById("aiInput").addEventListener("keydown",function(e){
  if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();sendAi()}});
 document.getElementById("aiVoiceToggle").onclick=function(){
  aiVoice=!aiVoice;this.textContent=aiVoice?"🔊 الرد الصوتي شغال":"🔇 الرد الصوتي مقفول";
  if(!aiVoice&&window.speechSynthesis)speechSynthesis.cancel();};
 document.getElementById("aiMic").onclick=function(){
  var SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){addAiMsg("bot","المايك مش مدعوم في المتصفح ده، جرّب كروم أو اكتب سؤالك.");return}
  var rec=new SR();rec.lang="ar-EG";rec.interimResults=false;
  this.textContent="⏺️";
  var btn=this;
  rec.onresult=function(e){document.getElementById("aiInput").value=e.results[0][0].transcript;sendAi()};
  rec.onend=function(){btn.textContent="🎤"};
  rec.onerror=function(){btn.textContent="🎤"};
  rec.start();};
}
function openAssistant(){
 ensureAssistantTab();
 document.querySelectorAll(".tabs button").forEach(function(b){b.classList.toggle("active",b.dataset.tab==="assistant")});
 document.querySelectorAll("[data-shell-tab]").forEach(function(b){b.classList.toggle("active",b.dataset.shellTab==="assistant")});
 ["exams","upload","messages","audio","results","suggest","library"].forEach(function(t){
  var el=document.getElementById("tab-"+t);if(el)el.classList.add("hidden")});
 document.getElementById("tab-assistant").classList.remove("hidden");
 syncBottom("assistant");
}
function addAiMsg(who,text){
 var box=document.getElementById("aiChat");if(!box)return null;
 var d=document.createElement("div");d.className="ai-msg "+who;d.textContent=text;
 box.appendChild(d);box.scrollTop=box.scrollHeight;return d;
}
function speakAi(text){
 if(!aiVoice||!window.speechSynthesis)return;
 try{var u=new SpeechSynthesisUtterance(String(text).slice(0,400));u.lang="ar-EG";
  speechSynthesis.cancel();speechSynthesis.speak(u)}catch(e){}
}
var NURSING_TIPS=[
 ["غسيل اليدين","اغسل إيدك 20 ثانية على الأقل قبل وبعد كل مريض، دي أهم خطوة لمنع العدوى."],
 ["علامات حيوية","العلامات الحيوية الطبيعية للبالغ: حرارة 36.5-37.5، نبض 60-100، تنفس 12-20، ضغط حوالي 120/80."],
 ["حقن عضلي","الحقن العضلي: اختار مكان آمن زي عضلة الفخذ أو الذراع، عقّم الجلد، واسحب المكبس للتأكد إنك مش في وعاء دموي حسب البروتوكول."],
 ["محلول وريدي","قبل المحلول الوريدي اتأكد من اسم المريض ونوع المحلول والجرعة وتاريخ الصلاحية، وراقب مكان الكانيولا لأي تورم أو احمرار."],
 ["قرح فراش","لمنع قرح الفراش: قلّب المريض كل ساعتين، خلي الجلد ناشف ونضيف، وخفف الضغط عن الكعب والعجز."],
 ["سكر الدم","أعراض هبوط السكر: عرق ورعشة وجوع ودوخة. لو المريض واعي اديله حاجة مسكرة سريعة وبلّغ الطبيب."],
 ["ضغط الدم","قياس الضغط: المريض قاعد مرتاح 5 دقائق، الكفة على مستوى القلب، وما يتكلمش أثناء القياس."],
 ["حرارة","لو الحرارة عالية: كمادات فاترة وسوائل كتير ومتابعة، وبلّغ الطبيب لو عدت 38.5 أو استمرت."],
 ["أكسجين","تشبع الأكسجين الطبيعي 95-100%. لو نزل عن 92% بلّغ الطبيب فورًا وارفع راس السرير."],
 ["جرح","العناية بالجرح: غسيل يدين، قفازات معقمة، تنضيف من جوه لبره، وملاحظة أي احمرار أو صديد أو ريحة."],
 ["دواء","قاعدة الخمسة في الدواء: المريض الصح، الدواء الصح، الجرعة الصح، الطريق الصح، الوقت الصح."],
 ["ألم","قيّم الألم من 0 لـ10 واسأل عن مكانه وطبيعته، ووثّق قبل وبعد المسكن."],
 ["سقوط","لمنع سقوط المريض: سرير واطي، فرامل مقفولة، جرس النداء جنبه، وإضاءة كويسة بالليل."],
 ["عدوى","علامات العدوى: حرارة، احمرار، تورم، ألم، صديد. بلّغ بدري واعزل لو لزم."],
 ["تنفس","صعوبة التنفس: ارفع راس السرير 45 درجة، قيس الأكسجين، وبلّغ الطبيب فورًا."],
 ["جرعة أطفال","جرعة الأطفال غالبًا بالوزن: الجرعة = mg/kg × وزن الطفل، وراجع الحساب مرتين."],
 ["قطرات المحلول","معدل القطرات = (الحجم ml × عامل القطرة) ÷ الوقت بالدقائق."],
 ["وعي GCS","مقياس GCS من 15: فتح عين 4 + كلام 5 + حركة 6. 8 أو أقل حالة خطيرة."],
 ["مذاكرة تمريض","ذاكر التمريض بالحالات: كل مرض اربطه بعلاماته والتدخل التمريضي، وحل أسئلة كتير."],
 ["امتحان","قبل الامتحان: نام كويس، راجع الأخطاء، وابدأ بالأسئلة السهلة وسيب الصعب للآخر."]];
function fmtNum(v){return Math.round(v*1e8)/1e8}
async function libraryAnswer(q){
 var t=q.toLowerCase();
 for(var i=0;i<NURSING_TIPS.length;i++){
  if(t.indexOf(NURSING_TIPS[i][0])>=0&&(t.indexOf("نصيحة")>=0||t.indexOf("تمريض")>=0||t.length<60))
   return "💡 "+NURSING_TIPS[i][1];
 }
 if(/نصيحة|نصايح|نصائح/.test(t)&&/تمريض|ممرض/.test(t))
  return "💡 نصايح تمريض سريعة:\n"+NURSING_TIPS.slice(0,6).map(function(x){return "• "+x[1]}).join("\n");
 var lib=await loadLibraryData();
 if(!lib||!lib.entries)return null;
 var numMatch=q.match(/(\d+(?:\.\d+)?)/);
 var num=numMatch?parseFloat(numMatch[1]):1;
 /* تحويل وحدات: «ازاي أحول 5 كيلومتر لميل» */
 var conv=lib.entries.filter(function(e){return e.kind==="convert"||e.kind==="temp"});
 var bestConv=null,bestScore=0;
 conv.forEach(function(e){
  var from=String(e.data.from[0]||e.data.from),to=String(e.data.to[0]||e.data.to);
  var score=0;
  if(t.indexOf(from.toLowerCase())>=0)score+=2;
  if(t.indexOf(to.toLowerCase())>=0)score+=2;
  if(score>bestScore){bestScore=score;bestConv=e}
 });
 if(bestConv&&bestScore>=4&&/حول|تحويل|يساوي|كام|ازاي|إزاي/.test(t)){
  var e=bestConv,from=String(e.data.from[0]||e.data.from),to=String(e.data.to[0]||e.data.to),out;
  if(e.kind==="temp"){
   var c=from==="درجة مئوية"?num:from==="فهرنهايت"?(num-32)*5/9:num-273.15;
   out=to==="درجة مئوية"?c:to==="فهرنهايت"?c*9/5+32:c+273.15;
  }else out=num*e.data.from[1]/e.data.to[1];
  return "🔄 "+fmtNum(num)+" "+from+" = "+fmtNum(out)+" "+to+
   "\n(من مكتبة التحويلات، ولو عاوز رقم تاني اكتبه في سؤالك)";
 }
 /* بحث عام في المكتبة: مصطلحات وقوانين وبطاقات */
 var words=t.replace(/[؟?،,.!]/g," ").split(/\s+/).filter(function(w){
  return w.length>2&&["ازاي","إزاي","ايه","إيه","ما","معنى","يعني","اشرح","قانون","كلمة","ترجم","حول","تحويل"].indexOf(w)<0});
 if(!words.length)return null;
 var scored=[];
 lib.entries.forEach(function(e){
  var hay=(e.title+" "+e.cat+" "+(e.sub||"")+" "+
   (e.data&&(e.data.q||""))+" "+(e.data&&(e.data.a||""))+" "+
   (e.data&&(e.data.text||""))).toLowerCase();
  var score=0;
  words.forEach(function(w){if(hay.indexOf(w)>=0)score+=w.length});
  if(score>0)scored.push({e:e,score:score});
 });
 scored.sort(function(a,b){return b.score-a.score});
 if(!scored.length||scored[0].score<4)return null;
 var top=scored.slice(0,3).map(function(x){
  var e=x.e;
  if(e.kind==="flash")return "• "+e.data.q+" ← "+e.data.a;
  if(e.kind==="formula")return "• "+e.title+": "+e.data.text;
  if(e.kind==="convert")return "• "+e.title+" (اكتب الرقم والوحدتين وأحسبهالك)";
  return "• "+e.title+(e.sub?" — "+e.sub:"");
 });
 return "📚 من المكتبة:\n"+top.join("\n");
}
function localAiAnswer(q){
 var t=q.trim();
 if(/الوقت|الساعة كام|كام الساعة/.test(t))
  return "الوقت دلوقتي "+new Date().toLocaleTimeString("ar-EG",{hour:"numeric",minute:"2-digit"})+".";
 if(/التاريخ|النهارده ايه|اليوم ايه/.test(t))
  return "النهارده "+new Date().toLocaleDateString("ar-EG",{weekday:"long",day:"numeric",month:"long",year:"numeric"})+".";
 var pct=t.match(/(\d+(?:\.\d+)?)\s*%\s*من\s*(\d+(?:\.\d+)?)/);
 if(pct)return pct[1]+"% من "+pct[2]+" = "+(parseFloat(pct[1])*parseFloat(pct[2])/100)+".";
 var expr=t.replace(/احسب|كام|يساوي|=|؟|\?/g,"").trim();
 if(/^[\d\s+\-*/().%]+$/.test(expr)&&/\d\s*[-+*/]\s*\d/.test(expr)){
  try{var v=Function('"use strict";return('+expr.replace(/%/g,"/100")+')')();
   if(isFinite(v))return expr+" = "+Math.round(v*1e10)/1e10+"."}catch(e){}
 }
 return null;
}
async function wikiAi(q){
 try{
  var res=await fetch("https://ar.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=3&srsearch="+encodeURIComponent(q.slice(0,120)));
  var data=await res.json(),hits=((data.query||{}).search||[]);
  if(!hits.length){
   res=await fetch("https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=3&srsearch="+encodeURIComponent(q.slice(0,120)));
   data=await res.json();hits=((data.query||{}).search||[]);
  }
  if(!hits.length)return null;
  return hits.map(function(h){return "• "+h.title+": "+h.snippet.replace(/<[^>]+>/g,"")}).join("\n")+
   "\n\n(من ويكيبيديا، لأن خدمة الذكاء الاصطناعي مش متاحة دلوقتي)";
 }catch(e){return null}
}
async function sendAi(){
 var input=document.getElementById("aiInput"),q=input.value.trim();
 if(!q)return;
 input.value="";addAiMsg("me",q);
 aiHistory.push({role:"user",content:q});aiHistory=aiHistory.slice(-8);
 var local=localAiAnswer(q);
 if(local){addAiMsg("bot",local);aiHistory.push({role:"assistant",content:local});speakAi(local);return}
 var wait=addAiMsg("bot","بفكّر… 🤔");
 try{
  var libAns=await libraryAnswer(q);
  if(libAns){wait.textContent=libAns;aiHistory.push({role:"assistant",content:libAns});
   speakAi(libAns);document.getElementById("aiChat").scrollTop=1e9;return}
 }catch(e){}
 var answer=null;
 try{
  var ctrl=new AbortController(),timer=setTimeout(function(){ctrl.abort()},45000);
  var res=await fetch("https://text.pollinations.ai/openai",{method:"POST",
   headers:{"Content-Type":"application/json"},signal:ctrl.signal,
   body:JSON.stringify({model:"openai",messages:[
    {role:"system",content:"انت مساعد ذكي في منصة امتحانات المهندس احمد ابو العز. جاوب بالعربي المصري البسيط وباختصار مفيد، وساعد في المذاكرة والأسئلة العامة. لو مش متأكد قول كده."}
   ].concat(aiHistory)})});
  clearTimeout(timer);
  if(res.ok){var data=await res.json();
   answer=(data.choices&&data.choices[0]&&data.choices[0].message&&data.choices[0].message.content)||null;
   if(answer)answer+="\n\n🌐 (المعلومة دي مش في المكتبة، جبتها من النت)"}
 }catch(e){}
 if(!answer)answer=await wikiAi(q);
 if(!answer)answer="معرفتش أجاوب دلوقتي، ممكن النت أو الخدمة واقفة. جرّب تاني بعد شوية، أو دور في «📚 المكتبة» هتلاقي أدوات ومصطلحات كتير.";
 wait.textContent=answer;
 aiHistory.push({role:"assistant",content:answer});aiHistory=aiHistory.slice(-8);
 speakAi(answer);
 document.getElementById("aiChat").scrollTop=1e9;
}
ensureLibraryTab();ensureAssistantTab();
new MutationObserver(function(){ensureLibraryTab();ensureAssistantTab()}).observe(document.body,{childList:true,subtree:false});
window.ExamApp={openLibrary:openLibrary,openAssistant:openAssistant};
})();
