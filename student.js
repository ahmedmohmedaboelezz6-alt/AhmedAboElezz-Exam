/* صفحة الطلبة — منفصلة تمامًا عن لوحة التحكم */
(function () {
  "use strict";
  var me = null;              // {uid, name, universityId}
  var exams = [];
  var reviewQuestions = [];
  var pickedFile = null;
  var currentExam = null, answers = [], qIndex = 0, timerId = null, secondsLeft = 0, durationMinutes = 30;
  var LETTERS = window.ExamParser.LETTERS;

  /* ---------- الدخول ---------- */
  $("studentName").value = localStorage.getItem("examStudentName") || "";
  $("universityId").value = localStorage.getItem("examUniversityId") || "";

  auth.onAuthStateChanged(async function (user) {
    if (!user || user.isAnonymous === false) return;
    try {
      var doc = await db.collection("examAppStudents").doc(user.uid).get();
      if (doc.exists) {
        me = { uid: user.uid, name: doc.data().name, universityId: doc.data().universityId };
        showApp();
      }
    } catch (e) { /* لسه ما سجلش */ }
  });

  $("loginBtn").onclick = async function () {
    var name = $("studentName").value.trim();
    var universityId = $("universityId").value.trim();
    if (name.length < 2) return toast("اكتب اسمك الأول", true);
    if (universityId.length < 3) return toast("اكتب ID الجامعة صح", true);
    this.disabled = true;
    try {
      var cred = auth.currentUser && auth.currentUser.isAnonymous
        ? { user: auth.currentUser }
        : await auth.signInAnonymously();
      await db.collection("examAppStudents").doc(cred.user.uid).set({
        uid: cred.user.uid, name: name, universityId: universityId,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
      localStorage.setItem("examStudentName", name);
      localStorage.setItem("examUniversityId", universityId);
      me = { uid: cred.user.uid, name: name, universityId: universityId };
      showApp();
    } catch (e) {
      toast("معرفناش ندخّلك، جرّب تاني", true);
    } finally { this.disabled = false; }
  };

  $("logoutBtn").onclick = async function () {
    stopTimer();
    await auth.signOut();
    me = null;
    $("app").classList.add("hidden");
    $("loginCard").classList.remove("hidden");
  };

  function showApp() {
    $("loginCard").classList.add("hidden");
    $("app").classList.remove("hidden");
    $("whoName").textContent = me.name;
    $("whoId").textContent = "ID الجامعة: " + me.universityId;
    loadExams();
    loadResults();
  }

  /* ---------- التبويبات ---------- */
  document.querySelectorAll(".tabs button").forEach(function (btn) {
    btn.onclick = function () {
      document.querySelectorAll(".tabs button").forEach(function (b) { b.classList.remove("active"); });
      btn.classList.add("active");
      ["exams", "upload", "results"].forEach(function (t) {
        $("tab-" + t).classList.toggle("hidden", t !== btn.dataset.tab);
      });
      if (btn.dataset.tab === "exams") loadExams();
      if (btn.dataset.tab === "results") loadResults();
    };
  });
  function openTab(name) {
    document.querySelector('.tabs button[data-tab="' + name + '"]').click();
  }

  /* ---------- الامتحانات المحفوظة ---------- */
  async function loadExams() {
    try {
      var snap = await db.collection("examAppExams").orderBy("createdAt", "desc").limit(100).get();
      exams = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
      $("examsList").innerHTML = exams.length ? exams.map(function (ex) {
        return '<div class="exam-item"><div><strong>' + esc(ex.title) + "</strong>" +
          '<div class="muted small">' + ex.questionCount + " سؤال · رفعه " + esc(ex.createdByName || "") +
          " · " + fmtDate(ex.createdAt) + '</div></div>' +
          '<button data-exam="' + ex.id + '">اختبار</button></div>';
      }).join("") : '<p class="muted">لسه مفيش امتحانات محفوظة. ارفع ملف أسئلة من خانة «رفع ملف أسئلة».</p>';
      $("examsList").querySelectorAll("[data-exam]").forEach(function (btn) {
        btn.onclick = function () { askDuration(btn.dataset.exam); };
      });
    } catch (e) {
      $("examsList").innerHTML = '<p class="muted">معرفناش نحمّل الامتحانات، جرّب تاني.</p>';
    }
  }

  function askDuration(examId) {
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
    durationMinutes = Math.min(600, Math.max(1, parseInt($("durationMinutes").value, 10) || 30));
    answers = currentExam.questions.map(function () { return -1; });
    qIndex = 0;
    secondsLeft = durationMinutes * 60;
    $("startCard").classList.add("hidden");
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
    stopTimer();
    $("submitBtn").disabled = true;
    try {
      await db.collection("examAppResults").add({
        examId: currentExam.id,
        examTitle: currentExam.title,
        studentUid: me.uid,
        studentName: me.name,
        universityId: me.universityId,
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
    } catch (e) {
      toast("معرفناش نسلّم، جرّب تاني", true);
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
    this.disabled = true;
    this.textContent = "بنقرأ الملف…";
    try {
      if (pickedFile) {
        reviewQuestions = await extractQuestionsFromFile(pickedFile);
      } else if ($("pasteText").value.trim()) {
        reviewQuestions = ExamParser.parseTextToQuestions($("pasteText").value);
      } else {
        toast("اختار ملف أو الصق الأسئلة الأول", true);
        return;
      }
      if (!reviewQuestions.length) {
        toast(reviewQuestions.skippedEssay
          ? "الأسئلة اللي في الملف مقالية من غير اختيارات، والامتحان للاختيارات بس"
          : "معرفناش نطلّع أسئلة من الملف ده", true);
        return;
      }
      if (!$("examTitle").value.trim() && pickedFile) {
        $("examTitle").value = pickedFile.name.replace(/\.[^.]+$/, "");
      }
      renderReview();
    } catch (e) {
      toast("معرفناش نقرأ الملف ده، جرّب صيغة تانية أو الصق النص", true);
    } finally {
      this.disabled = false;
      this.textContent = "استخرج الأسئلة";
    }
  };

  function renderReview() {
    $("reviewBox").classList.remove("hidden");
    $("reviewCount").textContent = reviewQuestions.length + " سؤال اختيارات" +
      (reviewQuestions.skippedEssay
        ? " · اتخطى " + reviewQuestions.skippedEssay + " سؤال مقالي من غير اختيارات" : "");
    $("reviewList").innerHTML = reviewQuestions.map(function (q, qi) {
      return '<div class="review-q"><strong>' + (qi + 1) + "- " + esc(q.text) + "</strong>" +
        (q.correctIndex < 0 ? ' <span class="badge pending">الإجابة الصح مش متحددة</span>' : "") +
        q.choices.map(function (c, ci) {
          return '<button class="choice' + (q.correctIndex === ci ? " correct" : "") +
            '" data-q="' + qi + '" data-c="' + ci + '">' + LETTERS[ci] + ") " + esc(c) +
            (q.correctIndex === ci ? " ✓" : "") + "</button>";
        }).join("") +
        '<button class="ghost small" data-del="' + qi + '">حذف السؤال</button></div>';
    }).join("");
    $("reviewList").querySelectorAll("[data-q]").forEach(function (btn) {
      btn.onclick = function () {
        reviewQuestions[+btn.dataset.q].correctIndex = +btn.dataset.c;
        renderReview();
      };
    });
    $("reviewList").querySelectorAll("[data-del]").forEach(function (btn) {
      btn.onclick = function () {
        reviewQuestions.splice(+btn.dataset.del, 1);
        renderReview();
      };
    });
  }

  $("saveExamBtn").onclick = async function () {
    var title = $("examTitle").value.trim();
    if (!title) return toast("اكتب عنوان الامتحان", true);
    if (!reviewQuestions.length) return toast("مفيش أسئلة تتحفظ", true);
    if (reviewQuestions.some(function (q) { return q.correctIndex < 0; })) {
      return toast("حدّد الإجابة الصح لكل سؤال الأول (دوس عليها)", true);
    }
    this.disabled = true;
    try {
      var examRef = db.collection("examAppExams").doc();
      var batch = db.batch();
      batch.set(examRef, {
        title: title,
        questions: reviewQuestions.map(function (q) { return { text: q.text, choices: q.choices }; }),
        questionCount: reviewQuestions.length,
        createdBy: me.uid,
        createdByName: me.name,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      batch.set(db.collection("examAppAnswerKeys").doc(examRef.id), {
        examId: examRef.id,
        correct: reviewQuestions.map(function (q) { return q.correctIndex; }),
        createdBy: me.uid,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      await batch.commit();
      toast("اتحفظت كل الأسئلة");
      reviewQuestions = []; pickedFile = null;
      $("fileName").textContent = ""; $("pasteText").value = ""; $("examTitle").value = "";
      $("reviewBox").classList.add("hidden");
      openTab("exams");
    } catch (e) {
      toast("معرفناش نحفظ، جرّب تاني", true);
    } finally { this.disabled = false; }
  };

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
