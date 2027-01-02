/* صفحة الطلبة v2 — منفصلة تمامًا، بلا أي رابط لصفحة الإدارة */
(function () {
  "use strict";
  var L = window.ExamLogic;
  var me = null;              // {uid, name, universityId, level, blocked, sessionVersion}
  var settings = L.defaultSettings();
  try {
    var cachedFloos = JSON.parse(localStorage.getItem("examFloosSettings") || "null");
    if (cachedFloos) settings = L.normalizeSettings(Object.assign({}, settings, cachedFloos));
  } catch (e) {}
  var floosCards = [], floosRequests = {}, floosEntitlements = {};
  var floosAccessFeatures = {}, floosAccessAttempts = null;
  /* مصدرين للصلاحية: خلاصة التفعيل وبطاقات التفعيل نفسها. البطاقة المفعّلة
     هي الإثبات، فلو الخلاصة فاضية/اتأخرت/اترفضت كتابتها الطالب ما يرجعش
     لشاشة القفل وهو مفعّل. */
  var floosDocFeatures = {}, floosDocAttempts = null;
  var floosEntFeatures = {}, floosEntAttempts = null, floosEntKnown = false;
  function floosRecomputeAccess() {
    var f = {};
    [floosDocFeatures, floosEntFeatures].forEach(function (src) {
      Object.keys(src || {}).forEach(function (k) { if (src[k] === true) f[k] = true; });
    });
    floosAccessFeatures = f;
    floosAccessAttempts = L.floosHighestAttempts([floosDocAttempts, floosEntAttempts]);
  }
  function floosApplyEntitlements(entList) {
    var mine = (entList || []).filter(function (e) {
      return e && me && String(e.universityId || "") === String(me.universityId || "");
    });
    if (!mine.length) return false; /* مفيش دليل: ما نمسحش صلاحية موجودة */
    var newest = {};
    mine.forEach(function (e) {
      var old = newest[e.cardId];
      if (!old || floosDocTime(e) > floosDocTime(old) ||
          (floosDocTime(e) === floosDocTime(old) && e.active === true)) newest[e.cardId] = e;
    });
    var active = Object.keys(newest).map(function (k) { return newest[k]; })
      .filter(function (e) { return e.active === true; });
    var expected = L.floosAccessFromEntitlements(active);
    floosEntFeatures = expected.features; floosEntAttempts = expected.attemptsLimit;
    floosEntKnown = true; floosRecomputeAccess();
    return true;
  }
  function floosLandingTab() {
    if (floosCanUse("upload") && !floosCanUse("examsOthers")) return "upload";
    if (floosCanUse("examsOwn") || floosCanUse("examsOthers")) return "exams";
    if (floosCanUse("upload")) return "upload";
    return "flos";
  }
  var floosUnsubs = [], floosSubscribedUid = "", floosStateReady = false;
  var floosDiag = { stage: "", code: "" }; /* آخر مرحلة فشل: تظهر في رسالة الامتحانات */
  /* خلاصة التفعيل مربوطة برقم الجامعة مش الـuid: الـuid بيتغير مع الخروج
     والدخول أو تسجيل الإدارة بجوجل، فخلاصة على الـuid القديم كانت تخلي
     القواعد ترفض تحميل الامتحانات رغم البطاقة مفعّلة. */
  function floosAccessDocId() {
    return String((me && me.universityId) || (me && me.uid) || "");
  }
  var floosLastSignature = "", appEntered = false, floosJustFinishedResultId = "";
  var settingsReadyResolve = null;
  var settingsReady = new Promise(function (resolve) { settingsReadyResolve = resolve; });
  var exams = [];
  var myResults = [];
  var pickedFile = null;
  var currentExam = null, answers = [], qIndex = 0, examPhase = "objective", flaggedQuestions = {}, timerId = null, secondsLeft = 0, durationMinutes = 30;
  var examDeadlineAtMs = 0, examStartedAtMs = 0;
  var examLocked = false, examSubmitting = false, examSubmitted = false;
  var examsSubscribed = false;
  var examsLoadedOnce = false;
  var sharedExamId = "";
  try { sharedExamId = new URLSearchParams(location.search).get("exam") || ""; } catch (e) {}
  var sharedExamHandled = false, sharedExamOpening = false;
  var inExam = false;
  var unsubs = [];
  var messagesById = {};
  var allMessagesById = {}, privateMessagesById = {};
  var messagesReady = { all: false, student: false };
  var messageQueue = [], activeMessage = null;
  var audioLinks = [], playingEmbedId = "", audioFallbackTimer = null, audioListSignature = "";
  var introAudioItem = { id: "default-quran-intro", title: "قرآن" };
  var introGestureStarted = false, introManuallyStopped = false;
  var submittedExamIds = [];
  var submittedCountsByExamId = {};
  var mandatoryAttemptsByExamId = {};
  var mandatoryAttemptsLoaded = false;
  var currentAttempt = null;
  var expiringAttemptIds = {};
  var scheduleWakeTimer = null;
  var announceIndex = 0, announceKnownIds = null, announceCurrentId = "";
  var LETTERS = window.ExamParser.LETTERS;
  function storedQuestion(q) {
    var out = { text: q.text, choices: q.choices || [] };
    if (q.type) out.type = q.type;
    if (q.marks) out.marks = q.marks;
    if (q.number) out.number = q.number;
    if (q.choiceLabels) out.choiceLabels = q.choiceLabels;
    if (q.section) out.section = q.section;
    if (q.modelAnswer) out.modelAnswer = String(q.modelAnswer).slice(0, 4000);
    if (typeof q.image === "string" && /^data:image\//.test(q.image)) out.image = q.image;
    return out;
  }
  function questionDir(q) { return window.ExamParser.textDirection(q && q.text); }
  /* ترتيب الامتحان وترقيمه: 1 اختياري، 2 صح/غلط، 3 مقالي، والترقيم
     ورا بعضه من غير ما يرجع لواحد عند تغيير النوع. */
  function orderedIndices(questions, kind) {
    return L.orderedQuestionIndices(questions || [], kind);
  }
  function questionNumber(q, i, all) {
    if (q && Number(q.__displayNumber) > 0) return Number(q.__displayNumber);
    var list = Array.isArray(all) && all.length ? all : null;
    if (!list) return i + 1;
    var pos = orderedIndices(list).indexOf(i);
    return pos >= 0 ? pos + 1 : i + 1;
  }
  function questionKindLabel(kind) {
    return kind === "mcq" ? "اختياري" : kind === "tf" ? "صح/غلط"
      : kind === "essay" ? "مقالي" : "كل الأنواع";
  }
  /* أسئلة مختارة من الامتحان الكامل مع رقمها في الترقيم المتتابع:
     نطاق 20–40 يفضل باين 20 لحد 40، ولو نوع واحد بس فالترقيم جوه النوع. */
  function selectedQuestionsFromIndices(fullQuestions, indices, kind) {
    var displayByOrig = {};
    orderedIndices(fullQuestions, kind).forEach(function (orig, pos) {
      displayByOrig[orig] = pos + 1;
    });
    return (indices || []).filter(function (i) { return fullQuestions[i]; })
      .map(function (i) {
        var display = displayByOrig[i] || i + 1;
        return Object.assign({}, fullQuestions[i], {
          __origIndex: i, __kind: L.questionKind(fullQuestions[i]),
          __displayNumber: display, number: display
        });
      });
  }
  function sectionHtml(q, prev) {
    return q && q.section && q.section !== (prev && prev.section)
      ? '<div class="question-section" dir="' + window.ExamParser.textDirection(q.section) +
        '">' + window.ExamParser.formatMathHtml(q.section) + "</div>" : "";
  }
  /* عرض الأسئلة بشكل DULMS زي ملف Math3: كارت أزرق فاتح + عمود بيانات */
  function dulmsCardHtml(q, i, prev, choicesHtml, statusText, interactive, all) {
    var dir = questionDir(q);
    /* صح/غلط سؤال عادي مرقم زي الباقي: مفيش مستطيل عنوان لجزء
       True/False يلخبط الطالب، وباقي عناوين الأقسام زي ما هي. */
    var isTfSection = q && /true\s*(?:\/|or|and|&)?\s*false|صح\s*(?:\/|و)\s*(?:خطأ|غلط)/i
      .test(String(q.section || ""));
    var section = q && q.section && !isTfSection && q.section !== (prev && prev.section)
      ? '<div class="dulms-section" dir="' + window.ExamParser.textDirection(q.section) + '">' +
        window.ExamParser.formatMathHtml(q.section) + "</div>" : "";
    return '<div class="dulms-q" id="dulms-q-' + i + '">' +
      '<div class="dulms-meta">Question: <b>' + questionNumber(q, i, all) + "</b><br>" +
      'Staus: <b data-dulms-status="' + i + '">' + esc(statusText || "Not Answered") + "</b>" +
      (interactive
        ? '<button type="button" class="dulms-flag" data-dulms-flag="' + i + '">⚐ Flag Question</button>' +
          '<button type="button" class="dulms-report" data-dulms-report="' + i + '">🗑 Report Question</button>'
        : '<span>⚐ Flag Question</span><br>🗑 Report Question') +
      '</div><div class="dulms-body" dir="' + dir + '">' + section +
      '<div class="dulms-pr">' + window.ExamParser.formatMathHtml(q.text) + "</div>" +
      (q.image && /^data:image\//.test(q.image)
        ? '<div class="dulms-fig"><img src="' + q.image + '" alt="صورة السؤال" loading="lazy"></div>' : "") +
      '<div class="dulms-pl">' + (q.type === "essay" ? "اكتب إجابتك في المجال اللي تحت" : "Select only one") + '</div>' + choicesHtml + "</div></div>";
  }
  function reviewQuestionHtml(q, i, prev, choicesHtml, all) {
    return dulmsCardHtml(q, i, prev, choicesHtml, "Answered", false, all);
  }
  function choiceHtml(q, c, ci, cls, suffix) {
    var dir = window.ExamParser.textDirection((q && q.text || "") + " " + c);
    var picked = /correct|wrong/.test(cls || "");
    return '<div class="dulms-o' + (cls || "") + (picked ? " selected" : "") + '" dir="' + dir + '">' +
      '<span class="dulms-letter">' + "abcdefgh"[ci] + '.</span><span class="dulms-radio"></span>' +
      '<span class="dulms-m">' + window.ExamParser.formatMathHtml(c) + (suffix || "") + "</span></div>";
  }

  function essayAnswerHtml(q, i, value, disabled) {
    return '<textarea class="essay-answer" data-essay="' + i + '" rows="5" ' +
      'placeholder="اكتب إجابتك هنا…" dir="auto"' + (disabled ? " disabled" : "") + ">" +
      esc(value || "") + "</textarea>";
  }
  /* ملخص/ترجمة/شرح إجابة المقالي: في المراجعة والأخطاء بس بعد التسليم،
     مش أثناء الامتحان. الإجابة النموذجية من الملف لو موجودة، ولو الامتحان
     قديم وما فيهاش، الذكاء الاصطناعي يجهز إجابة نموذجية من السؤال. */
  var essaySummaryRegistry = {}, essaySummarySeq = 0;
  function essayReviewHtml(q, i, value) {
    var id = "es" + (++essaySummarySeq);
    essaySummaryRegistry[id] = { text: q.text || "", model: q.modelAnswer || "" };
    return essayAnswerHtml(q, i, value, true) +
      '<div class="essay-model-box" dir="rtl" style="margin-top:10px;padding:12px;border:1px solid #b7d7ea;border-radius:12px;background:#f2f9fd;color:#123">' +
      '<b>📝 ملخص إجابة المقالي وترجمتها وشرحها</b>' +
      (q.modelAnswer ? '<p style="white-space:pre-wrap"><b>الإجابة النموذجية من الملف:</b> ' + esc(q.modelAnswer) + '</p>' : '') +
      '<button type="button" class="btn" data-essay-summary="' + id + '">اعمل الملخص والترجمة والشرح المبسط</button>' +
      '<div data-essay-summary-out="' + id + '" style="white-space:pre-wrap;margin-top:8px"></div></div>';
  }
  document.addEventListener("click", async function (e) {
    var btn = e.target && e.target.closest && e.target.closest("[data-essay-summary]");
    if (!btn) return;
    var id = btn.getAttribute("data-essay-summary"), item = essaySummaryRegistry[id];
    var out = document.querySelector('[data-essay-summary-out="' + id + '"]');
    if (!item || !out) return;
    var cacheKey = "essaySummary:" + btoa(unescape(encodeURIComponent(item.text + "|" + item.model))).slice(0, 180);
    try { var cached = localStorage.getItem(cacheKey); if (cached) { out.textContent = cached; return; } } catch (err) {}
    btn.disabled = true; out.textContent = "بنجهز الملخص والترجمة والشرح…";
    try {
      var prompt = "انت مدرس بيشرح لطالب مصري ببساطة. السؤال المقالي:\n" + item.text +
        (item.model ? "\n\nالإجابة النموذجية من الملف:\n" + item.model : "\n\nمفيش إجابة نموذجية محفوظة، جهز إجابة نموذجية صحيحة من السؤال نفسه.") +
        "\n\nاكتب بالعربي المصري البسيط وبنفس الترتيب ده بالظبط:\nملخص الإجابة:\n- النقط الأساسية بس في سطور قصيرة.\nالترجمة:\n- ترجم السؤال والإجابة النموذجية للعربي لو بالإنجليزي، ولو بالعربي اكتب معناها ببساطة.\nشرح مبسط:\n- اشرح الفكرة خطوة خطوة كأن الطالب بيسمعها أول مرة، وحافظ على الأرقام والرموز والوحدات زي ما هي. ما تزودش معلومة مش متأكد منها.";
      var ctrl = new AbortController(), timer = setTimeout(function () { ctrl.abort(); }, 45000);
      var res = await fetch("https://text.pollinations.ai/openai", { method: "POST", signal: ctrl.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "openai-fast", messages: [{ role: "user", content: prompt }] }) });
      clearTimeout(timer);
      if (!res.ok) throw new Error("ai-" + res.status);
      var data = await res.json();
      var text = String((((data.choices || [])[0] || {}).message || {}).content || "").trim();
      if (!text || /quota|rate.?limit|api.?key/i.test(text)) throw new Error("ai-quota");
      out.textContent = text;
      try { localStorage.setItem(cacheKey, text); } catch (err) {}
    } catch (err) {
      out.textContent = "معرفناش نجهز الملخص دلوقتي (ممكن حد الذكاء الاصطناعي اليومي خلص). دوس تاني بعد شوية." +
        (item.model ? "\nالإجابة النموذجية من الملف ظاهرة فوق لحد ما الملخص يجهز." : "");
    } finally { btn.disabled = false; }
  });
  function phaseIndices() {
    if (!currentExam) return [];
    return currentExam.questions.map(function (q, i) { return i; })
      .filter(function (i) {
        return examPhase === "essay"
          ? currentExam.questions[i].type === "essay"
          : currentExam.questions[i].type !== "essay";
      });
  }
  function isAnswered(i) {
    return typeof answers[i] === "string"
      ? answers[i].trim().length > 0 : answers[i] >= 0;
  }
  function sessionKey(uid) { return "examSessionVersion:" + uid; }
  function localSession(uid) {
    var v = localStorage.getItem(sessionKey(uid));
    return v == null ? null : Number(v);
  }
  function clearSubs() {
    unsubs.forEach(function (u) { try { u(); } catch (e) {} });
    unsubs = []; examsSubscribed = false; appEntered = false;
    if (typeof suggestionsSubscribed !== "undefined") suggestionsSubscribed = false;
    if (typeof audioSubscribed !== "undefined") audioSubscribed = false;
  }

  /* ---------- الدخول ---------- */
  $("studentName").value = localStorage.getItem("examStudentName") || "";
  $("universityId").value = localStorage.getItem("examUniversityId") || "";
  var pendingPhotoData = "";
  function extraProfileKey(id) { return "examStudentProfile:" + String(id || ""); }
  function loadExtraProfile(id) {
    try { return JSON.parse(localStorage.getItem(extraProfileKey(id)) || "null") || {}; }
    catch (e) { return {}; }
  }
  function saveExtraProfile(id, extra) {
    try { localStorage.setItem(extraProfileKey(id), JSON.stringify(extra)); } catch (e) {}
  }
  /* ---------- الدخول التلقائي: سجّل مرة واحدة وادخل على طول بعد كده ----------
     البيانات بتتحفظ على الجهاز (localStorage + نسخة احتياطية IndexedDB)،
     وفورم الدخول ما بتظهرش تاني غير أول مرة أو بعد تسجيل خروج صريح. */
  var SAVED_STUDENT_KEY = "examSavedStudent";
  var AUTO_LOGIN_OFF_KEY = "examAutoLoginOff";
  var autoLoginRunning = false;
  function autoLoginOff() {
    try { return localStorage.getItem(AUTO_LOGIN_OFF_KEY) === "1"; } catch (e) { return false; }
  }
  function idbAutoLogin(mode, value) {
    return new Promise(function (resolve) {
      try {
        if (!window.indexedDB) return resolve(null);
        var req = indexedDB.open("examAppAutoLogin", 1);
        req.onupgradeneeded = function () { req.result.createObjectStore("kv"); };
        req.onerror = function () { resolve(null); };
        req.onsuccess = function () {
          try {
            var store = req.result.transaction("kv", mode === "get" ? "readonly" : "readwrite").objectStore("kv");
            var op = mode === "get" ? store.get("student")
              : mode === "put" ? store.put(value, "student") : store.delete("student");
            op.onsuccess = function () { resolve(op.result || null); };
            op.onerror = function () { resolve(null); };
          } catch (e) { resolve(null); }
        };
      } catch (e) { resolve(null); }
    });
  }
  function normalizeSaved(s) {
    if (!s || !String(s.name || "").trim() || !String(s.universityId || "").trim()) return null;
    var extra = s.extra || loadExtraProfile(s.universityId);
    if (!extraComplete(extra)) return null;
    return {
      uid: s.uid || "", name: String(s.name).trim(),
      universityId: String(s.universityId).trim(), level: (Number(s.level) >= 1 && Number(s.level) <= 4) ? Number(s.level) : 1,
      sessionVersion: s.sessionVersion,
      extra: {
        profileLevel: Number(extra.profileLevel), cgpa: Number(extra.cgpa),
        tph: Number(extra.tph), faculty: String(extra.faculty).trim(),
        photo: extra.photo, profileCompleted: true
      }
    };
  }
  function savedStudentLocal() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(SAVED_STUDENT_KEY) || "null"); } catch (e) {}
    if (!s) {
      /* اللي سجّلوا قبل التحديث ده: بياناتهم متخزنة بالمفاتيح القديمة */
      s = {
        name: localStorage.getItem("examStudentName") || "",
        universityId: localStorage.getItem("examUniversityId") || "",
        level: 1
      };
    }
    return normalizeSaved(s);
  }
  function rememberStudent(p) {
    var s = normalizeSaved({
      uid: p.uid, name: p.name, universityId: p.universityId, level: p.level,
      sessionVersion: p.sessionVersion,
      extra: p.extra || {
        profileLevel: p.profileLevel, cgpa: p.cgpa, tph: p.tph,
        faculty: p.faculty, photo: p.photo, profileCompleted: true
      }
    });
    if (!s) return null;
    try {
      localStorage.setItem(SAVED_STUDENT_KEY, JSON.stringify(s));
      localStorage.setItem("examStudentName", s.name);
      localStorage.setItem("examUniversityId", s.universityId);
      localStorage.setItem("examStudentLevel", String(s.level));
      localStorage.removeItem(AUTO_LOGIN_OFF_KEY);
    } catch (e) {}
    saveExtraProfile(s.universityId, s.extra);
    idbAutoLogin("put", s);
    /* نطلب من المتصفح ما يمسحش الحفظ ده من نفسه (خصوصًا البرنامج المثبّت) */
    try {
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
    } catch (e) {}
    return s;
  }
  function forgetSavedStudent() {
    try {
      localStorage.removeItem(SAVED_STUDENT_KEY);
      localStorage.removeItem("examStudentName");
      localStorage.removeItem("examUniversityId");
      localStorage.removeItem("examStudentLevel");
    } catch (e) {}
    idbAutoLogin("delete");
  }
  function showLoginForm() {
    var hide = document.getElementById("autoLoginHide");
    if (hide) hide.remove();
    $("autoLoginCard").classList.add("hidden");
    $("loginCard").classList.remove("hidden");
  }
  function showAutoLoginCard() {
    $("loginCard").classList.add("hidden");
    $("autoLoginCard").classList.remove("hidden");
  }
  /* الدخول على طول بالبيانات المتسجلة، من غير كتابة الاسم تاني.
     لو جلسة Firebase اتمسحت من الجهاز، بنرجّع الحساب من الحفظ المحلي
     ونزامنه مع Firestore؛ ولو النت قاطع بندخل بالحفظ المحلي برضه. */
  async function autoEnterSaved() {
    if (me || autoLoginRunning || autoLoginOff()) { if (autoLoginOff()) showLoginForm(); return; }
    autoLoginRunning = true;
    try {
      var saved = savedStudentLocal() || normalizeSaved(await idbAutoLogin("get"));
      if (!saved) { showLoginForm(); return; }
      rememberStudent(saved);
      showAutoLoginCard();
      var user = auth.currentUser && auth.currentUser.isAnonymous ? auth.currentUser : null;
      if (!user) {
        try { await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL); } catch (e) {}
        user = (await auth.signInAnonymously()).user;
      }
      var ref = db.collection("examAppStudents").doc(user.uid);
      var doc = await ref.get();
      var p = doc.exists ? doc.data() : null;
      if (p && String(p.universityId || "") === saved.universityId) {
        var state = L.sessionState(p, localSession(user.uid));
        if (state === "blocked") {
          try { localStorage.setItem(AUTO_LOGIN_OFF_KEY, "1"); } catch (e) {}
          await auth.signOut(); showLoginForm();
          return toast("حسابك محظور، كلّم الإدارة", true);
        }
        if (state === "kicked") {
          try { localStorage.setItem(AUTO_LOGIN_OFF_KEY, "1"); } catch (e) {}
          await auth.signOut(); showLoginForm();
          return toast("تم إخراجك من حسابك، سجّل دخول تاني", true);
        }
        if (!profileComplete(p)) {
          /* نكمّل الناقص من الحفظ المحلي بدل ما نطلب البيانات تاني */
          try { await ref.update(saved.extra); } catch (e) {}
          p = Object.assign({}, p, saved.extra);
        }
        localStorage.setItem(sessionKey(user.uid), String(L.sessionVersionOf(p)));
        me = profileOf(user.uid, p);
      } else {
        var profile = {
          uid: user.uid, name: saved.name, universityId: saved.universityId,
          level: saved.level, blocked: false,
          sessionVersion: p ? L.sessionVersionOf(p) : 1,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        };
        await ref.set(profile, { merge: true });
        try { await ref.update(saved.extra); } catch (e) {}
        localStorage.setItem(sessionKey(user.uid), String(profile.sessionVersion));
        me = profileOf(user.uid, Object.assign({}, profile, saved.extra));
      }
      rememberStudent(me);
      showApp();
    } catch (e) {
      /* النت قاطع أو Firebase مش بيرد: ندخل بالبيانات المتسجلة على الجهاز */
      var fallback = savedStudentLocal();
      if (fallback && fallback.uid && !me) {
        me = profileOf(fallback.uid, Object.assign({}, fallback, fallback.extra));
        showApp();
        var code = String((e && e.code) || "");
        if (!navigator.onLine || /unavailable|network|offline/i.test(code)) {
          toast("دخلت ببياناتك المتسجلة، بس النت مش واصل دلوقتي", true);
        } else {
          toast("دخلت ببياناتك المتسجلة، والمزامنة هتكمل لوحدها");
        }
      } else if (!me) {
        showLoginForm();
      }
    } finally { autoLoginRunning = false; }
  }
  function showPhotoPreview(src) {
    var img = $("studentPhotoPreview"); img.src = src; img.classList.remove("hidden");
  }
  (function prefillExtra() {
    var ex = loadExtraProfile($("universityId").value.trim());
    if (ex.profileLevel) $("profileLevel").value = ex.profileLevel;
    if (ex.cgpa !== undefined && ex.cgpa !== "") $("studentCgpa").value = ex.cgpa;
    if (ex.tph !== undefined && ex.tph !== "") $("studentTph").value = ex.tph;
    if (ex.faculty) $("studentFaculty").value = ex.faculty;
    if (ex.photo) { pendingPhotoData = ex.photo; showPhotoPreview(ex.photo); }
  })();
  $("studentPhoto").onchange = function () {
    var file = this.files && this.files[0]; if (!file) return;
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function () {
      var scale = Math.min(1, 320 / Math.max(img.width, img.height));
      var c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * scale));
      c.height = Math.max(1, Math.round(img.height * scale));
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      pendingPhotoData = c.toDataURL("image/jpeg", 0.82);
      URL.revokeObjectURL(url); showPhotoPreview(pendingPhotoData);
    };
    img.onerror = function () { toast("الصورة دي ما اتقرتش، جرّب صورة تانية", true); };
    img.src = url;
  };


  /* صفحة إجبارية مرة واحدة بس: الاسم + GPA (الصورة اختيارية) + عدد الساعات + الكلية.
     أول ما تكتمل وتتسجل، ما تتطلبش تاني أبدًا (مش كل يوم). */
  function extraComplete(ex) {
    ex = ex || {};
    return Number.isInteger(Number(ex.profileLevel)) && Number(ex.profileLevel) >= 1 && Number(ex.profileLevel) <= 10 &&
      ex.cgpa !== undefined && ex.cgpa !== "" && Number(ex.cgpa) >= 0 && Number(ex.cgpa) <= 5 &&
      ex.tph !== undefined && ex.tph !== "" && Number.isInteger(Number(ex.tph)) && Number(ex.tph) >= 0 &&
      String(ex.faculty || "").trim().length >= 2;
  }
  function profileComplete(p) {
    if (!p || !String(p.name || "").trim() || !String(p.universityId || "").trim()) return false;
    var ex = loadExtraProfile(p.universityId);
    return extraComplete({
      profileLevel: p.profileLevel || ex.profileLevel, cgpa: p.cgpa !== undefined ? p.cgpa : ex.cgpa,
      tph: p.tph !== undefined ? p.tph : ex.tph, faculty: p.faculty || ex.faculty, photo: p.photo || ex.photo
    });
  }
  function refreshProfileGateUI() {
    var done = extraComplete(loadExtraProfile($("universityId").value.trim()));
    $("profileOnceFields").classList.toggle("hidden", done);
    $("profileDoneNotice").classList.toggle("hidden", !done);
    $("profileOnceNotice").classList.toggle("hidden", done);
    return done;
  }
  function showMandatoryProfile(p) {
    if (p) {
      $("studentName").value = p.name || $("studentName").value;
      $("universityId").value = p.universityId || $("universityId").value;
      var ex = loadExtraProfile(p.universityId);
      var pl = p.profileLevel || ex.profileLevel, cg = p.cgpa !== undefined ? p.cgpa : ex.cgpa;
      var tp = p.tph !== undefined ? p.tph : ex.tph, fa = p.faculty || ex.faculty, ph = p.photo || ex.photo;
      if (pl) $("profileLevel").value = pl;
      if (cg !== undefined && cg !== "") $("studentCgpa").value = cg;
      if (tp !== undefined && tp !== "") $("studentTph").value = tp;
      if (fa) $("studentFaculty").value = fa;
      if (ph) { pendingPhotoData = ph; showPhotoPreview(ph); }
    }
    $("app").classList.add("hidden");
    showLoginForm();
    $("profileOnceFields").classList.remove("hidden");
    $("profileDoneNotice").classList.add("hidden");
    $("profileOnceNotice").classList.remove("hidden");
    $("loginCard").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  $("universityId").addEventListener("input", refreshProfileGateUI);
  refreshProfileGateUI();

  auth.onAuthStateChanged(async function (user) {
    if (me) return;
    if (autoLoginOff()) { showLoginForm(); return; }
    if (!user || user.isAnonymous === false) { autoEnterSaved(); return; }
    try {
      var doc = await db.collection("examAppStudents").doc(user.uid).get();
      if (!doc.exists) { autoEnterSaved(); return; }
      var p = doc.data();
      var state = L.sessionState(p, localSession(user.uid));
      if (state === "blocked" || state === "kicked") {
        try { localStorage.setItem(AUTO_LOGIN_OFF_KEY, "1"); } catch (e) {}
        await auth.signOut(); showLoginForm();
        return toast(state === "blocked" ? "حسابك محظور، كلّم الإدارة" : "تم إخراجك من حسابك، سجّل دخول تاني", true);
      }
      if (!profileComplete(p)) {
        if (savedStudentLocal()) { autoEnterSaved(); return; }
        showMandatoryProfile(p);
        return toast("كمّل بياناتك مرة واحدة بس: اسمك والـGPA وعدد الساعات وكليتك، وبعدها مش هتتطلب تاني", true);
      }
      localStorage.setItem(sessionKey(user.uid), String(L.sessionVersionOf(p)));
      me = profileOf(user.uid, p);
      rememberStudent(me);
      showApp();
    } catch (e) { autoEnterSaved(); }
  });

  function profileOf(uid, p) {
    var ex = loadExtraProfile(p.universityId);
    return {
      uid: uid, name: p.name, universityId: p.universityId, level: (Number(p.level) >= 1 && Number(p.level) <= 4) ? Number(p.level) : 1,
      blocked: p.blocked === true, sessionVersion: L.sessionVersionOf(p),
      profileLevel: p.profileLevel || ex.profileLevel || Number(p.level) || "",
      cgpa: p.cgpa !== undefined ? p.cgpa : (ex.cgpa !== undefined ? ex.cgpa : ""),
      tph: p.tph !== undefined ? p.tph : (ex.tph !== undefined ? ex.tph : ""),
      faculty: p.faculty || ex.faculty || "",
      photo: p.photo || ex.photo || ""
    };
  }

  $("loginBtn").onclick = async function () {
    var name = $("studentName").value.trim();
    var universityId = $("universityId").value.trim();
    var level = 1; /* الفرقة اتشالت: قيمة داخلية بس */
    var err = L.validateRegistration(name, universityId, level);
    if (err) return toast(err, true);
    var extra = {
      profileLevel: Number($("profileLevel").value),
      cgpa: Number($("studentCgpa").value),
      tph: Number($("studentTph").value),
      faculty: $("studentFaculty").value.trim(),
      photo: pendingPhotoData || loadExtraProfile(universityId).photo || "",
      profileCompleted: true
    };
    var storedExtra = loadExtraProfile(universityId);
    if (extraComplete(storedExtra)) {
      /* البيانات متسجلة من قبل مرة واحدة: ما نطلبهاش تاني، نستخدم المتسجل */
      extra = Object.assign({}, storedExtra, { profileLevel: Number(storedExtra.profileLevel), cgpa: Number(storedExtra.cgpa), tph: Number(storedExtra.tph), profileCompleted: true });
    }
    if (!Number.isInteger(extra.profileLevel) || extra.profileLevel < 1 || extra.profileLevel > 10)
      return toast("اكتب الـLEVEL بتاعك", true);
    if (extra.cgpa === "" || extra.cgpa === undefined || !(Number(extra.cgpa) >= 0 && Number(extra.cgpa) <= 5))
      return toast("اكتب الـCGPA صح", true);
    if (extra.tph === "" || extra.tph === undefined || !Number.isInteger(Number(extra.tph)) || Number(extra.tph) < 0)
      return toast("اكتب عدد الساعات TPH صح", true);
    if (extra.faculty.length < 2) return toast("اكتب انت كلية إيه (FACULTY)", true);
    this.disabled = true;
    try {
      try { await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL); } catch (e) {}
      var cred = auth.currentUser && auth.currentUser.isAnonymous
        ? { user: auth.currentUser }
        : await auth.signInAnonymously();
      var ref = db.collection("examAppStudents").doc(cred.user.uid);
      var existing = await ref.get();
      var old = existing.exists ? existing.data() : {};
      if (old.blocked === true) {
        await auth.signOut();
        return toast("حسابك محظور، كلّم الإدارة", true);
      }
      var profile = {
        uid: cred.user.uid, name: name, universityId: universityId, level: level,
        blocked: false, sessionVersion: L.sessionVersionOf(old),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      };
      await ref.set(profile, { merge: true });
      saveExtraProfile(universityId, extra);
      try { await ref.update(extra); } catch (e2) {}
      localStorage.setItem(sessionKey(cred.user.uid), String(profile.sessionVersion));
      me = profileOf(cred.user.uid, Object.assign({}, profile, extra));
      rememberStudent(me);
      showApp();
    } catch (e) {
      toast("معرفناش ندخّلك، جرّب تاني", true);
    } finally { this.disabled = false; }
  };

  async function forceLogout(message, clearSaved) {
    stopAllAudio();
    stopTimer(); inExam = false; clearSubs(); clearFloosStudentSubs();
    floosAccessFeatures = {}; floosAccessAttempts = null; floosDocFeatures = {}; floosDocAttempts = null; floosEntFeatures = {}; floosEntAttempts = null; floosEntKnown = false;
    floosRequests = {}; floosEntitlements = {}; floosStateReady = false;
    hideMessageModal(); me = null;
    /* الخروج الصريح بيوقف الدخول التلقائي، وتبديل الطالب بيمسح الحفظ كمان */
    try { localStorage.setItem(AUTO_LOGIN_OFF_KEY, "1"); } catch (e) {}
    if (clearSaved) forgetSavedStudent();
    try { await auth.signOut(); } catch (e) {}
    $("app").classList.add("hidden");
    $("floosLockCard").classList.add("hidden");
    document.body.classList.remove("dulms-shell-on", "dulms-in-exam");
    $("examCard").classList.add("hidden");
    if (clearSaved) {
      $("studentName").value = ""; $("universityId").value = "";
      refreshProfileGateUI();
    }
    showLoginForm();
    if (message) toast(message, true);
  }
  $("logoutBtn").onclick = function () { forceLogout("", true); };

  /* ---------- فلوس: كل بطاقة لخاصية بسعرها ----------
     مقفولة افتراضيًا: الموقع يشتغل زي ما هو بالظبط. لما أحمد يفعّلها من
     لوحة التحكم، اللي ما فعّلش أي بطاقة يشوف شاشة القفل والبطاقات والأسعار
     ورسالة أحمد، واللي مفعّل خاصية يدخلها بس وباقي الأقسام مقفولة ببطاقتها. */
  function floosCanUse(feature) { return L.floosCanUse(settings, floosAccessFeatures, feature); }
  window.__floosCanUse = floosCanUse;
  function floosFullLock() {
    return settings.floosEnabled && !!me && !L.floosHasAnyAccess(settings, floosAccessFeatures);
  }
  function floosGateSignature() {
    return (settings.floosEnabled ? "on" : "off") + ":" +
      Object.keys(floosAccessFeatures).filter(function (k) { return floosAccessFeatures[k]; }).sort().join(",") +
      ":" + (floosAccessAttempts == null ? "" : floosAccessAttempts);
  }
  function floosPriceText(card) {
    return card && card.price != null && Number.isFinite(Number(card.price))
      ? Number(card.price).toLocaleString("ar-EG") + " جنيه" : "السعر لسه ما اتحددش";
  }
  function floosCardEntitled(card) {
    var ent = floosEntitlements[card.id];
    return !!(ent && ent.active === true);
  }
  function floosCardHtml(card) {
    var req = floosRequests[card.id];
    var entitled = floosCardEntitled(card);
    var priceSet = card.price != null && Number.isFinite(Number(card.price));
    var action = "";
    if (entitled) {
      action = '<span class="badge published">✅ مفعّلة على حسابك</span>';
    } else if (req && req.status === "pending") {
      action = '<span class="badge pending">⏳ طلبك وصل للإدارة ومستني الموافقة</span>' +
        '<button type="button" disabled>طلب إرسال الرقم السري</button>';
    } else if (req && req.status === "approved" && req.revealedCode) {
      action = '<div class="floos-code-reveal" dir="ltr">' + esc(L.formatFloosCode(req.revealedCode)) + "</div>" +
        '<p class="muted small">ده الرقم السري بتاعك للبطاقة دي. اكتبه تحت ودوس «فعّل بالرقم السري»، وهو بيشتغل مرة واحدة بس على حسابك.</p>';
    } else if (!priceSet) {
      action = '<button type="button" disabled>السعر لسه ما اتحددش</button>';
    } else {
      action = '<button type="button" data-floos-request="' + esc(card.id) + '">' +
        (req && req.status === "rejected" ? "اطلب تاني — طلب إرسال الرقم السري" : "طلب إرسال الرقم السري") + "</button>" +
        (req && req.status === "rejected"
          ? '<p class="muted small">طلبك اللي فات اترفض، تقدر تطلب تاني.</p>' : "");
    }
    return '<div class="floos-card"><h3>' + esc(card.name || "بطاقة") + "</h3>" +
      '<div class="floos-price">' + esc(floosPriceText(card)) + "</div>" +
      (card.description ? '<div class="floos-desc">' + esc(card.description) + "</div>" : "") +
      '<div class="floos-features">' + L.normalizeFloosFeatures(card.features).map(function (f) {
        return "<span>" + esc(L.floosFeatureLabel(f)) + "</span>";
      }).join("") + "</div>" +
      '<div class="muted small">' + (Number(card.attemptsLimit) === 0
        ? "محاولات إعادة مفتوحة في الامتحانات المرفوعة"
        : "عدد المحاولات في كل امتحان: " + (Number(card.attemptsLimit) || 1)) + "</div>" +
      action + "</div>";
  }
  function renderFloosCards() {
    var html = floosCards.length ? floosCards.map(floosCardHtml).join("")
      : '<p class="muted">لسه مفيش بطاقات منشورة. كلّم الإدارة.</p>';
    ["floosLockCards", "floosCards"].forEach(function (id) {
      var box = $(id); if (box) box.innerHTML = html;
    });
    document.querySelectorAll("[data-floos-request]").forEach(function (btn) {
      btn.onclick = function () { requestFloosCard(btn.dataset.floosRequest, btn); };
    });
    var msg = L.floosMessageHtml(settings.floosMessage);
    ["floosLockMessage", "floosMessage"].forEach(function (id) {
      var el = $(id); if (el) el.innerHTML = msg;
    });
    var notice = $("floosLoginNotice");
    if (notice) {
      notice.classList.toggle("hidden", !settings.floosEnabled);
      if (settings.floosEnabled) {
        notice.innerHTML = "<strong>🔐 تسجيل الدخول بالرقم السري</strong><br>" +
          "سجّل بياناتك الأول مرة واحدة، وبعدها هتظهر لك البطاقات والأسعار وتطلب الرقم السري." +
          '<div class="floos-admin-message">' + msg + "</div>";
      }
    }
    var who = $("floosLockWho");
    if (who && me) who.textContent = "حسابك موجود يا " + me.name + " (ID الجامعة: " + me.universityId + ")" +
      (L.floosHasAnyAccess(settings, floosAccessFeatures)
        ? "، بطاقتك مفعّلة، دوس «ادخل» وكمل. وتقدر تطلب بطاقات تانية من جوه."
        : "، فعّل بطاقة عشان تدخل.");
    var enterBtn = $("floosLockEnter");
    if (enterBtn) enterBtn.classList.toggle("hidden",
      !(me && settings.floosEnabled && L.floosHasAnyAccess(settings, floosAccessFeatures)));
  }
  function floosLockedPanelHtml(feature, title) {
    var cards = floosCards.filter(function (c) {
      var feats = L.normalizeFloosFeatures(c.features);
      return feats.indexOf("all") >= 0 || feats.indexOf(feature) >= 0 ||
        (feature === "examsOwn" && feats.indexOf("examsOthers") >= 0);
    });
    return '<div class="floos-locked-panel">🔐 <strong>' + esc(title) + " مقفول ببطاقة فلوس</strong>" +
      (cards.length ? cards.map(function (c) {
        return "<div>" + esc(c.name) + " — <strong>" + esc(floosPriceText(c)) + "</strong></div>";
      }).join("") : "<div>كلّم الإدارة للتفعيل.</div>") +
      '<button type="button" data-floos-open>شوف البطاقات واطلب التفعيل</button></div>';
  }
  function bindFloosOpenButtons(root) {
    (root || document).querySelectorAll("[data-floos-open]").forEach(function (btn) {
      btn.onclick = function () { openTab("flos"); window.scrollTo({ top: 0, behavior: "smooth" }); };
    });
  }
  async function requestFloosCard(cardId, btn) {
    if (!me) return toast("سجّل بياناتك الأول وبعدها اطلب البطاقة", true);
    var card = floosCards.find(function (c) { return String(c.id) === String(cardId); });
    if (!card) return toast("البطاقة دي مش موجودة دلوقتي", true);
    if (card.price == null) return toast("سعر البطاقة لسه ما اتحددش من الإدارة", true);
    var old = floosRequests[cardId];
    if (old && old.status === "pending") return toast("طلبك وصل للإدارة خلاص ومستني الموافقة");
    if (old && old.status === "approved" && old.revealedCode)
      return toast("الإدارة وافقت خلاص، الرقم السري ظاهر عندك في البطاقة");
    if (btn) { btn.disabled = true; btn.textContent = "بنبعت الطلب…"; }
    try {
      /* نزامن حساب الطالب الحالي الأول: الـuid ممكن يكون اتغير بعد خروج
         ودخول أو تسجيل الإدارة بجوجل في نفس المتصفح */
      await ensureStudentProfileForUpload();
      await db.collection("examAppFloosRequests").doc(me.uid + "_" + cardId).set({
        uid: me.uid, name: (me.name || "طالب").slice(0, 80),
        universityId: String(me.universityId || "").slice(0, 30),
        faculty: String(me.faculty || "").slice(0, 80),
        profileLevel: Number(me.profileLevel) || Number(me.level) || 1,
        cgpa: me.cgpa === "" || me.cgpa == null ? null : Number(me.cgpa),
        tph: me.tph === "" || me.tph == null ? null : Number(me.tph),
        cardId: cardId, cardName: String(card.name || "").slice(0, 80),
        price: Number(card.price), features: L.normalizeFloosFeatures(card.features),
        attemptsLimit: Number(card.attemptsLimit) || 0,
        status: "pending", codeReady: false, revealedCode: "",
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
        decidedAtMs: 0, decidedBy: ""
      });
      floosRequests[cardId] = Object.assign({}, old || {}, { cardId: cardId, status: "pending", revealedCode: "" });
      renderFloosCards();
      toast("وصل طلبك للإدارة ✅ بعد الموافقة هيظهر لك الرقم السري هنا");
    } catch (e) {
      if (btn) btn.disabled = false;
      renderFloosCards();
      toast(/permission-denied/i.test(String(e && e.code || ""))
        ? "معرفناش نبعت الطلب: الإدارة محتاجة تنشر قواعد Firestore الجديدة الأول"
        : "معرفناش نبعت الطلب، جرّب تاني", true);
    }
  }
  async function floosCodeHash(code) {
    var clean = L.normalizeFloosCode(code);
    if (!window.crypto || !crypto.subtle) throw new Error("no-crypto");
    var buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(clean));
    return Array.from(new Uint8Array(buf)).map(function (b) {
      return b.toString(16).padStart(2, "0");
    }).join("");
  }
  async function redeemFloosCode(inputId, statusId, btn) {
    if (!me) return toast("سجّل بياناتك الأول وبعدها دخّل الرقم السري", true);
    var input = $(inputId), status = $(statusId);
    var code = input ? input.value : "";
    function say(text, isError) {
      if (status) status.textContent = text;
      toast(text, !!isError);
    }
    function fail(kind) { var e = new Error(kind); e.code = "floos-" + kind; return e; }
    if (!L.validFloosCode(code)) return say("اكتب الرقم السري صح زي ما وصلك", true);
    if (btn) { btn.disabled = true; btn.textContent = "بنفعّل…"; }
    if (status) status.textContent = "بنفعّل البطاقة على حسابك…";
    var stage = "profile";
    try {
      /* الـuid المجهول بيتغير لو الطالب خرج ودخل أو الإدارة سجلت بجوجل في
         نفس المتصفح، فبنزامن ملف الطالب الحالي الأول والربط برقم الجامعة.
         لو إصلاح الملف اترفض (بيانات قديمة تالفة مثلًا) ومستند الطالب موجود
         أصلًا، نكمّل ببيانات المستند نفسه بدل ما التفعيل كله يقع. */
      try {
        await ensureStudentProfileForUpload();
      } catch (profileErr) {
        var authUser = auth.currentUser;
        var studentDoc = authUser
          ? await db.collection("examAppStudents").doc(authUser.uid).get() : null;
        if (!studentDoc || !studentDoc.exists || studentDoc.data().blocked === true)
          throw profileErr;
        me = profileOf(authUser.uid, studentDoc.data());
        rememberStudent(me);
      }
      stage = "code";
      var hash = await floosCodeHash(code);
      var codeRef = db.collection("examAppFloosCodes").doc(hash);
      /* قراءة الرقم بمفتاحه (الهاش) متاحة للي معاه الرقم نفسه، فبنقدر نفرّق
         بين الغلط والمستخدم والمربوط بطالب تاني واللي لسه ما اتوافقش عليه */
      var preDoc = await codeRef.get();
      if (!preDoc.exists) throw fail("wrong");
      var pre = preDoc.data();
      if (pre.status === "used") throw fail("used");
      if (pre.status !== "unused" || pre.revealed !== true) throw fail("unavailable");
      if (!L.floosCodeBoundTo(pre, me.uid, me.universityId)) throw fail("bound");
      /* فحص «البطاقة مفعّلة خلاص» حماية بس عشان الرقم ما يتحرقش على الفاضي:
         لو قراءة القائمة اترفضت بالصلاحيات نكمّل التفعيل عادي، لأن كتابات
         المعاملة نفسها محمية بالقواعد (حرق الرقم + بطاقة + خلاصة في عملية واحدة) */
      var already = false;
      try {
        var myEnts = await db.collection("examAppFloosEntitlements")
          .where("universityId", "==", String(me.universityId || "")).limit(100).get();
        already = myEnts.docs.some(function (d) {
          var x = d.data(); return x.cardId === pre.cardId && x.active === true;
        });
      } catch (alreadyErr) { already = false; }
      if (already) throw fail("already");
      stage = "transaction";
      var result = await db.runTransaction(async function (tx) {
        var codeDoc = await tx.get(codeRef);
        if (!codeDoc.exists) throw fail("wrong");
        var c = codeDoc.data();
        if (c.status === "used") throw fail("used");
        if (c.status !== "unused" || c.revealed !== true) throw fail("unavailable");
        if (!L.floosCodeBoundTo(c, me.uid, me.universityId)) throw fail("bound");
        var entId = me.uid + "_" + c.cardId;
        var entRef = db.collection("examAppFloosEntitlements").doc(entId);
        /* المعاملة حرق الرقم + بطاقة التفعيل بس. خلاصة التفعيل بتتكتب بعدها
           لوحدها (heal)، فأي مشكلة فيها ما توقّعش حرق الرقم، والاسترجاع
           التلقائي بيصلحها. الكتابة كاملة من غير merge عشان أي حقل قديم
           زائد في مستند موجود ما يبوّظش فحص الحقول في القواعد، وخواص
           البطاقة وعدد محاولاتها زي ما هما في مستند الرقم بالحرف. */
        tx.update(codeRef, {
          status: "used", usedBy: me.uid, usedName: String(me.name || ""),
          usedUniversityId: String(me.universityId || ""),
          usedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        tx.set(entRef, {
          uid: me.uid, name: String(me.name || ""),
          universityId: String(me.universityId || ""),
          cardId: c.cardId, cardName: String(c.cardName || ""),
          features: Array.isArray(c.features) ? c.features.slice() : [],
          attemptsLimit: typeof c.attemptsLimit === "number" ? c.attemptsLimit : 0,
          active: true, source: "code", codeHash: hash,
          activatedAt: firebase.firestore.FieldValue.serverTimestamp(),
          activatedBy: "code",
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        return c;
      });
      /* خلاصة التفعيل: كتابة كاملة من غير merge (حقول قديمة زائدة تتمسح)،
         ولو اترفضت التفعيل نفسه ناجح والاسترجاع التلقائي هيكتبها. */
      stage = "access";
      try {
        var accessRef = db.collection("examAppFloosAccess").doc(floosAccessDocId());
        var accessDoc = await accessRef.get();
        var oldAccess = accessDoc.exists ? accessDoc.data() : {};
        var features = {};
        Object.keys(oldAccess.features || {}).forEach(function (k) {
          if (L.normalizeFloosFeatures([k]).length) features[k] = oldAccess.features[k] === true;
        });
        L.normalizeFloosFeatures(result.features).forEach(function (f) { features[f] = true; });
        var cards = {};
        Object.keys(oldAccess.cards || {}).forEach(function (k) { cards[k] = oldAccess.cards[k] === true; });
        cards[result.cardId] = true;
        var attempts = L.floosHighestAttempts([oldAccess.attemptsLimit, result.attemptsLimit]);
        await accessRef.set({
          uid: me.uid, name: String(me.name || ""),
          universityId: String(me.universityId || ""),
          features: features, cards: cards,
          attemptsLimit: attempts == null ? Number(result.attemptsLimit) || 0 : attempts,
          lastCodeHash: hash, healEntitlementId: me.uid + "_" + result.cardId,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
      } catch (accessErr) { /* الاسترجاع التلقائي تحت هيصلح الخلاصة */ }
      if (input) input.value = "";
      /* الدخول فورًا بصلاحية البطاقة نفسها، من غير انتظار الخلاصة/المستمعات */
      floosApplyEntitlements([{ cardId: result.cardId, active: true,
        universityId: String(me.universityId || ""), features: result.features,
        attemptsLimit: result.attemptsLimit, updatedAt: { seconds: Date.now() / 1000 } }]);
      floosEntitlements[result.cardId] = { cardId: result.cardId, active: true,
        features: result.features, attemptsLimit: result.attemptsLimit };
      say("اتفعّلت بطاقة «" + (result.cardName || "") + "» على حسابك ✅");
      refreshFloosGate();
      openTab(floosLandingTab());
      setTimeout(function () { ensureFloosState(true).then(refreshFloosGate); }, 600);
    } catch (e) {
      var codeErr = String(e && e.code || "");
      if (codeErr.indexOf("floos-") === 0) say(L.floosRedeemErrorText(codeErr.slice(6)), true);
      else if (/permission-denied/i.test(codeErr)) say(L.floosRedeemErrorText("permission-" + stage), true);
      else if (!navigator.onLine || /unavailable|network|offline/i.test(codeErr))
        say(L.floosRedeemErrorText("network"), true);
      else say(L.floosRedeemErrorText("unknown"), true);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "فعّل بالرقم السري"; }
    }
  }
  $("floosCodeBtn").onclick = function () { redeemFloosCode("floosCodeInput", "floosCodeStatus", this); };
  $("floosCodeBtn2").onclick = function () { redeemFloosCode("floosCodeInput2", "floosCodeStatus2", this); };
  $("floosLockLogout").onclick = function () { forceLogout("", true); };
  var floosEnterBtn = $("floosLockEnter");
  if (floosEnterBtn) floosEnterBtn.onclick = function () {
    refreshFloosGate();
    if (!floosFullLock()) openTab(floosLandingTab());
  };

  function subscribeFloosCards() {
    db.collection("examAppFloosCards").where("visible", "==", true).limit(100)
      .onSnapshot(function (snap) {
        floosCards = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); })
          .sort(function (a, b) { return String(a.name || "").localeCompare(String(b.name || ""), "ar"); });
        renderFloosCards();
        applyFloosLocks();
      }, function () { floosCards = []; renderFloosCards(); });
  }
  function clearFloosStudentSubs() {
    floosUnsubs.forEach(function (u) { try { u(); } catch (e) {} });
    floosUnsubs = []; floosSubscribedUid = "";
  }
  function floosDocTime(x) {
    var t = x && x.updatedAt;
    return t && t.seconds ? t.seconds : 0;
  }
  function floosPickEntitlements(docs) {
    var map = {};
    docs.forEach(function (d) {
      var x = Object.assign({ id: d.id }, d.data());
      var old = map[x.cardId];
      if (!old || floosDocTime(x) > floosDocTime(old) ||
          (floosDocTime(x) === floosDocTime(old) && x.active === true)) map[x.cardId] = x;
    });
    return map;
  }
  function floosPickRequests(docs) {
    var rank = { approved: 3, pending: 2, rejected: 1 };
    var map = {};
    docs.forEach(function (d) {
      var x = Object.assign({ id: d.id }, d.data());
      var old = map[x.cardId];
      if (!old || floosDocTime(x) > floosDocTime(old) ||
          (floosDocTime(x) === floosDocTime(old) &&
           (rank[x.status] || 0) >= (rank[old.status] || 0))) map[x.cardId] = x;
    });
    return map;
  }
  var floosReconciling = false, floosReconcilePromise = null;
  /* التفعيل مربوط برقم الجامعة: لو الـuid اتغير (خروج ودخول، جهاز تاني،
     تسجيل الإدارة بجوجل في نفس المتصفح) بنرجّع خلاصة التفعيل لحساب الـuid
     الحالي من بطاقاته المفعّلة، ولو الإدارة لغت بطاقة بنشيل خاصيتها. */
  function reconcileFloosAccess(entList) {
    if (!me) return Promise.resolve(false);
    floosApplyEntitlements(entList);
    if (!(entList || []).length) return Promise.resolve(true);
    /* اللي يستنى المزامنة (تحميل الامتحانات) يستنى نفس العملية الجارية
       بدل ما يرجع فورًا ويعيد التحميل قبل ما الخلاصة تتكتب فيترفض تاني. */
    if (floosReconcilePromise) return floosReconcilePromise;
    floosReconcilePromise = reconcileFloosAccessNow(entList).then(function (r) {
      floosReconcilePromise = null; return r;
    }, function () { floosReconcilePromise = null; return false; });
    return floosReconcilePromise;
  }
  async function reconcileFloosAccessNow(entList) {
    floosReconciling = true;
    var stage = "profile";
    try {
      /* ملف الطالب لازم يطابق رقم الجامعة الحالي قبل كتابة الخلاصة، وإلا
         القواعد ترفضها (universityId في الخلاصة لازم يساوي ملف الطالب). */
      await ensureStudentProfileForUpload();
      stage = "access-read";
      var newestByCard = {};
      (entList || []).forEach(function (e) {
        if (!e || String(e.universityId || "") !== String(me.universityId || "")) return;
        var old = newestByCard[e.cardId];
        if (!old || floosDocTime(e) > floosDocTime(old) ||
            (floosDocTime(e) === floosDocTime(old) && e.active === true))
          newestByCard[e.cardId] = e;
      });
      var active = Object.keys(newestByCard).map(function (k) {
        return newestByCard[k];
      }).filter(function (e) { return e.active === true; });
      /* كل البطاقات اللي وصلت برقم جامعة تاني: مفيش دليل على حسابي،
         فما نمسحش خلاصة تفعيل صحيحة ونقفل الرفع على الطالب. */
      if ((entList || []).length && !Object.keys(newestByCard).length) return true;
      var expected = L.floosAccessFromEntitlements(active);
      var accessRef = db.collection("examAppFloosAccess").doc(floosAccessDocId());
      var snap = await accessRef.get();
      stage = "access-write";
      var cur = snap.exists ? snap.data() : { features: {}, cards: {}, attemptsLimit: null };
      var curFeatures = cur.features || {}, curCards = cur.cards || {};
      var extra = Object.keys(curFeatures).filter(function (k) {
        return curFeatures[k] === true && expected.features[k] !== true;
      }).concat(Object.keys(curCards).filter(function (k) {
        return curCards[k] === true && expected.cards[k] !== true;
      }));
      var missing = Object.keys(expected.features).filter(function (k) {
        return curFeatures[k] !== true;
      });
      var curAttempts = cur.attemptsLimit == null ? null : Number(cur.attemptsLimit);
      if (snap.exists && !extra.length && !missing.length &&
          curAttempts === expected.attemptsLimit) return true;
      if (!snap.exists && !active.length) return true;
      function accessWrite(features, cards, attempts, ent) {
        return accessRef.set({
          uid: me.uid, name: (me.name || "").slice(0, 80),
          universityId: String(me.universityId || "").slice(0, 30),
          features: features, cards: cards, attemptsLimit: attempts,
          lastCodeHash: ent ? String(ent.codeHash || "") : String(cur.lastCodeHash || ""),
          healEntitlementId: ent ? String(ent.id || "") : "",
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        }); /* كتابة كاملة: حقل قديم زائد ما يبوّظش فحص القواعد */
      }
      var features = Object.assign({}, curFeatures), cards = Object.assign({}, curCards);
      var attempts = curAttempts;
      if (extra.length) {
        Object.keys(features).forEach(function (k) {
          if (expected.features[k] !== true) features[k] = false;
        });
        Object.keys(cards).forEach(function (k) {
          if (expected.cards[k] !== true) cards[k] = false;
        });
        await accessWrite(features, cards, null, null);
        attempts = null;
      }
      for (var i = 0; i < active.length; i++) {
        var ent = active[i];
        var need = L.normalizeFloosFeatures(ent.features).some(function (f) {
          return features[f] !== true;
        }) || cards[ent.cardId] !== true;
        var nextAttempts = L.floosHighestAttempts([attempts, ent.attemptsLimit]);
        if (!need && nextAttempts === attempts) continue;
        L.normalizeFloosFeatures(ent.features).forEach(function (f) { features[f] = true; });
        cards[ent.cardId] = true;
        attempts = nextAttempts;
        await accessWrite(Object.assign({}, features), Object.assign({}, cards), attempts, ent);
      }
      if (attempts !== expected.attemptsLimit)
        await accessWrite(features, cards, expected.attemptsLimit, null);
      floosEntFeatures = expected.features; floosEntAttempts = expected.attemptsLimit;
      floosEntKnown = true; floosRecomputeAccess();
      return true;
    } catch (e) {
      floosDiag = { stage: stage, code: String(e && e.code || "") };
      return false;
    } finally { floosReconciling = false; }
  }
  function subscribeFloosStudent() {
    if (!me || floosSubscribedUid === me.uid) return;
    clearFloosStudentSubs();
    floosSubscribedUid = me.uid;
    floosUnsubs.push(db.collection("examAppFloosAccess").doc(floosAccessDocId()).onSnapshot(function (doc) {
      var d = doc.exists ? doc.data() : {};
      floosDocFeatures = d.features && typeof d.features === "object" ? d.features : {};
      floosDocAttempts = d.attemptsLimit == null ? null : Number(d.attemptsLimit);
      floosRecomputeAccess();
      floosStateReady = true;
      refreshFloosGate();
    }, function () { floosStateReady = true; refreshFloosGate(); }));
    floosUnsubs.push(db.collection("examAppFloosEntitlements")
      .where("universityId", "==", String(me.universityId || "")).limit(100)
      .onSnapshot(function (snap) {
        floosEntitlements = floosPickEntitlements(snap.docs);
        floosApplyEntitlements(snap.docs.map(function (d) {
          return Object.assign({ id: d.id }, d.data());
        }));
        refreshFloosGate();
        renderFloosCards();
        reconcileFloosAccess(snap.docs.map(function (d) {
          return Object.assign({ id: d.id }, d.data());
        })).then(refreshFloosGate);
      }, function () {}));
    floosUnsubs.push(db.collection("examAppFloosRequests")
      .where("universityId", "==", String(me.universityId || "")).limit(100)
      .onSnapshot(function (snap) {
        floosRequests = floosPickRequests(snap.docs);
        renderFloosCards();
      }, function () {}));
  }
  async function ensureFloosState(force) {
    if (!me) return;
    subscribeFloosStudent();
    if (floosStateReady && !force) return;
    try {
      var pair = await Promise.race([
        Promise.all([
          db.collection("examAppFloosAccess").doc(floosAccessDocId()).get(),
          db.collection("examAppFloosEntitlements")
            .where("universityId", "==", String(me.universityId || "")).limit(100).get()
            .catch(function (e) {
              floosDiag = { stage: "entitlements", code: String(e && e.code || "") };
              return null;
            }),
          db.collection("examAppFloosRequests")
            .where("universityId", "==", String(me.universityId || "")).limit(100).get()
            .catch(function () { return { docs: [] }; })
        ]),
        new Promise(function (_, reject) { setTimeout(function () { reject(new Error("timeout")); }, 4000); })
      ]);
      var d = pair[0].exists ? pair[0].data() : {};
      floosDocFeatures = d.features && typeof d.features === "object" ? d.features : {};
      floosDocAttempts = d.attemptsLimit == null ? null : Number(d.attemptsLimit);
      floosRecomputeAccess();
      if (pair[1]) {
        floosEntitlements = floosPickEntitlements(pair[1].docs);
        var entList = pair[1].docs.map(function (doc) {
          return Object.assign({ id: doc.id }, doc.data());
        });
        floosApplyEntitlements(entList);
        await reconcileFloosAccess(entList);
      }
      floosRequests = floosPickRequests(pair[2].docs);
    } catch (e) { /* القواعد لسه ما اتنشرتش أو النت قاطع: فلوس مقفولة افتراضيًا فالموقع يشتغل */ }
    floosStateReady = true;
    renderFloosCards();
  }
  function showFloosLock() {
    stopAllAudio(); hideMessageModal();
    if (inExam) {
      stopTimer(); inExam = false;
      document.body.classList.remove("dulms-in-exam");
      $("examCard").classList.add("hidden");
    }
    clearSubs(); appEntered = false;
    $("app").classList.add("hidden");
    $("loginCard").classList.add("hidden");
    $("autoLoginCard").classList.add("hidden");
    $("introAudioCard").classList.add("hidden");
    $("broadcastBanner").classList.add("hidden");
    document.body.classList.remove("dulms-shell-on");
    $("floosLockCard").classList.remove("hidden");
    renderFloosCards();
  }
  function applyFloosLocks() {
    var on = settings.floosEnabled;
    document.querySelectorAll('.tabs button[data-tab="flos"],[data-shell-tab="flos"]').forEach(function (b) {
      b.classList.toggle("hidden", !on);
    });
    if (!me || !appEntered) return;
    if (on && !floosCanUse("audio")) {
      stopAllAudio();
      $("audioList").innerHTML = floosLockedPanelHtml("audio", "قسم الصوتيات");
      audioListSignature = "";
      bindFloosOpenButtons($("audioList"));
    }
    if (on && !floosCanUse("examsOwn") && !floosCanUse("examsOthers")) {
      $("examsList").innerHTML = floosLockedPanelHtml("examsOthers", "الامتحانات");
      bindFloosOpenButtons($("examsList"));
    }
    if (on && !floosCanUse("results")) {
      $("resultsList").innerHTML = floosLockedPanelHtml("results", "نتايجي");
      $("mistakesPageList").innerHTML = floosLockedPanelHtml("results", "قايمة أخطائي");
      bindFloosOpenButtons($("tab-results")); bindFloosOpenButtons($("tab-mistakes"));
    }
    renderFloosCards();
  }
  function refreshFloosGate() {
    renderFloosCards();
    if (!me) return;
    var sig = floosGateSignature();
    if (floosFullLock()) {
      floosLastSignature = sig;
      showFloosLock();
      return;
    }
    $("floosLockCard").classList.add("hidden");
    if (!appEntered) { showApp(); return; }
    if (sig !== floosLastSignature) {
      floosLastSignature = sig;
      /* خاصية اتفعّلت أو اتلغت وهو جوه: نعيد الاشتراكات على قد المسموح */
      if (inExam && !L.floosCanTakeExam(settings, floosAccessFeatures, currentExam, me.uid, me.universityId)) {
        stopTimer(); inExam = false;
        document.body.classList.remove("dulms-in-exam");
        $("examCard").classList.add("hidden");
        toast("خاصية الامتحان ده اتقفلت من الإدارة", true);
      }
      enterApp(true);
    } else {
      applyFloosLocks();
    }
  }

  async function showApp() {
    if (me && !profileComplete(me)) return showMandatoryProfile(me);
    if (!me) return;
    subscribeFloosStudent();
    await Promise.race([settingsReady,
      new Promise(function (resolve) { setTimeout(resolve, 3500); })]);
    await ensureFloosState();
    if (floosFullLock()) { floosLastSignature = floosGateSignature(); showFloosLock(); return; }
    enterApp(false);
  }
  function enterApp(resetSubs) {
    if (!me) return;
    if (resetSubs) clearSubs();
    floosLastSignature = floosGateSignature();
    $("floosLockCard").classList.add("hidden");
    $("loginCard").classList.add("hidden");
    $("autoLoginCard").classList.add("hidden");
    $("app").classList.remove("hidden");
    document.body.classList.add("dulms-shell-on");
    appEntered = true;
    renderWho();
    subscribeProfile();
    if (floosCanUse("messages")) { subscribeMessages(); queueBroadcastMessage(); }
    if (floosCanUse("examsOwn") || floosCanUse("examsOthers") || floosCanUse("results")) {
      subscribeMandatoryAttempts();
    }
    if (floosCanUse("examsOwn") || floosCanUse("examsOthers")) loadExams();
    if (floosCanUse("examsOwn") || floosCanUse("examsOthers") || floosCanUse("results")) loadResults();
    /* الصوتيات فوق على طول فتتجهّز فورًا لو مفعّلة، والاقتراحات وقت الفراغ */
    if (floosCanUse("audio")) subscribeAudioLinks();
    whenIdle(function () { subscribeSuggestions(); });
    applySettings();
    applyFloosLocks();
    if (settings.floosEnabled && !floosCanUse("examsOthers") && floosCanUse("upload"))
      openTab("upload");
    openSharedExam();
  }
  function renderWho() {
    $("whoName").textContent = me.name;
    $("whoId").textContent = me.universityId;
    $("whoLevel").textContent = "";
    $("whoAvatar").textContent = (me.name || "ط").trim().charAt(0);
    $("whoProfileLevel").textContent = me.profileLevel || me.level || "—";
    $("whoCgpa").textContent = me.cgpa === "" || me.cgpa === undefined ? "—" : me.cgpa;
    $("whoTph").textContent = me.tph === "" || me.tph === undefined ? "—" : me.tph;
    $("whoFaculty").textContent = me.faculty || "—";
    var ph = $("whoPhoto");
    if (me.photo) { ph.src = me.photo; ph.classList.remove("hidden"); $("whoAvatar").classList.add("hidden"); }
    else { ph.classList.add("hidden"); $("whoAvatar").classList.remove("hidden"); }
    $("shellName").textContent = me.name || "";
    $("shellId").textContent = me.universityId || "";
    var sp = $("shellPhoto");
    if (me.photo) { sp.src = me.photo; sp.classList.remove("hidden"); $("shellAvatar").classList.add("hidden"); }
    else { sp.classList.add("hidden"); $("shellAvatar").classList.remove("hidden");
      $("shellAvatar").textContent = (me.name || "ط").trim().charAt(0); }
    var av = $("dulmsAvatar");
    if (av && me.photo) { av.style.backgroundImage = "url(" + me.photo + ")"; av.style.backgroundSize = "cover"; }
  }

  /* ---------- الإعدادات والحساب لحظيًا ---------- */
  /* الإعدادات شغالة من أول فتح الصفحة، حتى قبل الدخول، عشان الرسالة العامة تظهر */
  subscribeFloosCards();
  db.collection("examAppSettings").doc("global").onSnapshot(function (doc) {
    settings = L.normalizeSettings(doc.exists ? doc.data() : null);
    try {
      localStorage.setItem("examFloosSettings", JSON.stringify({
        floosEnabled: settings.floosEnabled, floosMessage: settings.floosMessage
      }));
    } catch (e) {}
    if (settingsReadyResolve) { settingsReadyResolve(); settingsReadyResolve = null; }
    renderFloosCards();
    if (me && floosStateReady && floosFullLock()) { showFloosLock(); return; }
    applySettings();
    refreshFloosGate();
  }, function () {
    if (settingsReadyResolve) { settingsReadyResolve(); settingsReadyResolve = null; }
    renderFloosCards();
  });
  function subscribeProfile() {
    unsubs.push(db.collection("examAppStudents").doc(me.uid).onSnapshot(function (doc) {
      if (!doc.exists || !me) return;
      var p = doc.data();
      var state = L.sessionState(p, localSession(me.uid));
      if (state === "blocked") return forceLogout("حسابك اتحظر، تم إخراجك");
      if (state === "kicked") return forceLogout("الإدارة خرّجتك من حسابك");
      me = profileOf(me.uid, p);
      renderWho();
    }, function () {}));
  }
  function applySettings() {
    renderTopAnnounce();
    scheduleWake();
    /* إظهار/إخفاء الأقسام من لوحة التحكم، لحظيًا */
    [["audio", settings.showAudio], ["messages", settings.showMessages],
     ["results", settings.showResults]].forEach(function (pair) {
      var btn = document.querySelector('.tabs button[data-tab="' + pair[0] + '"]');
      if (btn) btn.classList.toggle("hidden", !pair[1]);
      var sbtn = document.querySelector('[data-shell-tab="' + pair[0] + '"]');
      if (sbtn) sbtn.classList.toggle("hidden", !pair[1]);
      if (pair[0] === "audio") $("tab-audio").classList.toggle("hidden", !pair[1]);
      else if (!pair[1]) $("tab-" + pair[0]).classList.add("hidden");
      if (!pair[1] && btn && btn.classList.contains("active") && me && !inExam) openTab("exams");
    });
    /* intro تحت تحكم الأدمن: إخفاء/حذف/فيديو مرفوع/افتراضي.
       إعداد إخفاء الصوتيات بيخفي خانة الصوتيات بس مش المقدمة */
    syncIntroFromSettings();
    if (!settings.showAudio || !floosCanUse("audio")) stopAllAudio("");
    if (!settings.showMessages) hideMessageModal();
    /* اسم ورسالة الترحيب */
    var hasWelcome = !!(settings.welcomeTitle || settings.welcomeMessage);
    $("welcomeCard").classList.toggle("hidden", !hasWelcome);
    $("welcomeTitle").textContent = settings.welcomeTitle || "أهلًا بيك";
    $("welcomeMessage").textContent = settings.welcomeMessage || "";
    $("welcomeMessage").classList.toggle("hidden", !settings.welcomeMessage);
    queueBroadcastMessage();

    var uploadOk = L.canUpload(settings, me) && floosCanUse("upload");
    $("uploadBody").classList.toggle("hidden", !uploadOk);
    $("uploadNotice").innerHTML = uploadOk ? ""
      : settings.floosEnabled && !floosCanUse("upload")
        ? floosLockedPanelHtml("upload", "رفع الملفات")
        : '<div class="notice">رفع ملفات الأسئلة مقفول دلوقتي من الإدارة.</div>';
    bindFloosOpenButtons($("uploadNotice"));
    if ($("emptyBody")) {
      $("emptyBody").classList.toggle("hidden", !uploadOk);
      $("emptyNotice").innerHTML = uploadOk ? ""
        : settings.floosEnabled && !floosCanUse("upload")
          ? floosLockedPanelHtml("upload", "تحويل إلى أسئلة فاضية")
          : '<div class="notice">رفع ملفات الأسئلة مقفول دلوقتي من الإدارة.</div>';
      bindFloosOpenButtons($("emptyNotice"));
    }

    var mode = L.examMode(settings);
    $("examsNotice").innerHTML =
      mode === "stopped" ? '<div class="notice">الامتحانات موقوفة دلوقتي من الإدارة.</div>' :
      mode === "view-only" ? '<div class="notice">الامتحانات العادية عرض أسئلة بس، والامتحان الإجباري اختبار عادي.</div>' : "";
    renderExams();
    if (!L.canTakeExam(settings, me, currentExam)) {
      if (inExam) {
        stopTimer(); inExam = false;
        document.body.classList.remove("dulms-in-exam");
        $("examCard").classList.add("hidden");
        toast("الاختبار وقف من الإدارة", true);
        openTab("exams");
      }
    }
  }

  /* ---------- الرسائل ---------- */
  function dismissedMessagesKey() { return "examMessagesDismissed:" + me.uid; }
  function dismissedMessageIds() {
    try {
      var ids = JSON.parse(localStorage.getItem(dismissedMessagesKey()) || "null");
      return Array.isArray(ids) ? ids.map(String) : null;
    } catch (e) { return null; }
  }
  function saveDismissedMessageIds(ids) {
    try { localStorage.setItem(dismissedMessagesKey(), JSON.stringify(ids.slice(-500))); } catch (e) {}
  }
  function markMessageDismissed(id) {
    var ids = dismissedMessageIds() || [];
    if (ids.indexOf(String(id)) < 0) ids.push(String(id));
    saveDismissedMessageIds(ids);
  }

  /* ---------- شريط إشعارات الإدارة فوق ----------
     الإشعار اللي أحمد يكتبه من لوحة التحكم (رسالة عامة ثابتة أو رسالة
     لكل الطلبة أو لطالب بعينه) يوصل هنا فوق خالص، ويتبدّل كل شوية،
     والعدّاد الأحمر على الجرس بعدد اللي لسه ما اتقراش (1، 2، ...).
     دوس على الإشعار يفتح «رسائلي» ويصفّر العدّاد، و× يخفي الإشعار ده
     بس، وأي إشعار جديد يظهر على طول ويزوّد العدّاد. */
  function announceKey(kind) {
    return "examAnnounce" + kind + ":" + (me ? me.uid : "guest");
  }
  function announceStoredIds(kind) {
    try {
      var ids = JSON.parse(localStorage.getItem(announceKey(kind)) || "[]");
      return Array.isArray(ids) ? ids.map(String) : [];
    } catch (e) { return []; }
  }
  function announceSaveIds(kind, ids) {
    try { localStorage.setItem(announceKey(kind), JSON.stringify(ids.slice(-500))); } catch (e) {}
  }
  function topAnnouncements() {
    if (!settings.showMessages) return [];
    var list = [], seen = {};
    if (settings.broadcastMessage && settings.broadcastStartsAtMs <= Date.now()) {
      var bid = String(L.broadcastMessageId(settings.broadcastMessage));
      list.push({ id: bid, text: settings.broadcastMessage, broadcast: true,
        at: Number(settings.broadcastStartsAtMs) || 0 });
      seen[bid] = true;
    }
    if (me) {
      visibleMessages().forEach(function (m) {
        if (seen[String(m.id)] || !m.text) return;
        seen[String(m.id)] = true;
        list.push({ id: String(m.id), text: m.text,
          at: ((m.createdAt && m.createdAt.seconds) || 0) * 1000 });
      });
    }
    return list.sort(function (a, b) { return b.at - a.at; });
  }
  function announceReadIds() {
    var read = announceStoredIds("Read");
    if (me) (dismissedMessageIds() || []).forEach(function (id) {
      if (read.indexOf(String(id)) < 0) read.push(String(id));
    });
    return read;
  }
  function renderTopAnnounce() {
    var bar = $("broadcastBanner");
    if (!bar) return;
    if (floosFullLock() || (settings.floosEnabled && !floosCanUse("messages"))) {
      bar.classList.add("hidden"); return;
    }
    var all = topAnnouncements();
    /* إشعار جديد وصل والبرنامج مفتوح: تنبيه فوري والعدّاد يزيد */
    if (announceKnownIds === null) {
      announceKnownIds = all.map(function (a) { return a.id; });
    } else {
      var fresh = all.filter(function (a) {
        return announceKnownIds.indexOf(a.id) < 0;
      });
      if (fresh.length) {
        announceKnownIds = all.map(function (a) { return a.id; });
        announceCurrentId = fresh[0].id;
        toast("🔔 إشعار جديد من الإدارة: " +
          String(fresh[0].text).slice(0, 90));
      }
    }
    var dismissed = announceStoredIds("Dismissed");
    var list = all.filter(function (a) { return dismissed.indexOf(a.id) < 0; });
    var read = announceReadIds();
    var unread = all.filter(function (a) {
      return read.indexOf(a.id) < 0 && dismissed.indexOf(a.id) < 0;
    }).length;
    var badge = $("announceBadge");
    badge.textContent = unread > 99 ? "99+" : String(unread);
    badge.classList.toggle("hidden", unread === 0);
    if (!list.length) {
      bar.classList.add("hidden");
      announceCurrentId = "";
      return;
    }
    var idx = list.findIndex(function (a) { return a.id === announceCurrentId; });
    if (idx < 0) idx = announceIndex % list.length;
    announceIndex = idx;
    announceCurrentId = list[idx].id;
    $("announceText").textContent = list[idx].text;
    $("announceCount").textContent = list.length > 1
      ? (idx + 1) + " / " + list.length : "";
    bar.classList.remove("hidden");
  }
  function markAnnouncementsRead() {
    var read = announceReadIds();
    topAnnouncements().forEach(function (a) {
      if (read.indexOf(a.id) < 0) read.push(a.id);
    });
    announceSaveIds("Read", read);
    renderTopAnnounce();
  }
  $("announceClose").onclick = function () {
    if (!announceCurrentId) return;
    var dismissed = announceStoredIds("Dismissed");
    if (dismissed.indexOf(announceCurrentId) < 0) dismissed.push(announceCurrentId);
    announceSaveIds("Dismissed", dismissed);
    markAnnouncementsRead();
  };
  $("announceText").onclick = function () {
    markAnnouncementsRead();
    if (me && settings.showMessages) openTab("messages");
  };
  /* تبديل الإشعارات كل 6 ثواني، وإعادة فحص كل 30 ثانية عشان أي
     إشعار مجدول أو جديد يظهر من غير تحديث الصفحة (غير التحديث اللحظي) */
  setInterval(function () {
    var list = topAnnouncements().filter(function (a) {
      return announceStoredIds("Dismissed").indexOf(a.id) < 0;
    });
    if (list.length > 1) {
      announceIndex = (announceIndex + 1) % list.length;
      announceCurrentId = list[announceIndex].id;
    }
    renderTopAnnounce();
  }, 6000);
  setInterval(function () { renderTopAnnounce(); scheduleWake(); }, 30000);

  function subscribeMessages() {
    announceKnownIds = null;
    messagesById = {}; allMessagesById = {}; privateMessagesById = {};
    messagesReady = { all: false, student: false };
    messageQueue = []; activeMessage = null;
    function collect(kind) {
      return function (snap) {
        var next = {};
        snap.docs.forEach(function (d) { next[d.id] = Object.assign({ id: d.id }, d.data()); });
        if (kind === "all") allMessagesById = next; else privateMessagesById = next;
        messagesReady[kind] = true;
        messagesById = Object.assign({}, allMessagesById, privateMessagesById);
        renderMessages();
      };
    }
    unsubs.push(db.collection("examAppMessages").where("targetType", "==", "all").limit(100)
      .onSnapshot(collect("all"), function () { messagesReady.all = true; renderMessages(); }));
    unsubs.push(db.collection("examAppMessages").where("targetUid", "==", me.uid).limit(100)
      .onSnapshot(collect("student"), function () { messagesReady.student = true; renderMessages(); }));
  }

  /* جدولة: رسالة/امتحان/رسالة عامة لسه وقتها ما جاش ما تظهرش،
     ونصحى تلقائيًا عند أقرب وقت عشان تظهر من غير تحديث الصفحة */
  function scheduleWake() {
    clearTimeout(scheduleWakeTimer);
    var now = Date.now(), next = Infinity;
    Object.keys(messagesById).forEach(function (k) {
      var at = Number(messagesById[k].scheduledAtMs) || 0;
      if (at > now) next = Math.min(next, at);
    });
    exams.forEach(function (ex) {
      [L.mandatoryOpensAt(ex), L.mandatoryClosesAt(ex)].forEach(function (at) {
        if (at > now) next = Math.min(next, at);
      });
    });
    if (settings.broadcastStartsAtMs > now) next = Math.min(next, settings.broadcastStartsAtMs);
    if (next !== Infinity) {
      scheduleWakeTimer = setTimeout(function () {
        applySettings(); renderMessages(); renderExams();
      }, Math.min(next - now + 250, 2147483647));
    }
  }
  function visibleMessages() {
    return Object.keys(messagesById).map(function (k) { return messagesById[k]; })
      .filter(function (m) {
        return L.messageVisibleTo(m, me && me.uid) && L.messageDue(m);
      });
  }

  /* أول مرة بعد التحديث: اللي الطالب شافه قبل كده في «رسائلي» ما يطلعلوش تاني،
     والجديد بس هو اللي يحجب الصفحة. */
  function initialDismissedIds(list) {
    var seenCount = Number(localStorage.getItem("examMessagesSeen:" + me.uid) || 0);
    if (!(seenCount > 0)) return [];
    var newestFirst = list.slice().sort(function (a, b) {
      return ((b.createdAt && b.createdAt.seconds) || 0) - ((a.createdAt && a.createdAt.seconds) || 0);
    });
    return newestFirst.slice(0, Math.min(seenCount, newestFirst.length))
      .map(function (m) { return String(m.id); });
  }

  function queueBroadcastMessage() {
    if (!me || !settings.showMessages) return;
    if (settings.broadcastStartsAtMs > Date.now()) { scheduleWake(); return; }
    var id = L.broadcastMessageId(settings.broadcastMessage);
    messageQueue = messageQueue.filter(function (m) { return !m.broadcast || String(m.id) === id; });
    if (activeMessage && activeMessage.broadcast && String(activeMessage.id) !== id) {
      activeMessage = null;
      $("messageModal").classList.add("hidden");
      document.body.classList.remove("message-open");
      showNextMessage();
    }
    if (!settings.broadcastMessage) return;
    var dismissed = dismissedMessageIds();
    if (dismissed === null) return; /* renderMessages هيهيّئ المحفوظ بعد أول قراءة للرسائل */
    queueMessages([{ id: id, targetType: "all", text: settings.broadcastMessage, broadcast: true }], dismissed);
  }

  function queueMessages(list, dismissed) {
    var queuedIds = {};
    messageQueue.forEach(function (m) { queuedIds[String(m.id)] = true; });
    if (activeMessage) queuedIds[String(activeMessage.id)] = true;
    L.unseenMessages(list, dismissed).forEach(function (message) {
      if (!queuedIds[String(message.id)]) messageQueue.push(message);
    });
    messageQueue = L.unseenMessages(messageQueue, dismissed);
    showNextMessage();
  }

  function showNextMessage() {
    if (activeMessage || !me) return;
    activeMessage = messageQueue.shift() || null;
    if (!activeMessage) return hideMessageModal();
    $("messageModalBadge").textContent = activeMessage.broadcast || activeMessage.targetType === "all"
      ? "رسالة لكل الطلبة" : "رسالة خاصة ليك";
    $("messageModalText").textContent = activeMessage.text || "";
    $("messageModalDate").textContent = activeMessage.createdAt ? fmtDate(activeMessage.createdAt) : "";
    $("messageModalCount").textContent = messageQueue.length
      ? "لسه فيه " + messageQueue.length + " رسالة بعد دي" : "";
    $("messageModal").classList.remove("hidden");
    document.body.classList.add("message-open");
    $("messageModalClose").focus();
  }

  function hideMessageModal() {
    messageQueue = []; activeMessage = null;
    var modal = $("messageModal");
    if (modal) modal.classList.add("hidden");
    document.body.classList.remove("message-open");
  }

  /* الإغلاق بـ X بس: لا ضغطة بره النافذة ولا Escape يقفلوها */
  $("messageModalClose").onclick = function () {
    if (!activeMessage || !me) return;
    markMessageDismissed(activeMessage.id);
    renderTopAnnounce();
    activeMessage = null;
    if (messageQueue.length) showNextMessage();
    else {
      hideMessageModal();
      renderMessages();
    }
  };
  $("messageModal").addEventListener("keydown", function (event) {
    if (event.key === "Escape") event.preventDefault();
    if (event.key === "Tab") {
      event.preventDefault();
      $("messageModalClose").focus();
    }
  });

  function renderMessages() {
    if (settings.floosEnabled && me && !floosCanUse("messages")) {
      var mbox = $("messagesList");
      if (mbox) { mbox.innerHTML = floosLockedPanelHtml("messages", "قسم رسائلي"); bindFloosOpenButtons(mbox); }
      return;
    }
    if (!me) return;
    var list = visibleMessages().sort(function (a, b) {
      return ((b.createdAt && b.createdAt.seconds) || 0) - ((a.createdAt && a.createdAt.seconds) || 0);
    });
    var dismissed = dismissedMessageIds();
    if (dismissed === null && messagesReady.all && messagesReady.student) {
      dismissed = initialDismissedIds(list);
      saveDismissedMessageIds(dismissed);
    }
    /* حذف من الإدارة = يختفي هنا فورًا، وحالة المقروء تتنضف من المحذوف */
    if (dismissed !== null && messagesReady.all && messagesReady.student) {
      var pruned = L.pruneDismissedIds(dismissed,
        list.map(function (m) { return m.id; }),
        settings.showMessages ? L.broadcastMessageId(settings.broadcastMessage) : "");
      if (pruned.length !== dismissed.length) saveDismissedMessageIds(pruned);
      dismissed = pruned;
    }
    var unseen = dismissed === null ? [] : L.unseenMessages(list, dismissed);
    var mb = $("messagesBadge");
    mb.textContent = unseen.length > 99 ? "99+" : String(unseen.length);
    mb.classList.toggle("hidden", unseen.length === 0);
    renderTopAnnounce();
    $("messagesList").innerHTML = list.length ? list.map(function (m) {
      return '<div class="message-item"><div><span class="badge ' +
        (m.targetType === "all" ? "level" : "live") + '">' +
        (m.targetType === "all" ? "رسالة لكل الطلبة" : "رسالة خاصة ليك") + "</span>" +
        "<div style=\"margin-top:8px\">" + esc(m.text) + "</div>" +
        '<div class="muted small">' + fmtDate(m.createdAt) + "</div></div></div>";
    }).join("") : '<p class="muted">لسه مفيش رسائل ليك.</p>';

    /* رسالة اتحذفت من الإدارة: تطلع من الطابور، ولو هي اللي في النافذة
       تتقفل فورًا وتظهر اللي بعدها، والعدد يتحدث */
    var currentIds = list.map(function (m) { return m.id; });
    messageQueue = L.remainingMessages(messageQueue, currentIds);
    if (activeMessage && !activeMessage.broadcast &&
        currentIds.map(String).indexOf(String(activeMessage.id)) < 0) {
      activeMessage = null;
      $("messageModal").classList.add("hidden");
      document.body.classList.remove("message-open");
    } else if (activeMessage) {
      $("messageModalCount").textContent = messageQueue.length
        ? "لسه فيه " + messageQueue.length + " رسالة بعد دي" : "";
    }
    if (!settings.showMessages) { hideMessageModal(); return; }

    /* استنى أول قراءة للجماعية والخاصة، وبعدين اعرض الجديد واحدة واحدة */
    if (messagesReady.all && messagesReady.student && dismissed !== null) {
      queueMessages(list, dismissed);
      queueBroadcastMessage();
    }
  }

  /* ---------- صوتيات: صوت بس، الفيديو مش ظاهر خالص ---------- */
  /* ---------- اقتراح عمل للمطور ----------
     أي طالب عاوز المهندس احمد ابو العز يطوّر أو يبني له حاجة يبعت
     طلبه هنا، يوصل للإدارة باسمه ورقمه وصورته، وأحمد يرد عليه
     بـ«موافق» أو «رفض» ورد اختياري يظهر للطالب في نفس الشات. */
  var mySuggestions = [];
  function suggestionStatusHtml(status) {
    if (status === "approved") return '<span class="badge published">✅ موافق</span>';
    if (status === "rejected") return '<span class="badge blocked">❌ مرفوض</span>';
    return '<span class="badge level">⏳ مستني رد المطور</span>';
  }
  function renderSuggestions() {
    var box = $("suggestionChat");
    if (!box) return;
    if (!mySuggestions.length) {
      box.innerHTML = '<p class="muted small">لسه ما بعتش حاجة. اكتب اقتراحك أو طلب التطوير تحت وابعت، ' +
        "ورد المطور (موافق / رفض) هيظهر لك هنا.</p>";
      return;
    }
    box.innerHTML = mySuggestions.map(function (s) {
      return '<div class="chat-bubble mine">' + esc(s.text) +
        "<small>" + fmtDate(s.createdAt) + "</small>" +
        "<small>" + suggestionStatusHtml(s.status) + "</small></div>" +
        (s.replyText
          ? '<div class="chat-bubble dev"><b>المهندس احمد ابو العز:</b> ' +
            esc(s.replyText) + "<small>" +
            (s.repliedAtMs ? fmtDate(new Date(Number(s.repliedAtMs))) : "") +
            "</small></div>"
          : "");
    }).join("");
    box.scrollTop = box.scrollHeight;
  }
  var suggestionsSubscribed = false, audioSubscribed = false;
  function subscribeSuggestions() {
    if (!me || suggestionsSubscribed) return;
    suggestionsSubscribed = true;
    unsubs.push(db.collection("examAppSuggestions")
      .where("studentUid", "==", me.uid).limit(100)
      .onSnapshot(function (snap) {
        mySuggestions = snap.docs.map(function (d) {
          return Object.assign({ id: d.id }, d.data());
        }).sort(function (a, b) {
          return ((a.createdAt && a.createdAt.seconds) || 0) -
            ((b.createdAt && b.createdAt.seconds) || 0);
        });
        renderSuggestions();
      }, function () {
        var box = $("suggestionChat");
        if (box) box.innerHTML = '<p class="muted small">الشات لسه مش مفعّل: ' +
          "الإدارة محتاجة تنشر قواعد Firestore الجديدة الأول.</p>";
      }));
  }
  $("sendSuggestionBtn").onclick = async function () {
    var text = $("suggestionText").value.trim().slice(0, 1000);
    if (!text) return toast("اكتب اقتراحك أو طلب التطوير الأول", true);
    if (!me) return toast("سجّل دخولك الأول", true);
    this.disabled = true;
    $("suggestionStatus").textContent = "بنبعت للمطور…";
    try {
      await db.collection("examAppSuggestions").add({
        studentUid: me.uid,
        studentName: (me.name || "طالب").slice(0, 80),
        universityId: String(me.universityId || "").slice(0, 30),
        level: Number(me.level) || 1,
        text: text,
        status: "pending",
        replyText: "",
        repliedAtMs: 0,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      $("suggestionText").value = "";
      $("suggestionStatus").textContent = "وصل طلبك للإدارة ✅ رد المطور هيظهر لك هنا.";
      toast("اتبعت اقتراحك للمطور");
    } catch (e) {
      /* القواعد القديمة ما تعرفش مجموعة الاقتراحات لسه */
      $("suggestionStatus").textContent =
        "معرفناش نبعت دلوقتي. الإدارة محتاجة تنشر قواعد Firestore الجديدة الأول، " +
        "وكلامك لسه مكتوب هنا ما ضاعش.";
      toast("معرفناش نبعت الاقتراح، جرّب تاني بعد نشر القواعد", true);
    } finally { this.disabled = false; }
  };

  function subscribeAudioLinks() {
    if (audioSubscribed) return;
    audioSubscribed = true;
    unsubs.push(db.collection("examAppAudioLinks").orderBy("createdAt", "desc").limit(100)
      .onSnapshot(function (snap) {
        audioLinks = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
        renderAudioLinks();
      }, function () {
        audioLinks = [];
        renderAudioLinks(); /* الافتراضي «قرآن» يفضل ظاهر حتى لو التحميل فشل */
      }));
  }
  function stopAllAudio(exceptId) {
    document.querySelectorAll("#audioList audio").forEach(function (el) {
      if (el.dataset.audioId !== exceptId) el.pause();
    });
    if (playingEmbedId && playingEmbedId !== exceptId) {
      playingEmbedId = "";
      clearTimeout(audioFallbackTimer);
      document.querySelectorAll(".audio-embed-host").forEach(function (host) {
        host.innerHTML = "";
        host.classList.add("hidden");
      });
      document.querySelectorAll("[data-audio-status]").forEach(function (el) {
        el.textContent = "";
        el.classList.add("hidden");
      });
      document.querySelectorAll("[data-audio-toggle]").forEach(function (btn) {
        btn.textContent = "▶ تشغيل الصوت";
      });
      document.querySelectorAll("[data-audio-fallback]").forEach(function (el) {
        el.classList.add("hidden");
      });
    }
    /* فيديو المقدمة يفضل ظاهر: إيقافه يعني إعادة تحميله واقف، مش إخفاؤه */
    if (exceptId !== introAudioItem.id && introPlaying) stopIntroVideo();
  }
  function renderAudioLinks() {
    var box = $("audioList");
    if (!box) return;
    if (settings.floosEnabled && !floosCanUse("audio")) { applyFloosLocks(); return; }
    var keepEmbed = playingEmbedId;
    var items = L.mergeAudioLinks(audioLinks);
    var signature = JSON.stringify(items.map(function (item) {
      return [item.id, item.title || "", item.url || "",
        item.createdAt && item.createdAt.seconds || 0];
    }));
    /* تحديث Firestore بنفس القائمة ما يعيدش بناء المشغل ولا يقطع الصوت */
    if (signature === audioListSignature && box.children.length) return;
    audioListSignature = signature;
    box.innerHTML = items.length ? items.map(function (item) {
      var info = L.classifyAudioLink(item.url);
      if (!info) return "";
      var player = info.kind === "audio"
        ? '<audio controls preload="metadata" data-audio-id="' + esc(item.id) +
          '" src="' + esc(info.url) + '"></audio>'
        : '<button type="button" data-audio-toggle="' + esc(item.id) + '">' +
          (keepEmbed === item.id ? "⏸ إيقاف الصوت" : "▶ تشغيل الصوت على طول") + "</button>" +
          '<div class="audio-embed-host hidden" data-embed-host="' + esc(item.id) + '"></div>' +
          '<p class="audio-status muted small hidden" data-audio-status="' + esc(item.id) + '" role="status"></p>';
      return '<div class="audio-item"><div class="audio-icon" aria-hidden="true">🎧</div>' +
        '<div class="audio-body"><strong>' + esc(item.title || "صوتيات") + "</strong>" +
        '<div class="muted small">صوت بس' +
        (item.createdAt ? " · " + fmtDate(item.createdAt) : "") + "</div>" +
        player + "</div></div>";
    }).join("") : '<p class="muted">لسه مفيش صوتيات منشورة.</p>';
    if (keepEmbed && keepEmbed !== introAudioItem.id &&
        !items.some(function (x) { return x.id === keepEmbed; })) playingEmbedId = "";
    box.querySelectorAll("audio").forEach(function (el) {
      el.addEventListener("play", function () { stopAllAudio(el.dataset.audioId); });
    });
    box.querySelectorAll("[data-audio-toggle]").forEach(function (btn) {
      btn.onclick = function () { toggleEmbedAudio(btn.dataset.audioToggle, btn); };
    });
    /* لو القائمة اتحدثت أثناء التشغيل، رجّع المشغّل المخفي زي ما كان */
    if (playingEmbedId) startEmbedAudio(playingEmbedId, true);
  }
  function startEmbedAudio(id, keepPlaying) {
    var item = id === introAudioItem.id ? introAudioItem
      : L.mergeAudioLinks(audioLinks).find(function (x) { return x.id === id; });
    var info = item && L.classifyAudioLink(item.url);
    var host = document.querySelector('[data-embed-host="' + id + '"]');
    if (!info || !host) return;
    if (!keepPlaying) stopAllAudio(id);
    playingEmbedId = id;
    /* يوتيوب ما بيشتغلش موثوق وهو مخفي 1px: المشغل ظاهر جوه الكارت
       نفسه، وبيتبني في نفس لحظة الدوسة بـ autoplay عشان يبدأ على طول،
       وبأزراره تقدر تقدّم وترجع وتتحكم في الصوت من غير ما تخرج بره. */
    var embedUrl = info.embedUrl;
    if (info.kind === "youtube" && info.videoId) {
      embedUrl = "https://www.youtube.com/embed/" + encodeURIComponent(info.videoId) +
        "?autoplay=1&controls=1&playsinline=1&rel=0&modestbranding=1" +
        "&enablejsapi=1&origin=" + encodeURIComponent(location.origin);
    }
    host.classList.remove("hidden");
    host.innerHTML = '<iframe title="مشغّل الصوت" src="' + esc(embedUrl) +
      '" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen' +
      ' referrerpolicy="strict-origin-when-cross-origin"></iframe>';
    var btn = document.querySelector('[data-audio-toggle="' + id + '"]');
    if (btn) btn.textContent = "⏸ إيقاف الصوت";
    var status = document.querySelector('[data-audio-status="' + id + '"]');
    if (status) {
      status.textContent = "بيشتغل دلوقتي جوه الصفحة…";
      status.classList.remove("hidden");
    }
    var frame = host.querySelector("iframe");
    if (frame) {
      frame.addEventListener("load", function () {
        if (playingEmbedId !== id || !status) return;
        status.textContent = "شغال جوه الصفحة، وتقدر تقدّم وترجع من شريط المشغل.";
      });
      frame.addEventListener("error", function () {
        if (playingEmbedId !== id || !status) return;
        status.textContent = "المشغل ما حمّلش، دوس إيقاف وبعدين تشغيل تاني.";
      });
    }
    clearTimeout(audioFallbackTimer);
  }
  function toggleEmbedAudio(id, btn) {
    if (playingEmbedId === id) {
      if (id === introAudioItem.id) introManuallyStopped = true;
      stopAllAudio("");
      return;
    }
    if (id === introAudioItem.id) { introManuallyStopped = false; introGestureStarted = true; }
    startEmbedAudio(id, false);
    toast("بيشتغل على طول جوه الصفحة");
  }
  /* مقدمة الصفحة تحت تحكم الأدمن: الافتراضي intro.mp4، أو فيديو رفعه
     الأدمن مخزّن مقاطع base64 في Firestore بنجمّعه Blob هنا، أو مخفي/محذوف.
     بيحاول يشتغل بصوت لوحده، ولو المتصفح منع الصوت التلقائي يشتغل
     مكتومًا ثم بصوت مع أول لمسة في أي مكان في الصفحة.
     قراءة المقاطع للمسجلين بس، فالفيديو المرفوع يظهر بعد تسجيل الدخول
     (أو لو جلسة الطالب محفوظة من قبل) — قبل الدخول لا نعمل تسجيلًا مجهولًا
     تلقائيًا عشان ما نخرّجش الأدمن لو فتح صفحة الطلبة من نفس المتصفح. */
  var introVideo = $("introVideo");
  var introPlaying = false;
  var introObjectUrl = "", introLoadedKey = "", introLoadSeq = 0, introSettingsReady = false;
  /* كاش الفيديو المخصص على جهاز الطالب: يظهر فورًا في المرات الجاية،
     ويتحدّث لو الأدمن بدّله (videoId/version جديد)، ويتمسح لو اتشال. */
  var INTRO_CACHE = "exam-intro-video-v1", INTRO_CACHE_META = "examIntroCacheMeta";
  function introCacheMeta() {
    try { return JSON.parse(localStorage.getItem(INTRO_CACHE_META) || "null"); }
    catch (e) { return null; }
  }
  function introCacheKey(videoId, version) {
    return location.origin + location.pathname + "__intro__/" +
      encodeURIComponent(videoId) + "/" + encodeURIComponent(String(version || ""));
  }
  async function introCacheGet(videoId, version) {
    if (!("caches" in window)) return null;
    try {
      var cache = await caches.open(INTRO_CACHE);
      var res = await cache.match(introCacheKey(videoId, version));
      return res ? await res.blob() : null;
    } catch (e) { return null; }
  }
  async function introCachePut(videoId, version, blob) {
    if (!("caches" in window)) return;
    try {
      var cache = await caches.open(INTRO_CACHE);
      await cache.put(introCacheKey(videoId, version),
        new Response(blob, { headers: { "Content-Type": blob.type || "video/mp4" } }));
      localStorage.setItem(INTRO_CACHE_META,
        JSON.stringify({ videoId: videoId, version: String(version || "") }));
    } catch (e) { /* الكاش اختياري، الفيديو يشتغل من غيره */ }
  }
  async function introCacheClear() {
    try { localStorage.removeItem(INTRO_CACHE_META); } catch (e) {}
    if (!("caches" in window)) return;
    try { await caches.delete(INTRO_CACHE); } catch (e) {}
  }
  function syncIntroButtons() {
    $("introAudioBtn").textContent = introPlaying ? "⏸ إيقاف" : "▶ تشغيل";
    $("introMuteBtn").textContent = introVideo.muted ? "🔊 تشغيل الصوت" : "🔇 كتم";
  }
  function showIntroFallback(show) {
    var fb = document.querySelector('[data-audio-fallback="default-quran-intro"]');
    if (fb) fb.classList.toggle("hidden", !show);
  }
  function setIntroStatus(text) {
    var el = $("introStatus");
    el.textContent = text || "";
    el.classList.toggle("hidden", !text);
  }
  /* مكان تحميل واضح بدل أي فيديو قديم/افتراضي أثناء التبديل */
  function showIntroLoading(text) {
    $("introLoadingText").textContent = text || "بنجهّز فيديو المقدمة…";
    $("introLoading").classList.remove("hidden");
    introVideo.classList.add("hidden");
  }
  function hideIntroLoading() {
    $("introLoading").classList.add("hidden");
    introVideo.classList.remove("hidden");
  }
  /* شيل الفيديو من الشاشة فورًا: إيقاف + مسح المصدر، من غير ما يفضل فريم قديم */
  function clearIntroVideo() {
    introLoadSeq++;
    introVideo.pause();
    introPlaying = false;
    introVideo.removeAttribute("poster");
    introVideo.removeAttribute("src");
    introVideo.load();
    if (introObjectUrl) { URL.revokeObjectURL(introObjectUrl); introObjectUrl = ""; }
    introLoadedKey = "";
    showIntroFallback(false);
    syncIntroButtons();
  }
  function startIntroVideo(withSound) {
    if (!settings.introEnabled || settings.introSource === "none") return;
    if (!introVideo.getAttribute("src")) return;
    stopAllAudio(introAudioItem.id);
    introManuallyStopped = false;
    if (withSound) introVideo.muted = false;
    var pr = introVideo.play();
    if (pr && pr.catch) pr.catch(function () {
      /* المتصفح منع الصوت التلقائي: شغّله مكتومًا لحد أول لمسة */
      introVideo.muted = true;
      var pr2 = introVideo.play();
      if (pr2 && pr2.catch) pr2.catch(function () {});
      showIntroFallback(true);
      syncIntroButtons();
    });
    syncIntroButtons();
  }
  function stopIntroVideo() {
    introVideo.pause();
    introPlaying = false;
    showIntroFallback(false);
    syncIntroButtons();
  }
  function setIntroSrc(src, key) {
    if (introLoadedKey === key) {
      hideIntroLoading();
      if (!introPlaying && !introManuallyStopped) startIntroVideo(true);
      return;
    }
    introLoadedKey = key;
    if (introObjectUrl && src !== introObjectUrl) {
      URL.revokeObjectURL(introObjectUrl); introObjectUrl = "";
    }
    /* poster خفيف للافتراضي بس، عشان ما يبانش فريم قديم مكان المخصص */
    if (key === "default") introVideo.poster = "intro-poster.jpg";
    else introVideo.removeAttribute("poster");
    introVideo.src = src;
    introVideo.load();
    hideIntroLoading();
    if (!introManuallyStopped) startIntroVideo(true);
  }
  function showIntroBlob(blob, key) {
    if (introObjectUrl) URL.revokeObjectURL(introObjectUrl);
    introObjectUrl = URL.createObjectURL(blob);
    introLoadedKey = "";
    setIntroSrc(introObjectUrl, key);
  }
  function base64ToBytes(b64) {
    var bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  async function loadCustomIntro(videoId) {
    var cachedMeta = introCacheMeta();
    var cachedVersion = cachedMeta && cachedMeta.videoId === videoId
      ? cachedMeta.version : null;
    var shownKey = cachedVersion !== null
      ? "custom:" + videoId + ":" + cachedVersion : "";
    if (shownKey && introLoadedKey === shownKey) {
      if (!introPlaying && !introManuallyStopped) startIntroVideo(true);
      return;
    }
    var seq = ++introLoadSeq;
    /* أول حاجة: شيل أي فيديو قديم/افتراضي من الشاشة وحط مكان تحميل */
    clearIntroVideo(); introLoadSeq = seq;
    showIntroLoading("بنحمّل فيديو المقدمة…");
    setIntroStatus("");
    /* الكاش المحلي يظهر فورًا من غير انتظار Firestore */
    if (cachedVersion !== null) {
      var cached = await introCacheGet(videoId, cachedVersion);
      if (seq !== introLoadSeq) return;
      if (cached && cached.size) {
        showIntroBlob(cached, shownKey);
        if (!auth.currentUser) return;
        /* نتحقق في الخلفية إن النسخة لسه هي الحالية */
      }
    }
    if (!auth.currentUser) {
      if (introLoadedKey !== shownKey || !shownKey) {
        showIntroLoading("سجّل دخول عشان يظهر فيديو المقدمة.");
      }
      return;
    }
    try {
      var metaDoc = await db.collection("examAppIntroVideo").doc(videoId).get();
      if (seq !== introLoadSeq) return;
      if (!metaDoc.exists) throw new Error("intro-missing");
      var meta = metaDoc.data();
      var key = "custom:" + videoId + ":" + String(meta.version || "");
      if (introLoadedKey === key) return; /* الكاش هو النسخة الحالية */
      /* النسخة اتغيرت: شيل المعروض وحط تحميل لحد ما الجديد يجهز */
      clearIntroVideo(); introLoadSeq = seq;
      showIntroLoading("بنحمّل فيديو المقدمة الجديد…");
      /* المقاطع بالتوازي (8 في المرة) بدل انتظارها واحد ورا التاني */
      var chunksRef = db.collection("examAppIntroVideo").doc(videoId)
        .collection("chunks");
      var totalChunks = Number(meta.chunkCount), chunkDocs = [];
      for (var start = 0; start < totalChunks; start += 8) {
        var batch = [];
        for (var ci = start; ci < Math.min(start + 8, totalChunks); ci++) {
          batch.push(chunksRef.doc(String(ci).padStart(3, "0")).get());
        }
        chunkDocs = chunkDocs.concat(await Promise.all(batch));
        if (seq !== introLoadSeq) return;
      }
      var chunks = chunkDocs
        .filter(function (d) { return d.exists; })
        .map(function (d) { return d.data(); })
        .filter(function (c) { return c.version === meta.version; })
        .sort(function (a, b) { return a.index - b.index; });
      if (chunks.length !== Number(meta.chunkCount)) throw new Error("intro-incomplete");
      var parts = chunks.map(function (c, idx) {
        if (Number(c.index) !== idx) throw new Error("intro-incomplete");
        return base64ToBytes(c.data);
      });
      var blob = new Blob(parts, { type: meta.mimeType || "video/mp4" });
      if (blob.size !== Number(meta.sizeBytes)) throw new Error("intro-size");
      introCachePut(videoId, meta.version, blob);
      setIntroStatus("");
      showIntroBlob(blob, key);
    } catch (e) {
      if (seq !== introLoadSeq) return;
      if (introLoadedKey.indexOf("custom:" + videoId + ":") === 0) return;
      /* ما نعرضش الافتراضي/القديم مكان المخصص: مكان تحميل ورسالة واضحة */
      clearIntroVideo(); introLoadSeq = seq;
      showIntroLoading("معرفناش نحمّل فيديو المقدمة دلوقتي.");
      setIntroStatus("جرّب تحدّث الصفحة، ولو فضلت كده بلّغ الإدارة.");
    }
  }
  function syncIntroFromSettings() {
    introSettingsReady = true;
    $("introTitle").textContent = "🎧 " + (settings.introTitle || "قرآن");
    var visible = settings.introEnabled && settings.introSource !== "none";
    /* الإخفاء/الشيل يختفي عند الطلبة فورًا ويمسح الكاش */
    $("introAudioCard").classList.toggle("hidden", !visible);
    if (!visible) { clearIntroVideo(); introCacheClear(); setIntroStatus(""); return; }
    if (settings.introSource === "custom" && settings.introVideoId) {
      loadCustomIntro(settings.introVideoId);
      return;
    }
    introCacheClear();
    setIntroStatus("");
    setIntroSrc("intro.mp4", "default");
  }
  auth.onAuthStateChanged(function () {
    if (introSettingsReady) syncIntroFromSettings();
  });
  introVideo.addEventListener("play", function () {
    introPlaying = true;
    if (!introVideo.muted) showIntroFallback(false);
    syncIntroButtons();
  });
  introVideo.addEventListener("pause", function () {
    introPlaying = false;
    syncIntroButtons();
  });
  /* الفيديو يتكرر على طول وما يقفش عند آخره (loop في HTML + احتياطي هنا)،
     إلا لو الطالب وقّفه بنفسه من زر الإيقاف فيفضل واقف */
  introVideo.loop = true;
  introVideo.addEventListener("ended", function () {
    if (introManuallyStopped) return;
    introVideo.currentTime = 0;
    var pr = introVideo.play();
    if (pr && pr.catch) pr.catch(function () {});
  });
  introVideo.addEventListener("volumechange", syncIntroButtons);
  $("introAudioBtn").onclick = function () {
    if (introPlaying) { introManuallyStopped = true; stopIntroVideo(); }
    else { introGestureStarted = true; startIntroVideo(true); }
  };
  $("introMuteBtn").onclick = function () {
    introVideo.muted = !introVideo.muted;
    if (!introVideo.muted && !introPlaying && !introManuallyStopped) startIntroVideo(true);
    syncIntroButtons();
  };
  /* لايك الـintro بس: مرة واحدة لكل طالب ويقدر يشيله، والعدد عند الكل */
  var introLiked = false, introLikesUnsub = null;
  function renderIntroLike(count) {
    $("introLikeCount").textContent = count;
    $("introLikeBtn").firstChild.textContent = introLiked ? "❤️ " : "🤍 ";
    $("introLikeBtn").setAttribute("aria-pressed", introLiked ? "true" : "false");
  }
  function subscribeIntroLikes() {
    if (introLikesUnsub) { introLikesUnsub(); introLikesUnsub = null; }
    if (!auth.currentUser) { introLiked = false; renderIntroLike(0); return; }
    introLikesUnsub = db.collection("examAppIntroLikes").limit(1000)
      .onSnapshot(function (snap) {
        introLiked = snap.docs.some(function (d) { return d.id === auth.currentUser.uid; });
        renderIntroLike(snap.size);
      }, function () { /* العدّاد يفضل زي ما هو لو القراءة فشلت */ });
  }
  $("introLikeBtn").onclick = async function () {
    if (!auth.currentUser) return toast("سجّل دخول الأول عشان تعمل لايك", true);
    var ref = db.collection("examAppIntroLikes").doc(auth.currentUser.uid);
    this.disabled = true;
    try {
      if (introLiked) await ref.delete();
      else await ref.set({ uid: auth.currentUser.uid,
        createdAt: firebase.firestore.FieldValue.serverTimestamp() });
    } catch (e) {
      toast("معرفناش نسجّل اللايك، جرّب تاني", true);
    } finally { this.disabled = false; }
  };
  auth.onAuthStateChanged(function () { subscribeIntroLikes(); });
  renderAudioLinks();
  /* ما فيش مصدر فيديو في HTML أصلًا: ما يظهرش أي فيديو قبل أول إعدادات،
     عشان لو الأدمن مخفي/شايل/مبدّل الفيديو ما يظهرش القديم لحظة */
  showIntroLoading("بنجهّز فيديو المقدمة…");
  ["pointerdown", "touchstart", "keydown"].forEach(function (ev) {
    document.addEventListener(ev, function (e) {
      if (introGestureStarted || introManuallyStopped) return;
      if (!settings.introEnabled || settings.introSource === "none") return;
      if (e.target && e.target.closest &&
          e.target.closest("#introAudioBtn,#introMuteBtn,#introVideo,#introLikeBtn")) return;
      introGestureStarted = true;
      startIntroVideo(true);
      toast("اشتغل فيديو المقدمة");
    }, { passive: true });
  });

  /* ---------- التبويبات ---------- */
  document.querySelectorAll(".tabs button").forEach(function (btn) {
    btn.onclick = function () {
      document.querySelectorAll(".tabs button").forEach(function (b) { b.classList.remove("active"); });
      btn.classList.add("active");
      document.querySelectorAll("[data-shell-tab]").forEach(function (b) {
        b.classList.toggle("active", b.dataset.shellTab === btn.dataset.tab);
      });
      ["exams", "upload", "empty", "messages", "results", "mistakes", "suggest", "flos"].forEach(function (t) {
        $("tab-" + t).classList.toggle("hidden", t !== btn.dataset.tab);
      });
      if (btn.dataset.tab === "exams" && (floosCanUse("examsOwn") || floosCanUse("examsOthers"))) loadExams();
      if (btn.dataset.tab === "results" || btn.dataset.tab === "mistakes") {
        if (floosCanUse("results") || floosCanUse("examsOwn") || floosCanUse("examsOthers")) loadResults();
        renderMistakes();
      }
      if (btn.dataset.tab === "flos") renderFloosCards();
      if (btn.dataset.tab === "suggest") subscribeSuggestions();
      if (btn.dataset.tab === "messages") { renderMessages(); markAnnouncementsRead(); }
    };
  });
  function openTab(name) {
    document.querySelector('.tabs button[data-tab="' + name + '"]').click();
  }
  /* قائمة DULMS اللي في الجنب: Quiz / رفع الأسئلة / نتايج وباقي الأقسام */
  document.querySelectorAll("[data-shell-tab]").forEach(function (btn) {
    btn.onclick = function () {
      if (btn.dataset.shellTab === "profile") {
        openTab("exams");
        $("studentProfileCard").scrollIntoView({ behavior: "smooth" });
        return;
      }
      openTab(btn.dataset.shellTab);
      window.scrollTo({ top: 0, behavior: "smooth" });
    };
  });

  /* ---------- محاولات الامتحان الإجباري ----------
     كل بدء يتسجل مستند محاولة برقم محدد قبل فتح الأسئلة، فالطالب
     ما يقدرش يتجاوز عدد المحاولات اللي الأدمن كتبه. المحاولة الشغالة
     يقدر يكمّلها لحد موعد قفلها، وبعد التسليم/انتهاء الوقت تتحسب
     مستخدمة، وبره وقت فتح/قفل الامتحان ما فيش إعادة خالص. */
  function subscribeMandatoryAttempts() {
    mandatoryAttemptsLoaded = false;
    unsubs.push(db.collection("examAppExamAttempts")
      .where("studentUid", "==", me.uid).limit(200)
      .onSnapshot(function (snap) {
        var byExam = {};
        snap.docs.forEach(function (d) {
          var a = Object.assign({ id: d.id }, d.data());
          if (!byExam[String(a.examId)]) byExam[String(a.examId)] = [];
          byExam[String(a.examId)].push(a);
          if (a.status === "started" && Number(a.deadlineMs) <= Date.now() &&
              !expiringAttemptIds[a.id]) {
            expiringAttemptIds[a.id] = true;
            d.ref.update({
              status: "expired",
              expiredAtMs: Date.now(),
              updatedAt: firebase.firestore.FieldValue.serverTimestamp()
            }).catch(function () { delete expiringAttemptIds[a.id]; });
          }
        });
        mandatoryAttemptsByExamId = byExam;
        mandatoryAttemptsLoaded = true;
        renderExams();
      }, function () {
        mandatoryAttemptsLoaded = false;
        renderExams();
      }));
  }
  function attemptStateFor(ex) {
    return L.mandatoryAttemptState(ex,
      mandatoryAttemptsByExamId[String(ex && ex.id)] || [],
      submittedCountsByExamId[String(ex && ex.id)] || 0);
  }
  function generalAttemptState(ex) {
    var limit = L.floosEffectiveAttemptsLimit(ex, settings,
      { features: floosAccessFeatures, attemptsLimit: floosAccessAttempts });
    var used = submittedCountsByExamId[String(ex && ex.id)] || 0;
    var active = L.isMandatoryExam(ex) ? attemptStateFor(ex).activeAttempt : null;
    if (limit === null) {
      return { limit: null, used: used, remaining: null, unlimited: true,
        activeAttempt: active, exhausted: false };
    }
    return { limit: limit, used: Math.min(used, limit), remaining: Math.max(0, limit - used),
      activeAttempt: active, exhausted: !active && used >= limit };
  }
  function attemptsLabel(state) {
    return state.unlimited
      ? "محاولات مفتوحة · عملت " + state.used
      : "محاولاتك " + state.used + " من " + state.limit;
  }

  function attemptMetaKey(examId) { return "examAttemptMeta:" + me.uid + ":" + examId; }
  function saveAttemptMeta(examId, meta) {
    try {
      var list = JSON.parse(localStorage.getItem(attemptMetaKey(examId)) || "[]");
      list.push(meta); localStorage.setItem(attemptMetaKey(examId), JSON.stringify(list.slice(-20)));
    } catch (e) {}
  }
  function loadAttemptMeta(examId) {
    try { return JSON.parse(localStorage.getItem(attemptMetaKey(examId)) || "[]"); }
    catch (e) { return []; }
  }
  /* ---------- استكمال امتحان ما خلّصش ----------
     أول ما الطالب يبدأ، المحاولة بتتسجل على جهازه (إجاباته والمقالي
     والمؤقت ووقفته) وتتحدّث مع كل إجابة، فلو خرج من الصفحة ورجع
     يلاقي شريط أصفر: «استكمال باقي الامتحان» أو «الانتهاء».
     بتتمسح أول ما التسليم ينجح. */
  function inProgressKey() { return "examInProgress:" + (me && me.uid ? me.uid : "student"); }
  function loadInProgressMap() {
    try {
      var map = JSON.parse(localStorage.getItem(inProgressKey()) || "{}");
      return map && typeof map === "object" && !Array.isArray(map) ? map : {};
    } catch (e) { return {}; }
  }
  function saveInProgressMap(map) {
    try { localStorage.setItem(inProgressKey(), JSON.stringify(map)); } catch (e) {}
  }
  function saveInProgress() {
    if (!me || !currentExam || examSubmitted) return;
    var map = loadInProgressMap();
    map[String(currentExam.id)] = {
      examId: currentExam.id,
      examTitle: currentExam.title || "",
      answers: L.normalizeAnswers(currentExam.questions, answers),
      phase: examPhase === "essay" ? "essay" : "objective",
      qIndex: qIndex,
      flagged: flaggedQuestions || {},
      startedAtMs: examStartedAtMs || Date.now(),
      deadlineAtMs: examDeadlineAtMs || 0,
      durationMinutes: durationMinutes,
      selectedIndices: currentExam.__selectedIndices || null,
      selectionOrder: currentExam.__selectionOrder || "file",
      selectionCount: currentExam.__selectionCount || 0,
      selectionRange: currentExam.__selectionRange || null,
      selectionKind: currentExam.__selectionKind || "all",
      attemptId: currentAttempt ? currentAttempt.id : null,
      attemptNumber: currentAttempt ? Number(currentAttempt.attemptNumber) : null,
      updatedAtMs: Date.now()
    };
    saveInProgressMap(map);
  }
  function clearInProgress(examId) {
    var map = loadInProgressMap();
    delete map[String(examId)];
    saveInProgressMap(map);
    renderResumeBanner();
  }
  /* مسودة قديمة (إجابات بس، من قبل خاصية الاستكمال) تتحول لمحاولة قابلة للاستكمال */
  function legacyDraftRecord(ex) {
    if (!me || !ex) return null;
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem("examAnswers:" + me.uid + ":" + ex.id) || "null"); }
    catch (e) { saved = null; }
    if (!Array.isArray(saved) || !L.answeredCount(L.normalizeAnswers(ex.questions, saved))) return null;
    var duration = L.mandatoryDuration(ex) || settings.defaultDurationMinutes || 30;
    return {
      examId: ex.id, examTitle: ex.title || "", answers: saved,
      phase: "objective", qIndex: 0, flagged: {},
      startedAtMs: Date.now(), deadlineAtMs: Date.now() + duration * 60000,
      durationMinutes: duration, attemptId: null, attemptNumber: null,
      updatedAtMs: Date.now(), legacy: true
    };
  }
  function savedAttemptFor(ex) {
    if (!ex) return null;
    return loadInProgressMap()[String(ex.id)] || legacyDraftRecord(ex);
  }
  function savedAttempts() {
    if (!me) return [];
    var out = [];
    exams.forEach(function (ex) {
      var rec = savedAttemptFor(ex);
      if (!rec) return;
      /* محاولة اتسلّمت خلاص وخلصت المحاولات: دي بقايا قديمة، نمسحها */
      if (generalAttemptState(ex).exhausted && !rec.attemptId) {
        var map = loadInProgressMap(); delete map[String(ex.id)]; saveInProgressMap(map);
        try { localStorage.removeItem("examAnswers:" + me.uid + ":" + ex.id); } catch (e) {}
        return;
      }
      out.push({ exam: ex, record: rec });
    });
    return out;
  }
  function renderResumeBanner() {
    var box = $("resumeBanner");
    if (!box) return;
    var list = inExam ? [] : savedAttempts().filter(function (item) {
      return L.floosCanTakeExam(settings, floosAccessFeatures, item.exam, me.uid, me.universityId);
    });
    if (!list.length) { box.classList.add("hidden"); box.innerHTML = ""; return; }
    box.innerHTML = "<h2>⏳ عندك امتحان ما خلّصتوش</h2>" +
      '<p class="small">إجاباتك متسجلة على جهازك. كمّل من مكان ما وقفت، أو انهي وسلّم على كده.</p>' +
      list.map(function (item) {
        var ex = item.exam, rec = item.record;
        var norm = L.normalizeAnswers(ex.questions, rec.answers);
        var answered = L.answeredCount(norm),
          total = (Array.isArray(rec.selectedIndices) && rec.selectedIndices.length)
            || ex.questions.length || ex.questionCount || 0;
        var expired = Number(rec.deadlineAtMs) > 0 && Number(rec.deadlineAtMs) <= Date.now();
        var minsLeft = expired ? 0 : Math.ceil((Number(rec.deadlineAtMs) - Date.now()) / 60000);
        return '<div class="resume-item"><div><strong>' + esc(ex.title) + "</strong>" +
          '<div class="small">جاوبت ' + answered + " من " + total + " سؤال" +
          (expired ? " · الوقت خلص، دوس «الانتهاء» عشان تتسلّم إجاباتك"
            : minsLeft > 0 ? " · باقي حوالي " + minsLeft + " دقيقة" : "") +
          "</div></div>" +
          '<div class="resume-actions">' +
          '<button type="button" data-resume-exam="' + esc(ex.id) + '"' +
          (expired ? " disabled" : "") + ">استكمال باقي الامتحان</button>" +
          '<button type="button" class="gold" data-finish-exam="' + esc(ex.id) +
          '">الانتهاء</button></div></div>';
      }).join("");
    box.classList.remove("hidden");
    box.querySelectorAll("[data-resume-exam]").forEach(function (btn) {
      btn.onclick = function () { resumeSavedAttempt(btn.dataset.resumeExam, false); };
    });
    box.querySelectorAll("[data-finish-exam]").forEach(function (btn) {
      btn.onclick = function () { resumeSavedAttempt(btn.dataset.finishExam, true); };
    });
  }
  function resumeSavedAttempt(examId, finishOnly) {
    var ex = exams.find(function (e) { return String(e.id) === String(examId); });
    if (!ex) return toast("الامتحان ده مش موجود دلوقتي", true);
    var rec = savedAttemptFor(ex);
    if (!rec) { renderResumeBanner(); return toast("ما لقيناش محاولة متسجلة للامتحان ده", true); }
    currentExam = ex;
    startExam(rec, finishOnly);
  }
  window.addEventListener("pagehide", function () { if (inExam) saveInProgress(); });
  document.addEventListener("visibilitychange", function () {
    if (document.hidden && inExam) saveInProgress();
  });

  /* ---------- قائمة الأخطاء ----------
     كل الأسئلة الاختيارية اللي غلط فيها (ومن غير إجابة متعلمة لوحدها)
     متجمعة في قائمة واحدة، والمقالي لوحده من غير إجابة صح لأنه
     بيتصحح يدوي. لو المراجعة مقفولة من الإدارة ما تظهرش الإجابات. */
  function choiceLabel(q, ci) {
    if (ci == null || ci < 0 || !q.choices || q.choices[ci] == null) return null;
    return "abcdefgh"[ci] + ". " + q.choices[ci];
  }
  function resultIndices(result, qs) {
    if (result && Array.isArray(result.questionIndices) && result.questionIndices.length) {
      return result.questionIndices.filter(function (i) { return qs[i]; });
    }
    var answers = result && Array.isArray(result.answers) ? result.answers : [];
    var details = result && Array.isArray(result.details) ? result.details : [];
    return qs.map(function (q, i) { return i; }).filter(function (i) {
      if (answers[i] === -2 || answers[i] === "\u0000__not_selected__") return false;
      if (details[i] && details[i].skipped) return false;
      return i < Math.max(answers.length, details.length) || !answers.length;
    });
  }
  /* إجابات مترتبة على مكانها الأصلي وعليها علامة المستبعد (-2) بره
     المختار: دي محاذاة خلاص حتى لو علامة answersAligned ضاعت،
     وترتيبها تاني بيبوّظ الدرجة. نعلّمها قبل أي إصلاح ترتيب. */
  function markAlignedIfMarkers(result) {
    if (!result || result.answersAligned === true ||
        !Array.isArray(result.answers) ||
        !Array.isArray(result.questionIndices) ||
        !result.questionIndices.length) return;
    var selected = {};
    result.questionIndices.forEach(function (i) { selected[Number(i)] = true; });
    var hasOutsideMarker = result.answers.some(function (a, i) {
      return !selected[i] &&
        (a === -2 || a === "\u0000__not_selected__");
    });
    if (hasOutsideMarker) result.answersAligned = true;
  }
  function subsetForResult(exam, result) {
    markAlignedIfMarkers(result);
    var qs = exam.questions || [];
    L.repairResultAnswers(result, qs);
    var idx = resultIndices(result, qs);
    return {
      exam: Object.assign({}, exam, {
        questions: selectedQuestionsFromIndices(qs, idx, result.selectionKind)
      }),
      answers: idx.map(function (i) { return (result.answers || [])[i]; }),
      details: idx.map(function (i) { return (result.details || [])[i] || {}; }),
      count: idx.length
    };
  }
  function selectedCount(result) {
    if (result && Array.isArray(result.questionIndices) && result.questionIndices.length) {
      return result.questionIndices.length;
    }
    var answers = result && Array.isArray(result.answers) ? result.answers : [];
    var kept = answers.filter(function (a) {
      return a !== -2 && a !== "\u0000__not_selected__";
    }).length;
    return kept || result.totalQuestions || 0;
  }

  /* الدرجة على طول: أي نتيجة (حتى قديمة عمرها ما اتوافق عليها) تتحسب
     محليًا من مفتاح الإجابات وتظهر هي وPreview والأخطاء فورًا، من غير
     موافق ونشر من الإدارة. درجة المقال بس يدوية وقيد المراجعة. */
  var answerKeyCache = {};
  async function fetchAnswerKey(examId) {
    var id = String(examId || "");
    if (!id) return null;
    if (id in answerKeyCache) return answerKeyCache[id];
    try {
      var doc = await db.collection("examAppAnswerKeys").doc(id).get();
      answerKeyCache[id] = doc.exists && Array.isArray(doc.data().correct)
        ? doc.data().correct : null;
    } catch (e) { return null; /* خطأ مؤقت ما يتحفظش: المحاولة الجاية تعيد */ }
    return answerKeyCache[id];
  }
  async function ensureImmediateGrade(result) {
    if (!result) return result;
    markAlignedIfMarkers(result);
    /* الدرجة دايمًا تتحسب من المفتاح الحالي: درجة قديمة اتحسبت
       بمحاذاة/مفتاح غلط ما تفضلش معروضة. */
    var ex = exams.find(function (e) { return String(e.id) === String(result.examId); });
    if (ex && !(ex.questions || []).length) ex = await ensureExamFull(ex);
    if (!ex || !(ex.questions || []).length) {
      try {
        var doc = await db.collection("examAppExams").doc(result.examId).get();
        if (doc.exists) ex = Object.assign({ id: doc.id }, doc.data());
      } catch (e) {}
    }
    var key = await fetchAnswerKey(result.examId);
    if (!key) { result.__immediateTried = false; return result; }
    result.__immediateTried = true;
    var questions = ex && Array.isArray(ex.questions) && ex.questions.length
      ? ex.questions : key.map(function () { return {}; });
    /* الإصلاح بأسئلة الامتحان عشان يفرّق ترتيب العرض عن المحاذاة
       وما يبدّلش إجابات سليمة ويحفظ التبديلة (14 من 21) */
    L.repairResultAnswers(result, questions);
    var g = window.ExamParser.gradeAnswers(questions, result.answers || [], key, result.questionIndices);
    /* نتيجة قديمة درجتها غلط: صححها واحفظ التصحيح نفسه عشان
       ما ترجعش غلط في أي فتح بعد كده (من غير لمس الحالة/المقال) */
    var staleGrade = result.__answersRepaired || result.grade !== g.score ||
      result.percent !== g.percent || result.objectiveTotal !== g.total;
    result.grade = g.score;
    result.percent = g.percent;
    result.objectiveTotal = g.total;
    if (result.essayTotal == null) result.essayTotal = g.essayTotal;
    result.details = g.details;
    result.__immediateGrade = true;
    if (staleGrade && result.id) {
      try {
        await db.collection("examAppResults").doc(result.id).update({
          grade: g.score, percent: g.percent, objectiveTotal: g.total,
          details: g.details, answers: result.answers, answersAligned: true
        });
        result.__answersRepaired = false;
      } catch (e) { /* العرض مصحح حتى لو الحفظ اترفض */ }
    }
    return result;
  }
  var immediateGradesInFlight = null;
  function ensureImmediateGrades(results) {
    /* ما نصلّحش الترتيب هنا من غير أسئلة الامتحان: التبديل الأعمى
       هو اللي بوّظ درجات سليمة. ensureImmediateGrade بيصلّح بيها. */
    var list = (Array.isArray(results) ? results : []).filter(function (r) {
      return r && !r.__immediateTried;
    });
    if (!list.length) return Promise.resolve(false);
    if (immediateGradesInFlight) return immediateGradesInFlight;
    immediateGradesInFlight = Promise.all(list.map(ensureImmediateGrade))
      .then(function () {
        if (me) { try { dataCache.write("results:" + me.uid, results); } catch (e) {} }
        return true;
      })
      .catch(function () { return false; })
      .finally(function () { immediateGradesInFlight = null; });
    return immediateGradesInFlight;
  }
  /* حذف خطأ من «قايمة أخطائي»: إخفاء محلي على جهاز الطالب بس،
     النتيجة والدرجة والمراجعة ما بيتمسوش. المفتاح: نتيجة + رقم السؤال */
  function hiddenMistakesKey() {
    return "examHiddenMistakes:" + (me ? (me.universityId || me.uid) : "guest");
  }
  function loadHiddenMistakes() {
    try {
      var v = JSON.parse(localStorage.getItem(hiddenMistakesKey()) || "[]");
      return Array.isArray(v) ? v : [];
    } catch (e) { return []; }
  }
  function saveHiddenMistakes(list) {
    try { localStorage.setItem(hiddenMistakesKey(), JSON.stringify(list.slice(-2000))); }
    catch (e) {}
  }
  function mistakeKey(resultId, qIndex) { return String(resultId) + ":" + qIndex; }
  function isMistakeHidden(resultId, qIndex) {
    return loadHiddenMistakes().indexOf(mistakeKey(resultId, qIndex)) >= 0;
  }
  function mistakesItemsHtml(exam, chosen, correct, resultId) {
    var qs = exam.questions || [];
    var wrong = orderedIndices(qs).filter(function (i) {
      return qs[i].type !== "essay" && correct && correct[i] >= 0 && chosen[i] !== correct[i] &&
        !(resultId && isMistakeHidden(resultId, i));
    });
    if (!wrong.length) {
      return '<p class="muted small">🎉 ما فيش أخطاء ظاهرة في الاختياري هنا.</p>';
    }
    return wrong.map(function (i) {
      var q = qs[i], unanswered = !(chosen[i] >= 0);
      return '<div class="mistake-item' + (unanswered ? " unanswered" : "") + '"' +
        (resultId ? ' data-mistake-result="' + esc(resultId) +
          '" data-mistake-q="' + i + '" role="button" tabindex="0" title="دوس عشان تروح للسؤال"' : "") + '>' +
        '<div class="mistake-q">سؤال ' + questionNumber(q, i, qs) + ": " +
        window.ExamParser.formatMathHtml(q.text) + "</div>" +
        (unanswered
          ? '<p><span class="badge blocked">من غير إجابة</span></p>'
          : '<p class="mistake-wrong">✗ إجابتك: ' +
            window.ExamParser.formatMathHtml(choiceLabel(q, chosen[i]) || "") + "</p>") +
        '<p class="mistake-correct">✓ الإجابة الصح: ' +
        window.ExamParser.formatMathHtml(choiceLabel(q, correct[i]) || "") + "</p>" +
        (resultId ? '<p class="mistake-open">دوس عشان تروح للسؤال 👆</p>' +
          '<button type="button" class="mistake-delete" data-delete-mistake="' +
          esc(resultId) + '" data-delete-q="' + i +
          '" title="احذف الخطأ ده من قايمة أخطائي">🗑 احذف الخطأ</button>' : "") + "</div>";
    }).join("");
  }
  function essayAnswersHtml(exam, chosen, resultId) {
    var qs = exam.questions || [];
    var essay = orderedIndices(qs).filter(function (i) {
      return qs[i].type === "essay" && !(resultId && isMistakeHidden(resultId, i));
    });
    if (!essay.length) return "";
    return "<h4>المقالي (بيتصحح يدوي، درجته لوحدها)</h4>" + essay.map(function (i) {
      var q = qs[i], mine = typeof chosen[i] === "string" ? chosen[i].trim() : "";
      return '<div class="mistake-item mistake-essay">' +
        '<div class="mistake-q">سؤال ' + questionNumber(q, i, qs) + ": " +
        window.ExamParser.formatMathHtml(q.text) + "</div>" +
        (mine ? '<p>إجابتك: ' + esc(mine) + "</p>"
          : '<p><span class="badge blocked">من غير إجابة</span></p>') +
        essayReviewHtml(q, i, mine).replace(/<textarea[\s\S]*?<\/textarea>/, "") +
        (resultId ? '<button type="button" class="mistake-delete" data-delete-mistake="' +
          esc(resultId) + '" data-delete-q="' + i +
          '" title="احذف ده من قايمة أخطائي">🗑 احذف</button>' : "") + "</div>";
    }).join("");
  }
  /* تأكيد عدم الأخطاء: إعادة اختبار الأسئلة الاختيارية وصح/غلط الغلط بس،
     جوه قايمة الأخطاء ومن غير محاولة امتحان جديدة. الصح يتشال من القايمة،
     والغلط أو اللي من غير إجابة يفضل ويتكرر في جولة جديدة على طول. */
  var mistakesRetest = null;
  function collectMistakeRetestItems() {
    var byQuestion = {}, items = [];
    (myResults || []).forEach(function (r) {
      var ex = exams.find(function (e) { return String(e.id) === String(r.examId); });
      if (!ex || !L.reviewEnabled(ex) || !(ex.questions || []).length ||
          !Array.isArray(r.details)) return;
      var sub = subsetForResult(ex, r);
      sub.exam.questions.forEach(function (q, i) {
        var kind = L.questionKind(q);
        if (kind === "essay") return;
        var correct = sub.details[i] ? sub.details[i].correct : -1;
        var chosen = sub.answers[i] !== undefined ? sub.answers[i]
          : (sub.details[i] ? sub.details[i].chosen : -1);
        if (!(correct >= 0) || chosen === correct ||
            isMistakeHidden(r.id, i)) return;
        var orig = q.__origIndex != null ? q.__origIndex : i;
        var dedupeKey = String(ex.id) + ":" + orig;
        var item = byQuestion[dedupeKey];
        if (!item) {
          item = {
            dedupeKey: dedupeKey, keys: [], examTitle: r.examTitle || ex.title || "امتحان",
            displayNumber: q.__displayNumber || questionNumber(q, i, sub.exam.questions),
            kind: kind, question: q, correctIndex: correct
          };
          byQuestion[dedupeKey] = item;
          items.push(item);
        }
        var key = mistakeKey(r.id, i);
        if (item.keys.indexOf(key) < 0) item.keys.push(key);
      });
    });
    var kindOrder = { mcq: 0, tf: 1, essay: 2 };
    return items.sort(function (a, b) {
      return kindOrder[a.kind] - kindOrder[b.kind] ||
        String(a.examTitle).localeCompare(String(b.examTitle)) ||
        a.displayNumber - b.displayNumber;
    });
  }
  function renderMistakesRetest(feedback) {
    var box = $("mistakesRetestBox");
    if (!box) return;
    if (!mistakesRetest || !mistakesRetest.items.length) {
      box.innerHTML = feedback || "";
      return;
    }
    box.innerHTML = '<div class="mistakes-box"><h3>✅ تأكيد عدم الأخطاء</h3>' +
      (feedback || "") +
      '<p class="muted small">جولة ' + mistakesRetest.round + " · " +
      mistakesRetest.items.length + " سؤال غلط. جاوبهم من غير ما تبص على الإجابة، " +
      "اللي تجاوبه صح هيتشال من قايمة أخطائي، واللي تغلط فيه هيفضل ويتكرر تاني.</p>" +
      mistakesRetest.items.map(function (item, i) {
        var q = item.question;
        return '<div class="mistake-item"><div class="mistake-q">' +
          (i + 1) + ". " + esc(item.examTitle) + " · سؤال " + item.displayNumber +
          " (" + questionKindLabel(item.kind) + "): " +
          window.ExamParser.formatMathHtml(q.text) + "</div>" +
          (q.image && /^data:image\//.test(q.image)
            ? '<div class="dulms-fig"><img src="' + q.image +
              '" alt="صورة السؤال" loading="lazy"></div>' : "") +
          (q.choices || []).map(function (choice, ci) {
            return '<label style="display:block;margin:6px 0">' +
              '<input type="radio" name="mistakesRetest-' + i + '" value="' + ci + '"> ' +
              window.ExamParser.formatMathHtml(choiceLabel(q, ci) || choice) + "</label>";
          }).join("") + "</div>";
      }).join("") +
      '<div class="row"><button type="button" data-retest-check="1">' +
      "سلّم تأكيد عدم الأخطاء</button>" +
      '<button type="button" class="ghost" data-retest-cancel="1">إلغاء</button></div></div>';
    box.querySelector("[data-retest-check]").onclick = checkMistakesRetest;
    box.querySelector("[data-retest-cancel]").onclick = function () {
      mistakesRetest = null;
      box.innerHTML = "";
    };
    box.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  async function startMistakesRetest() {
    await ensureImmediateGrades(myResults);
    var items = collectMistakeRetestItems();
    if (!items.length) return toast("ما فيش أسئلة غلط اختيارية أو صح/غلط تتأكد منها دلوقتي");
    mistakesRetest = { items: items, round: 1 };
    renderMistakesRetest("");
  }
  function checkMistakesRetest() {
    if (!mistakesRetest) return;
    var answers = mistakesRetest.items.map(function (item, i) {
      var picked = document.querySelector(
        'input[name="mistakesRetest-' + i + '"]:checked');
      return picked ? Number(picked.value) : -1;
    });
    var outcome = L.mistakesRetestOutcome(mistakesRetest.items, answers);
    if (outcome.correctKeys.length) {
      var hidden = loadHiddenMistakes();
      outcome.correctKeys.forEach(function (key) {
        if (hidden.indexOf(key) < 0) hidden.push(key);
      });
      saveHiddenMistakes(hidden);
    }
    renderMistakes();
    if (!outcome.wrongItems.length) {
      mistakesRetest = null;
      renderMistakesRetest('<div class="mistakes-box"><h3>🎉 تأكيد عدم الأخطاء خلص</h3>' +
        '<p>جاوبت كل الأسئلة الغلط صح، واتشالت من قايمة أخطائي.</p></div>');
      toast("برافو، كل الأخطاء اتأكدت واتشالت من القايمة");
      return;
    }
    var nextRound = mistakesRetest.round + 1;
    mistakesRetest = { items: outcome.wrongItems, round: nextRound };
    renderMistakesRetest('<p class="muted small">✅ صح ' +
      outcome.correctItems.length + " واتشال من القايمة · لسه غلط " +
      outcome.wrongItems.length + "، هيتكرروا دلوقتي في جولة جديدة.</p>");
  }

  /* «قايمة أخطائي» لوحدها: متجمعة حسب الامتحان والمحاولة.
     «نتايجي» ما فيهاش أسئلة غلط خالص، كروت محاولات بس. */
  function renderMistakes() {
    var boxes = [$("mistakesPageList")].filter(Boolean);
    if (!boxes.length || !me) return;
    if (settings.floosEnabled && !floosCanUse("results")) { applyFloosLocks(); return; }
    if (!myResults.length) {
      boxes.forEach(function (box) {
        box.innerHTML = '<p class="muted">لسه مفيش أخطاء. أي سؤال تغلط فيه هيظهر هنا.</p>';
      });
      return;
    }
    var groups = myResults.map(function (r) {
      var ex = exams.find(function (e) { return String(e.id) === String(r.examId); });
      var head = "<h4>" + esc(r.examTitle || (ex && ex.title) || "امتحان") +
        " · محاولة " + (r.attemptNumber || 1) + "</h4>";
      if (ex && !L.reviewEnabled(ex)) {
        return '<div class="mistake-group">' + head +
          '<p class="muted small">مراجعة الإجابات مقفولة من الإدارة في الامتحان ده، ' +
          "فالإجابات الصح مش ظاهرة هنا.</p></div>";
      }
      if (!ex) {
        return '<div class="mistake-group">' + head +
          '<p class="muted small">الامتحان ده اتشال، فأسئلته مش متاحة للمراجعة.</p></div>';
      }
      if (!(ex.questions || []).length) {
        return '<div class="mistake-group">' + head +
          '<p class="muted small">بنحمّل أسئلة الامتحان…</p></div>';
      }
      var sub = subsetForResult(ex, r);
      if (!Array.isArray(r.details)) {
        return '<div class="mistake-group">' + head +
          '<p class="muted small">بنحسب درجتك وأخطائك على طول…</p></div>';
      }
      var correct = sub.details.map(function (d) { return d ? d.correct : -1; });
      var chosenFull = sub.exam.questions.map(function (q, i) {
        return sub.answers[i] !== undefined ? sub.answers[i]
          : (sub.details[i] ? sub.details[i].chosen : -1);
      });
      var items = mistakesItemsHtml(sub.exam, chosenFull, correct, r.id);
      var essay = essayAnswersHtml(sub.exam, chosenFull, r.id);
      /* محاولة أخطاؤها كلها اتحذفت من القايمة: ما تظهرش فاضية */
      if (items.indexOf("mistake-item") < 0 && !essay) return "";
      return '<div class="mistake-group">' + head + items + essay + "</div>";
    }).join("");
    var hasMistakes = groups.indexOf("data-delete-mistake") >= 0;
    var retestCount = collectMistakeRetestItems().length;
    var html = '<div class="mistakes-box"><h3>📋 قايمة أخطائي</h3>' +
      '<p class="muted small">كل اللي غلطت فيه متجمع هنا حسب الامتحان والمحاولة، ' +
      "واللي من غير إجابة متعلم لوحده. دوس على أي خطأ وهيوديك لسؤاله، " +
      "وتقدر تحذف أي خطأ أو كل الأخطاء من القايمة دي بس، من غير ما نتيجتك ودرجتك يتمسوا.</p>" +
      (retestCount
        ? '<button type="button" data-retest-mistakes="1">' +
          "✅ تأكيد عدم الأخطاء (" + retestCount + " سؤال)</button> " : "") +
      (hasMistakes
        ? '<button type="button" class="mistakes-clear-all" data-clear-mistakes="1">' +
          "🗑 احذف كل الأخطاء</button>" : "") +
      (groups || '<p class="muted">🎉 ما فيش أخطاء ظاهرة دلوقتي.</p>') + "</div>";
    boxes.forEach(function (box) { box.innerHTML = html; });
    boxes.forEach(function (box) {
      box.querySelectorAll("[data-mistake-result]").forEach(function (item) {
        var go = function (e) {
          if (e && e.target && e.target.closest("[data-delete-mistake]")) return;
          openMistake(item.dataset.mistakeResult, Number(item.dataset.mistakeQ));
        };
        item.onclick = go;
        item.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(e); } };
      });
      box.querySelectorAll("[data-delete-mistake]").forEach(function (btn) {
        btn.onclick = function (e) {
          e.stopPropagation();
          if (!confirm("تحذف الخطأ ده من قايمة أخطائي؟\nنتيجتك ودرجتك مش هيتمسوا.")) return;
          var list = loadHiddenMistakes();
          var key = mistakeKey(btn.dataset.deleteMistake, Number(btn.dataset.deleteQ));
          if (list.indexOf(key) < 0) list.push(key);
          saveHiddenMistakes(list);
          renderMistakes();
          toast("اتحذف الخطأ من قايمة أخطائي");
        };
      });
      var retestBtn = box.querySelector("[data-retest-mistakes]");
      if (retestBtn) retestBtn.onclick = startMistakesRetest;
      var clearBtn = box.querySelector("[data-clear-mistakes]");
      if (clearBtn) clearBtn.onclick = function () {
        if (!confirm("تحذف كل الأخطاء من قايمة أخطائي؟\nنتايجك ودرجاتك مش هيتمسوا.")) return;
        var list = loadHiddenMistakes();
        box.querySelectorAll("[data-delete-mistake]").forEach(function (btn) {
          var key = mistakeKey(btn.dataset.deleteMistake, Number(btn.dataset.deleteQ));
          if (list.indexOf(key) < 0) list.push(key);
        });
        saveHiddenMistakes(list);
        renderMistakes();
        toast("اتحذفت كل الأخطاء من قايمة أخطائي");
      };
    });
  }

  /* الدوس على خطأ يفتح مراجعة محاولته ويقف عند السؤال نفسه */
  function focusReviewQuestion(qIndex) {
    if (qIndex == null || isNaN(qIndex)) return;
    var card = reviewTarget().querySelector("#dulms-q-" + qIndex);
    if (!card) return;
    card.classList.add("mistake-focus");
    card.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  function openMistake(resultId, qIndex) {
    var r = myResults.find(function (x) { return String(x.id) === String(resultId); });
    if (!r) return toast("الخطأ ده مش موجود دلوقتي", true);
    var ex = exams.find(function (e) { return String(e.id) === String(r.examId); });
    if (ex && !L.reviewEnabled(ex)) {
      /* المراجعة مقفولة: ما نظهرش الإجابة الصح ولا السؤال */
      openTab("mistakes");
      reviewClosedNote(r);
      return;
    }
    openTab("mistakes");
    ensureImmediateGrade(r).then(function () { showResultDetail(r, qIndex); });
  }

  function pendingMandatory() {
    return L.pendingMandatoryExam(exams, submittedExamIds, me, Date.now(),
      mandatoryAttemptsByExamId, submittedCountsByExamId);
  }
  async function recordMandatoryAttempt(ex, state) {
    if (state.activeAttempt) return state.activeAttempt;
    var now = Date.now();
    var duration = L.mandatoryDuration(ex);
    var deadlineMs = L.examDeadlineMs(now, duration, L.mandatoryClosesAt(ex));
    var attemptNumber = state.nextAttemptNumber;
    var attemptId = L.mandatoryAttemptId(ex.id, me.uid, attemptNumber);
    var ref = db.collection("examAppExamAttempts").doc(attemptId);
    var attempt = {
      id: attemptId,
      examId: ex.id,
      studentUid: me.uid,
      attemptNumber: attemptNumber,
      status: "started",
      startedAtMs: now,
      deadlineMs: deadlineMs,
      durationMinutes: duration
    };
    var existing = await db.runTransaction(async function (tx) {
      var snap = await tx.get(ref);
      if (snap.exists) return Object.assign({ id: snap.id }, snap.data());
      var data = Object.assign({}, attempt, {
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      delete data.id;
      tx.set(ref, data);
      return null;
    });
    if (existing) return existing;
    attempt.id = attemptId;
    if (!mandatoryAttemptsByExamId[String(ex.id)]) {
      mandatoryAttemptsByExamId[String(ex.id)] = [];
    }
    mandatoryAttemptsByExamId[String(ex.id)].push(attempt);
    return attempt;
  }

  /* ---------- الامتحانات المحفوظة ---------- */
  /* اشتراك لحظي: تعديل الأدمن لامتحان وهو شغال (عنوان/مدة/فتح/قفل/
     استهداف/إجباري) يوصل للطلبة فورًا من غير تحديث الصفحة */
  /* ظهور الامتحان: عام للكل، أو لنفسه بس، أو ناس معينين يختارهم.
     الامتحانات القديمة بلا حقل ظهور = عامة زي ما كانت. */
  function examVisibleToMe(ex) {
    if (!ex || L.isMandatoryExam(ex)) return true;
    var v = ex.visibility || "public";
    if (v === "public") return true;
    if (!me) return false;
    if (String(ex.createdBy) === String(me.uid)) return true;
    if (me.universityId && String(ex.createdByUniversityId || "") === String(me.universityId)) return true;
    if (v === "private") return false;
    var ids = (Array.isArray(ex.visibilityStudentIds) ? ex.visibilityStudentIds : []).map(String);
    return ids.indexOf(String(me.uid)) >= 0 ||
      ids.indexOf(String(me.universityId || "")) >= 0;
  }
  function visibilityBadge(ex) {
    var v = ex.visibility || "public";
    if (v === "private") return ' <span class="badge blocked">🔒 لنفسك بس</span>';
    if (v === "specific") return ' <span class="badge level">👥 ناس معينين (' +
      (Array.isArray(ex.visibilityStudentIds) ? ex.visibilityStudentIds.length : 0) + ")</span>";
    return ' <span class="badge published">🌍 عام</span>';
  }
  var visibilityStudentsCache = null;
  function chosenVisibility() {
    var r = document.querySelector('input[name="examVisibility"]:checked');
    return r ? r.value : "public";
  }
  function chosenVisibilityIds() {
    var ids = [];
    document.querySelectorAll("#visibilityStudents input[type=checkbox]:checked")
      .forEach(function (c) { ids.push(c.value); });
    String($("visibilityManualIds").value || "").split(/[\s,،;]+/)
      .forEach(function (x) { if (x.trim()) ids.push(x.trim()); });
    return Array.from(new Set(ids)).slice(0, 500);
  }
  function radioValue(name) {
    var r = document.querySelector('input[name="' + name + '"]:checked');
    return r ? r.value : "";
  }
  function chosenUploadSelection() {
    var mode = radioValue("questionCountMode") || "all";
    var count = mode === "first" ? Math.floor(Number($("questionCountLimit").value) || 0) : 0;
    var range = mode === "range" ? {
      from: Math.floor(Number($("questionRangeFrom").value) || 0),
      to: Math.floor(Number($("questionRangeTo").value) || 0)
    } : null;
    return { order: radioValue("questionOrder") || "file", count: count,
      mode: mode, range: range,
      kind: L.normalizeQuestionKind(radioValue("uploadQuestionKind")) };
  }
  function refreshUploadSelectionRows() {
    var mode = radioValue("questionCountMode") || "all";
    $("questionCountRow").classList.toggle("hidden", mode !== "first");
    $("questionRangeRow").classList.toggle("hidden", mode !== "range");
  }
  document.querySelectorAll('input[name="questionCountMode"]').forEach(function (r) {
    r.onchange = refreshUploadSelectionRows;
  });
  document.querySelectorAll("[data-upload-range]").forEach(function (btn) {
    btn.onclick = function () {
      var parts = String(btn.dataset.uploadRange || "").split("-");
      $("questionRangeFrom").value = parts[0] || "";
      $("questionRangeTo").value = parts[1] || "";
      var rangeRadio = document.querySelector(
        'input[name="questionCountMode"][value="range"]');
      if (rangeRadio) rangeRadio.checked = true;
      refreshUploadSelectionRows();
    };
  });
  function refreshStartSelectionRows() {
    var mode = radioValue("startCountMode") || "all";
    var kind = L.normalizeQuestionKind(radioValue("startQuestionKind"));
    $("startCountRow").classList.toggle("hidden", mode !== "first");
    $("startRangeRow").classList.toggle("hidden", mode !== "range");
    var questions = currentExam && !currentExam.__selectedIndices
      ? (currentExam.questions || []) : [];
    var counts = L.questionKindCounts(questions);
    var total = questions.length ? counts[kind]
      : (currentExam
        ? (currentExam.__fullQuestionCount || currentExam.questionCount || 0) : 0);
    if (total) {
      $("startQuestionCount").max = total;
      $("startRangeFrom").max = total;
      $("startRangeTo").max = total;
    }
    if (mode !== "range") return;
    var from = Math.floor(Number($("startRangeFrom").value) || 0);
    var to = Math.floor(Number($("startRangeTo").value) || 0);
    var range = total ? L.normalizeQuestionRange(total, from, to) : null;
    $("startRangeNote").textContent = range
      ? "هتحل " + questionKindLabel(kind) + " من سؤال " + range.from +
        " إلى سؤال " + range.to + " (" + range.count + " سؤال)" +
        (kind === "all"
          ? "، والأسئلة كلها مرقمة ورا بعضها بترتيب الملف."
          : "، والنطاق بيتحسب جوه أسئلة " + questionKindLabel(kind) + " بس.")
      : "اكتب من سؤال كام إلى سؤال كام، مثال: من 20 إلى 40 أو من 40 إلى 60." +
        (total ? " المتاح في " + questionKindLabel(kind) + ": " + total + " سؤال." : "");
  }
  document.querySelectorAll(
    'input[name="startCountMode"],input[name="startQuestionKind"]')
    .forEach(function (r) { r.onchange = refreshStartSelectionRows; });
  ["startRangeFrom", "startRangeTo"].forEach(function (id) {
    $(id).addEventListener("input", refreshStartSelectionRows);
  });
  document.querySelectorAll("[data-start-range]").forEach(function (btn) {
    btn.onclick = function () {
      var parts = String(btn.dataset.startRange || "").split("-");
      $("startRangeFrom").value = parts[0] || "";
      $("startRangeTo").value = parts[1] || "";
      var rangeRadio = document.querySelector(
        'input[name="startCountMode"][value="range"]');
      if (rangeRadio) rangeRadio.checked = true;
      refreshStartSelectionRows();
    };
  });
  async function loadVisibilityStudents() {
    var box = $("visibilityStudents");
    if (visibilityStudentsCache) return renderVisibilityStudents();
    try {
      var snap = await db.collection("examAppStudents").limit(500).get();
      visibilityStudentsCache = snap.docs.map(function (d) {
        var x = d.data();
        return { uid: d.id, name: x.name || "", universityId: x.universityId || "",
          level: x.level || "" };
      }).filter(function (x) { return !me || x.uid !== me.uid; });
    } catch (e) {
      visibilityStudentsCache = [];
      box.innerHTML = '<p class="muted small">قائمة الطلبة مش متاحة دلوقتي، ' +
        "اكتب ID الجامعة بتاع الناس اللي عاوزهم تحت على طول.</p>";
      return;
    }
    renderVisibilityStudents();
  }
  function renderVisibilityStudents() {
    var q = String($("visibilitySearch").value || "").trim().toLowerCase();
    var list = (visibilityStudentsCache || []).filter(function (x) {
      return !q || (x.name + " " + x.universityId).toLowerCase().indexOf(q) >= 0;
    }).slice(0, 100);
    $("visibilityStudents").innerHTML = list.length ? list.map(function (x) {
      return '<label><input type="checkbox" value="' + esc(x.uid) + '"> ' +
        esc(x.name) + ' <span class="muted small">🪪 ' + esc(x.universityId) +
        (x.level ? " · " + L.levelLabel(x.level) : "") + "</span></label>";
    }).join("") : '<p class="muted small">مافيش طالب مطابق، جرّب بحث تاني أو اكتب الـID تحت.</p>';
  }
  document.querySelectorAll('input[name="examVisibility"]').forEach(function (r) {
    r.onchange = function () {
      $("visibilityPeople").classList.toggle("hidden", chosenVisibility() !== "specific");
      if (chosenVisibility() === "specific") loadVisibilityStudents();
    };
  });
  $("visibilitySearch").oninput = renderVisibilityStudents;
  /* قائمة لغات قراية الملفات */
  (function fillOcrLangs() {
    var sel = $("ocrLangSelect");
    if (!sel || !window.ExamOcrLangs) return;
    sel.innerHTML = window.ExamOcrLangs.map(function (x) {
      return '<option value="' + x[0] + '">' + x[1] + "</option>";
    }).join("");
    sel.onchange = function () { window.__examOcrLang = sel.value; };
    window.__examOcrLang = "auto";
  })();

  /* عرض فوري: بيانات الامتحانات الخفيفة (من غير أسئلة وصور) محفوظة
     على الجهاز، تظهر على طول أول ما يفتح، والنسخة الكاملة توصل
     لحظيًا من Firestore وتستبدلها. فتح امتحان قبل وصولها بيجيب
     مستنده لوحده بس (ensureExamFull). */
  function examsMetaCache(list) {
    return list.map(function (ex) {
      var meta = Object.assign({}, ex);
      meta.__objectiveCount = L.objectiveCount(ex.questions);
      delete meta.questions;
      if (meta.createdAt && meta.createdAt.seconds) {
        meta.createdAt = { seconds: meta.createdAt.seconds };
      }
      return meta;
    });
  }
  async function ensureExamFull(exam) {
    if (!exam || (Array.isArray(exam.questions) && exam.questions.length)) return exam;
    var doc = await db.collection("examAppExams").doc(exam.id).get();
    if (!doc.exists) return exam;
    var full = Object.assign({ id: doc.id }, doc.data());
    exams = exams.map(function (e) { return String(e.id) === String(full.id) ? full : e; });
    if (currentExam && String(currentExam.id) === String(full.id)) currentExam = full;
    return full;
  }
  var examsLoadRetried = false;
  function loadExams() {
    if (!me) return;
    if (examsSubscribed) { renderExams(); return; }
    if (!exams.length) {
      var cached = dataCache.read("examsMeta:" + me.uid);
      if (cached && Array.isArray(cached.data) && cached.data.length) {
        exams = cached.data.map(function (ex) {
          return Object.assign({ questions: [] }, ex);
        });
        renderExams();
      }
    }
    examsSubscribed = true;
    /* بطاقة «رفع الملفات» بس: نطلب امتحاناته هو بس من Firestore،
       فامتحانات غيره ما توصلهوش أصلًا لحد ما يفعّل بطاقة أعلى. */
    /* امتحاناته هو: بالـuid الحالي وبرقم الجامعة (امتحانات رفعها قبل ما
       الـuid يتغير)، وندمج النتيجتين من غير تكرار. */
    var tier1Only = settings.floosEnabled && !floosCanUse("examsOthers");
    var examsQueries = tier1Only
      ? [db.collection("examAppExams").where("createdBy", "==", me.uid).limit(100),
         db.collection("examAppExams").where("createdByUniversityId", "==", String(me.universityId || "")).limit(100)]
      : [db.collection("examAppExams").orderBy("createdAt", "desc").limit(100)];
    var examsParts = examsQueries.map(function () { return null; });
    var examsStages = tier1Only ? ["exams-uid", "exams-university"] : ["exams"];
    examsQueries.forEach(function (examsQuery, partIdx) {
    unsubs.push(examsQuery
      .onSnapshot(function (snap) {
        examsLoadRetried = false;
        examsParts[partIdx] = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
        var seenExam = {};
        exams = [];
        examsParts.forEach(function (part) {
          (part || []).forEach(function (ex) {
            if (!seenExam[ex.id]) { seenExam[ex.id] = true; exams.push(ex); }
          });
        });
        exams.sort(function (a, b) {
          return ((b.createdAt && b.createdAt.seconds) || 0) -
                 ((a.createdAt && a.createdAt.seconds) || 0);
        });
        examsLoadedOnce = true;
        dataCache.write("examsMeta:" + me.uid, examsMetaCache(exams));
        renderExams();
        openSharedExam();
        syncCurrentExamFromLive();
      }, function (err) {
        examsSubscribed = false;
        var failStage = floosDiag.stage && floosDiag.code ? floosDiag.stage : examsStages[partIdx];
        /* القواعد بتقرأ خلاصة التفعيل: لو لسه ما اتزامنتش (بطاقة مفعّلة
           برقم الجامعة والخلاصة فاضية/قديمة) بنزامنها ونعيد التحميل مرة
           لوحدنا قبل ما نظهر أي خطأ للطالب. */
        if (settings.floosEnabled && !examsLoadRetried &&
            /permission-denied/i.test(String(err && err.code || ""))) {
          examsLoadRetried = true;
          ensureFloosState(true).then(function () { loadExams(); });
          return;
        }
        if (!exams.length) {
          $("examsList").innerHTML = '<p class="muted">' +
            esc(L.examsLoadErrorText(err && err.code, err && err.message, failStage)) +
            '</p><button type="button" class="btn" id="examsRetryBtn">إعادة المحاولة</button>';
          var rb = $("examsRetryBtn");
          if (rb) rb.onclick = function () {
            examsLoadRetried = false;
            $("examsList").innerHTML = '<p class="muted">بنحمّل الامتحانات…</p>';
            ensureFloosState(true).then(function () { loadExams(); });
          };
        }
      }));
    });
  }
  function examEditSignature(ex) {
    if (!ex) return "";
    return JSON.stringify([ex.title || "", ex.mandatory === true,
      Number(ex.durationMinutes) || 0, L.mandatoryAttemptsLimit(ex),
      ex.mandatoryTargetType || "all",
      ex.mandatoryTargetLevel || null,
      (Array.isArray(ex.mandatoryTargetStudentIds) ? ex.mandatoryTargetStudentIds : []).map(String),
      L.mandatoryOpensAt(ex), L.mandatoryClosesAt(ex), L.reviewEnabled(ex)]);
  }
  function syncCurrentExamFromLive() {
    if (!currentExam) return;
    var updated = exams.find(function (e) { return String(e.id) === String(currentExam.id); });
    if (!updated) {
      if (inExam && !examSubmitted) {
        stopTimer(); inExam = false;
        $("examCard").classList.add("hidden");
        toast("الامتحان اتشال من الإدارة", true);
        openTab("exams");
      }
      currentExam = null;
      return;
    }
    var changed = examEditSignature(updated) !== examEditSignature(currentExam);
    if (currentExam.__selectedIndices) {
      var idx = currentExam.__selectedIndices;
      currentExam = Object.assign({}, updated, {
        questions: selectedQuestionsFromIndices(updated.questions || [], idx,
          currentExam.__selectionKind),
        questionCount: idx.length,
        __fullQuestionCount: (updated.questions || []).length,
        __fullQuestions: updated.questions || [],
        __selectedIndices: idx,
        __selectionOrder: currentExam.__selectionOrder,
        __selectionCount: currentExam.__selectionCount,
        __selectionRange: currentExam.__selectionRange || null,
        __selectionKind: currentExam.__selectionKind || "all"
      });
    } else {
      currentExam = updated;
    }
    if (!changed) return;
    if (inExam && !examSubmitted) {
      /* المدة/القفل الجديد يتحسب من لحظة بدء الطالب، فالمؤقت يتعدّل فورًا
         ولو الوقت الجديد خلص أصلًا الاختبار يقفل ويتسلّم لوحده */
      var fixed = L.mandatoryDuration(currentExam);
      if (fixed) durationMinutes = fixed;
      examDeadlineAtMs = L.examDeadlineMs(examStartedAtMs || Date.now(),
        durationMinutes, L.mandatoryClosesAt(currentExam));
      answers = L.normalizeAnswers(currentExam.questions, answers);
      if (qIndex >= currentExam.questions.length) {
        qIndex = Math.max(0, currentExam.questions.length - 1);
      }
      renderQuestion();
      renderTimer();
      toast("الإدارة عدّلت الامتحان، التعديل اتطبق عليك دلوقتي");
      tickTimer();
    } else if (!$("startCard").classList.contains("hidden")) {
      askDuration(currentExam.id, true);
    }
  }

  function examShareUrl(examId) {
    return "https://noor.ahmedmohmedaboelezz6.workers.dev/?exam=" + encodeURIComponent(examId);
  }
  async function shareExam(ex) {
    if (!ex || !ex.id) return;
    var url = examShareUrl(ex.id);
    var title = "امتحان: " + (ex.title || "");
    var text = "المهندس احمد ابو العز — النور\n" + title + "\nافتح الامتحان من هنا:";
    if (navigator.share) {
      try { await navigator.share({ title: title, text: text, url: url }); return; }
      catch (e) { if (e && e.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); toast("اتنسخ رابط الامتحان، ابعته للي عاوزه"); }
    catch (e) { toast("رابط الامتحان: " + url); }
    window.open("https://wa.me/?text=" + encodeURIComponent(text + "\n" + url), "_blank");
  }
  function bindShareButtons(container) {
    container.querySelectorAll("[data-share-exam]").forEach(function (btn) {
      btn.onclick = function () {
        var ex = exams.find(function (e) { return String(e.id) === String(btn.dataset.shareExam); });
        shareExam(ex || { id: btn.dataset.shareExam, title: btn.dataset.shareTitle || "" });
      };
    });
  }
  async function openSharedExam() {
    if (!sharedExamId || sharedExamHandled || sharedExamOpening || !me || !appEntered) return;
    if (settings.floosEnabled && !floosCanUse("examsOwn") && !floosCanUse("examsOthers")) {
      openTab("flos");
      toast("الامتحان ده محتاج بطاقة تفعيل، فعّل بطاقتك الأول وبعدين افتح الرابط تاني", true);
      return;
    }
    var ex = exams.find(function (e) { return String(e.id) === String(sharedExamId); });
    if (!ex) {
      if (!examsLoadedOnce) return; /* لسه بنحمّل: هنحاول تاني مع وصول القائمة */
      sharedExamOpening = true;
      try {
        var doc = await db.collection("examAppExams").doc(sharedExamId).get();
        if (!doc.exists) {
          sharedExamHandled = true;
          return toast("الامتحان اللي في الرابط مش موجود، ممكن يكون اتحذف", true);
        }
        ex = Object.assign({ id: doc.id }, doc.data());
        exams = [ex].concat(exams.filter(function (e) { return String(e.id) !== String(ex.id); }));
      } catch (e) {
        if (settings.floosEnabled && !floosCanUse("examsOthers")) {
          openTab("flos");
          return toast("الامتحان ده محتاج بطاقة تفعيل أعلى، فعّلها من خانة «فلوس»", true);
        }
        sharedExamHandled = true;
        return toast("الامتحان ده مش متاح ليك، ممكن يكون خاص بصاحبه أو لناس معينين", true);
      } finally { sharedExamOpening = false; }
    }
    if (!examVisibleToMe(ex)) {
      sharedExamHandled = true;
      return toast("الامتحان ده مش متاح ليك، ممكن يكون خاص بصاحبه أو لناس معينين", true);
    }
    if (settings.floosEnabled &&
        !L.floosCanTakeExam(settings, floosAccessFeatures, ex, me.uid, me.universityId)) {
      openTab("flos");
      return toast("الامتحان ده محتاج بطاقة تفعيل أعلى، فعّلها من خانة «فلوس»", true);
    }
    sharedExamHandled = true;
    openTab("exams");
    askDuration(ex.id);
  }

  /* امتحاني أنا: ملف رفعته بنفسي (مش إجباري/إدارة)، بالـuid أو رقم الجامعة */
  function isOwnUploadedExam(ex) {
    if (!ex || !me || L.isMandatoryExam(ex) || !L.isUploadedExam(ex)) return false;
    return String(ex.createdBy || "") === String(me.uid) ||
      (!!me.universityId && String(ex.createdByUniversityId || "") === String(me.universityId));
  }
  async function deleteOwnExam(ex, btn) {
    if (!isOwnUploadedExam(ex)) return toast("تقدر تمسح امتحانك اللي رفعته انت بس", true);
    if (!confirm("تمسح امتحان «" + (ex.title || "") + "» نهائيًا؟\nهيتمسح من عند كل الطلبة ومش هيرجع. نتايجك القديمة هتفضل زي ما هي."))
      return;
    if (btn) { btn.disabled = true; btn.textContent = "بنمسح…"; }
    try {
      var batch = db.batch();
      batch.delete(db.collection("examAppExams").doc(ex.id));
      batch.delete(db.collection("examAppAnswerKeys").doc(ex.id));
      await batch.commit();
      exams = exams.filter(function (e) { return String(e.id) !== String(ex.id); });
      if (currentExam && String(currentExam.id) === String(ex.id)) currentExam = null;
      toast("اتمسح امتحانك «" + (ex.title || "") + "» 🗑");
      renderExams();
    } catch (e) {
      if (btn) { btn.disabled = false; btn.textContent = "🗑 امسح امتحاني"; }
      toast(/permission-denied/i.test(String(e && e.code || ""))
        ? "المسح لسه مش مفعّل في قواعد الموقع، كلّم الإدارة تنشر القواعد الجديدة"
        : "معرفناش نمسح الامتحان، جرّب تاني", true);
    }
  }
  async function renameOwnExam(ex) {
    if (!isOwnUploadedExam(ex)) return;
    var title = prompt("اسم الامتحان الجديد:", ex.title || "");
    if (title == null) return;
    title = title.trim();
    if (!title) return toast("اكتب اسم للامتحان", true);
    try {
      await db.collection("examAppExams").doc(ex.id).update({
        title: L.clampTextBytes(title, 160, ex.title || "امتحان"),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      ex.title = title; toast("اتغير اسم امتحانك ✅"); renderExams();
    } catch (e) { toast("معرفناش نغيّر الاسم، جرّب تاني", true); }
  }
  async function toggleOwnExamVisibility(ex) {
    if (!isOwnUploadedExam(ex)) return;
    var next = (ex.visibility || "public") === "private" ? "public" : "private";
    if (!confirm(next === "private"
      ? "تخلي «" + (ex.title || "") + "» لنفسك بس؟ محدش غيرك هيشوفه."
      : "تخلي «" + (ex.title || "") + "» عام لكل الطلبة؟")) return;
    try {
      await db.collection("examAppExams").doc(ex.id).update({
        visibility: next, visibilityStudentIds: [],
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      ex.visibility = next; ex.visibilityStudentIds = [];
      toast(next === "private" ? "بقى لنفسك بس 🔒" : "بقى عام لكل الطلبة 🌍");
      renderExams();
    } catch (e) { toast("معرفناش نغيّر ظهور الامتحان، جرّب تاني", true); }
  }
  async function ownExamWithAnswers(ex) {
    var full = await ensureExamFull(ex);
    var key = await db.collection("examAppAnswerKeys").doc(ex.id).get();
    var correct = key.exists ? (key.data().correct || []) : [];
    var questions = (full.questions || []).map(function (q, i) {
      return Object.assign({}, q, { correctIndex: correct[i] });
    });
    return { full: full, questions: questions };
  }
  async function duplicateOwnExam(ex, btn) {
    if (!isOwnUploadedExam(ex)) return;
    if (btn) { btn.disabled = true; btn.textContent = "بننسخ…"; }
    try {
      var data = await ownExamWithAnswers(ex);
      await commitExamChunk((ex.title || "امتحان") + " (نسخة)", data.questions,
        ex.visibility || "public", ex.visibilityStudentIds || []);
      toast("اتعملت نسخة من امتحانك ✅");
    } catch (e) { toast("معرفناش ننسخ الامتحان، جرّب تاني", true); }
    finally { if (btn) { btn.disabled = false; btn.textContent = "📄 انسخ"; } }
  }
  async function exportOwnExam(ex) {
    if (!isOwnUploadedExam(ex)) return;
    try {
      var data = await ownExamWithAnswers(ex);
      var lines = [(ex.title || "امتحان"), ""];
      data.questions.forEach(function (q, i) {
        lines.push((i + 1) + "- " + (q.text || ""));
        (q.choices || []).forEach(function (c, ci) {
          lines.push("   " + "abcd"[ci] + ") " + c);
        });
        if (q.type === "essay") {
          if (q.modelAnswer) lines.push("Model answer: " + q.modelAnswer);
        } else if (q.correctIndex >= 0) {
          lines.push("Answer: " + "abcd"[q.correctIndex]);
        }
        lines.push("");
      });
      var blob = new Blob(["\ufeff" + lines.join("\n")], { type: "text/plain;charset=utf-8" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = (ex.title || "exam").replace(/[\\/:*?"<>|]/g, "-") + ".txt";
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      toast("نزّل ملف امتحانك بالإجابات ⬇️");
    } catch (e) { toast("معرفناش ننزّل الامتحان، جرّب تاني", true); }
  }
  function bindOwnExamButtons(container) {
    [["data-delete-exam", deleteOwnExam], ["data-rename-exam", renameOwnExam],
     ["data-visibility-exam", toggleOwnExamVisibility],
     ["data-duplicate-exam", duplicateOwnExam], ["data-export-exam", exportOwnExam]
    ].forEach(function (pair) {
      container.querySelectorAll("[" + pair[0] + "]").forEach(function (btn) {
        btn.onclick = function () {
          var ex = exams.find(function (e) {
            return String(e.id) === String(btn.getAttribute(pair[0]));
          });
          if (ex) pair[1](ex, btn);
        };
      });
    });
  }
  ["examSearch", "examFilter", "examSort"].forEach(function (id) {
    var el = $(id);
    if (el) el.addEventListener(id === "examSearch" ? "input" : "change", renderExams);
  });
  function renderExams() {
    if (!me) return;
    if (settings.floosEnabled && !floosCanUse("examsOwn") && !floosCanUse("examsOthers")) {
      applyFloosLocks(); return;
    }
    scheduleWake();
    var mode = L.examMode(settings);
    var pending = pendingMandatory();
    /* الإجباري قبل وقت فتحه ما يظهرش خالص، ولغير المستهدفين ما يظهرش أصلًا،
       وبعد وقت قفله يظهر إنه قفل وما يبدأش */
    var visible = exams.filter(function (ex) {
      return examVisibleToMe(ex) && (!L.isMandatoryExam(ex) ||
        (L.mandatoryAppliesTo(ex, me) && L.mandatoryWindowState(ex) !== "before"));
    });
    var lockedOthersCount = 0;
    if (settings.floosEnabled && !floosCanUse("examsOthers")) {
      lockedOthersCount = visible.filter(function (ex) {
        return !L.floosCanTakeExam(settings, floosAccessFeatures, ex, me.uid, me.universityId);
      }).length;
      visible = visible.filter(function (ex) {
        return L.floosCanTakeExam(settings, floosAccessFeatures, ex, me.uid, me.universityId);
      });
    }
    visible = visible.slice().sort(function (a, b) {
      return (L.isMandatoryExam(b) ? 1 : 0) - (L.isMandatoryExam(a) ? 1 : 0);
    });
    var searchQ = String(($("examSearch") || {}).value || "").trim().toLowerCase();
    var filterMode = ($("examFilter") || {}).value || "all";
    var sortMode = ($("examSort") || {}).value || "new";
    visible = visible.filter(function (ex) {
      if (searchQ && (String(ex.title || "") + " " + String(ex.createdByName || ""))
          .toLowerCase().indexOf(searchQ) < 0) return false;
      if (filterMode === "mine") return isOwnUploadedExam(ex);
      if (filterMode === "others") return !isOwnUploadedExam(ex) && !L.isMandatoryExam(ex);
      if (filterMode === "mandatory") return L.isMandatoryExam(ex);
      var isDone = submittedExamIds.map(String).indexOf(String(ex.id)) >= 0;
      if (filterMode === "done") return isDone;
      if (filterMode === "notdone") return !isDone;
      return true;
    });
    if (sortMode === "old") visible.reverse();
    else if (sortMode === "title") visible.sort(function (a, b) {
      return String(a.title || "").localeCompare(String(b.title || ""), "ar"); });
    else if (sortMode === "questions") visible.sort(function (a, b) {
      return (Number(b.questionCount) || 0) - (Number(a.questionCount) || 0); });
    if ($("examsCount")) $("examsCount").textContent =
      visible.length + " امتحان ظاهر دلوقتي";
    var notice = pending && L.canTakeExam(settings, me, pending)
      ? '<div class="notice">⚠️ عندك امتحان إجباري: ' + esc(pending.title) +
        " · مدته ثابتة " + L.mandatoryDuration(pending) +
        " دقيقة، ولازم تخلّصه قبل أي امتحان تاني.</div>"
      : "";
    $("examsList").innerHTML = notice +
      (lockedOthersCount ? floosLockedPanelHtml("examsOthers",
        "امتحانات غيرك (" + lockedOthersCount + " امتحان)") : "") +
      (visible.length ? visible.map(function (ex) {
      var mandatory = L.isMandatoryExam(ex);
      var closed = mandatory && L.mandatoryWindowState(ex) === "closed";
      var done = submittedExamIds.map(String).indexOf(String(ex.id)) >= 0;
      var attemptState = generalAttemptState(ex);
      var action = closed
        ? '<button data-exam="' + ex.id + '">Quiz Info.</button>'
        : mandatory && !mandatoryAttemptsLoaded
        ? '<button disabled>بنجهّز المحاولات…</button>'
        : attemptState.exhausted
        ? '<button data-exam="' + ex.id + '">Quiz Info.</button>'
        : L.canTakeExam(settings, me, ex)
        ? '<button data-exam="' + ex.id + '">' +
          (attemptState && attemptState.activeAttempt ? "كمّل المحاولة" : "Quiz Info.") + "</button>"
        : !mandatory && mode === "view-only"
          ? '<button class="gold" data-view="' + ex.id + '">عرض الأسئلة</button>'
          : '<button disabled>الامتحانات موقوفة</button>';
      return '<div class="exam-item"><div><strong>' + esc(ex.title) + "</strong> " +
        (mandatory ? '<span class="badge blocked">إجباري · ' + L.mandatoryDuration(ex) +
          " دقيقة ثابتة</span> " : "") +
        '<span class="badge level">' + attemptsLabel(attemptState) + "</span>" +
        (L.isUploadedExam(ex) ? '<span class="badge published">ملف مرفوع · الدرجة على طول</span>' : "") +
        visibilityBadge(ex) +
        (done ? ' <span class="badge published">اتسلّم</span>' : "") +
        (attemptState.exhausted && !closed
          ? ' <span class="badge blocked">خلصت محاولاتك، ما ينفعش تعيده تاني</span>' : "") +
        (closed && mandatory && !done
          ? ' <span class="badge blocked">فاتك الامتحان، ما يتعادش بعد القفل</span>' : "") +
        (closed ? ' <span class="badge blocked">قفل ' +
          fmtDate(new Date(L.mandatoryClosesAt(ex))) + "</span>"
          : mandatory && L.mandatoryClosesAt(ex)
            ? ' <span class="badge">هيقفل ' +
              fmtDate(new Date(L.mandatoryClosesAt(ex))) + "</span>" : "") +
        '<div class="muted small">' + ex.questionCount + " سؤال · رفعه " + esc(ex.createdByName || "") +
        (ex.createdByLevel ? " · " + L.levelLabel(ex.createdByLevel) : "") +
        " · " + fmtDate(ex.createdAt) + "</div></div>" + action +
        '<button class="secondary narrow" data-share-exam="' + esc(ex.id) +
        '" data-share-title="' + esc(ex.title || "") + '">🔗 مشاركة</button>' +
        (isOwnUploadedExam(ex)
          ? '<button class="secondary narrow" data-rename-exam="' + esc(ex.id) + '">✏️ غيّر الاسم</button>' +
            '<button class="secondary narrow" data-visibility-exam="' + esc(ex.id) + '">' +
            ((ex.visibility || "public") === "private" ? "🌍 خلّيه عام" : "🔒 لنفسي بس") + "</button>" +
            '<button class="secondary narrow" data-duplicate-exam="' + esc(ex.id) + '">📄 انسخ</button>' +
            '<button class="secondary narrow" data-export-exam="' + esc(ex.id) + '">⬇️ نزّل TXT</button>' +
            '<button class="secondary narrow" data-delete-exam="' + esc(ex.id) +
            '" style="color:#f87171">🗑 امسح امتحاني</button>'
          : "") + "</div>";
    }).join("") : '<p class="muted">لسه مفيش امتحانات محفوظة.' +
      (L.canUpload(settings, me) ? " ارفع ملف أسئلة من خانة «رفع ملف أسئلة»." : "") + "</p>");
    bindFloosOpenButtons($("examsList"));
    $("examsList").querySelectorAll("[data-exam]").forEach(function (btn) {
      btn.onclick = function () { askDuration(btn.dataset.exam); };
    });
    bindShareButtons($("examsList"));
    bindOwnExamButtons($("examsList"));
    $("examsList").querySelectorAll("[data-view]").forEach(function (btn) {
      btn.onclick = function () { viewQuestions(btn.dataset.view); };
    });
    renderResumeBanner();
    renderMistakes();
  }
  async function viewQuestions(examId) {
    var ex = exams.find(function (e) { return e.id === examId; });
    if (ex && !(ex.questions || []).length) ex = await ensureExamFull(ex);
    if (!ex || !L.canViewQuestions(settings, me, ex) ||
        !L.floosCanTakeExam(settings, floosAccessFeatures, ex, me.uid, me.universityId)) {
      return toast("عرض الأسئلة مش متاح دلوقتي", true);
    }
    $("viewTitle").textContent = ex.title;
    $("viewList").innerHTML = orderedIndices(ex.questions).map(function (i) { var q = ex.questions[i];
      return reviewQuestionHtml(q, i, ex.questions[i - 1],
        q.type === "essay" ? essayAnswerHtml(q, i, "", true)
        : q.choices.map(function (c, ci) { return choiceHtml(q, c, ci, "", ""); }).join(""), ex.questions);
    }).join("");
    $("viewCard").classList.remove("hidden");
    $("viewCard").scrollIntoView({ behavior: "smooth" });
  }
  $("closeViewBtn").onclick = function () { $("viewCard").classList.add("hidden"); };


  function fmtAttemptTime(ms) {
    if (!ms) return "—";
    return new Date(ms).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric",
      hour: "2-digit", minute: "2-digit", second: "2-digit" });
  }
  function attemptCardHtml(r) {
    var published = r.grade != null;
    var meta = loadAttemptMeta(r.examId).filter(function (m) {
      return Number(m.attemptNumber) === Number(r.attemptNumber);
    })[0] || {};
    var att = (mandatoryAttemptsByExamId[String(r.examId)] || []).filter(function (a) {
      return Number(a.attemptNumber) === Number(r.attemptNumber);
    })[0] || {};
    var startMs = meta.startedAtMs || att.startedAtMs || 0;
    var endMs = meta.endedAtMs || att.submittedAtMs ||
      (r.createdAt && r.createdAt.seconds ? r.createdAt.seconds * 1000 : 0);
    var ex = exams.find(function (e) { return String(e.id) === String(r.examId); });
    var canRetake = ex && !generalAttemptState(ex).exhausted && L.canTakeExam(settings, me, ex) &&
      L.floosCanTakeExam(settings, floosAccessFeatures, ex, me.uid, me.universityId);
    var reviewAllowed = L.reviewEnabled(ex);
    var gradeShown = published;
    /* Preview والأخطاء على طول، في كل الامتحانات والقديم كمان */
    var previewAllowed = reviewAllowed;
    return '<div class="attempt-card" data-attempt-result="' + esc(r.id) +
      '"><div class="attempt-side">' +
      '<div><span class="dot"></span>Finished</div>' +
      (previewAllowed
        ? '<button data-preview="' + r.id + '">👁 Preview</button>'
        : '<span class="badge blocked">' + (reviewAllowed
            ? "Preview" : "المراجعة مقفولة من الإدارة") + '</span>') + '</div>' +
      '<div class="attempt-body"><h3>' + esc(r.examTitle) + '</h3>' +
      '<p><b>Attempt Number ' + r.attemptNumber + '</b></p>' +
      '<p>Questions: ' + selectedCount(r) + '</p>' +
      '<p>Start Time: ' + fmtAttemptTime(startMs) + '</p>' +
      '<p>End Time: ' + fmtAttemptTime(endMs) + '</p>' +
      (r.objectiveTotal === 0 ? "" :
        '<p>Grade: ' + (gradeShown ? r.grade + " / " + (r.objectiveTotal || r.totalQuestions) + " (" + r.percent + "%)" : "— بنحسبها على طول") + '</p>') +
      ((r.essayTotal || (ex && L.essayCount(ex.questions)))
        ? '<p>درجة المقال: ' + (r.essayGrade != null
            ? r.essayGrade + " / " + (r.essayTotal || L.essayTotalMarks(ex.questions))
            : "— قيد المراجعة") + '</p>' : "") +
      '<div class="attempt-actions">' +
      (canRetake ? '<button data-retake="' + r.examId + '">يعيد الامتحان (محاولة جديدة)</button>'
        : '<span class="badge blocked">ما ينفعش يعيده تاني — خلصت محاولاتك</span>') +
      '</div></div></div>';
  }
  function bindAttemptCards(container) {
    container.querySelectorAll("[data-preview]").forEach(function (btn) {
      btn.onclick = function () {
        var r = myResults.find(function (x) { return x.id === btn.dataset.preview; });
        if (!r) return;
        ensureImmediateGrade(r).then(function () { showResultDetail(r); });
      };
    });
    container.querySelectorAll("[data-retake]").forEach(function (btn) {
      btn.onclick = function () { openTab("exams"); askDuration(btn.dataset.retake); };
    });
  }
  var prevAttemptsRecalcFor = null;
  function renderPreviousAttempts(examId) {
    var list = myResults.filter(function (r) { return String(r.examId) === String(examId); });
    /* Student Grade هنا كانت بتتعرض من الدرجة المحفوظة القديمة من
       غير إعادة حساب (14 من 21): احسبها الأول وبعدين اعرض تاني */
    if (list.length && prevAttemptsRecalcFor !== String(examId) &&
        list.some(function (r) { return !r.__immediateTried; })) {
      prevAttemptsRecalcFor = String(examId);
      ensureImmediateGrades(list).then(function () {
        if (currentExam && String(currentExam.id) === String(examId) &&
            !$("startCard").classList.contains("hidden")) {
          renderPreviousAttempts(examId);
        }
      });
    }
    $("previousAttempts").innerHTML = list.length ? list.map(attemptCardHtml).join("")
      : '<p class="muted small">لسه ما فيش محاولات سابقة في الامتحان ده.</p>';
    bindAttemptCards($("previousAttempts"));
    var published = list.filter(function (r) { return r.grade != null; });
    $("qiStudentGrade").textContent = published.length
      ? Math.max.apply(null, published.map(function (r) { return Number(r.grade) || 0; })) +
        " / " + (published[0].objectiveTotal || published[0].totalQuestions || "")
      : (list.length ? "— بنحسبها على طول" : "—");
  }

  function askDuration(examId, keepPlace) {
    var pending = pendingMandatory();
    if (pending && String(pending.id) !== String(examId)) {
      toast("لازم تخلّص الامتحان الإجباري الأول: " + pending.title, true);
      examId = pending.id;
    }
    currentExam = exams.find(function (e) { return String(e.id) === String(examId); });
    if (!currentExam) return toast("الامتحان ده مش موجود دلوقتي", true);
    try { history.replaceState(null, "", examShareUrl(currentExam.id)); } catch (e) {}
    var shareBtn = $("shareExamBtn");
    if (shareBtn) shareBtn.onclick = function () { shareExam(currentExam); };
    /* صفحة Quiz Info بتتفتح دايمًا: Start Quiz في النص لو يقدر يبدأ،
       ولو خلّص محاولاته أو الامتحان قفل يشوف بياناته ومحاولاته السابقة */
    var startAttemptState = generalAttemptState(currentExam);
    var canStart = L.canTakeExam(settings, me, currentExam) && !startAttemptState.exhausted &&
      L.floosCanTakeExam(settings, floosAccessFeatures, currentExam, me.uid, me.universityId);
    var reason = "";
    if (startAttemptState.exhausted) {
      reason = "خلصت محاولاتك (" + startAttemptState.used + " من " + startAttemptState.limit +
        ")، ما ينفعش تعيده تاني إلا لو الإدارة زوّدت عدد المحاولات";
    } else if (!L.floosCanTakeExam(settings, floosAccessFeatures, currentExam, me.uid, me.universityId)) {
      reason = "الامتحان ده محتاج بطاقة تفعيل أعلى، افتح خانة «فلوس» واطلبها";
    } else if (!L.canTakeExam(settings, me, currentExam)) {
      reason = "الامتحانات مش متاحة دلوقتي من الإدارة";
    }
    if (L.isMandatoryExam(currentExam)) {
      if (!mandatoryAttemptsLoaded) { canStart = false; reason = "بنجهّز محاولاتك، استنى لحظة"; }
      else if (!L.mandatoryAppliesTo(currentExam, me) ||
          L.mandatoryWindowState(currentExam) !== "open") {
        canStart = false;
        reason = L.mandatoryWindowState(currentExam) === "closed"
          ? "الامتحان الإجباري قفل خلاص" : "الامتحان ده مش متاح ليك دلوقتي";
      }
    }
    var fixed = L.mandatoryDuration(currentExam);
    $("startTitle").textContent = currentExam.title;
    $("startMeta").textContent = currentExam.questionCount + " سؤال" +
      (fixed ? " · امتحان إجباري مدته ثابتة " + fixed + " دقيقة" : "") +
      " · " + attemptsLabel(startAttemptState) +
      (startAttemptState.activeAttempt ? " · هتكمّل نفس المحاولة لحد موعد قفلها" : "") +
      (reason ? " · " + reason : "");
    $("qiCourse").textContent = (me && me.faculty) || currentExam.title;
    $("qiQuiz").textContent = currentExam.title;
    $("qiMaxGrade").textContent = (currentExam.questions || []).length
      ? L.objectiveCount(currentExam.questions)
      : (currentExam.__objectiveCount || currentExam.questionCount || 0);
    $("qiTimeLimit").textContent = (fixed || settings.defaultDurationMinutes) + " Minutes";
    $("qiAllowed").textContent = startAttemptState.unlimited ? "Unlimited ∞" : startAttemptState.limit;
    $("qiReviewState").textContent = L.reviewEnabled(currentExam) ? "مفتوحة" : "مقفولة من الإدارة";
    $("durationLabel").textContent = fixed
      ? "مدة الامتحان الإجباري ثابتة بالدقائق (ما تقدرش تغيّرها)"
      : "اختار وقت الاختبار بالدقائق";
    $("durationMinutes").value = fixed || settings.defaultDurationMinutes;
    $("durationMinutes").disabled = !!fixed;
    document.querySelectorAll("[data-minutes]").forEach(function (b) {
      b.classList.toggle("hidden", !!fixed);
    });
    var savedRec = savedAttemptFor(currentExam);
    var savedExpired = savedRec && Number(savedRec.deadlineAtMs) > 0 &&
      Number(savedRec.deadlineAtMs) <= Date.now();
    if (savedRec && !savedExpired) {
      canStart = true; reason = "";
      $("startMeta").textContent += " · عندك محاولة ما خلّصتهاش، هتكمّل من مكان ما وقفت";
      if (!fixed && savedRec.durationMinutes) $("durationMinutes").value = savedRec.durationMinutes;
    }
    var hasSavedSelection = !!(savedRec && Array.isArray(savedRec.selectedIndices) &&
      savedRec.selectedIndices.length);
    document.querySelectorAll(
      'input[name="startCountMode"],input[name="startQuestionOrder"],' +
      'input[name="startQuestionKind"]')
      .forEach(function (r) { r.disabled = hasSavedSelection; });
    $("startQuestionCount").disabled = hasSavedSelection;
    $("startRangeFrom").disabled = hasSavedSelection;
    $("startRangeTo").disabled = hasSavedSelection;
    document.querySelectorAll("[data-start-range]").forEach(function (b) {
      b.disabled = hasSavedSelection;
    });
    var totalQuestions = currentExam.__fullQuestionCount || currentExam.questionCount ||
      (currentExam.questions || []).length || 0;
    var kindCounts = L.questionKindCounts(currentExam.questions || []);
    var countsLoaded = (currentExam.questions || []).length > 0;
    $("startKindAllCount").textContent = countsLoaded ? "(" + kindCounts.all + ")" : "";
    $("startKindMcqCount").textContent = countsLoaded ? "(" + kindCounts.mcq + ")" : "";
    $("startKindTfCount").textContent = countsLoaded ? "(" + kindCounts.tf + ")" : "";
    $("startKindEssayCount").textContent = countsLoaded ? "(" + kindCounts.essay + ")" : "";
    if (hasSavedSelection) {
      var savedRange = savedRec.selectionRange;
      $("startSelectionNote").textContent = "محاولتك اللي بدأتها: " +
        questionKindLabel(L.normalizeQuestionKind(savedRec.selectionKind)) + " · " +
        (savedRange && savedRange.from && savedRange.to
          ? "من سؤال " + savedRange.from + " إلى سؤال " + savedRange.to + " · "
          : "") +
        savedRec.selectedIndices.length + " سؤال · " +
        (savedRec.selectionOrder === "shuffle" ? "ترتيب عشوائي" : "بالترتيب زي الملف");
    } else {
      $("startSelectionNote").textContent = "الامتحان فيه " + totalQuestions +
        " سؤال" + (countsLoaded
          ? " (" + kindCounts.mcq + " اختياري + " + kindCounts.tf +
            " صح/غلط + " + kindCounts.essay + " مقالي)"
          : "") +
        "، اختار النوع وبعدين الكل أو أول عدد أو نطاق من سؤال إلى سؤال (20–40 مثلًا).";
    }
    refreshStartSelectionRows();
    var beginBtn = $("beginExamBtn");
    beginBtn.disabled = !canStart;
    beginBtn.textContent = savedRec && !savedExpired
      ? "استكمال باقي الامتحان"
      : startAttemptState.activeAttempt ? "Continue Quiz" : "Start Quiz";
    renderResumeBanner();
    $("quizReview").innerHTML = "";
    renderPreviousAttempts(currentExam.id);
    $("startCard").classList.remove("hidden");
    if (!keepPlace) $("startCard").scrollIntoView({ behavior: "smooth" });
  }
  document.querySelectorAll("[data-minutes]").forEach(function (btn) {
    btn.onclick = function () { $("durationMinutes").value = btn.dataset.minutes; };
  });
  $("cancelStartBtn").onclick = function () { $("startCard").classList.add("hidden"); };

  /* ---------- الاختبار ---------- */
  $("beginExamBtn").onclick = function () {
    startExam(savedAttemptFor(currentExam), false);
  };
  /* بدء جديد أو استكمال محاولة متسجلة؛ finishOnly يعني «الانتهاء»:
     نفتح المحاولة زي ما هي ونسلمها على طول من غير ما يجاوب تاني */
  async function startExam(resumeRecord, finishOnly) {
    var beginBtn = $("beginExamBtn");
    if (!currentExam) return toast("الامتحان ده مش موجود دلوقتي", true);
    if (!(currentExam.questions || []).length) {
      beginBtn.disabled = true;
      try { currentExam = await ensureExamFull(currentExam); }
      catch (e) { /* هنبلّغ تحت لو لسه فاضي */ }
      beginBtn.disabled = false;
      if (!(currentExam.questions || []).length) {
        return toast("بنحمّل أسئلة الامتحان، استنى لحظة وجرّب تاني", true);
      }
    }
    if (!currentExam.__selectedIndices) {
      var fullQuestions = currentExam.questions || [];
      var selIndices = resumeRecord && Array.isArray(resumeRecord.selectedIndices)
        ? resumeRecord.selectedIndices : null;
      var selOrder = resumeRecord && resumeRecord.selectionOrder
        ? resumeRecord.selectionOrder : (radioValue("startQuestionOrder") || "file");
      var selMode = resumeRecord ? "" : (radioValue("startCountMode") || "all");
      var selKind = L.normalizeQuestionKind(resumeRecord
        ? resumeRecord.selectionKind : radioValue("startQuestionKind"));
      var selKindTotal = L.questionKindCounts(fullQuestions)[selKind];
      var selCount = resumeRecord && Number(resumeRecord.selectionCount)
        ? Number(resumeRecord.selectionCount)
        : (selMode === "first"
          ? Math.floor(Number($("startQuestionCount").value) || 0) : 0);
      var selRange = resumeRecord && resumeRecord.selectionRange
        ? L.normalizeQuestionRange(selKindTotal,
            resumeRecord.selectionRange.from, resumeRecord.selectionRange.to)
        : (selMode === "range"
          ? L.normalizeQuestionRange(selKindTotal,
              $("startRangeFrom").value, $("startRangeTo").value)
          : null);
      if (!resumeRecord && !selKindTotal) {
        return toast("مفيش أسئلة " + questionKindLabel(selKind) +
          " في الامتحان ده، اختار نوع تاني", true);
      }
      if (!resumeRecord && selMode === "first" && !(selCount >= 1)) {
        return toast("اكتب عدد الأسئلة الأول (مثال: 20)", true);
      }
      if (!resumeRecord && selMode === "range" && !selRange) {
        return toast("اكتب نطاق صح من سؤال إلى سؤال، مثال: من 20 إلى 40. " +
          "المتاح في " + questionKindLabel(selKind) + ": " + selKindTotal + " سؤال", true);
      }
      var selected = selIndices
        ? selectedQuestionsFromIndices(fullQuestions, selIndices, selKind)
        : L.selectQuestions(fullQuestions, selOrder, selCount, null, selRange, selKind);
      if (!selected.length) return toast("مفيش أسئلة في الاختيار ده", true);
      currentExam = Object.assign({}, currentExam, {
        questions: selected,
        questionCount: selected.length,
        __fullQuestionCount: fullQuestions.length,
        __fullQuestions: fullQuestions,
        __selectedIndices: selected.map(function (q) { return q.__origIndex; }),
        __selectionOrder: selOrder,
        __selectionCount: selCount,
        __selectionRange: selRange,
        __selectionKind: selKind
      });
    }
    var expired = resumeRecord && Number(resumeRecord.deadlineAtMs) > 0 &&
      Number(resumeRecord.deadlineAtMs) <= Date.now();
    if (expired && !finishOnly) finishOnly = true;
    if (finishOnly && resumeRecord && !resumeRecord.attemptId &&
        generalAttemptState(currentExam).exhausted) {
      clearInProgress(currentExam.id);
      return toast("المحاولة دي اتسلّمت قبل كده وخلصت محاولاتك", true);
    }
    if (!finishOnly && !L.floosCanTakeExam(settings, floosAccessFeatures, currentExam, me.uid, me.universityId)) {
      return toast("الامتحان ده محتاج بطاقة تفعيل أعلى من خانة «فلوس»", true);
    }
    if (!finishOnly && !L.canTakeExam(settings, me, currentExam)) {
      return toast("الامتحانات مش متاحة دلوقتي", true);
    }
    if (!finishOnly && L.isMandatoryExam(currentExam) &&
        L.mandatoryWindowState(currentExam) !== "open") {
      return toast("الامتحان الإجباري قفل خلاص، وما يتعادش بعد القفل", true);
    }
    if (!finishOnly && generalAttemptState(currentExam).exhausted &&
        !(resumeRecord && resumeRecord.attemptId &&
          generalAttemptState(currentExam).activeAttempt)) {
      renderExams();
      return toast("خلصت محاولاتك في الامتحان ده، ما ينفعش تعيده تاني", true);
    }
    durationMinutes = L.mandatoryDuration(currentExam) ||
      (resumeRecord && Number(resumeRecord.durationMinutes)) ||
      Math.min(600, Math.max(1, parseInt($("durationMinutes").value, 10) || 30));
    durationMinutes = Math.min(600, Math.max(1, durationMinutes));
    currentAttempt = null;
    if (L.isMandatoryExam(currentExam)) {
      if (!mandatoryAttemptsLoaded && !finishOnly) {
        return toast("بنجهّز محاولاتك، استنى لحظة وجرّب تاني", true);
      }
      var known = (mandatoryAttemptsByExamId[String(currentExam.id)] || []).filter(function (a) {
        return resumeRecord && resumeRecord.attemptId &&
          String(a.id) === String(resumeRecord.attemptId);
      })[0];
      if (known && known.status === "submitted") {
        clearInProgress(currentExam.id);
        renderExams();
        return toast("المحاولة دي اتسلّمت قبل كده", true);
      }
      if (known) {
        currentAttempt = known;
      } else if (!finishOnly) {
        var attemptState = attemptStateFor(currentExam);
        if (attemptState.exhausted) {
          renderExams();
          return toast("خلصت محاولاتك في الامتحان ده (" + attemptState.limit +
            " محاولة)، ما ينفعش تفتحه تاني", true);
        }
        beginBtn.disabled = true;
        try {
          currentAttempt = await recordMandatoryAttempt(currentExam, attemptState);
        } catch (e) {
          beginBtn.disabled = false;
          renderExams();
          return toast("معرفناش نسجّل بدء المحاولة، فالامتحان ما فتحش. " +
            "اتأكد إن محاولاتك ما خلصتش وجرّب تاني", true);
        }
        beginBtn.disabled = false;
      } else if (resumeRecord && resumeRecord.attemptId) {
        currentAttempt = { id: resumeRecord.attemptId,
          attemptNumber: resumeRecord.attemptNumber, status: "started",
          startedAtMs: resumeRecord.startedAtMs, deadlineMs: resumeRecord.deadlineAtMs };
      }
      if (!finishOnly && (!currentAttempt || currentAttempt.status !== "started" ||
          Number(currentAttempt.deadlineMs) <= Date.now() ||
          L.mandatoryWindowState(currentExam) !== "open")) {
        currentAttempt = null;
        renderExams();
        return toast("المحاولة دي خلصت أو الامتحان قفل، ما ينفعش تفتحه تاني", true);
      }
    }
    answers = L.normalizeAnswers(currentExam.questions,
      resumeRecord ? resumeRecord.answers : loadAnswerDraft());
    examPhase = resumeRecord && resumeRecord.phase === "essay" &&
      L.essayCount(currentExam.questions) ? "essay"
      : L.objectiveCount(currentExam.questions) ? "objective" : "essay";
    var gate = $("essayGate"); if (gate) gate.classList.add("hidden");
    flaggedQuestions = resumeRecord && resumeRecord.flagged &&
      typeof resumeRecord.flagged === "object" ? resumeRecord.flagged : {};
    qIndex = resumeRecord ? Math.max(0, Math.min(
      currentExam.questions.length - 1, Number(resumeRecord.qIndex) || 0)) : 0;
    inExam = true;
    examLocked = false; examSubmitting = false; examSubmitted = false;
    examStartedAtMs = resumeRecord && Number(resumeRecord.startedAtMs)
      ? Number(resumeRecord.startedAtMs)
      : currentAttempt ? Number(currentAttempt.startedAtMs) || Date.now() : Date.now();
    examDeadlineAtMs = resumeRecord && Number(resumeRecord.deadlineAtMs) > 0
      ? Number(resumeRecord.deadlineAtMs)
      : L.examDeadlineMs(examStartedAtMs, durationMinutes,
          L.mandatoryClosesAt(currentExam));
    if (currentAttempt && Number(currentAttempt.deadlineMs) > 0) {
      examDeadlineAtMs = Math.min(examDeadlineAtMs, Number(currentAttempt.deadlineMs));
    }
    var closesAt = L.mandatoryClosesAt(currentExam);
    if (closesAt > 0) examDeadlineAtMs = Math.min(examDeadlineAtMs, closesAt);
    $("examCard").classList.remove("locked");
    $("submitBtn").disabled = false;
    $("submitBtn").textContent = "Finish ✔";
    $("startCard").classList.add("hidden");
    $("viewCard").classList.add("hidden");
    $("tab-exams").classList.add("hidden");
    document.body.classList.add("dulms-in-exam");
    $("examCard").classList.remove("hidden");
    renderResumeBanner();
    renderQuestion();
    saveAnswerDraft();
    saveInProgress();
    if (resumeRecord && qIndex > 0) {
      var card = $("dulms-q-" + qIndex);
      if (card) card.scrollIntoView({ block: "start" });
    }
    stopTimer();
    timerId = setInterval(tickTimer, 250);
    if (finishOnly && expired) {
      submitExam(true);
    } else if (finishOnly) {
      tickTimer();
      showSubmitConfirmation();
    } else {
      tickTimer();
    }
  }
  function stopTimer() { if (timerId) clearInterval(timerId); timerId = null; }
  function tickTimer() {
    if (!inExam || examSubmitted) return;
    var leftMs = L.examTimeLeftMs(examDeadlineAtMs);
    secondsLeft = Math.ceil(leftMs / 1000);
    renderTimer(leftMs);
    if (leftMs <= 0) {
      stopTimer();
      toast("الوقت خلص، الأسئلة اتقفلت وبنسلّم الاختبار");
      submitExam(true);
    }
  }
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) tickTimer();
  });
  window.addEventListener("focus", tickTimer);
  function lockExam() {
    examLocked = true;
    $("examCard").classList.add("locked");
    $("examCard").querySelectorAll("[data-choice],[data-essay]").forEach(function (b) { b.disabled = true; });
    $("prevBtn").disabled = true;
    $("nextBtn").disabled = true;
    $("submitBtn").disabled = true;
  }
  function answerDraftKey() {
    return "examAnswers:" + (me && me.uid ? me.uid : "student") + ":" +
      (currentExam && currentExam.id ? currentExam.id : "exam");
  }
  function loadAnswerDraft() {
    try { return JSON.parse(localStorage.getItem(answerDraftKey()) || "[]"); }
    catch (e) { return []; }
  }
  function saveAnswerDraft() {
    try { localStorage.setItem(answerDraftKey(), JSON.stringify(answers)); } catch (e) {}
    saveInProgress();
  }
  function clearAnswerDraft() {
    try { localStorage.removeItem(answerDraftKey()); } catch (e) {}
    if (currentExam) clearInProgress(currentExam.id);
  }
  function fmtClock(ms) {
    return new Date(ms).toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" });
  }
  function renderTimer(leftMs) {
    if (leftMs === undefined) leftMs = L.examTimeLeftMs(examDeadlineAtMs);
    $("timer").textContent = L.formatCountdown(leftMs);
    $("timer").classList.toggle("low", leftMs <= 60000);
    var mobileTimer = $("dulmsMobileTimer");
    if (mobileTimer) mobileTimer.textContent = L.formatCountdown(leftMs);
    var totalMs = Math.max(1, examDeadlineAtMs - (examStartedAtMs || examDeadlineAtMs));
    var timerRing = $("dulmsTimerRing");
    if (timerRing) timerRing.style.background = "conic-gradient(#f5b335 " +
      (Math.max(0, Math.min(1, leftMs / totalMs)) * 360) + "deg,#e6e6e6 0)";
    var closes = L.mandatoryClosesAt(currentExam);
    var mins = Math.ceil(leftMs / 60000);
    if (leftMs <= 0) {
      $("timerMeta").textContent = "الوقت خلص، الأسئلة اتقفلت وبنسلّم الاختبار…";
    } else if (closes > 0 && examDeadlineAtMs === closes) {
      $("timerMeta").textContent = "الامتحان هيقفل الساعة " + fmtClock(closes) +
        " · كمان " + mins + " دقيقة وهيقفل لوحده ويتسلّم";
    } else if (closes > 0) {
      $("timerMeta").textContent = "الوقت الباقي من مدة الامتحان · الامتحان هيقفل الساعة " +
        fmtClock(closes) + " وهيتسلم لوحده لما الوقت يخلص";
    } else {
      $("timerMeta").textContent = "الوقت الباقي · هيقفل ويتسلّم لوحده الساعة " +
        fmtClock(examDeadlineAtMs) + " · كمان " + mins + " دقيقة";
    }
  }
  function fmtDulmsDate(ms) {
    return new Date(ms).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric",
      hour: "numeric", minute: "2-digit", second: "2-digit" });
  }
  function updateDulmsAnswered() {
    var answered = L.answeredCount(answers), total = currentExam.questions.length;
    $("dulmsAnswered").textContent = answered;
    $("dulmsTotal").textContent = total;
    $("dulmsMobileAnswered").textContent = answered;
    $("dulmsAnsweredRing").style.background = "conic-gradient(#8bc34a " +
      (total ? answered / total * 360 : 0) + "deg,#e6e6e6 0)";
    $("questionCounter").textContent = answered + " of " + total + " answered";
    currentExam.questions.forEach(function (q, i) {
      var nav = $("dulmsNav").querySelector('[data-dulms-nav="' + i + '"]');
      if (nav) {
        nav.classList.toggle("a", isAnswered(i));
        nav.classList.toggle("f", !!flaggedQuestions[i]);
        nav.classList.toggle("cur", i === qIndex);
      }
      var status = document.querySelector('[data-dulms-status="' + i + '"]');
      if (status) status.textContent = isAnswered(i) ? "Answered" : "Not Answered";
    });
    var phaseList = phaseIndices(), pos = phaseList.indexOf(qIndex);
    $("prevBtn").disabled = examLocked || pos <= 0;
    $("nextBtn").disabled = examLocked || pos < 0 || pos === phaseList.length - 1;
  }
  function scrollToQuestion(i) {
    var list = phaseIndices();
    if (list.indexOf(i) < 0) i = list[0] || 0;
    qIndex = i;
    var card = $("dulms-q-" + qIndex);
    if (card) card.scrollIntoView({ behavior: "smooth", block: "start" });
    updateDulmsAnswered();
    if (inExam) saveInProgress();
  }
  function renderQuestion() {
    var total = currentExam.questions.length;
    $("dulmsTopTitle").textContent = currentExam.title;
    $("dulmsCourse").textContent = currentExam.title;
    $("dulmsQuiz").textContent = currentExam.title;
    $("dulmsLimit").textContent = durationMinutes >= 60
      ? (Math.round(durationMinutes / 60 * 10) / 10) + " Hours" : durationMinutes + " Minutes";
    $("dulmsStarted").textContent = fmtDulmsDate(examStartedAtMs || Date.now());
    $("dulmsEnds").textContent = fmtDulmsDate(examDeadlineAtMs || Date.now());
    $("dulmsStudent").textContent = "المهندس احمد ابو العز";
    $("dulmsAvatar").textContent = "ا";
    var indices = phaseIndices();
    if (indices.indexOf(qIndex) < 0) qIndex = indices[0] || 0;
    $("dulmsNav").innerHTML = indices.map(function (i) {
      return '<b data-dulms-nav="' + i + '">' + questionNumber(currentExam.questions[i], i, currentExam.questions) + "</b>";
    }).join("");
    $("dulmsNav").querySelectorAll("[data-dulms-nav]").forEach(function (b) {
      b.onclick = function () { scrollToQuestion(+b.dataset.dulmsNav); };
    });
    $("dulmsQuestions").innerHTML =
      (examPhase === "essay"
        ? '<div class="essay-phase-title">جزء المقالي — اكتب إجابتك في المجال تحت كل سؤال، ودرجته لوحدها يدوية ومش محسوبة في درجة الاختياري وصح/غلط' +
          (L.objectiveCount(currentExam.questions)
            ? ' <button type="button" data-go-objective="1">انتقل إلى الاختياري</button>'
            : "") + "</div>"
        : L.essayCount(currentExam.questions)
          ? '<div class="essay-phase-title">الامتحان فيه ' + L.essayCount(currentExam.questions) +
            ' سؤال مقالي (ترقيمه بيكمّل مع باقي الأسئلة). ' +
            '<button type="button" data-go-essay="1">انتقل إلى المقالي</button></div>'
          : "") +
      indices.map(function (i) {
      var q = currentExam.questions[i];
      var choices = q.type === "essay"
        ? essayAnswerHtml(q, i, answers[i], examLocked)
        : q.choices.map(function (c, ci) {
        var picked = answers[i] === ci;
        var dir = window.ExamParser.textDirection(q.text + " " + c);
        /* اسم radio فريد لكل سؤال (امتحان + رقم السؤال) عشان اختيار
           سؤال ما يمسحش اختيار سؤال تاني على الموبايل */
        var radioName = "exam-q-" + String(currentExam.id).replace(/[^A-Za-z0-9_-]/g, "_") + "-" + i;
        return '<label class="dulms-o' + (picked ? " selected" : "") +
          '" dir="' + dir + '" data-choice-label="' + ci + '" data-question="' + i + '">' +
          '<input type="radio" class="dulms-radio-input" name="' + radioName +
          '" value="' + ci + '" data-choice="' + ci + '" data-question="' + i + '"' +
          (picked ? " checked" : "") + (examLocked ? " disabled" : "") + ">" +
          '<span class="dulms-letter">' + "abcdefgh"[ci] + '.</span><span class="dulms-radio"></span>' +
          '<span class="dulms-m">' + window.ExamParser.formatMathHtml(c) + "</span></label>";
      }).join("");
      return dulmsCardHtml(q, i, currentExam.questions[i - 1], choices,
        isAnswered(i) ? "Answered" : "Not Answered", true, currentExam.questions);
    }).join("") +
      (examPhase === "essay" && L.objectiveCount(currentExam.questions)
        ? '<div class="essay-phase-title"><button type="button" data-go-objective="1">انتقل إلى الاختياري</button></div>'
        : "");
    $("dulmsQuestions").querySelectorAll("[data-go-objective]").forEach(function (btn) {
      btn.onclick = function () {
        /* رجوع للاختياري من غير ما الإجابات أو الوقت يتأثروا:
           الإجابات محفوظة في answers ومسودة الحفظ، والتايمر شغال */
        examPhase = "objective";
        var gate = $("essayGate"); if (gate) gate.classList.add("hidden");
        renderQuestion();
        saveInProgress();
        var firstObjective = phaseIndices()[0];
        if (firstObjective != null) scrollToQuestion(firstObjective);
      };
    });
    $("dulmsQuestions").querySelectorAll("[data-go-essay]").forEach(function (btn) {
      btn.onclick = function () {
        examPhase = "essay";
        var gate = $("essayGate"); if (gate) gate.classList.add("hidden");
        renderQuestion();
        var firstEssay = phaseIndices()[0];
        if (firstEssay != null) scrollToQuestion(firstEssay);
      };
    });
    $("dulmsQuestions").querySelectorAll("[data-essay]").forEach(function (box) {
      box.oninput = function () {
        answers[+box.dataset.essay] = box.value.slice(0, 5000);
        qIndex = +box.dataset.essay;
        saveAnswerDraft(); updateDulmsAnswered();
      };
    });
    $("dulmsQuestions").querySelectorAll("[data-choice]").forEach(function (btn) {
      btn.onchange = function () {
        if (examLocked) return;
        var qi = +btn.dataset.question;
        qIndex = qi;
        answers = L.setAnswer(answers, qi, +btn.dataset.choice,
          currentExam.questions[qi].choices.length);
        saveAnswerDraft();
        /* مزامنة كل الأسئلة من حالة الإجابات المحفوظة، مش السؤال
           الحالي بس، عشان أي اختيار سابق يفضل ظاهر ومحفوظ */
        $("dulmsQuestions").querySelectorAll("[data-choice]").forEach(function (b) {
          var bq = +b.dataset.question;
          var on = +b.dataset.choice === answers[bq];
          b.checked = on;
          var label = b.closest("[data-choice-label]");
          if (label) label.classList.toggle("selected", on);
        });
        updateDulmsAnswered();
      };
    });
    $("dulmsQuestions").querySelectorAll("[data-dulms-flag]").forEach(function (btn) {
      var i = +btn.dataset.dulmsFlag;
      btn.classList.toggle("on", !!flaggedQuestions[i]);
      btn.onclick = function () {
        flaggedQuestions[i] = !flaggedQuestions[i];
        btn.classList.toggle("on", !!flaggedQuestions[i]);
        updateDulmsAnswered();
        saveInProgress();
      };
    });
    $("dulmsQuestions").querySelectorAll("[data-dulms-report]").forEach(function (btn) {
      btn.onclick = function () { toast("لو فيه مشكلة في السؤال ده كلّم الإدارة"); };
    });
    updateDulmsAnswered();
  }
  $("prevBtn").onclick = function () {
    if (examLocked) return;
    var list = phaseIndices(), pos = list.indexOf(qIndex);
    if (pos > 0) scrollToQuestion(list[pos - 1]);
  };
  $("nextBtn").onclick = function () {
    if (examLocked) return;
    var list = phaseIndices(), pos = list.indexOf(qIndex);
    if (pos >= 0 && pos < list.length - 1) scrollToQuestion(list[pos + 1]);
  };
  /* جدول تأكيد قبل التسليم النهائي: كل الأسئلة بالترتيب، إجابة كل
     سؤال، واللي من غير إجابة No answer متعلم بالأحمر. التأكيد يسلّم،
     والرجوع يرجع للامتحان يكمل. التسليم التلقائي لما الوقت يخلص
     ما بيعديش على الجدول. */
  function hideSubmitConfirmation() {
    var modal = $("submitConfirmModal");
    if (modal) modal.classList.add("hidden");
  }
  function showSubmitConfirmation() {
    if (!currentExam || examSubmitting || examSubmitted) return;
    var qs = currentExam.questions;
    var answered = 0, unanswered = 0;
    var rows = orderedIndices(qs).map(function (i) {
      var q = qs[i], mine = answers[i], has = isAnswered(i);
      if (has) answered++; else unanswered++;
      /* رقم السؤال وAnswer/No answer بس، من غير نص إجابته */
      var answerHtml = has ? "Answer"
        : '<span class="no-answer-text">No answer</span>';
      return '<tr data-confirm-q="' + i + '"' + (has ? "" : ' class="no-answer"') + ">" +
        '<td class="confirm-qnum">Question ' + questionNumber(q, i, qs) + "</td>" +
        "<td>" + answerHtml + "</td></tr>";
    }).join("");
    $("submitConfirmSummary").textContent =
      "جاوبت " + answered + " سؤال · من غير إجابة " + unanswered +
      " · الكل " + qs.length + " سؤال. راجع إجاباتك قبل ما تسلّم.";
    $("submitConfirmBody").innerHTML = rows;
    $("submitConfirmBody").querySelectorAll("[data-confirm-q]").forEach(function (row) {
      row.onclick = function () {
        var i = Number(row.dataset.confirmQ);
        hideSubmitConfirmation();
        var wantPhase = currentExam.questions[i].type === "essay" ? "essay" : "objective";
        if (examPhase !== wantPhase) { examPhase = wantPhase; renderQuestion(); saveInProgress(); }
        scrollToQuestion(i);
      };
    });
    $("submitConfirmModal").classList.remove("hidden");
    $("confirmSubmitBtn").focus();
  }
  $("confirmSubmitBtn").onclick = function () {
    hideSubmitConfirmation();
    submitExam(false);
  };
  $("backToExamBtn").onclick = hideSubmitConfirmation;
  $("submitConfirmModal").addEventListener("click", function (event) {
    if (event.target === this) hideSubmitConfirmation();
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") hideSubmitConfirmation();
  });
  $("submitBtn").onclick = function () {
    if (examSubmitting || examSubmitted) return;
    if (!examLocked && examPhase === "objective" &&
        L.essayCount(currentExam.questions) > 0) {
      var gate = $("essayGate");
      if (gate) {
        gate.classList.remove("hidden");
        gate.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
    }
    if (examLocked) return submitExam(false);
    try { showSubmitConfirmation(); }
    catch (e) { toast("معرفناش نفتح تأكيد التسليم: " + (e && e.message || e), true); }
  };
  if ($("goEssayBtn")) $("goEssayBtn").onclick = function () {
    examPhase = "essay";
    $("essayGate").classList.add("hidden");
    renderQuestion();
    saveInProgress();
    var first = $("dulms-q-" + qIndex);
    if (first) first.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  if ($("submitAsIsBtn")) $("submitAsIsBtn").onclick = function () {
    $("essayGate").classList.add("hidden");
    showSubmitConfirmation();
  };
  async function submitExam(auto) {
    if (examSubmitting || examSubmitted) return;
    hideSubmitConfirmation();
    examSubmitting = true;
    stopTimer(); inExam = false;
    lockExam();
    $("submitBtn").textContent = auto ? "الوقت خلص، بنسلّم الإجابات…" : "بنسلّم الإجابات…";
    try {
      var selectedAnswers = L.normalizeAnswers(currentExam.questions, answers);
      var alignedAnswers = selectedAnswers;
      var selIdx = currentExam.__selectedIndices;
      if (Array.isArray(selIdx) && selIdx.length) {
        /* الإجابات بمكانها الأصلي في الامتحان الكامل دايمًا، حتى لو
           اختار كل الأسئلة: ترتيب العرض اختياري/صح-غلط/مقالي غير
           ترتيب الملف، والمفتاح بترتيب الملف. غير المختار مستبعد. */
        var fullExam = exams.find(function (e) {
          return String(e.id) === String(currentExam.id);
        });
        var fullQuestions = currentExam.__fullQuestions ||
          (fullExam && fullExam.questions) || [];
        if (fullQuestions.length !== currentExam.__fullQuestionCount) {
          fullQuestions = new Array(currentExam.__fullQuestionCount || selIdx.length);
          selIdx.forEach(function (orig, pos) {
            fullQuestions[orig] = currentExam.questions[pos];
          });
        }
        alignedAnswers = L.alignAnswersToOriginal(
          fullQuestions, selIdx, selectedAnswers);
      }
      var payloadInput = {
        examId: currentExam.id, examTitle: currentExam.title,
        studentUid: me.uid, studentName: me.name,
        universityId: me.universityId, level: me.level,
        answers: alignedAnswers,
        questionIndices: selIdx || null,
        selectionKind: currentExam.__selectionKind || "all",
        answersAligned: true,
        objectiveTotal: L.objectiveCount(currentExam.questions),
        essayTotal: L.essayTotalMarks(currentExam.questions),
        durationMinutes: durationMinutes
      };
      var mandatory = L.isMandatoryExam(currentExam);
      if (mandatory) {
        if (!currentAttempt) throw new Error("mandatory-attempt-missing");
        payloadInput.attemptId = currentAttempt.id;
        payloadInput.attemptNumber = Number(currentAttempt.attemptNumber);
      }
      async function writeResult(legacy) {
        var resultData = L.resultPayload(payloadInput, legacy);
        resultData.createdAt = firebase.firestore.FieldValue.serverTimestamp();
        if (mandatory) {
          var batch = db.batch();
          /* نتيجة الإجباري بمعرّف المحاولة نفسه، فما تتسلّمش مرتين لنفس المحاولة */
          batch.set(db.collection("examAppResults").doc(currentAttempt.id), resultData);
          batch.update(db.collection("examAppExamAttempts").doc(currentAttempt.id), {
            status: "submitted",
            submittedAtMs: Date.now(),
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
          });
          await batch.commit();
          return currentAttempt.id;
        }
        var ref = await db.collection("examAppResults").add(resultData);
        return ref.id;
      }
      var finishedResultId = null;
      try {
        finishedResultId = await writeResult(false);
      } catch (writeError) {
        /* القواعد المنشورة القديمة ما تعرفش objectiveTotal/essayTotal
           فبترفض التسليم كله؛ نعيد من غيرهم والأدمن يحسبهم من الامتحان */
        if (!writeError || String(writeError.code || "").indexOf("permission-denied") < 0)
          throw writeError;
        finishedResultId = await writeResult(true);
      }
      if (mandatory) {
        currentAttempt.status = "submitted";
        var localAttempts = mandatoryAttemptsByExamId[String(currentExam.id)] || [];
        localAttempts.forEach(function (a) {
          if (String(a.id) === String(currentAttempt.id)) a.status = "submitted";
        });
      }
      if (submittedExamIds.map(String).indexOf(String(currentExam.id)) < 0) {
        submittedExamIds.push(currentExam.id);
      }
      submittedCountsByExamId[String(currentExam.id)] =
        (submittedCountsByExamId[String(currentExam.id)] || 0) + 1;
      saveAttemptMeta(currentExam.id, {
        attemptNumber: currentAttempt ? Number(currentAttempt.attemptNumber)
          : (submittedCountsByExamId[String(currentExam.id)] || 1),
        startedAtMs: examStartedAtMs, endedAtMs: Date.now()
      });
      examSubmitted = true;
      clearAnswerDraft();
      renderExams();
      toast("اتسلّم الاختبار، درجتك ظهرت على طول في نتايجي");
      $("examCard").classList.add("hidden");
      document.body.classList.remove("dulms-in-exam");
      var finishedExam = currentExam, finishedAnswers = answers.slice();
      var finishedInfo = {
        resultId: finishedResultId,
        attemptNumber: currentAttempt ? Number(currentAttempt.attemptNumber)
          : (submittedCountsByExamId[String(finishedExam.id)] || 1),
        alignedAnswers: alignedAnswers, questionIndices: selIdx || null,
        objectiveTotal: payloadInput.objectiveTotal,
        essayTotal: payloadInput.essayTotal
      };
      await loadResults(true);
      await showAttemptCardAfterFinish(finishedExam, finishedAnswers, finishedInfo);
    } catch (e) {
      /* الأسئلة تفضل مقفولة، والتسليم نفسه بس اللي يتعاد */
      toast(L.submitErrorMessage(e), true);
      $("submitBtn").disabled = false;
      $("submitBtn").textContent = "Finish ✔";
    } finally { examSubmitting = false; }
  }


  /* ---------- تحويل إلى أسئلة فاضية ----------
     نفس قارئ الملفات، لكن من غير حفظ امتحان: نشيل correctIndex
     وmodelAnswer وأي علامة إجابة لازقة في النص، ونفتح النتيجة هنا
     مع تنزيل HTML/TXT وطباعة ونسخ. اختيار النوع والمدى بيتحسب
     على ترتيب الملف الموحد والترقيم المتتابع زي الامتحان. */
  var emptyFile = null, emptyAllQuestions = [], emptyQuestions = [], emptyTitle = "أسئلة فاضية";
  function cleanEmptyText(value) {
    return String(value || "")
      .replace(/[\uE001]/g, "")
      .replace(/^\s*[✔✓☑★☆●•◆◇■□▲△▼▽►▶→←⬅➡✦✧✪✩✫✬✭✮✯✰*#@]+\s*/u, "")
      .replace(/\s*[✔✓☑★☆✦✧✪✩✫✬✭✮✯✰]+\s*$/u, "")
      .replace(/\s*\(\s*(?:correct|right|الإجابة الصحيحة|الصح)\s*\)\s*$/i, "")
      .replace(/\n\s*(?:correct answer|final answer|answer|model answer|solution|correction|الإجابة|الاجابة|إجابة|اجابة|الحل|التصحيح)\s*[:：-].*$/gim, "")
      .replace(/^\s*(?:correct answer|final answer|answer|model answer|solution|correction|الإجابة|الاجابة|إجابة|اجابة|الحل|التصحيح)\s*[:：-].*$/gim, "")
      .trim();
  }
  function toEmptyQuestions(list) {
    return Array.from(list || []).map(function (q, i) {
      var kind = L.questionKind(q);
      var out = { text: cleanEmptyText(q.text), type: kind === "essay" ? "essay" : "mcq",
        kind: kind, origIndex: i,
        choices: (q.choices || []).map(cleanEmptyText).filter(Boolean) };
      if (q.image && /^data:image\//.test(q.image)) out.image = q.image;
      return out;
    }).filter(function (q) { return q.text; });
  }
  function emptyShuffle(list) {
    var out = list.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = out[i]; out[i] = out[j]; out[j] = t;
    }
    return out;
  }
  function emptySelection() {
    var kind = $("emptyKind") ? $("emptyKind").value : "all";
    var ordered = L.orderedQuestionIndices(emptyAllQuestions, kind)
      .map(function (i) { return emptyAllQuestions[i]; });
    var from = parseInt($("emptyFrom") && $("emptyFrom").value, 10);
    var to = parseInt($("emptyTo") && $("emptyTo").value, 10);
    var selected = ordered;
    if (from >= 1 || to >= 1) {
      var range = L.normalizeQuestionRange(ordered.length,
        from >= 1 ? from : 1, to >= 1 ? to : ordered.length);
      if (!range) return null;
      selected = ordered.slice(range.from - 1, range.to);
    }
    selected = selected.map(function (q) {
      var copy = { text: q.text, type: q.type, kind: q.kind, origIndex: q.origIndex,
        choices: q.choices.slice() };
      if (q.image) copy.image = q.image;
      if ($("emptyShuffleChoices") && $("emptyShuffleChoices").checked && copy.kind === "mcq")
        copy.choices = emptyShuffle(copy.choices);
      return copy;
    });
    if ($("emptyShuffleQuestions") && $("emptyShuffleQuestions").checked)
      selected = emptyShuffle(selected);
    return selected;
  }
  function emptyHtmlEscape(v) {
    return String(v || "").replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function emptyEssayLineCount() {
    return Math.max(1, Math.min(12, parseInt($("emptyEssayLines") && $("emptyEssayLines").value, 10) || 3));
  }
  function emptyQuestionsHtml() {
    var lines = emptyEssayLineCount();
    var body = emptyQuestions.map(function (q, i) {
      var h = "<section><h2>" + (i + 1) + "- " + emptyHtmlEscape(q.text).replace(/\n/g, "<br>") + "</h2>";
      if (q.image) h += '<p><img alt="صورة السؤال" style="max-width:100%" src="' + q.image + '"></p>';
      if (q.choices.length) h += '<ol type="a">' + q.choices.map(function (c) {
        return "<li>" + emptyHtmlEscape(c).replace(/\n/g, "<br>") + "</li>";
      }).join("") + "</ol>";
      else for (var n = 0; n < lines; n++) h += '<p class="line"></p>';
      return h + "</section>";
    }).join("\n");
    var header = $("emptyNameHeader") && $("emptyNameHeader").checked
      ? '<p class="meta">الاسم: ______________________ &nbsp; التاريخ: ______________________</p>' : "";
    return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      "<title>" + emptyHtmlEscape(emptyTitle) + " - أسئلة فاضية</title>" +
      "<style>body{font-family:Arial,sans-serif;line-height:1.8;margin:24px;color:#111}" +
      "section{border-bottom:1px solid #ccc;padding:12px 0;break-inside:avoid}h2{font-size:18px}" +
      ".line{border-bottom:1px solid #999;height:1.9em;margin:0}.meta{font-size:16px}" +
      "@media print{body{margin:12mm}button{display:none}}</style></head><body><h1>" +
      emptyHtmlEscape(emptyTitle) + " — أسئلة فاضية</h1>" + header + body + "</body></html>";
  }
  function emptyQuestionsText() {
    var lines = emptyEssayLineCount();
    var out = [emptyTitle + " — أسئلة فاضية"];
    if ($("emptyNameHeader") && $("emptyNameHeader").checked)
      out.push("الاسم: ______________________    التاريخ: ______________________");
    emptyQuestions.forEach(function (q, i) {
      out.push("", (i + 1) + "- " + q.text);
      q.choices.forEach(function (c, ci) { out.push("abcd"[ci] + ") " + c); });
      if (!q.choices.length) for (var n = 0; n < lines; n++) out.push("________________________________________");
    });
    return out.join("\n");
  }
  function renderEmptyQuestions() {
    var selected = emptySelection();
    if (!selected || !selected.length) {
      $("emptyResultCount").textContent = "مفيش أسئلة في النوع/المدى ده، جرّب مدى تاني.";
      $("emptyList").innerHTML = "";
      $("emptyResult").classList.remove("hidden");
      emptyQuestions = [];
      return;
    }
    emptyQuestions = selected;
    var counts = L.questionKindCounts(emptyQuestions);
    var allCounts = L.questionKindCounts(emptyAllQuestions);
    $("emptyResultTitle").textContent = emptyTitle + " — أسئلة فاضية";
    $("emptyResultCount").textContent = emptyQuestions.length + " سؤال فاضي من " + allCounts.all +
      ": " + counts.mcq + " اختياري + " + counts.tf + " صح/غلط + " + counts.essay +
      " مقالي، من غير أي إجابات. (الملف كله: " + allCounts.mcq + " اختياري، " +
      allCounts.tf + " صح/غلط، " + allCounts.essay + " مقالي)";
    var query = ($("emptySearch") && $("emptySearch").value || "").trim().toLowerCase();
    var list = $("emptyList"); list.innerHTML = "";
    var shown = 0;
    emptyQuestions.forEach(function (q, i) {
      if (query && (q.text + " " + q.choices.join(" ")).toLowerCase().indexOf(query) < 0) return;
      shown++;
      var card = document.createElement("div");
      card.className = "empty-card";
      var h = document.createElement("div");
      h.className = "empty-card-q";
      h.textContent = (i + 1) + "- " + q.text; card.appendChild(h);
      if (q.image) {
        var img = document.createElement("img");
        img.src = q.image; img.alt = "صورة السؤال"; img.className = "empty-card-img";
        card.appendChild(img);
      }
      q.choices.forEach(function (c, ci) {
        var row = document.createElement("div");
        row.className = "empty-card-choice";
        row.textContent = "abcd"[ci] + ") " + c; card.appendChild(row);
      });
      if (!q.choices.length) for (var n = 0; n < emptyEssayLineCount(); n++) {
        var blank = document.createElement("div");
        blank.className = "empty-card-line"; card.appendChild(blank);
      }
      list.appendChild(card);
    });
    if (query && !shown) list.innerHTML = '<p class="muted">مفيش سؤال مطابق للبحث.</p>';
    $("emptyResult").classList.remove("hidden");
  }
  function downloadEmptyBlob(content, type, ext) {
    if (!emptyQuestions.length) return toast("حوّل ملف الأول", true);
    var blob = new Blob(["\ufeff" + content], { type: type });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = emptyTitle.replace(/[\\/:*?"<>|]/g, "-") + " - أسئلة فاضية." + ext;
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    toast("نزّل ملف الأسئلة الفاضية ⬇️");
  }
  function downloadEmptyQuestions() { downloadEmptyBlob(emptyQuestionsHtml(), "text/html;charset=utf-8", "html"); }
  function printEmptyQuestions() {
    if (!emptyQuestions.length) return toast("حوّل ملف الأول", true);
    var w = window.open("", "_blank");
    if (!w) return toast("المتصفح منع نافذة الطباعة، نزّل HTML واطبعه", true);
    w.document.write(emptyQuestionsHtml());
    w.document.close();
    w.focus();
    setTimeout(function () { w.print(); }, 350);
  }
  if ($("emptyPickBtn")) {
    $("emptyPickBtn").onclick = function () { $("emptyFileInput").click(); };
    $("emptyFileInput").onchange = function () {
      emptyFile = (this.files || [])[0] || null;
      $("emptyFileName").textContent = emptyFile ? emptyFile.name : "";
    };
    ["dragover", "dragleave", "drop"].forEach(function (ev) {
      $("emptyDropZone").addEventListener(ev, function (e) {
        e.preventDefault();
        $("emptyDropZone").classList.toggle("drag", ev === "dragover");
        if (ev === "drop" && e.dataTransfer.files.length) {
          emptyFile = e.dataTransfer.files[0];
          $("emptyFileName").textContent = emptyFile.name;
        }
      });
    });
    $("emptyDownloadBtn").onclick = downloadEmptyQuestions;
    $("emptyDownloadBtn2").onclick = downloadEmptyQuestions;
    $("emptyDownloadTxtBtn").onclick = function () {
      downloadEmptyBlob(emptyQuestionsText(), "text/plain;charset=utf-8", "txt");
    };
    $("emptyPrintBtn").onclick = printEmptyQuestions;
    $("emptyPrintBtn2").onclick = printEmptyQuestions;
    $("emptyCopyBtn").onclick = async function () {
      if (!emptyQuestions.length) return toast("حوّل ملف الأول", true);
      try { await navigator.clipboard.writeText(emptyQuestionsText()); toast("اتنسخت الأسئلة الفاضية 📋"); }
      catch (e) { toast("النسخ ما اشتغلش هنا، نزّل TXT", true); }
    };
    ["emptyKind", "emptyFrom", "emptyTo", "emptyEssayLines",
     "emptyShuffleChoices", "emptyShuffleQuestions", "emptyNameHeader", "emptySearch"]
      .forEach(function (id) {
        if ($(id)) $(id).addEventListener("input", function () {
          if (emptyAllQuestions.length) renderEmptyQuestions();
        });
      });
    document.querySelectorAll("[data-empty-range]").forEach(function (btn) {
      btn.onclick = function () {
        var v = btn.getAttribute("data-empty-range");
        if (v === "all") { $("emptyFrom").value = ""; $("emptyTo").value = ""; }
        else { var p = v.split("-"); $("emptyFrom").value = p[0]; $("emptyTo").value = p[1]; }
        if (emptyAllQuestions.length) renderEmptyQuestions();
      };
    });
    $("emptyConvertBtn").onclick = async function () {
      if (!floosCanUse("upload")) return toast("تحويل الملفات محتاج بطاقة «رفع الملفات» من خانة «فلوس»", true);
      if (!L.canUpload(settings, me)) return toast("رفع الملفات مقفول دلوقتي من الإدارة", true);
      if (!emptyFile && !$("emptyPasteText").value.trim())
        return toast("اختار ملف أو الصق الأسئلة الأول", true);
      var button = this; button.disabled = true;
      button.textContent = "بنشيل الإجابات…";
      $("emptyStatus").textContent = "بنقرأ الملف ونشيل الإجابات…";
      try {
        var extracted = emptyFile
          ? await extractQuestionsFromFile(emptyFile, function (page, total, message) {
              var progress = message || ("بنقرأ الملف… صفحة " + page + " من " + total);
              button.textContent = progress; $("emptyStatus").textContent = progress;
            })
          : ExamParser.parseTextToQuestions($("emptyPasteText").value);
        emptyAllQuestions = toEmptyQuestions(extracted);
        if (!emptyAllQuestions.length) throw new Error("empty");
        emptyTitle = emptyFile ? emptyFile.name.replace(/\.[^.]+$/, "") : "أسئلة فاضية";
        $("emptyStatus").textContent = "خلصنا ✅ الأسئلة الفاضية مفتوحة تحت، اختار النوع والمدى ونزّل أو اطبع.";
        renderEmptyQuestions();
        $("emptyResult").scrollIntoView({ behavior: "smooth" });
      } catch (e) {
        $("emptyStatus").textContent = "معرفناش نطلّع أسئلة من الملف ده، جرّب ملف تاني أو الصق النص.";
        toast("معرفناش نطلّع أسئلة من الملف ده", true);
      } finally {
        button.disabled = false;
        button.textContent = "حوّل إلى أسئلة فاضية";
      }
    };
  }

  /* ---------- رفع ملف الأسئلة ---------- */
  $("pickFileBtn").onclick = function () { $("fileInput").click(); };
  var pickedFiles = [];
  $("fileInput").onchange = function () {
    pickedFiles = Array.from(this.files || []);
    pickedFile = pickedFiles[0] || null;
    $("fileName").textContent = pickedFiles.map(function (f) { return f.name; }).join("، ");
  };
  ["dragover", "dragleave", "drop"].forEach(function (ev) {
    $("dropZone").addEventListener(ev, function (e) {
      e.preventDefault();
      $("dropZone").classList.toggle("drag", ev === "dragover");
      if (ev === "drop" && e.dataTransfer.files.length) {
        pickedFiles = Array.from(e.dataTransfer.files);
        pickedFile = pickedFiles[0];
        $("fileName").textContent = pickedFiles.map(function (f) { return f.name; }).join("، ");
      }
    });
  });

  /* قبل الحفظ: نصلّح ملف الطالب تلقائيًا بدل رفض غامض أو طلب خروج ودخول.
     الفرقة اتشالت من الواجهة؛ القيمة الداخلية 1..4 (القديم الصالح يفضل،
     و5-8 أو الناقص يبقى 1) عشان قواعد قاعدة البيانات الحالية تقبلها.
     بنكتب مستند نضيف كامل بالحقول المسموحة بس، مع الحفاظ على البيانات
     الصالحة (GPA/ساعات/كلية/صورة) من قاعدة البيانات أو الجهاز. */
  async function ensureStudentProfileForUpload() {
    var user = auth.currentUser;
    if (!user) {
      try { user = (await auth.signInAnonymously()).user; } catch (e) { throw e; }
    }
    if (!me) {
      var noMe = new Error("auth-mismatch"); noMe.code = "permission-denied"; throw noMe;
    }
    /* جلسة جديدة بمعرّف مختلف: نكمّل ببيانات الطالب المحفوظة من غير خروج */
    var uid = user.uid;
    var ref = db.collection("examAppStudents").doc(uid);
    var snap = await ref.get();
    var old = snap.exists ? snap.data() : {};
    if (old.blocked === true) {
      var blockedError = new Error("blocked"); blockedError.code = "permission-denied"; throw blockedError;
    }
    var name = L.clampText(me.name || old.name, 80, "طالب");
    if (name.length < 2) name = "طالب";
    var universityId = L.clampText(me.universityId || old.universityId, 30, "000");
    while (universityId.length < 3) universityId += "0";
    var rawLevel = Number(old.level) || Number(me.level) || 1;
    var profile = {
      uid: uid, name: name, universityId: universityId,
      level: (rawLevel >= 1 && rawLevel <= 4) ? rawLevel : 1,
      blocked: false,
      sessionVersion: L.sessionVersionOf(old),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    };
    var ex = loadExtraProfile(universityId);
    var pick = function (key) { return old[key] !== undefined ? old[key] : (me[key] !== undefined && me[key] !== "" ? me[key] : ex[key]); };
    var pl = Number(pick("profileLevel"));
    if (Number.isInteger(pl) && pl >= 1 && pl <= 10) profile.profileLevel = pl;
    var cg = Number(pick("cgpa"));
    if (pick("cgpa") !== undefined && pick("cgpa") !== "" && cg >= 0 && cg <= 5) profile.cgpa = cg;
    var tp = Number(pick("tph"));
    if (pick("tph") !== undefined && pick("tph") !== "" && Number.isInteger(tp) && tp >= 0 && tp <= 1000) profile.tph = tp;
    var fa = String(pick("faculty") || "").trim();
    if (fa.length >= 2) profile.faculty = fa.slice(0, 80);
    var ph = String(pick("photo") || "");
    if (ph && ph.length <= 200000) profile.photo = ph;
    if (profile.profileLevel || profile.cgpa !== undefined) profile.profileCompleted = true;
    var allowed = ["uid","name","universityId","level","blocked","sessionVersion","updatedAt","profileLevel","cgpa","tph","faculty","photo","profileCompleted"];
    var needsRepair = !snap.exists || uid !== me.uid ||
      Object.keys(old).some(function (k) { return allowed.indexOf(k) < 0; }) ||
      allowed.some(function (k) { return k !== "updatedAt" && JSON.stringify(old[k]) !== JSON.stringify(profile[k]); });
    if (needsRepair) {
      try {
        await ref.set(profile);
      } catch (e) {
        if (!e || String(e.code || "").indexOf("permission-denied") < 0) throw e;
        /* ملف موجود برقم الجامعة الصح: مزامنة الخلاصة تكمل بيه حتى لو
           إصلاح حقول قديمة اترفض، بدل ما التفعيل كله يقف. */
        if (snap.exists && String(old.universityId || "") === universityId) {
          me = profileOf(uid, Object.assign({}, old, profile));
          rememberStudent(me);
          return;
        }
        /* آخر محاولة: مستند أساسي بس (البيانات الإضافية محفوظة على الجهاز) */
        var minimal = { uid: uid, name: name, universityId: universityId, level: 1,
          blocked: false, sessionVersion: profile.sessionVersion,
          updatedAt: firebase.firestore.FieldValue.serverTimestamp() };
        await ref.set(minimal);
        profile = Object.assign({}, minimal, { profileLevel: profile.profileLevel,
          cgpa: profile.cgpa, tph: profile.tph, faculty: profile.faculty, photo: profile.photo });
      }
    }
    me = profileOf(uid, profile);
    localStorage.setItem(sessionKey(uid), String(me.sessionVersion));
    rememberStudent(me);
  }

  /* خلاصة التفعيل تتكتب مع الامتحان في نفس العملية لو البطاقة المفعّلة
     تثبتها لوحدها: القواعد بتقرأ الخلاصة بعد الكتابة (getAfter)، فخلاصة
     قديمة/فاضية ما ترفضش رفع طالب بطاقته مفعّلة فعلًا. لو الإثبات محتاج
     أكتر من بطاقة، المزامنة قبل الحفظ هي اللي بتجهّزها خطوة خطوة. */
  function floosAccessHealWrite() {
    if (!settings.floosEnabled || !me) return null;
    var active = Object.keys(floosEntitlements || {}).map(function (k) {
      return floosEntitlements[k];
    }).filter(function (e) {
      return e && e.active === true &&
        String(e.universityId || "") === String(me.universityId || "");
    });
    var heal = active.filter(function (e) {
      var f = L.normalizeFloosFeatures(e.features);
      return f.indexOf("upload") >= 0 || f.indexOf("all") >= 0;
    })[0];
    if (!heal) return null;
    var expected = L.floosAccessFromEntitlements(active);
    var healFeatures = L.normalizeFloosFeatures(heal.features);
    var provable = Object.keys(expected.features).every(function (f) {
      return floosDocFeatures[f] === true || healFeatures.indexOf(f) >= 0;
    }) && Object.keys(expected.cards).every(function (c) {
      return c === heal.cardId;
    });
    var curAttempts = floosDocAttempts;
    var attemptsOk = heal.attemptsLimit === 0
      ? expected.attemptsLimit === 0
      : curAttempts == null ? expected.attemptsLimit === heal.attemptsLimit
      : curAttempts === 0 ? expected.attemptsLimit === 0
      : expected.attemptsLimit === Math.max(curAttempts, heal.attemptsLimit);
    if (!provable || !attemptsOk) return null;
    return {
      ref: db.collection("examAppFloosAccess").doc(floosAccessDocId()),
      data: {
        uid: me.uid, name: (me.name || "").slice(0, 80),
        universityId: String(me.universityId || "").slice(0, 30),
        features: expected.features, cards: expected.cards,
        attemptsLimit: expected.attemptsLimit,
        lastCodeHash: String(heal.codeHash || ""),
        healEntitlementId: String(heal.id || ""),
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }
    };
  }

  async function commitExamChunk(title, questions, visibility, visibilityIds) {
    var examRef = db.collection("examAppExams").doc();
    var createdByName = L.clampTextBytes(me.name, 80, "طالب");
    title = L.clampTextBytes(title, 160, "امتحان جديد");
    var lastError = null, stripSource = false, healWrite = floosAccessHealWrite();
    for (var attempt = 0; attempt < 4; attempt++) {
      var batch = db.batch();
      var examDoc = {
        title: title,
        questions: questions.map(storedQuestion),
        questionCount: questions.length,
        createdBy: me.uid,
        createdByName: createdByName,
        createdByLevel: (Number(me.level) >= 1 && Number(me.level) <= 4) ? Number(me.level) : 1,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      };
      if (!stripSource) {
        examDoc.examSource = "upload";
        /* رقم جامعة فاضي ما يتبعتش: القواعد بتقارنه برقم ملف الطالب */
        if (String(me.universityId || "")) {
          examDoc.createdByUniversityId = String(me.universityId);
        }
      }
      if (visibility && visibility !== "public") {
        examDoc.visibility = visibility;
        examDoc.visibilityStudentIds = visibilityIds || [];
      } else if (visibility === "public") {
        examDoc.visibility = "public";
        examDoc.visibilityStudentIds = [];
      }
      if (healWrite) batch.set(healWrite.ref, healWrite.data);
      batch.set(examRef, examDoc);
      batch.set(db.collection("examAppAnswerKeys").doc(examRef.id), {
        examId: examRef.id,
        correct: questions.map(function (q) { return q.type === "essay" ? -2 : q.correctIndex; }),
        createdBy: me.uid,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      try {
        await batch.commit();
        lastError = null;
        break;
      } catch (e) {
        lastError = e;
        /* لو الحفظ وصل والرد ضاع، المستند موجود والمفتاح معاه في نفس العملية */
        try {
          var existing = await examRef.get();
          if (existing.exists) { lastError = null; break; }
        } catch (checkError) { /* نكمّل حسب الخطأ الأصلي */ }
        var code = String((e && e.code) || "").toLowerCase();
        if (code.indexOf("permission-denied") >= 0 && healWrite) {
          /* كتابة الخلاصة في نفس العملية اترفضت (قواعد قديمة أو خلاصة
             اتغيرت): نعيد الحفظ من غيرها، والمزامنة قبل الحفظ جهّزتها */
          healWrite = null;
          continue;
        }
        if (code.indexOf("permission-denied") >= 0 && !stripSource &&
            (visibility === "public" || examDoc.examSource)) {
          /* قواعد قديمة ما تعرفش حقل المصدر/الظهور: يتحفظ من غيرهم،
             والمصدر بيستنتج من createdByLevel فالمحاولات تفضل مفتوحة */
          if (visibility === "public") visibility = "";
          stripSource = true;
          continue;
        }
        if (code.indexOf("permission-denied") >= 0 && visibility && visibility !== "public") {
          var visError = new Error("visibility-rules");
          visError.code = "visibility-rules";
          throw visError;
        }
        var retryable = code.indexOf("unavailable") >= 0 || code.indexOf("deadline-exceeded") >= 0 ||
          code.indexOf("aborted") >= 0 || code.indexOf("internal") >= 0;
        if (!retryable || attempt === 3) break;
        await new Promise(function (resolve) { setTimeout(resolve, 800 * (attempt + 1)); });
      }
    }
    if (lastError) { lastError.stage = "save-exam"; throw lastError; }
    return {
      id: examRef.id, title: title,
      questions: questions.map(storedQuestion),
      questionCount: questions.length,
      createdBy: me.uid, createdByName: createdByName, createdByUniversityId: String(me.universityId || ""), createdByLevel: (Number(me.level) >= 1 && Number(me.level) <= 4) ? Number(me.level) : 1,
      visibility: visibility || "public", visibilityStudentIds: visibilityIds || [],
      correct: questions.map(function (q) { return q.type === "essay" ? -2 : q.correctIndex; })
    };
  }

  $("extractBtn").onclick = async function () {
    if (!floosCanUse("upload")) return toast("رفع الملفات محتاج بطاقة «رفع الملفات» من خانة «فلوس»", true);
    if (!L.canUpload(settings, me)) return toast("رفع الملفات مقفول دلوقتي من الإدارة", true);
    var githubUrl = ($("githubUrl") && $("githubUrl").value || "").trim();
    if (!pickedFile && !githubUrl && !$("pasteText").value.trim()) {
      return toast("اختار ملف أو حط رابط GitHub أو الصق الأسئلة الأول", true);
    }
    var uploadSelection = chosenUploadSelection();
    if (uploadSelection.mode === "first" && !(uploadSelection.count >= 1)) {
      return toast("اكتب عدد الأسئلة الأول (مثال: 20)", true);
    }
    if (uploadSelection.mode === "range" &&
        !(uploadSelection.range.from >= 1 &&
          uploadSelection.range.to >= uploadSelection.range.from)) {
      return toast("اكتب نطاق صح من سؤال إلى سؤال، مثال: من 20 إلى 40", true);
    }
    var button = this;
    var stage = "extract";
    button.disabled = true;
    button.textContent = "بنجهّز اختبارك…";
    $("uploadStatus").textContent = "بنجهّز اختبارك…";
    try {
      var onExtractProgress = function (page, total, message) {
        var progress = message || ("بنقرأ الملف… صفحة " + page + " من " + total);
        button.textContent = progress;
        $("uploadStatus").textContent = progress;
      };
      var extracted;
      if (pickedFiles.length > 1) {
        extracted = [];
        var seenQ = {};
        for (var fi = 0; fi < pickedFiles.length; fi++) {
          $("uploadStatus").textContent = "بنقرأ " + pickedFiles[fi].name + " (" + (fi + 1) + " من " + pickedFiles.length + ")…";
          var part = await extractQuestionsFromFile(pickedFiles[fi], onExtractProgress);
          Array.from(part || []).forEach(function (q) {
            var k = String(q.text || "").trim().toLowerCase();
            if (k && !seenQ[k]) { seenQ[k] = 1; extracted.push(q); }
          });
        }
      } else if (pickedFile) {
        extracted = await extractQuestionsFromFile(pickedFile, onExtractProgress);
      } else if (githubUrl) {
        extracted = await extractQuestionsFromGitHubUrl(githubUrl, onExtractProgress);
      } else {
        extracted = ExamParser.parseTextToQuestions($("pasteText").value);
      }
      var extractedSkippedEssay = (extracted && extracted.skippedEssay) || 0;
      var extractedReport = (extracted && extracted.report) || null;
      extracted = Array.from(extracted || []);
      extracted.skippedEssay = extractedSkippedEssay;
      if (!extracted.length && !pickedFile && window.ExamParserExtra &&
          window.ExamParserExtra.aiStructureText) {
        extracted = await window.ExamParserExtra.aiStructureText(
          $("pasteText").value, function (page, total, message) {
            button.textContent = message; $("uploadStatus").textContent = message;
          });
      }
      if (!extracted.length) {
        $("uploadStatus").textContent = "معرفناش نطلّع أسئلة من الملف ده حتى بالذكاء الاصطناعي، دوس إعادة المحاولة وهيحاول تاني من غير ما ترفع الملف من جديد";
        toast("معرفناش نطلّع أسئلة من الملف ده", true);
        var retryAi = document.createElement("button");
        retryAi.type = "button"; retryAi.textContent = "🔁 إعادة المحاولة بالذكاء الاصطناعي";
        retryAi.style.cssText = "display:block;margin:10px auto;padding:12px 22px;border-radius:999px;font-weight:700;cursor:pointer";
        retryAi.onclick = function () { retryAi.remove(); button.click(); };
        $("uploadStatus").after(retryAi);
        return;
      }
      /* الأسئلة اللي ما اتكشفتش إجابتها ما تدخلش الاختبار، وننبّه بالعدد بس */
      var sanitized = L.sanitizeReadyQuestions(extracted);
      var uploadKindTotal = L.questionKindCounts(sanitized.ready)[uploadSelection.kind];
      if (!uploadKindTotal) {
        $("uploadStatus").textContent = "الملف مفيهوش أسئلة " +
          questionKindLabel(uploadSelection.kind) +
          " جاهزة. اختار نوع تاني أو الكل وارفع تاني.";
        toast("النوع المختار مش موجود في الملف", true);
        return;
      }
      var uploadRange = uploadSelection.mode === "range"
        ? L.normalizeQuestionRange(uploadKindTotal,
            uploadSelection.range.from, uploadSelection.range.to)
        : null;
      if (uploadSelection.mode === "range" && !uploadRange) {
        $("uploadStatus").textContent = "النطاق من سؤال " +
          uploadSelection.range.from + " إلى سؤال " + uploadSelection.range.to +
          " بره أسئلة " + questionKindLabel(uploadSelection.kind) +
          " الجاهزة (" + uploadKindTotal +
          " سؤال). عدّل النطاق وارفع تاني.";
        toast("النطاق بره عدد أسئلة النوع المختار", true);
        return;
      }
      var ready = L.selectQuestions(sanitized.ready,
        uploadSelection.order, uploadSelection.count, null, uploadRange,
        uploadSelection.kind);
      var missing = sanitized.missingAnswer;
      var skippedEssay = extracted.skippedEssay || 0;
      if (!ready.length) {
        $("uploadStatus").textContent = "فيه " + missing +
          " سؤال من غير إجابة مكتشفة، فمعرفناش نعمل الاختبار. ارفع نفس الملف تاني وهيكمّل قراءته من اللي خلص";
        toast("فيه " + missing + " سؤال من غير إجابة مكتشفة، فمعرفناش نعمل الاختبار", true);
        return;
      }
      stage = "profile";
      button.textContent = "بنتأكد من حسابك…";
      await ensureStudentProfileForUpload();
      if (settings.floosEnabled) {
        /* خلاصة التفعيل لازم تقول upload قبل ما القواعد تحكم على الحفظ:
           نزامنها من البطاقات المفعّلة دلوقتي ونستناها تخلص. */
        stage = "access-sync";
        button.textContent = "بنجهّز بطاقة الرفع…";
        try {
          var entSnap = await db.collection("examAppFloosEntitlements")
            .where("universityId", "==", String(me.universityId || ""))
            .limit(100).get();
          await reconcileFloosAccess(entSnap.docs.map(function (d) {
            return Object.assign({ id: d.id }, d.data());
          }));
        } catch (syncError) { /* الحفظ نفسه هيحاول بخلاصة معاه في نفس العملية */ }
      }

      var visibility = chosenVisibility();
      var visibilityIds = visibility === "specific" ? chosenVisibilityIds() : [];
      if (visibility === "specific" && !visibilityIds.length) {
        $("uploadStatus").textContent = "اختار طالب واحد على الأقل أو اكتب ID الجامعة بتاعه";
        toast("اختار الناس المعينين الأول", true);
        return;
      }
      var baseTitle = L.clampText($("examTitle").value ||
        (pickedFile ? pickedFile.name.replace(/\.[^.]+$/, "") : "امتحان جديد"), 140, "امتحان جديد");
      var chunks = L.chunkReadyQuestions(ready, baseTitle, me.name);
      stage = "save";
      var savedExams = [];
      for (var i = 0; i < chunks.length; i++) {
        var partTitle = chunks.length > 1
          ? L.clampText(baseTitle + " — جزء " + (i + 1) + " من " + chunks.length, 160, "امتحان جديد")
          : baseTitle;
        button.textContent = chunks.length > 1
          ? "بنحفظ جزء " + (i + 1) + " من " + chunks.length + "…"
          : "بنحفظ الاختبار…";
        savedExams.push(await commitExamChunk(partTitle, chunks[i], visibility, visibilityIds));
      }
      var savedExam = savedExams[0];
      var essaySaved = ready.filter(function (q) { return q.type === "essay"; }).length;
      var readyCount = ready.length;
      var completeness = L.completenessCheck(extracted);
      var figureCount = ready.filter(function (q) { return q.image; }).length;
      extracted = []; ready = []; pickedFile = null; pickedFiles = [];
      $("fileName").textContent = ""; $("pasteText").value = ""; $("examTitle").value = "";
      exams = savedExams.concat(exams.filter(function (e) {
        return !savedExams.some(function (saved) { return saved.id === e.id; });
      }));
      var notes = [];
      if (missing) notes.push(missing + " سؤال من غير إجابة مكتشفة ما دخلش الاختبار" +
        (extractedReport && extractedReport.missingAnswer && extractedReport.missingAnswer.length
          ? " (أرقامها: " + extractedReport.missingAnswer.slice(0,20).join("، ") + ")" : ""));
      if (extractedReport && extractedReport.mergedSplits)
        notes.push("فصلنا " + extractedReport.mergedSplits + " سؤال كان ملزوق في اللي قبله");
      if (extractedReport && extractedReport.duplicateNumbers && extractedReport.duplicateNumbers.length)
        notes.push("⚠️ أرقام مكررة في الملف: " + extractedReport.duplicateNumbers.slice(0,20).join("، "));
      notes.push("تقرير القراءة: " + (readyCount - essaySaved) + " اختياري + " +
        essaySaved + " مقالي" + (figureCount ? " + " + figureCount + " بصورة" : ""));
      if (completeness.missing.length) {
        notes.push("⚠️ أرقام أسئلة ناقصة من الملف: " +
          completeness.missing.slice(0, 20).join("، "));
      }
      var essayIn = essaySaved;
      if (essayIn) notes.push(essayIn + " سؤال مقالي بمجال إجابة ودرجته لوحدها");
      if (savedExams.length > 1) notes.push("اتقسم على " + savedExams.length + " أجزاء عشان الحجم");
      notes.push(uploadSelection.order === "shuffle" ? "الترتيب عشوائي" : "الترتيب زي الملف");
      if (uploadSelection.count) notes.push("أول " + readyCount + " سؤال بس");
      if (uploadSelection.kind !== "all") notes.push(
        questionKindLabel(uploadSelection.kind) + " بس");
      if (uploadSelection.mode === "range") notes.push("من سؤال " +
        uploadSelection.range.from + " إلى سؤال " +
        Math.min(uploadSelection.range.to,
          uploadSelection.range.from + readyCount - 1) + " بس");
      $("uploadStatus").textContent = "اتعمل الاختبار بنجاح ✅ · الظهور: " +
        (visibility === "private" ? "🔒 لنفسك بس"
          : visibility === "specific" ? "👥 ناس معينين (" + visibilityIds.length + ")"
          : "🌍 عام لكل الطلبة");
      toast("اتعملك اختبار " + savedExams.reduce(function (sum, exam) {
        return sum + exam.questionCount;
      }, 0) + " سؤال" + (notes.length ? " · " + notes.join(" · ") : ""));
      openTab("exams");
      var mode = L.examMode(settings);
      if (mode === "test") askDuration(savedExam.id);
      else if (mode === "view-only") viewQuestions(savedExam.id);
    } catch (e) {
      var uploadError = e && e.code === "visibility-rules"
        ? "اختيار الظهور (لنفسك/ناس معينين) محتاج نشر قواعد الحفظ الجديدة الأول، فالامتحان ما اتحفظش عشان ما يبقاش عام بالغلط. انشر القواعد وجرّب تاني، أو اختار «عام» دلوقتي."
        : L.uploadErrorMessage((e && e.stage) || stage, e);
      $("uploadStatus").textContent = uploadError;
      toast(uploadError, true);
    } finally {
      button.disabled = false;
      button.textContent = "ارفع وابدأ الاختبار";
    }
  };

  /* بعد Finish على طول: كارت المحاولة نفسه (Finished / Preview / الدرجة)
     في «نتايجي»، من غير قايمة أسئلة غلط. الغلط في «قايمة أخطائي» بس،
     وPreview لما يدوس عليه يعرض مراجعة إجاباته. */
  async function showAttemptCardAfterFinish(exam, chosen, info) {
    info = info || {};
    var result = myResults.find(function (r) {
      return info.resultId && String(r.id) === String(info.resultId);
    }) || myResults.filter(function (r) {
      return String(r.examId) === String(exam.id);
    }).sort(function (a, b) {
      return ((b.createdAt && b.createdAt.seconds) || 0) -
        ((a.createdAt && a.createdAt.seconds) || 0);
    })[0];
    if (!result) {
      /* النتيجة اتسلّمت بس تحميل النتايج فشل: نعرض الكارت من اللي معانا */
      var key = await fetchAnswerKey(exam.id);
      var correctNow = key ? chosen.filter(function (a, i) {
        var orig = exam.questions[i].__origIndex != null ? exam.questions[i].__origIndex : i;
        return exam.questions[i].type !== "essay" && a === key[orig];
      }).length : null;
      var total = info.objectiveTotal != null
        ? info.objectiveTotal : L.objectiveCount(exam.questions);
      result = {
        id: info.resultId || "just-finished", examId: exam.id,
        examTitle: exam.title, attemptNumber: info.attemptNumber || 1,
        answers: info.alignedAnswers || chosen,
        /* الإجابات دي مترتبة على مكانها الأصلي خلاص؛ من غير العلامة
           دي repairResultAnswers بيرتبها تاني فالصح يطلع غلط (5 من 21) */
        answersAligned: !!info.alignedAnswers,
        questionIndices: info.questionIndices || null,
        totalQuestions: exam.questions.length,
        objectiveTotal: total, essayTotal: info.essayTotal || 0,
        grade: correctNow,
        percent: correctNow != null && total
          ? Math.round(correctNow * 100 / total) : null,
        createdAt: { seconds: Math.floor(Date.now() / 1000) }
      };
      myResults = [result].concat(myResults);
      renderResults(myResults);
    }
    await ensureImmediateGrade(result);
    floosJustFinishedResultId = String(result.id);
    renderResults(myResults);
    openTab("results");
    var card = $("resultsList").querySelector(
      '[data-attempt-result="' + result.id + '"]');
    if (card) {
      card.style.outline = "3px solid var(--accent)";
      card.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  /* ---------- النتائج ----------
     عرض فوري من كاش الجهاز ثم تحديث في الخلفية، وطلب واحد بس
     شغال في المرة، وفتح التبويب المتكرر ما يعيدش الجلب إلا بعد
     دقيقة (أو إجباري بعد تسليم امتحان). */
  var resultsLoadedAt = 0, resultsInFlight = null;
  function renderResults(results) {
    submittedExamIds = results.map(function (r) { return r.examId; }).filter(Boolean);
    submittedCountsByExamId = {};
    results.forEach(function (r) {
      if (r.examId) {
        submittedCountsByExamId[String(r.examId)] =
          (submittedCountsByExamId[String(r.examId)] || 0) + 1;
      }
    });
    renderExams();
    results.sort(function (a, b) {
      return ((b.createdAt && b.createdAt.seconds) || 0) - ((a.createdAt && a.createdAt.seconds) || 0);
    });
    var byExam = {};
    results.slice().sort(function (a, b) {
      return ((a.createdAt && a.createdAt.seconds) || 0) - ((b.createdAt && b.createdAt.seconds) || 0);
    }).forEach(function (r) {
      byExam[r.examId] = (byExam[r.examId] || 0) + 1;
      if (!r.attemptNumber) r.attemptNumber = byExam[r.examId];
    });
    myResults = results;
    renderMistakes();
    renderResumeBanner();
    if (settings.floosEnabled && !floosCanUse("results")) {
      /* الدرجة وPreview بعد Finish بيظهروا من كارت المحاولة، وقسم نتايجي
         نفسه ببطاقة أعلى. ما نمسحش النتائج ولا الدرجة المحسوبة. */
      var just = results.find(function (r) {
        return String(r.id) === String(floosJustFinishedResultId);
      });
      if (just) {
        $("resultsList").innerHTML = attemptCardHtml(just) +
          floosLockedPanelHtml("results", "قسم نتايجي وقايمة أخطائي");
        bindAttemptCards($("resultsList"));
        bindFloosOpenButtons($("resultsList"));
      } else {
        applyFloosLocks();
      }
      if (currentExam && !$("startCard").classList.contains("hidden")) {
        renderPreviousAttempts(currentExam.id);
      }
      ensureImmediateGrades(results).then(function (changed) {
        if (changed && myResults === results) renderResults(results);
      });
      return;
    }
    var percents = results.map(function (r) { return Number(r.percent); })
      .filter(function (x) { return isFinite(x); });
    var statsHtml = "";
    if (percents.length) {
      var avg = percents.reduce(function (a, b) { return a + b; }, 0) / percents.length;
      var best = Math.max.apply(null, percents);
      var last10 = percents.slice(0, 10).reverse();
      statsHtml = '<div class="exam-item"><div><strong>📊 ملخص نتايجك</strong>' +
        '<div class="muted small">' + percents.length + " محاولة · المتوسط " +
        Math.round(avg) + "% · أحسن درجة " + Math.round(best) + "% · آخر درجة " +
        Math.round(percents[0]) + "%</div>" +
        '<div style="display:flex;gap:4px;align-items:flex-end;height:56px;margin-top:8px">' +
        last10.map(function (x) {
          return '<div title="' + Math.round(x) + '%" style="flex:1;min-width:12px;border-radius:4px 4px 0 0;background:linear-gradient(180deg,#14b8a6,#0ea5e9);height:' +
            Math.max(6, Math.min(100, x)) + '%"></div>';
        }).join("") + "</div>" +
        '<div class="muted small">آخر ' + last10.length + " محاولات، الأحدث على الشمال</div></div></div>";
    }
    $("resultsList").innerHTML = results.length ? statsHtml + results.map(attemptCardHtml).join("")
      : '<p class="muted">لسه مفيش نتائج. ادخل اختبار من خانة «الامتحانات».</p>';
    bindAttemptCards($("resultsList"));
    if (currentExam && !$("startCard").classList.contains("hidden")) {
      renderPreviousAttempts(currentExam.id);
    }
    /* قديم عمره ما اتوافق عليه: احسبه محليًا واعرضه على طول */
    ensureImmediateGrades(results).then(function (changed) {
      if (changed && myResults === results) renderResults(results);
    });
  }
  function loadResults(force) {
    if (!me) return Promise.resolve();
    if (resultsInFlight) {
      return force ? resultsInFlight.then(function () { return loadResults(true); })
        : resultsInFlight;
    }
    if (!force && resultsLoadedAt && Date.now() - resultsLoadedAt < 60000) {
      return Promise.resolve();
    }
    if (!myResults.length) {
      var cached = dataCache.read("results:" + me.uid);
      if (cached && Array.isArray(cached.data) && cached.data.length) {
        cached.data.forEach(function (r) {
          if (r) { delete r.__immediateTried; delete r.__answersRepaired; }
        });
        renderResults(cached.data);
      }
    }
    resultsInFlight = (async function () {
      try {
        var snap = await db.collection("examAppResults")
          .where("studentUid", "==", me.uid).limit(200).get();
        var results = snap.docs.map(function (d) {
          var r = Object.assign({ id: d.id }, d.data());
          if (r.createdAt && r.createdAt.seconds) {
            r.createdAt = { seconds: r.createdAt.seconds };
          }
          if (r.publishedAt && r.publishedAt.seconds) {
            r.publishedAt = { seconds: r.publishedAt.seconds };
          }
          return r;
        });
        resultsLoadedAt = Date.now();
        dataCache.write("results:" + me.uid, results);
        renderResults(results);
      } catch (e) {
        if (!myResults.length) {
          $("resultsList").innerHTML = '<p class="muted">معرفناش نحمّل النتائج، جرّب تاني.</p>';
        }
      } finally { resultsInFlight = null; }
    })();
    return resultsInFlight;
  }

  function reviewTarget() {
    if ($("tab-mistakes") && !$("tab-mistakes").classList.contains("hidden")) {
      return $("mistakeDetail");
    }
    return !$("startCard").classList.contains("hidden") ? $("quizReview") : $("resultDetail");
  }
  function reviewClosedNote(result) {
    reviewTarget().innerHTML = '<div class="card"><h2>' + esc(result.examTitle) +
      '</h2><p class="muted">مراجعة الإجابات مقفولة من الإدارة في الامتحان ده، ' +
      'والدرجة بس اللي ظاهرة لك في كارت المحاولة.</p></div>';
    reviewTarget().scrollIntoView({ behavior: "smooth" });
    toast("المراجعة مقفولة من الإدارة", true);
  }
  async function previewOwnAnswers(result, focusQ) {
    try {
      var known = exams.find(function (e) {
        return String(e.id) === String(result.examId) && (e.questions || []).length;
      });
      var examData = known || null;
      if (!examData) {
        var examDoc = await db.collection("examAppExams").doc(result.examId).get();
        if (!examDoc.exists) return toast("الامتحان ده اتشال", true);
        examData = examDoc.data();
      }
      if (!L.reviewEnabled(examData)) return reviewClosedNote(result);
      await ensureImmediateGrade(result);
      var sub = subsetForResult(examData, result);
      var qs = sub.exam.questions || [];
      var subAnswers = sub.answers;
      var upDetails = Array.isArray(result.details) ? subsetForResult(examData, result).details : null;
      reviewTarget().innerHTML = '<div class="card"><h2>Preview — ' + esc(result.examTitle) +
        ' · Attempt Number ' + (result.attemptNumber || 1) + '</h2>' +
        '<p class="muted small">دي إجاباتك والصح والغلط على طول.</p>' +
        orderedIndices(qs).map(function (i) { var q = qs[i];
          if (q.type === "essay") {
            return reviewQuestionHtml(q, i, qs[i - 1],
              essayReviewHtml(q, i, subAnswers[i]), qs);
          }
          return reviewQuestionHtml(q, i, qs[i - 1], q.choices.map(function (c, ci) {
            var chosen = subAnswers[i] === ci;
            var correctCi = upDetails && upDetails[i] ? upDetails[i].correct : -1;
            var cls = upDetails
              ? (ci === correctCi ? " correct" : (chosen ? " wrong" : ""))
              : (chosen ? " selected" : "");
            var mark = upDetails
              ? (ci === correctCi ? " ✓ الصح" : (chosen ? " ✗ إجابتك" : ""))
              : (chosen ? " ✓ إجابتك" : "");
            return choiceHtml(q, c, ci, cls, mark);
          }).join(""), qs);
        }).join("") + "</div>";
      if (focusQ != null) focusReviewQuestion(focusQ);
      else reviewTarget().scrollIntoView({ behavior: "smooth" });
    } catch (e) { toast("معرفناش نفتح المعاينة", true); }
  }
  async function showResultDetail(result, focusQ) {
    if (!result) return;
    await ensureImmediateGrade(result);
    var details = Array.isArray(result.details) ? result.details : [];
    var objectiveTotal = result.objectiveTotal != null ? result.objectiveTotal
      : details.filter(function (d) { return d && !d.essay; }).length;
    var correctCount = details.filter(function (d) {
      return d && !d.essay && d.chosen === d.correct;
    }).length;
    var answeredCount = details.filter(function (d) {
      return d && !d.essay && d.chosen >= 0;
    }).length;
    var html = '<div class="card">' + (objectiveTotal > 0
      ? '<div class="grade">الدرجة: ' + result.grade + " / " + objectiveTotal + '</div>' : "") +
      (result.essayTotal
        ? '<div class="grade">درجة المقال: ' +
          (result.essayGrade != null ? result.essayGrade : "—") +
          " / " + result.essayTotal + "</div>" : "") +
      (objectiveTotal > 0
        ? '<p style="text-align:center;font-weight:900">النتيجة: صح ' + correctCount +
          " · غلط " + (answeredCount - correctCount) + " · من غير إجابة " +
          (objectiveTotal - answeredCount) + " من " + objectiveTotal + "</p>" : "") +
      '<p style="text-align:center" class="muted">' + esc(result.examTitle) +
      (objectiveTotal > 0 ? " · " + result.percent + "٪" : "") + "</p>";
    try {
      var knownExam = exams.find(function (e) {
        return String(e.id) === String(result.examId) && (e.questions || []).length;
      });
      var examDoc = knownExam
        ? { exists: true, data: function () { return knownExam; } }
        : await db.collection("examAppExams").doc(result.examId).get();
      if (examDoc.exists && !L.reviewEnabled(examDoc.data())) {
        html += '<p class="muted" style="text-align:center">مراجعة الإجابات مقفولة من الإدارة في الامتحان ده.</p>';
      } else if (examDoc.exists && Array.isArray(result.details)) {
        var sub = subsetForResult(
          Object.assign({ id: result.examId }, examDoc.data()), result);
        var examQuestions = sub.exam.questions;
        var examObj = sub.exam;
        var chosenFull = examQuestions.map(function (q, i) {
          return sub.answers[i] !== undefined ? sub.answers[i]
            : (sub.details[i] ? sub.details[i].chosen : -1);
        });
        /* Preview مراجعة إجابات بس؛ قايمة الغلط في «قايمة أخطائي» لوحدها */
        html += orderedIndices(examQuestions).map(function (i) { var q = examQuestions[i];
          var d = sub.details[i] || {};
          if (q.type === "essay") {
            return reviewQuestionHtml(q, i, examQuestions[i - 1],
              essayReviewHtml(q, i, sub.answers[i]), examQuestions);
          }
          return reviewQuestionHtml(q, i, examQuestions[i - 1],
            q.choices.map(function (c, ci) {
              var cls = ci === d.correct ? " correct" : (ci === d.chosen ? " wrong" : "");
              return choiceHtml(q, c, ci, cls,
                ci === d.correct ? " ✓ الصح" : (ci === d.chosen ? " ✗ إجابتك" : ""));
            }).join(""), examQuestions);
        }).join("");
      }
    } catch (e) { /* الدرجة ظاهرة حتى لو الامتحان اتحذف */ }
    reviewTarget().innerHTML = html + "</div>";
    if (focusQ != null) focusReviewQuestion(focusQ);
    else reviewTarget().scrollIntoView({ behavior: "smooth" });
  }
})();
