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
 sec.innerHTML="<h2>📚 المكتبة والأدوات</h2>"+
  "<p class='lib-count' id='libCount'>بنجهّز المكتبة…</p>"+
  "<p class='muted small' style='text-align:center'>محولات وقواميس طبية وإنجليزية وصيغ وتدريبات وأدوات مذاكرة — دور على أي ميزة واشتغل بيها على طول.</p>"+
  "<input id='libSearch' type='search' placeholder='🔍 دور في المكتبة كلها…'>"+
  "<div class='lib-chips' id='libChips'></div>"+
  "<div id='libPanel' class='hidden'></div>"+
  "<p class='muted small' id='libShowing'></p>"+
  "<div class='lib-grid' id='libGrid'></div>"+
  "<div style='height:12px'></div><button type='button' id='libMore' class='ghost' style='width:100%'>عرض المزيد</button>";
 var results=document.getElementById("tab-results");
 app.insertBefore(sec,results||null);
 var tabs=document.querySelector(".tabs");
 if(tabs){var b=document.createElement("button");b.dataset.tab="library";b.textContent="📚 المكتبة والأدوات";
  tabs.appendChild(b);b.onclick=function(){openLibrary()}}
 var side=document.querySelector(".dulms-shell-side nav");
 if(side){var sb=document.createElement("button");sb.type="button";sb.dataset.shellTab="library";
  sb.innerHTML="📚 المكتبة والأدوات <small>Library & Tools</small>";side.appendChild(sb);
  sb.onclick=function(){openLibrary();window.scrollTo({top:0,behavior:"smooth"})}}
}
var libLoaded=false;
function openLibrary(){
 ensureLibraryTab();
 document.querySelectorAll(".tabs button").forEach(function(b){b.classList.toggle("active",b.dataset.tab==="library")});
 document.querySelectorAll("[data-shell-tab]").forEach(function(b){b.classList.toggle("active",b.dataset.shellTab==="library")});
 ["exams","upload","messages","audio","results","suggest"].forEach(function(t){
  var el=document.getElementById("tab-"+t);if(el)el.classList.add("hidden")});
 document.getElementById("tab-library").classList.remove("hidden");
 syncBottom("library");
 if(libLoaded)return;libLoaded=true;
 var s=document.createElement("script");s.src="library.js?v=1";
 s.onload=function(){if(window.ExamLibrary)window.ExamLibrary.mount()};
 s.onerror=function(){libLoaded=false;document.getElementById("libCount").textContent="المكتبة ما اتحملتش، اتأكد من النت وجرّب تاني"};
 document.head.appendChild(s);
}
document.addEventListener("click",function(e){
 var b=e.target.closest&&e.target.closest(".tabs button,[data-shell-tab]");
 if(b&&(b.dataset.tab||b.dataset.shellTab)!=="library"){
  var lib=document.getElementById("tab-library");if(lib)lib.classList.add("hidden");
  syncBottom(b.dataset.tab||b.dataset.shellTab);
 }
},true);
/* تنقل سفلي للموبايل */
var bottomItems=[["exams","📝","الامتحانات"],["library","📚","المكتبة"],["upload","📤","رفع ملف"],["results","🏆","نتايجي"],["suggest","💡","اقتراح"]];
var bottom=document.createElement("nav");bottom.className="bottom-nav";bottom.setAttribute("aria-label","تنقل البرنامج");
bottom.innerHTML=bottomItems.map(function(x){return '<button type="button" data-bottom="'+x[0]+'"><span>'+x[1]+"</span>"+x[2]+"</button>"}).join("");
document.body.appendChild(bottom);
function syncBottom(name){bottom.querySelectorAll("[data-bottom]").forEach(function(b){b.classList.toggle("active",b.dataset.bottom===name)})}
bottom.querySelectorAll("[data-bottom]").forEach(function(b){b.onclick=function(){
 if(b.dataset.bottom==="library"){openLibrary();window.scrollTo({top:0,behavior:"smooth"});return}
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
ensureLibraryTab();
new MutationObserver(ensureLibraryTab).observe(document.body,{childList:true,subtree:false});
window.ExamApp={openLibrary:openLibrary};
})();
