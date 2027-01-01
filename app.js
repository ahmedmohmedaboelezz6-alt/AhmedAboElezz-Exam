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
/* قسم المكتبة والأدوات: أدوات مذاكرة حقيقية شغالة على الجهاز */
function toolNum(id){var el=document.getElementById(id);return el?parseFloat(el.value):NaN}
function toolOut(id,txt){var el=document.getElementById(id);if(el)el.textContent=txt}
function ensureLibraryTab(){
 if(document.getElementById("tab-library"))return;
 var app=document.getElementById("app");if(!app)return;
 var sec=document.createElement("section");
 sec.id="tab-library";sec.className="card hidden";
 sec.innerHTML="<h2>📚 المكتبة والأدوات</h2>"+
  "<p class='muted small' id='libCount' style='text-align:center'>أدوات مذاكرة سريعة، وكلها بتتحفظ على جهازك.</p>"+
  "<button type='button' id='libToChat' style='width:100%'>🤖 اسأل المساعد الذكي</button>"+
  "<div class='lib-grid' style='margin-top:12px'>"+
  "<div class='lib-item'><b>🧮 آلة حاسبة</b><small>اكتب عملية زي 15%*200 أو (3+4)/2</small>"+
  "<input id='toolCalc' dir='ltr' placeholder='15%*200'><button type='button' id='toolCalcBtn' style='width:100%'>احسب</button><div class='lib-result' id='toolCalcOut'></div></div>"+
  "<div class='lib-item'><b>🎓 حاسبة GPA</b><small>GPA الحالي وساعاته + مادة جديدة</small>"+
  "<input id='toolGpaNow' type='number' step='0.001' placeholder='GPA الحالي مثال 3.0'>"+
  "<input id='toolGpaHours' type='number' placeholder='ساعات خلصتها مثال 33'>"+
  "<input id='toolGpaGrade' type='number' step='0.1' placeholder='نقط المادة الجديدة من 4 مثال 3.7'>"+
  "<input id='toolGpaNewHours' type='number' placeholder='ساعات المادة مثال 3'>"+
  "<button type='button' id='toolGpaBtn' style='width:100%'>احسب GPA الجديد</button><div class='lib-result' id='toolGpaOut'></div></div>"+
  "<div class='lib-item'><b>💯 حاسبة الدرجة</b><small>جبت كام من كام؟</small>"+
  "<input id='toolScoreGot' type='number' placeholder='جبت مثال 42'><input id='toolScoreTotal' type='number' placeholder='من مثال 50'>"+
  "<button type='button' id='toolScoreBtn' style='width:100%'>احسب النسبة</button><div class='lib-result' id='toolScoreOut'></div></div>"+
  "<div class='lib-item'><b>🔄 تحويل وحدات</b><small>طول ووزن وحرارة</small>"+
  "<input id='toolUnitVal' type='number' placeholder='القيمة'>"+
  "<select id='toolUnitFrom'><option value='km'>كيلومتر</option><option value='m'>متر</option><option value='mi'>ميل</option><option value='kg'>كيلوجرام</option><option value='lb'>رطل</option><option value='c'>درجة مئوية</option><option value='f'>فهرنهايت</option></select>"+
  "<select id='toolUnitTo'><option value='mi'>ميل</option><option value='km'>كيلومتر</option><option value='m'>متر</option><option value='lb'>رطل</option><option value='kg'>كيلوجرام</option><option value='f'>فهرنهايت</option><option value='c'>درجة مئوية</option></select>"+
  "<button type='button' id='toolUnitBtn' style='width:100%'>حوّل</button><div class='lib-result' id='toolUnitOut'></div></div>"+
  "<div class='lib-item'><b>⏱️ مؤقت مذاكرة</b><small>ركّز 25 دقيقة وخد راحة 5</small>"+
  "<div class='lib-count' id='toolTimerOut'>25:00</div>"+
  "<div style='display:flex;gap:8px'><button type='button' id='toolTimer25' style='flex:1'>مذاكرة 25</button>"+
  "<button type='button' id='toolTimer5' class='secondary' style='flex:1'>راحة 5</button>"+
  "<button type='button' id='toolTimerStop' class='ghost' style='flex:1'>وقف</button></div></div>"+
  "<div class='lib-item'><b>📅 عدّاد الامتحان</b><small>فاضل كام يوم على امتحانك؟</small>"+
  "<input id='toolExamDate' type='date'><button type='button' id='toolExamDateBtn' style='width:100%'>احسب</button>"+
  "<div class='lib-result' id='toolExamDateOut'></div></div>"+
  "<div class='lib-item'><b>📝 ملاحظاتي</b><small>بتتحفظ على جهازك على طول</small>"+
  "<textarea id='toolNotes' placeholder='اكتب ملاحظاتك هنا…'></textarea>"+
  "<small id='toolNotesCount'></small></div>"+
  "<div class='lib-item'><b>✅ خطة النهارده</b><small>مهام مذاكرة تتعلم عليها</small>"+
  "<input id='toolTaskInput' placeholder='مهمة جديدة…'><button type='button' id='toolTaskAdd' style='width:100%'>ضيف مهمة</button>"+
  "<div id='toolTasks'></div></div>"+
  "<div class='lib-item'><b>🃏 كروت مراجعة</b><small>سؤال وجواب من عندك، دوس على الكارت يقلب</small>"+
  "<input id='toolCardQ' placeholder='السؤال'><input id='toolCardA' placeholder='الجواب'>"+
  "<button type='button' id='toolCardAdd' style='width:100%'>ضيف كارت</button>"+
  "<div class='lib-flash' id='toolCardFace'>لسه مفيش كروت</div>"+
  "<div style='display:flex;gap:8px'><button type='button' id='toolCardNext' style='flex:1'>الكارت اللي بعده</button>"+
  "<button type='button' id='toolCardDel' class='ghost' style='flex:1'>امسح الكارت ده</button></div></div>"+
  "<div class='lib-item'><b>🔢 عدّاد كلمات</b><small>للمقالي والكتابة</small>"+
  "<textarea id='toolWords' placeholder='الصق النص هنا…'></textarea><div class='lib-result' id='toolWordsOut'>0 كلمة</div></div>"+
  "</div>";
 var results=document.getElementById("tab-results");
 app.insertBefore(sec,results||null);
 document.getElementById("libToChat").onclick=function(){openAssistant()};
 var tabs=document.querySelector(".tabs");
 if(tabs){var b=document.createElement("button");b.dataset.tab="library";b.textContent="📚 المكتبة والأدوات";
  tabs.appendChild(b);b.onclick=function(){openLibrary()}}
 var side=document.querySelector(".dulms-shell-side nav");
 if(side){var sb=document.createElement("button");sb.type="button";sb.dataset.shellTab="library";
  sb.innerHTML="📚 المكتبة والأدوات <small>Library & Tools</small>";side.appendChild(sb);
  sb.onclick=function(){openLibrary();window.scrollTo({top:0,behavior:"smooth"})}}
 bindTools();
}
var toolTimerId=null,toolTimerLeft=1500;
function bindTools(){
 document.getElementById("toolCalcBtn").onclick=function(){
  var expr=document.getElementById("toolCalc").value.replace(/%/g,"/100").replace(/×/g,"*").replace(/÷/g,"/");
  if(!/^[\d\s+\-*/().]+$/.test(expr)||!/\d/.test(expr))return toolOut("toolCalcOut","اكتب عملية صح");
  try{var v=Function('"use strict";return('+expr+')')();
   toolOut("toolCalcOut",isFinite(v)?"= "+Math.round(v*1e10)/1e10:"مش عارف أحسبها")}catch(e){toolOut("toolCalcOut","مش عارف أحسبها")}
 };
 document.getElementById("toolGpaBtn").onclick=function(){
  var g=toolNum("toolGpaNow"),h=toolNum("toolGpaHours"),ng=toolNum("toolGpaGrade"),nh=toolNum("toolGpaNewHours");
  if([g,h,ng,nh].some(function(x){return !isFinite(x)})||h<0||nh<=0)return toolOut("toolGpaOut","املأ الأرقام كلها");
  toolOut("toolGpaOut","GPA الجديد = "+(((g*h)+(ng*nh))/(h+nh)).toFixed(3));
 };
 document.getElementById("toolScoreBtn").onclick=function(){
  var got=toolNum("toolScoreGot"),total=toolNum("toolScoreTotal");
  if(!isFinite(got)||!isFinite(total)||total<=0)return toolOut("toolScoreOut","املأ الدرجتين");
  var pct=got/total*100;
  toolOut("toolScoreOut",Math.round(pct*10)/10+"% "+(pct>=85?"🏆 ممتاز":pct>=75?"👍 جيد جدًا":pct>=65?"✅ جيد":pct>=50?"🙂 مقبول":"💪 راجع أخطاءك وجرّب تاني"));
 };
 document.getElementById("toolUnitBtn").onclick=function(){
  var v=toolNum("toolUnitVal"),from=document.getElementById("toolUnitFrom").value,to=document.getElementById("toolUnitTo").value;
  var base={km:1000,m:1,mi:1609.344,kg:1,lb:0.45359237},out=null;
  if(from==="c"&&to==="f")out=v*9/5+32;else if(from==="f"&&to==="c")out=(v-32)*5/9;
  else if(base[from]&&base[to]&&((from==="kg"||from==="lb")===(to==="kg"||to==="lb")))out=v*base[from]/base[to];
  toolOut("toolUnitOut",out==null||!isFinite(out)?"اختار وحدتين من نفس النوع":"= "+Math.round(out*10000)/10000);
 };
 function startTimer(mins){
  clearInterval(toolTimerId);toolTimerLeft=mins*60;
  function show(){var m=Math.floor(toolTimerLeft/60),s=toolTimerLeft%60;
   toolOut("toolTimerOut",m+":"+(s<10?"0":"")+s)}
  show();
  toolTimerId=setInterval(function(){toolTimerLeft--;show();
   if(toolTimerLeft<=0){clearInterval(toolTimerId);toolOut("toolTimerOut","خلص الوقت 🎉");
    try{var ctx=new(window.AudioContext||window.webkitAudioContext)(),o=ctx.createOscillator();
     o.frequency.value=880;o.connect(ctx.destination);o.start();o.stop(ctx.currentTime+0.6)}catch(e){}
    if(navigator.vibrate)navigator.vibrate([200,100,200]);}},1000);
 }
 document.getElementById("toolTimer25").onclick=function(){startTimer(25)};
 document.getElementById("toolTimer5").onclick=function(){startTimer(5)};
 document.getElementById("toolTimerStop").onclick=function(){clearInterval(toolTimerId);toolOut("toolTimerOut","25:00")};
 var savedDate=localStorage.getItem("examToolsDate")||"";
 if(savedDate)document.getElementById("toolExamDate").value=savedDate;
 document.getElementById("toolExamDateBtn").onclick=function(){
  var v=document.getElementById("toolExamDate").value;if(!v)return toolOut("toolExamDateOut","اختار التاريخ");
  localStorage.setItem("examToolsDate",v);
  var days=Math.ceil((new Date(v+"T00:00:00")-new Date(new Date().toDateString()))/86400000);
  toolOut("toolExamDateOut",days>0?"فاضل "+days+" يوم، ذاكر كل يوم حبة 💪":days===0?"الامتحان النهارده، بالتوفيق 🍀":"التاريخ ده عدى");
 };
 var notes=document.getElementById("toolNotes");
 notes.value=localStorage.getItem("examToolsNotes")||"";
 function notesCount(){toolOut("toolNotesCount",notes.value.trim()?notes.value.trim().split(/\s+/).length+" كلمة · محفوظة ✅":"")}
 notesCount();
 notes.oninput=function(){localStorage.setItem("examToolsNotes",notes.value);notesCount()};
 function loadTasks(){try{return JSON.parse(localStorage.getItem("examToolsTasks")||"[]")}catch(e){return[]}}
 function renderTasks(){
  var tasks=loadTasks(),box=document.getElementById("toolTasks");
  box.innerHTML=tasks.length?"":"<small>لسه مفيش مهام</small>";
  tasks.forEach(function(t,i){
   var row=document.createElement("label");row.style.display="block";row.style.marginTop="8px";
   var cb=document.createElement("input");cb.type="checkbox";cb.checked=!!t.done;
   cb.onchange=function(){tasks[i].done=cb.checked;localStorage.setItem("examToolsTasks",JSON.stringify(tasks));renderTasks()};
   var span=document.createElement("span");span.textContent=" "+t.text;
   if(t.done)span.style.textDecoration="line-through";
   var del=document.createElement("button");del.type="button";del.textContent="🗑";del.className="ghost narrow";
   del.onclick=function(){tasks.splice(i,1);localStorage.setItem("examToolsTasks",JSON.stringify(tasks));renderTasks()};
   row.appendChild(cb);row.appendChild(span);row.appendChild(del);box.appendChild(row);
  });
 }
 renderTasks();
 document.getElementById("toolTaskAdd").onclick=function(){
  var input=document.getElementById("toolTaskInput"),text=input.value.trim();if(!text)return;
  var tasks=loadTasks();tasks.push({text:text,done:false});
  localStorage.setItem("examToolsTasks",JSON.stringify(tasks));input.value="";renderTasks();
 };
 function loadCards(){try{return JSON.parse(localStorage.getItem("examToolsCards")||"[]")}catch(e){return[]}}
 var cardIdx=0,cardFlipped=false;
 function renderCard(){
  var cards=loadCards(),face=document.getElementById("toolCardFace");
  if(!cards.length){face.textContent="لسه مفيش كروت";return}
  cardIdx=((cardIdx%cards.length)+cards.length)%cards.length;
  face.textContent=(cardFlipped?"الجواب: "+cards[cardIdx].a:cards[cardIdx].q)+
   "  ("+(cardIdx+1)+"/"+cards.length+")";
 }
 renderCard();
 document.getElementById("toolCardFace").onclick=function(){cardFlipped=!cardFlipped;renderCard()};
 document.getElementById("toolCardNext").onclick=function(){cardIdx++;cardFlipped=false;renderCard()};
 document.getElementById("toolCardAdd").onclick=function(){
  var q=document.getElementById("toolCardQ").value.trim(),a=document.getElementById("toolCardA").value.trim();
  if(!q||!a)return;
  var cards=loadCards();cards.push({q:q,a:a});
  localStorage.setItem("examToolsCards",JSON.stringify(cards));
  document.getElementById("toolCardQ").value="";document.getElementById("toolCardA").value="";
  cardIdx=cards.length-1;cardFlipped=false;renderCard();
 };
 document.getElementById("toolCardDel").onclick=function(){
  var cards=loadCards();if(!cards.length)return;
  cards.splice(cardIdx,1);localStorage.setItem("examToolsCards",JSON.stringify(cards));
  cardFlipped=false;renderCard();
 };
 document.getElementById("toolWords").oninput=function(){
  var t=this.value.trim();
  toolOut("toolWordsOut",(t?t.split(/\s+/).length:0)+" كلمة · "+this.value.length+" حرف");
 };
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
 if(window.__floosCanUse&&!window.__floosCanUse("assistant")){openAssistant();return}
 loadLibraryData().then(function(lib){
  var c=document.getElementById("libCount");
  if(c&&lib)c.textContent="المكتبة فيها "+lib.count.toLocaleString("ar-EG")+
   " ميزة جوه المساعد الذكي، والأدوات اللي تحت شغالة على جهازك على طول.";
 });
 document.querySelectorAll(".tabs button").forEach(function(b){b.classList.toggle("active",b.dataset.tab==="library")});
 document.querySelectorAll("[data-shell-tab]").forEach(function(b){b.classList.toggle("active",b.dataset.shellTab==="library")});
 ["exams","upload","messages","results","mistakes","suggest","assistant","flos"].forEach(function(t){
  var el=document.getElementById("tab-"+t);if(el)el.classList.add("hidden")});
 document.getElementById("tab-library").classList.remove("hidden");
 syncBottom("library");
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
 /* تحديث فوري: نسخة جديدة من البرنامج توصل من غير ما الطالب يمسح الكاش،
    وإعادة تحميل مرة واحدة بس لما النسخة الجديدة تستلم التحكم. */
 var swReloaded=false;
 navigator.serviceWorker.addEventListener("controllerchange",function(){
  if(swReloaded||sessionStorage.getItem("examSwReloaded"))return;
  swReloaded=true;sessionStorage.setItem("examSwReloaded","1");location.reload();
 });
 window.addEventListener("load",function(){
  navigator.serviceWorker.register("sw.js",{updateViaCache:"none"}).then(function(reg){
   reg.update().catch(function(){});
  }).catch(function(){});
 });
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
 var locked=window.__floosCanUse&&!window.__floosCanUse("assistant");
 var sec=document.getElementById("tab-assistant");
 if(locked&&sec&&!sec.dataset.floosLocked){
  sec.dataset.floosLocked="1";sec.dataset.floosHtml=sec.innerHTML;
  sec.innerHTML="<h2>🤖 مساعد ذكي</h2><div class='floos-locked-panel'>🔐 <strong>المساعد الذكي مقفول ببطاقة فلوس</strong><div>شوف البطاقات والأسعار واطلب التفعيل.</div><button type='button' id='aiFloosOpen'>شوف البطاقات واطلب التفعيل</button></div>";
  var b=document.getElementById("aiFloosOpen");
  if(b)b.onclick=function(){var t=document.querySelector('.tabs button[data-tab="flos"]');if(t)t.click();window.scrollTo({top:0,behavior:"smooth"})};
 }else if(!locked&&sec&&sec.dataset.floosLocked){
  delete sec.dataset.floosLocked;sec.innerHTML=sec.dataset.floosHtml||sec.innerHTML;
  /* إعادة ربط أزرار الشات بعد رجوع المحتوى */
  var send=document.getElementById("aiSend");if(send)send.onclick=sendAi;
 }
 document.querySelectorAll(".tabs button").forEach(function(b){b.classList.toggle("active",b.dataset.tab==="assistant")});
 document.querySelectorAll("[data-shell-tab]").forEach(function(b){b.classList.toggle("active",b.dataset.shellTab==="assistant")});
 ["exams","upload","messages","results","mistakes","suggest","library","flos"].forEach(function(t){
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

/* توجيه نية الشات: التحية والكلام العادي يترد عليه طبيعي قبل بحث المكتبة،
   والمكتبة بتتفتح بس لما السؤال فعلًا عن معنى/تحويل/قانون/نصيحة. */
function normAr(x){
 return String(x||"").toLowerCase()
  .replace(/[ً-ٰٟ]/g,"")
  .replace(/[إأآ]/g,"ا").replace(/ى/g,"ي").replace(/ة/g,"ه").replace(/ؤ/g,"و").replace(/ئ/g,"ي")
  .replace(/[؟?،,.!؛;:()"«»]/g," ").replace(/\s+/g," ").trim();
}
function arTokens(x){
 return normAr(x).split(" ").filter(Boolean).map(function(w){
  return w.replace(/^(وال|فال|بال|كال|لل|ال)/,"");
 });
}
function smallTalkAnswer(q){
 var t=normAr(q);
 var core=t.replace(/\b(يا|مساعد|ذكي|بوت|حبيبي|صديقي)\b/g," ").replace(/\s+/g," ").trim();
 if(/^(السلام عليكم|سلام عليكم|وعليكم السلام)( ورحمه الله( وبركاته)?)?$/.test(core))
  return "وعليكم السلام ورحمة الله وبركاته 👋 أهلًا بيك! اسألني في المذاكرة أو أي سؤال، وأنا أجاوبك على طول.";
 if(/^(اهلا|اهلين|مرحبا|هاي|هلا|صباح الخير|مساء الخير|صباح النور|مساء النور)( بيك| وسهلا)?$/.test(core))
  return "أهلًا وسهلًا بيك 👋 عامل إيه؟ اسألني اللي تحبه في المذاكرة أو غيرها.";
 if(/^(ازيك|ازيكم|عامل ايه|عامله ايه|اخبارك|اخبارك ايه|ايه الاخبار|كيف حالك|كيفك|شلونك)( النهارده| انهارده)?$/.test(core))
  return "تمام الحمد لله 😊 أنا جاهز أساعدك. انت عامل إيه؟ تحب نسأل في إيه النهارده؟";
 if(/^(شكرا|متشكر|مشكور|تسلم|تسلم ايدك|جزاك الله خيرا|الف شكر|شكرا ليك|شكرا جدا)$/.test(core))
  return "العفو، على إيه 😊 أنا موجود لو احتجت أي حاجة تانية.";
 if(/^(مع السلامه|سلام|باي|اشوفك بعدين|تصبح على خير)$/.test(core))
  return "مع السلامة 👋 بالتوفيق، وارجع لي أي وقت تحتاج مساعدة.";
 if(/^(تمام|ماشي|اوك|اوكي|حاضر|فهمت|ايوه|اه|لا|طيب)$/.test(core))
  return "تمام 👍 تحب أساعدك في إيه دلوقتي؟";
 if(/^(انت مين|اسمك ايه|انت ايه|بتعمل ايه|تقدر تعمل ايه|ممكن تساعدني في ايه)$/.test(core))
  return "أنا المساعد الذكي بتاع منصة امتحانات المهندس احمد ابو العز 🤖 أقدر أشرح دروس، أترجم كلمات، أحول وحدات، وأدي نصايح تمريض ومذاكرة. جرّب تسألني: «ازاي أحول 5 كيلومتر لميل؟»";
 return null;
}
function fmtNum(v){return Math.round(v*1e8)/1e8}
async function libraryAnswer(q){
 if(smallTalkAnswer(q))return null;
 var t=q.toLowerCase();
 var qTokens=arTokens(q);
 for(var i=0;i<NURSING_TIPS.length;i++){
  var topicTokens=arTokens(NURSING_TIPS[i][0]);
  var topicHit=topicTokens.every(function(w){return qTokens.indexOf(w)>=0});
  if(topicHit&&(/نصيحة|نصايح|نصائح|تمريض|ممرض|ازاي|إزاي|كيف|اعمل ايه/.test(t)||qTokens.length<=3))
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
 /* مطابقة وحدات ككلمات كاملة (مع ل/ب الملزوقة زي «لميل») عشان «متر»
    ما تتاخدش من جوه «كيلومتر»، وترتيب الذكر يحدد من/إلى. */
 function unitHits(){
  var units={};
  conv.forEach(function(e){
   [e.data.from,e.data.to].forEach(function(u){
    var name=String(u[0]||u);units[name]={name:name,factor:u[1],kind:e.kind,group:e.data.group};
   });
  });
  var hits=[];
  Object.keys(units).forEach(function(name){
   var nameTokens=arTokens(name);
   for(var i=0;i+nameTokens.length<=qTokens.length;i++){
    var ok=true;
    for(var j=0;j<nameTokens.length;j++){
     var tok=qTokens[i+j];
     if(j===0)tok=tok.replace(/^[لب]/,"");
     if(tok!==nameTokens[j]){ok=false;break}
    }
    if(ok){hits.push({unit:units[name],at:i,len:nameTokens.length});break}
   }
  });
  /* الأطول يكسب عند نفس الموضع (ميل بحري قبل ميل)، وشيل المتداخل */
  hits.sort(function(a,b){return a.at-b.at||b.len-a.len});
  var picked=[];
  hits.forEach(function(h){
   var overlap=picked.some(function(x){return h.at<x.at+x.len&&x.at<h.at+h.len});
   if(!overlap&&!picked.some(function(x){return x.unit.name===h.unit.name}))picked.push(h);
  });
  return picked;
 }
 var hits=unitHits();
 if(hits.length>=2&&/حول|تحويل|يساوي|كام|ازاي|إزاي|في|الي|إلى|ل/.test(t)){
  var fromU=hits[0].unit,toU=hits[1].unit,out,steps="";
  if(fromU.kind==="temp"||toU.kind==="temp"){
   var c=fromU.name==="درجة مئوية"?num:fromU.name==="فهرنهايت"?(num-32)*5/9:num-273.15;
   out=toU.name==="درجة مئوية"?c:toU.name==="فهرنهايت"?c*9/5+32:c+273.15;
   steps="بنحول الأول لدرجة مئوية وبعدين للوحدة المطلوبة.";
  }else{
   out=num*fromU.factor/toU.factor;
   steps="الخطوات: "+fmtNum(num)+" "+fromU.name+" × "+fmtNum(fromU.factor)+
    " = "+fmtNum(num*fromU.factor)+" (بالوحدة الأساسية)، وبعدين ÷ "+fmtNum(toU.factor)+
    " = "+fmtNum(out)+" "+toU.name+".";
  }
  return "🔄 "+fmtNum(num)+" "+fromU.name+" = "+fmtNum(out)+" "+toU.name+
   " (تقريبًا "+(Math.round(out*100)/100)+" "+toU.name+")\n"+steps;
 }
 /* بحث عام في المكتبة: بس بنية واضحة (معنى/ترجمة/قانون/مصطلح…)
    أو مصطلح لوحده، وبمطابقة كلمات كاملة مش أجزاء كلمات. */
 var intent=/معنى|يعني ايه|ترجم|ترجمة|كلمة|مصطلح|قانون|اشرح|شرح|ايه هو|ايه هي|ما هو|ما هي|عاصمة|رمز|اختصار|تعريف|بالانجليزي|بالعربي|nursing|meaning|translate|formula|law/.test(normAr(q));
 var stop=["ازاي","ايه","ما","معني","يعني","اشرح","شرح","قانون","كلمة","ترجم","ترجمة","حول","تحويل","السلام","عليكم","ازيك","شكرا","لو","سمحت","من","فضلك","عاوز","عايز","ممكن","قولي","هو","هي","في","على","عن","الى","ل","ب","ده","دي","كده","او","ولا","مع","بعد","قبل","عند","لما","كل","اي","حاجة","سؤال"];
 var words=qTokens.filter(function(w){return w.length>2&&stop.indexOf(w)<0});
 if(!words.length)return null;
 if(!intent&&words.length>2)return null;
 var scored=[];
 lib.entries.forEach(function(e){
  if(e.kind==="convert"||e.kind==="temp")return;
  var hayText=(e.title+" "+(e.sub||"")+" "+(e.data&&(e.data.q||""))+" "+(e.data&&(e.data.a||""))+" "+
   (e.data&&(e.data.text||"")));
  var hayTokens=arTokens(hayText);
  var titleTokens=arTokens(e.title+" "+(e.data&&(e.data.q||"")));
  var score=0,exact=0;
  words.forEach(function(w){
   if(hayTokens.indexOf(w)>=0){score+=w.length;exact++}
   if(titleTokens.indexOf(w)>=0)score+=6;
  });
  if(exact&&score>=4)scored.push({e:e,score:score,exact:exact});
 });
 scored.sort(function(a,b){return b.score-a.score});
 if(!scored.length)return null;
 /* من غير نية واضحة لازم المصطلح نفسه يكون عنوان/سؤال البطاقة */
 if(!intent){
  var topE=scored[0].e;
  var topTokens=arTokens(topE.title+" "+(topE.data&&(topE.data.q||""))+" "+(topE.data&&(topE.data.a||"")));
  if(!words.every(function(w){return topTokens.indexOf(w)>=0}))return null;
 }
 var top=scored.slice(0,3).map(function(x){
  var e=x.e;
  if(e.kind==="flash")return "• "+e.data.q+" ← "+e.data.a;
  if(e.kind==="formula")return "• "+e.title+": "+e.data.text;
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
function cleanAiText(txt){
 /* ما نعرضش أبدًا نص خطأ/كوتا خام من الخدمة */
 var t=String(txt||"").replace(/<[^>]+>/g," ")
  .replace(/&quot;/g,'"').replace(/&amp;/g,"&").replace(/&#39;|&apos;/g,"'")
  .replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&nbsp;/g," ")
  .replace(/\s+/g," ").trim();
 if(/free limit|quota|payment required|api key|rate.?limit|too many requests|unauthorized/i.test(t))return "";
 return t;
}
function sleepAi(ms){return new Promise(function(r){setTimeout(r,ms)})}
async function pollinationsOnce(messages,timeoutMs){
 var ctrl=new AbortController(),timer=setTimeout(function(){ctrl.abort()},timeoutMs);
 try{
  var res=await fetch("https://text.pollinations.ai/openai",{method:"POST",
   headers:{"Content-Type":"application/json"},signal:ctrl.signal,
   body:JSON.stringify({model:"openai-fast",messages:messages})});
  var raw=await res.text(),data=null;
  try{data=JSON.parse(raw)}catch(e){}
  if(res.ok&&data){
   var ans=cleanAiText(data.choices&&data.choices[0]&&data.choices[0].message&&data.choices[0].message.content);
   if(ans)return {answer:ans};
   return {retry:true};
  }
  var msg=String((data&&data.error&&data.error.message)||raw||"");
  /* حد مجاني يومي/كوتا: إعادة المحاولة مش هتفيد، نروح للبديل على طول */
  if(res.status===402||/free limit|quota/i.test(msg))return {quota:true};
  if(res.status===429||res.status>=500)return {retry:true};
  return {};
 }catch(e){return {retry:true}}
 finally{clearTimeout(timer)}
}
async function pollinationsAnswer(q){
 var messages=[{role:"system",content:"انت مساعد ذكي في منصة امتحانات المهندس احمد ابو العز. جاوب بالعربي المصري البسيط وباختصار مفيد، وساعد في المذاكرة والأسئلة العامة. لو مش متأكد قول كده."}]
  .concat(aiHistory);
 var delays=[0,1800,4500];
 for(var i=0;i<delays.length;i++){
  if(delays[i])await sleepAi(delays[i]);
  var r=await pollinationsOnce(messages,i===0?30000:20000);
  if(r.answer)return r.answer+"\n\n🌐 (المعلومة دي مش في المكتبة، جبتها من النت)";
  if(r.quota||!r.retry)return null;
 }
 return null;
}
async function wikiAi(q){
 /* نشيل كلمات السؤال عشان بحث ويكيبيديا يلاقي الموضوع نفسه */
 var query=q.replace(/ايه|إيه|ما هو|ما هي|من هو|من هي|اشرح|شرح|يعني|عرف|تعريف|ازاي|إزاي|ليه|امتى|فين|كام|هل|لو سمحت|من فضلك|قولي|عاوز|عايز/g," ")
  .replace(/[؟?!.،,]/g," ").replace(/\s+/g," ").trim()||q;
 var langs=["ar","en"];
 for(var li=0;li<langs.length;li++){
  try{
   var lang=langs[li];
   var res=await fetch("https://"+lang+".wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=3&srsearch="+encodeURIComponent(query.slice(0,120)));
   if(!res.ok)continue;
   var data=await res.json(),hits=((data.query||{}).search||[]);
   if(!hits.length)continue;
   /* ملخص المقالة الأولى أنضف من مقتطفات البحث */
   var title=hits[0].title,extract="";
   try{
    var sres=await fetch("https://"+lang+".wikipedia.org/api/rest_v1/page/summary/"+encodeURIComponent(title));
    if(sres.ok){var sdata=await sres.json();extract=cleanAiText(sdata.extract)}
   }catch(e){}
   var body=extract?("• "+title+": "+extract.slice(0,700)):
    hits.map(function(h){return "• "+h.title+": "+cleanAiText(h.snippet)}).filter(function(x){return x.length>4}).join("\n");
   if(!cleanAiText(body))continue;
   return body+"\n\n📖 (جبت لك دي من ويكيبيديا على طول، جرّب تسألني تاني بعد شوية لو عاوز شرح أبسط)";
  }catch(e){}
 }
 return null;
}
async function sendAi(){
 if(window.__floosCanUse&&!window.__floosCanUse("assistant")){openAssistant();return}
 var input=document.getElementById("aiInput"),q=input.value.trim();
 if(!q)return;
 input.value="";addAiMsg("me",q);
 aiHistory.push({role:"user",content:q});aiHistory=aiHistory.slice(-8);
 var local=smallTalkAnswer(q)||localAiAnswer(q);
 if(local){addAiMsg("bot",local);aiHistory.push({role:"assistant",content:local});speakAi(local);return}
 var wait=addAiMsg("bot","بفكّر… 🤔");
 try{
  var libAns=await libraryAnswer(q);
  if(libAns){wait.textContent=libAns;aiHistory.push({role:"assistant",content:libAns});
   speakAi(libAns);document.getElementById("aiChat").scrollTop=1e9;return}
 }catch(e){}
 var answer=await pollinationsAnswer(q);
 if(!answer)answer=await wikiAi(q);
 if(!answer)answer="معرفتش أوصل لإجابة دلوقتي 🙏 جرّب تسألني تاني بعد شوية بصيغة أبسط، أو اسأل عن مصطلح/تحويل وهجاوبك من المكتبة على طول.";
 wait.textContent=answer;
 aiHistory.push({role:"assistant",content:answer});aiHistory=aiHistory.slice(-8);
 speakAi(answer);
 document.getElementById("aiChat").scrollTop=1e9;
}
ensureLibraryTab();ensureAssistantTab();
new MutationObserver(function(){ensureLibraryTab();ensureAssistantTab()}).observe(document.body,{childList:true,subtree:false});
window.ExamApp={openLibrary:openLibrary,openAssistant:openAssistant,smallTalkAnswer:smallTalkAnswer,libraryAnswer:libraryAnswer};
})();
