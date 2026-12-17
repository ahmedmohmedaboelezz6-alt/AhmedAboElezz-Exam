/* صفحة الطلبة v2 — منفصلة تمامًا، بلا أي رابط لصفحة الإدارة */
(function () {
  "use strict";
  var L = window.ExamLogic;
  var me = null;              // {uid, name, universityId, level, blocked, sessionVersion}
  var settings = L.defaultSettings();
  var exams = [];
  var pickedFile = null;
  var currentExam = null, answers = [], qIndex = 0, timerId = null, secondsLeft = 0, durationMinutes = 30;
  var inExam = false;
  var unsubs = [];
  var messagesById = {};
  var sessionAnswerKeys = {}; // مفاتيح امتحانات رفعها الطالب في الجلسة دي، للمراجعة بعد التسليم بس
  var LETTERS = window.ExamParser.LETTERS;

  function sessionKey(uid) { return "examSessionVersion:" + uid; }
  function localSession(uid) {
    var v = localStorage.getItem(sessionKey(uid));
    return v == null ? null : Number(v);
  }
  function clearSubs() { unsubs.forEach(function (u) { try { u(); } catch (e) {} }); unsubs = []; }

  /* ---------- الدخول ---------- */
  $("studentName").value = localStorage.getItem("examStudentName") || "";
  $("universityId").value = localStorage.getItem("examUniversityId") || "";
  $("studentLevel").value = localStorage.getItem("examStudentLevel") || "";

  auth.onAuthStateChanged(async function (user) {
    if (!user || user.isAnonymous === false || me) return;
    try {
      var doc = await db.collection("examAppStudents").doc(user.uid).get();
      if (!doc.exists) return;
      var p = doc.data();
      var state = L.sessionState(p, localSession(user.uid));
      if (state === "blocked") { await auth.signOut(); return toast("حسابك محظور، كلّم الإدارة", true); }
      if (state === "kicked") { await auth.signOut(); return toast("تم إخراجك من حسابك، سجّل دخول تاني", true); }
      if (!L.validLevel(p.level)) {
        $("studentName").value = p.name || "";
        $("universityId").value = p.universityId || "";
        return toast("اختار الفرقة بتاعتك وكمل الدخول");
      }
      localStorage.setItem(sessionKey(user.uid), String(L.sessionVersionOf(p)));
      me = profileOf(user.uid, p);
      showApp();
    } catch (e) { /* لسه ما سجلش */ }
  });

  function profileOf(uid, p) {
    return {
      uid: uid, name: p.name, universityId: p.universityId, level: Number(p.level),
      blocked: p.blocked === true, sessionVersion: L.sessionVersionOf(p)
    };
  }

  $("loginBtn").onclick = async function () {
    var name = $("studentName").value.trim();
    var universityId = $("universityId").value.trim();
    var level = Number($("studentLevel").value);
    var err = L.validateRegistration(name, universityId, level);
    if (err) return toast(err, true);
    this.disabled = true;
    try {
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
      localStorage.setItem("examStudentName", name);
      localStorage.setItem("examUniversityId", universityId);
      localStorage.setItem("examStudentLevel", String(level));
      localStorage.setItem(sessionKey(cred.user.uid), String(profile.sessionVersion));
      me = profileOf(cred.user.uid, profile);
      showApp();
    } catch (e) {
      toast("معرفناش ندخّلك، جرّب تاني", true);
    } finally { this.disabled = false; }
  };

  async function forceLogout(message) {
    stopTimer(); inExam = false; clearSubs(); me = null;
    try { await auth.signOut(); } catch (e) {}
    $("app").classList.add("hidden");
    $("examCard").classList.add("hidden");
    $("loginCard").classList.remove("hidden");
    if (message) toast(message, true);
  }
  $("logoutBtn").onclick = function () { forceLogout(""); };

  function showApp() {
    $("loginCard").classList.add("hidden");
    $("app").classList.remove("hidden");
    renderWho();
    subscribeProfile();
    subscribeMessages();
    loadExams();
    loadResults();
  }
  function renderWho() {
    $("whoName").textContent = me.name;
    $("whoId").textContent = "ID الجامعة: " + me.universityId;
    $("whoLevel").textContent = L.levelLabel(me.level);
    $("whoAvatar").textContent = (me.name || "ط").trim().charAt(0);
  }

  /* ---------- الإعدادات والحساب لحظيًا ---------- */
  /* الإعدادات شغالة من أول فتح الصفحة، حتى قبل الدخول، عشان الرسالة العامة تظهر */
  db.collection("examAppSettings").doc("global").onSnapshot(function (doc) {
    settings = L.normalizeSettings(doc.exists ? doc.data() : null);
    applySettings();
  }, function () { /* الإعدادات الافتراضية تفضل شغالة */ });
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
    var banner = $("broadcastBanner");
    banner.textContent = settings.broadcastMessage || "";
    banner.classList.toggle("hidden", !settings.broadcastMessage);

    var uploadOk = L.canUpload(settings, me);
    $("uploadBody").classList.toggle("hidden", !uploadOk);
    $("uploadNotice").innerHTML = uploadOk ? ""
      : '<div class="notice">رفع ملفات الأسئلة مقفول دلوقتي من الإدارة.</div>';

    var mode = L.examMode(settings);
    $("examsNotice").innerHTML =
      mode === "stopped" ? '<div class="notice">الامتحانات موقوفة دلوقتي من الإدارة.</div>' :
      mode === "view-only" ? '<div class="notice">المتاح دلوقتي عرض الأسئلة بس، من غير اختبار.</div>' : "";
    renderExams();
    if (!L.canTakeExam(settings, me)) {
      $("startCard").classList.add("hidden");
      if (inExam) {
        stopTimer(); inExam = false;
        $("examCard").classList.add("hidden");
        toast("الاختبار وقف من الإدارة", true);
        openTab("exams");
      }
    }
  }

  /* ---------- الرسائل ---------- */
  function subscribeMessages() {
    messagesById = {};
    function collect(snap) {
      snap.docs.forEach(function (d) { messagesById[d.id] = Object.assign({ id: d.id }, d.data()); });
      renderMessages();
    }
    unsubs.push(db.collection("examAppMessages").where("targetType", "==", "all").onSnapshot(collect, function () {}));
    unsubs.push(db.collection("examAppMessages").where("targetUid", "==", me.uid).onSnapshot(collect, function () {}));
  }
  function renderMessages() {
    var list = Object.keys(messagesById).map(function (k) { return messagesById[k]; })
      .filter(function (m) { return L.messageVisibleTo(m, me && me.uid); })
      .sort(function (a, b) {
        return ((b.createdAt && b.createdAt.seconds) || 0) - ((a.createdAt && a.createdAt.seconds) || 0);
      });
    var seenKey = "examMessagesSeen:" + me.uid;
    var seen = Number(localStorage.getItem(seenKey) || 0);
    $("messagesBadge").classList.toggle("hidden", list.length <= seen);
    $("messagesList").innerHTML = list.length ? list.map(function (m) {
      return '<div class="message-item"><div><span class="badge ' +
        (m.targetType === "all" ? "level" : "live") + '">' +
        (m.targetType === "all" ? "رسالة لكل الطلبة" : "رسالة خاصة ليك") + "</span>" +
        "<div style=\"margin-top:8px\">" + esc(m.text) + "</div>" +
        '<div class="muted small">' + fmtDate(m.createdAt) + "</div></div></div>";
    }).join("") : '<p class="muted">لسه مفيش رسائل ليك.</p>';
    if (!$("tab-messages").classList.contains("hidden")) {
      localStorage.setItem(seenKey, String(list.length));
      $("messagesBadge").classList.add("hidden");
    }
  }

  /* ---------- التبويبات ---------- */
  document.querySelectorAll(".tabs button").forEach(function (btn) {
    btn.onclick = function () {
      document.querySelectorAll(".tabs button").forEach(function (b) { b.classList.remove("active"); });
      btn.classList.add("active");
      ["exams", "upload", "messages", "results"].forEach(function (t) {
        $("tab-" + t).classList.toggle("hidden", t !== btn.dataset.tab);
      });
      if (btn.dataset.tab === "exams") loadExams();
      if (btn.dataset.tab === "results") loadResults();
      if (btn.dataset.tab === "messages") renderMessages();
    };
  });
  function openTab(name) {
    document.querySelector('.tabs button[data-tab="' + name + '"]').click();
  }

  /* ---------- الامتحانات المحفوظة ---------- */
  async function loadExams() {
    if (!me) return;
    try {
      var snap = await db.collection("examAppExams").orderBy("createdAt", "desc").limit(100).get();
      exams = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
      renderExams();
    } catch (e) {
      $("examsList").innerHTML = '<p class="muted">معرفناش نحمّل الامتحانات، جرّب تاني.</p>';
    }
  }
  function renderExams() {
    if (!me) return;
    var mode = L.examMode(settings);
    $("examsList").innerHTML = exams.length ? exams.map(function (ex) {
      var action = mode === "test"
        ? '<button data-exam="' + ex.id + '">اختبار</button>'
        : mode === "view-only"
          ? '<button class="gold" data-view="' + ex.id + '">عرض الأسئلة</button>'
          : '<button disabled>الامتحانات موقوفة</button>';
      return '<div class="exam-item"><div><strong>' + esc(ex.title) + "</strong>" +
        '<div class="muted small">' + ex.questionCount + " سؤال · رفعه " + esc(ex.createdByName || "") +
        (ex.createdByLevel ? " · " + L.levelLabel(ex.createdByLevel) : "") +
        " · " + fmtDate(ex.createdAt) + "</div></div>" + action + "</div>";
    }).join("") : '<p class="muted">لسه مفيش امتحانات محفوظة.' +
      (L.canUpload(settings, me) ? " ارفع ملف أسئلة من خانة «رفع ملف أسئلة»." : "") + "</p>";
    $("examsList").querySelectorAll("[data-exam]").forEach(function (btn) {
      btn.onclick = function () { askDuration(btn.dataset.exam); };
    });
    $("examsList").querySelectorAll("[data-view]").forEach(function (btn) {
      btn.onclick = function () { viewQuestions(btn.dataset.view); };
    });
  }
  function viewQuestions(examId) {
    if (!L.canViewQuestions(settings, me)) return toast("عرض الأسئلة مش متاح دلوقتي", true);
    var ex = exams.find(function (e) { return e.id === examId; });
    if (!ex) return;
    $("viewTitle").textContent = ex.title;
    $("viewList").innerHTML = ex.questions.map(function (q, i) {
      return '<div class="review-q"><strong>' + (i + 1) + "- " + esc(q.text) + "</strong>" +
        q.choices.map(function (c, ci) {
          return '<div class="choice" style="cursor:default">' + LETTERS[ci] + ") " + esc(c) + "</div>";
        }).join("") + "</div>";
    }).join("");
    $("viewCard").classList.remove("hidden");
    $("viewCard").scrollIntoView({ behavior: "smooth" });
  }
  $("closeViewBtn").onclick = function () { $("viewCard").classList.add("hidden"); };

  function askDuration(examId) {
    if (!L.canTakeExam(settings, me)) return toast("الامتحانات مش متاحة دلوقتي", true);
    currentExam = exams.find(function (e) { return e.id === examId; });
    if (!currentExam) return;
    $("startTitle").textContent = currentExam.title;
    $("startMeta").textContent = currentExam.questionCount + " سؤال";
    $("durationMinutes").value = Math.max(5, currentExam.questionCount);
    $("startCard").classList.remove("hidden");
    $("startCard").scrollIntoView({ behavior: "smooth" });
  }
  document.querySelectorAll("[data-minutes]").forEach(function (btn) {
    btn.onclick = function () { $("durationMinutes").value = btn.dataset.minutes; };
  });
  $("cancelStartBtn").onclick = function () { $("startCard").classList.add("hidden"); };

  /* ---------- الاختبار ---------- */
  $("beginExamBtn").onclick = function () {
    if (!L.canTakeExam(settings, me)) return toast("الامتحانات مش متاحة دلوقتي", true);
    durationMinutes = Math.min(600, Math.max(1, parseInt($("durationMinutes").value, 10) || 30));
    answers = currentExam.questions.map(function () { return -1; });
    qIndex = 0;
    secondsLeft = durationMinutes * 60;
    inExam = true;
    $("startCard").classList.add("hidden");
    $("viewCard").classList.add("hidden");
    $("tab-exams").classList.add("hidden");
    $("examCard").classList.remove("hidden");
    renderQuestion();
    stopTimer();
    timerId = setInterval(function () {
      secondsLeft--;
      renderTimer();
      if (secondsLeft <= 0) { stopTimer(); toast("الوقت خلص، بنسلّم الاختبار"); submitExam(); }
    }, 1000);
    renderTimer();
  };
  function stopTimer() { if (timerId) clearInterval(timerId); timerId = null; }
  function renderTimer() {
    var m = Math.floor(secondsLeft / 60), s = secondsLeft % 60;
    $("timer").textContent = String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
    $("timer").classList.toggle("low", secondsLeft <= 60);
  }
  function renderQuestion() {
    var q = currentExam.questions[qIndex];
    $("questionCounter").textContent = "سؤال " + (qIndex + 1) + " من " + currentExam.questions.length +
      " · جاوبت " + answers.filter(function (a) { return a >= 0; }).length;
    $("examProgress").style.width = ((qIndex + 1) / currentExam.questions.length * 100) + "%";
    $("questionText").textContent = q.text;
    $("choicesBox").innerHTML = q.choices.map(function (c, i) {
      return '<button class="choice' + (answers[qIndex] === i ? " selected" : "") +
        '" data-choice="' + i + '">' + LETTERS[i] + ") " + esc(c) + "</button>";
    }).join("");
    $("choicesBox").querySelectorAll("[data-choice]").forEach(function (btn) {
      btn.onclick = function () { answers[qIndex] = +btn.dataset.choice; renderQuestion(); };
    });
    $("prevBtn").disabled = qIndex === 0;
    $("nextBtn").disabled = qIndex === currentExam.questions.length - 1;
  }
  $("prevBtn").onclick = function () { if (qIndex > 0) { qIndex--; renderQuestion(); } };
  $("nextBtn").onclick = function () {
    if (qIndex < currentExam.questions.length - 1) { qIndex++; renderQuestion(); }
  };
  $("submitBtn").onclick = function () {
    var unanswered = answers.filter(function (a) { return a < 0; }).length;
    if (unanswered && !confirm("لسه فيه " + unanswered + " سؤال من غير إجابة. تسلّم كده؟")) return;
    submitExam();
  };
  async function submitExam() {
    stopTimer(); inExam = false;
    $("submitBtn").disabled = true;
    try {
      await db.collection("examAppResults").add({
        examId: currentExam.id,
        examTitle: currentExam.title,
        studentUid: me.uid,
        studentName: me.name,
        universityId: me.universityId,
        level: me.level,
        answers: answers,
        totalQuestions: currentExam.questions.length,
        durationMinutes: durationMinutes,
        status: "pending",
        grade: null,
        percent: null,
        published: false,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      toast("اتسلّم الاختبار، نتيجتك قيد المراجعة");
      $("examCard").classList.add("hidden");
      openTab("results");
      showAnswersAfterFinish(currentExam, answers.slice());
    } catch (e) {
      toast("معرفناش نسلّم، جرّب تاني", true);
      $("examCard").classList.add("hidden");
      openTab("exams");
    } finally { $("submitBtn").disabled = false; }
  }

  /* ---------- رفع ملف الأسئلة ---------- */
  $("pickFileBtn").onclick = function () { $("fileInput").click(); };
  $("fileInput").onchange = function () {
    pickedFile = this.files[0] || null;
    $("fileName").textContent = pickedFile ? pickedFile.name : "";
  };
  ["dragover", "dragleave", "drop"].forEach(function (ev) {
    $("dropZone").addEventListener(ev, function (e) {
      e.preventDefault();
      $("dropZone").classList.toggle("drag", ev === "dragover");
      if (ev === "drop" && e.dataTransfer.files.length) {
        pickedFile = e.dataTransfer.files[0];
        $("fileName").textContent = pickedFile.name;
      }
    });
  });

  $("extractBtn").onclick = async function () {
    if (!L.canUpload(settings, me)) return toast("رفع الملفات مقفول دلوقتي", true);
    if (!pickedFile && !$("pasteText").value.trim()) {
      return toast("اختار ملف أو الصق الأسئلة الأول", true);
    }
    this.disabled = true;
    this.textContent = "بنجهّز اختبارك…";
    try {
      var extracted = pickedFile
        ? await extractQuestionsFromFile(pickedFile)
        : ExamParser.parseTextToQuestions($("pasteText").value);
      if (!extracted.length) {
        toast(extracted.skippedEssay
          ? "الأسئلة اللي في الملف مقالية من غير اختيارات، والامتحان للاختيارات بس"
          : "معرفناش نطلّع أسئلة من الملف ده", true);
        return;
      }
      /* الأسئلة اللي ما اتكشفتش إجابتها ما تدخلش الاختبار، وننبّه بالعدد بس */
      var ready = extracted.filter(function (q) { return q.correctIndex >= 0; });
      var missing = extracted.length - ready.length;
      var skippedEssay = extracted.skippedEssay || 0;
      if (!ready.length) {
        toast("فيه " + missing + " سؤال من غير إجابة مكتشفة، فمعرفناش نعمل الاختبار", true);
        return;
      }
      var title = $("examTitle").value.trim() ||
        (pickedFile ? pickedFile.name.replace(/\.[^.]+$/, "") : "امتحان جديد");
      var examRef = db.collection("examAppExams").doc();
      var batch = db.batch();
      batch.set(examRef, {
        title: title,
        questions: ready.map(function (q) { return { text: q.text, choices: q.choices }; }),
        questionCount: ready.length,
        createdBy: me.uid,
        createdByName: me.name,
        createdByLevel: me.level,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      batch.set(db.collection("examAppAnswerKeys").doc(examRef.id), {
        examId: examRef.id,
        correct: ready.map(function (q) { return q.correctIndex; }),
        createdBy: me.uid,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      await batch.commit();
      var savedExam = {
        id: examRef.id, title: title,
        questions: ready.map(function (q) { return { text: q.text, choices: q.choices }; }),
        questionCount: ready.length,
        createdBy: me.uid, createdByName: me.name, createdByLevel: me.level
      };
      sessionAnswerKeys[savedExam.id] = ready.map(function (q) { return q.correctIndex; });
      extracted = []; ready = []; pickedFile = null;
      $("fileName").textContent = ""; $("pasteText").value = ""; $("examTitle").value = "";
      exams = [savedExam].concat(exams.filter(function (e) { return e.id !== savedExam.id; }));
      var notes = [];
      if (missing) notes.push(missing + " سؤال من غير إجابة مكتشفة ما دخلش الاختبار");
      if (skippedEssay) notes.push("اتخطى " + skippedEssay + " سؤال مقالي");
      toast("اتعملك اختبار " + savedExam.questionCount + " سؤال" +
        (notes.length ? " · " + notes.join(" · ") : ""));
      openTab("exams");
      var mode = L.examMode(settings);
      if (mode === "test") askDuration(savedExam.id);
      else if (mode === "view-only") viewQuestions(savedExam.id);
    } catch (e) {
      toast("معرفناش نجهّز الاختبار، جرّب تاني أو الصق النص", true);
    } finally {
      this.disabled = false;
      this.textContent = "ارفع وابدأ الاختبار";
    }
  };

  /* الإجابات الصح تظهر بعد ما يخلّص ويسلّم بس، من غير درجة رسمية قبل موافقة الأدمن */
  function showAnswersAfterFinish(exam, chosen) {
    var key = exam && sessionAnswerKeys[exam.id];
    if (!key) return;
    var html = '<div class="card"><h2>مراجعة إجاباتك</h2>' +
      '<p class="muted small">دي الإجابات الصح بعد ما خلّصت الاختبار. الدرجة الرسمية لسه قيد مراجعة الإدارة.</p>' +
      exam.questions.map(function (q, i) {
        return '<div class="review-q"><strong>' + (i + 1) + "- " + esc(q.text) + "</strong>" +
          q.choices.map(function (c, ci) {
            var cls = ci === key[i] ? " correct" : (ci === chosen[i] ? " wrong" : "");
            return '<div class="choice' + cls + '" style="cursor:default">' + LETTERS[ci] + ") " + esc(c) +
              (ci === key[i] ? " ✓ الصح" : (ci === chosen[i] ? " ✗ إجابتك" : "")) + "</div>";
          }).join("") + "</div>";
      }).join("") + "</div>";
    $("resultDetail").innerHTML = html;
    $("resultDetail").scrollIntoView({ behavior: "smooth" });
  }

  /* ---------- النتائج ---------- */
  async function loadResults() {
    if (!me) return;
    try {
      var snap = await db.collection("examAppResults").where("studentUid", "==", me.uid).get();
      var results = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); })
        .sort(function (a, b) {
          return ((b.createdAt && b.createdAt.seconds) || 0) - ((a.createdAt && a.createdAt.seconds) || 0);
        });
      $("resultsList").innerHTML = results.length ? results.map(function (r) {
        var published = r.published === true;
        return '<div class="result-item"><div><strong>' + esc(r.examTitle) + "</strong>" +
          '<div class="muted small">' + fmtDate(r.createdAt) + "</div></div>" +
          (published
            ? '<span class="badge published">الدرجة: ' + r.grade + " من " + r.totalQuestions +
              " (" + r.percent + '٪)</span><button data-result="' + r.id + '">المراجعة</button>'
            : '<span class="badge pending">قيد المراجعة</span>') +
          "</div>";
      }).join("") : '<p class="muted">لسه مفيش نتائج. ادخل اختبار من خانة «الامتحانات».</p>';
      $("resultsList").querySelectorAll("[data-result]").forEach(function (btn) {
        btn.onclick = function () {
          showResultDetail(results.find(function (r) { return r.id === btn.dataset.result; }));
        };
      });
    } catch (e) {
      $("resultsList").innerHTML = '<p class="muted">معرفناش نحمّل النتائج، جرّب تاني.</p>';
    }
  }

  async function showResultDetail(result) {
    if (!result || !result.published) return;
    var html = '<div class="card"><div class="grade">' + result.grade + " / " + result.totalQuestions +
      '</div><p style="text-align:center" class="muted">' + esc(result.examTitle) + " · " + result.percent + "٪</p>";
    try {
      var examDoc = await db.collection("examAppExams").doc(result.examId).get();
      if (examDoc.exists && Array.isArray(result.details)) {
        html += examDoc.data().questions.map(function (q, i) {
          var d = result.details[i] || {};
          return '<div class="review-q"><strong>' + (i + 1) + "- " + esc(q.text) + "</strong>" +
            q.choices.map(function (c, ci) {
              var cls = ci === d.correct ? " correct" : (ci === d.chosen ? " wrong" : "");
              return '<div class="choice' + cls + '" style="cursor:default">' + LETTERS[ci] + ") " + esc(c) +
                (ci === d.correct ? " ✓ الصح" : (ci === d.chosen ? " ✗ إجابتك" : "")) + "</div>";
            }).join("") + "</div>";
        }).join("");
      }
    } catch (e) { /* الدرجة ظاهرة حتى لو الامتحان اتحذف */ }
    $("resultDetail").innerHTML = html + "</div>";
    $("resultDetail").scrollIntoView({ behavior: "smooth" });
  }
})();
