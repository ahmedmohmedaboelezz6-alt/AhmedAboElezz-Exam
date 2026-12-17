/* لوحة تحكم أحمد — صفحة منفصلة تمامًا عن صفحة الطلبة */
(function () {
  "use strict";
  var admin = null;
  var keyCache = {};

  auth.onAuthStateChanged(function (user) {
    if (user && !user.isAnonymous && window.ADMIN_EMAILS.indexOf(user.email) >= 0) {
      admin = user;
      $("adminLogin").classList.add("hidden");
      $("adminApp").classList.remove("hidden");
      $("adminName").textContent = user.displayName || "الأدمن";
      $("adminEmail").textContent = user.email;
      loadPending(); loadAll(); loadExams();
    } else {
      admin = null;
      $("adminLogin").classList.remove("hidden");
      $("adminApp").classList.add("hidden");
      if (user && !user.isAnonymous) {
        toast("الحساب ده مش حساب الأدمن", true);
        auth.signOut();
      }
    }
  });

  $("googleBtn").onclick = function () {
    auth.signInWithPopup(new firebase.auth.GoogleAuthProvider())
      .catch(function () { toast("معرفناش نسجّل الدخول، جرّب تاني", true); });
  };
  $("adminLogout").onclick = function () { auth.signOut(); };

  document.querySelectorAll(".tabs button").forEach(function (btn) {
    btn.onclick = function () {
      document.querySelectorAll(".tabs button").forEach(function (b) { b.classList.remove("active"); });
      btn.classList.add("active");
      ["pending", "all", "exams"].forEach(function (t) {
        $("tab-" + t).classList.toggle("hidden", t !== btn.dataset.tab);
      });
      if (btn.dataset.tab === "pending") loadPending();
      if (btn.dataset.tab === "all") loadAll();
      if (btn.dataset.tab === "exams") loadExams();
    };
  });

  async function getKey(examId) {
    if (keyCache[examId]) return keyCache[examId];
    var doc = await db.collection("examAppAnswerKeys").doc(examId).get();
    keyCache[examId] = doc.exists ? doc.data().correct : null;
    return keyCache[examId];
  }
  async function graded(result) {
    var key = await getKey(result.examId);
    if (!key) return null;
    var fakeQuestions = key.map(function () { return {}; });
    return ExamParser.gradeAnswers(fakeQuestions, result.answers, key);
  }
  function sortDesc(list) {
    return list.sort(function (a, b) {
      return ((b.createdAt && b.createdAt.seconds) || 0) - ((a.createdAt && a.createdAt.seconds) || 0);
    });
  }

  async function loadPending() {
    try {
      var snap = await db.collection("examAppResults").where("status", "==", "pending").get();
      var results = sortDesc(snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }));
      if (!results.length) {
        $("pendingList").innerHTML = '<p class="muted">مفيش نتائج مستنية موافقتك دلوقتي.</p>';
        return;
      }
      var rows = [];
      for (var i = 0; i < results.length; i++) {
        var r = results[i], g = await graded(r);
        rows.push('<div class="result-item"><div><strong>' + esc(r.studentName) + "</strong>" +
          '<div class="muted small">ID الجامعة: ' + esc(r.universityId) + " · " + esc(r.examTitle) +
          " · " + fmtDate(r.createdAt) + "</div>" +
          (g ? '<div>الدرجة عندك: <strong>' + g.score + " من " + g.total + " (" + g.percent + "٪)</strong></div>"
             : '<div class="muted">مفتاح إجابات الامتحان مش موجود</div>') +
          '</div><div class="row" style="flex:0 0 auto">' +
          '<button data-approve="' + r.id + '"' + (g ? "" : " disabled") + ">موافقة ونشر الدرجة</button>" +
          '<button class="danger narrow" data-delete-result="' + r.id + '">حذف</button></div></div>');
      }
      $("pendingList").innerHTML = rows.join("");
      $("pendingList").querySelectorAll("[data-approve]").forEach(function (btn) {
        btn.onclick = function () {
          approve(results.find(function (r) { return r.id === btn.dataset.approve; }), btn);
        };
      });
      bindDeleteResults($("pendingList"));
    } catch (e) {
      $("pendingList").innerHTML = '<p class="muted">معرفناش نحمّل النتائج. اتأكد إن قواعد Firestore منشورة.</p>';
    }
  }

  async function approve(result, btn) {
    if (!result) return;
    btn.disabled = true;
    try {
      var g = await graded(result);
      if (!g) throw new Error("no-key");
      await db.collection("examAppResults").doc(result.id).update({
        status: "published",
        published: true,
        grade: g.score,
        percent: g.percent,
        details: g.details,
        publishedAt: firebase.firestore.FieldValue.serverTimestamp(),
        publishedBy: admin.email
      });
      toast("اتنشرت درجة " + result.studentName);
      loadPending(); loadAll();
    } catch (e) {
      toast("معرفناش ننشر الدرجة، جرّب تاني", true);
      btn.disabled = false;
    }
  }

  function bindDeleteResults(container) {
    container.querySelectorAll("[data-delete-result]").forEach(function (btn) {
      btn.onclick = async function () {
        if (!confirm("تحذف النتيجة دي نهائيًا؟")) return;
        await db.collection("examAppResults").doc(btn.dataset.deleteResult).delete();
        toast("اتحذفت النتيجة");
        loadPending(); loadAll();
      };
    });
  }

  async function loadAll() {
    try {
      var snap = await db.collection("examAppResults").limit(200).get();
      var results = sortDesc(snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }));
      $("allList").innerHTML = results.length ? results.map(function (r) {
        return '<div class="result-item"><div><strong>' + esc(r.studentName) + "</strong>" +
          '<div class="muted small">ID: ' + esc(r.universityId) + " · " + esc(r.examTitle) +
          " · " + fmtDate(r.createdAt) + "</div></div>" +
          (r.published
            ? '<span class="badge published">' + r.grade + " من " + r.totalQuestions + " (" + r.percent + "٪)</span>"
            : '<span class="badge pending">قيد المراجعة</span>') +
          '<button class="danger narrow" data-delete-result="' + r.id + '">حذف</button></div>';
      }).join("") : '<p class="muted">لسه مفيش نتائج.</p>';
      bindDeleteResults($("allList"));
    } catch (e) {
      $("allList").innerHTML = '<p class="muted">معرفناش نحمّل النتائج.</p>';
    }
  }

  async function loadExams() {
    try {
      var snap = await db.collection("examAppExams").orderBy("createdAt", "desc").limit(100).get();
      var exams = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
      $("adminExamsList").innerHTML = exams.length ? exams.map(function (ex) {
        return '<div class="exam-item"><div><strong>' + esc(ex.title) + "</strong>" +
          '<div class="muted small">' + ex.questionCount + " سؤال · رفعه " + esc(ex.createdByName || "") +
          " · " + fmtDate(ex.createdAt) + '</div></div>' +
          '<button class="danger narrow" data-delete-exam="' + ex.id + '">حذف الامتحان</button></div>';
      }).join("") : '<p class="muted">لسه مفيش امتحانات محفوظة.</p>';
      $("adminExamsList").querySelectorAll("[data-delete-exam]").forEach(function (btn) {
        btn.onclick = async function () {
          if (!confirm("تحذف الامتحان ومفتاح إجاباته نهائيًا؟")) return;
          var batch = db.batch();
          batch.delete(db.collection("examAppExams").doc(btn.dataset.deleteExam));
          batch.delete(db.collection("examAppAnswerKeys").doc(btn.dataset.deleteExam));
          await batch.commit();
          delete keyCache[btn.dataset.deleteExam];
          toast("اتحذف الامتحان");
          loadExams();
        };
      });
    } catch (e) {
      $("adminExamsList").innerHTML = '<p class="muted">معرفناش نحمّل الامتحانات.</p>';
    }
  }
})();
