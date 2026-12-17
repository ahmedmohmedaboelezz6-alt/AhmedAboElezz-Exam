/* لوحة تحكم أحمد v2 — صفحة منفصلة تمامًا عن صفحة الطلبة */
(function () {
  "use strict";
  var L = window.ExamLogic;
  var admin = null;
  var keyCache = {};
  var students = [];
  var examsCache = [];
  var resultsCache = [];
  var settings = L.defaultSettings();

  /* جلسة الأدمن محفوظة محليًا: يسجّل مرة واحدة بس، ولا يخرج إلا بزر تسجيل الخروج */
  var adminAuthReady = auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL)
    .catch(function () { /* لو المتصفح رفض الحفظ المحلي، نكمل بالجلسة الحالية */ });
  adminAuthReady.then(function () {
    return auth.getRedirectResult().catch(function () { return null; });
  }).then(function () {
  auth.onAuthStateChanged(function (user) {
    if (user && !user.isAnonymous && window.ADMIN_EMAILS.indexOf(user.email) >= 0) {
      admin = user;
      $("adminLogin").classList.add("hidden");
      $("adminApp").classList.remove("hidden");
      $("adminName").textContent = user.displayName || "الأدمن";
      $("adminEmail").textContent = user.email;
      loadSettings(); loadStudents(); loadMessages();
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
  });

  $("googleBtn").onclick = function () {
    var provider = new firebase.auth.GoogleAuthProvider();
    adminAuthReady.then(function () {
      return auth.signInWithPopup(provider);
    }).catch(function (e) {
      if (e && (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment")) {
        return auth.signInWithRedirect(provider);
      }
      toast("معرفناش نسجّل الدخول، جرّب تاني", true);
    });
  };
  $("adminLogout").onclick = function () { auth.signOut(); };

  document.querySelectorAll(".tabs button").forEach(function (btn) {
    btn.onclick = function () {
      document.querySelectorAll(".tabs button").forEach(function (b) { b.classList.remove("active"); });
      btn.classList.add("active");
      ["control", "students", "messages", "pending", "all", "exams"].forEach(function (t) {
        $("tab-" + t).classList.toggle("hidden", t !== btn.dataset.tab);
      });
      if (btn.dataset.tab === "control") loadSettings();
      if (btn.dataset.tab === "students") loadStudents();
      if (btn.dataset.tab === "messages") { loadStudents(); loadMessages(); }
      if (btn.dataset.tab === "pending") loadPending();
      if (btn.dataset.tab === "all") loadAll();
      if (btn.dataset.tab === "exams") loadExams();
    };
  });

  function sortDesc(list) {
    return list.sort(function (a, b) {
      return ((b.createdAt && b.createdAt.seconds) || 0) - ((a.createdAt && a.createdAt.seconds) || 0);
    });
  }
  function renderStats() {
    $("statStudents").textContent = students.length;
    $("statExams").textContent = examsCache.length;
    $("statPending").textContent = resultsCache.filter(function (r) { return r.status === "pending"; }).length;
    $("statBlocked").textContent = students.filter(function (s) { return s.blocked; }).length;
  }

  /* ---------- التحكم العام ---------- */
  async function loadSettings() {
    try {
      var doc = await db.collection("examAppSettings").doc("global").get();
      settings = L.normalizeSettings(doc.exists ? doc.data() : null);
    } catch (e) { settings = L.defaultSettings(); }
    $("setUploads").checked = settings.uploadsEnabled;
    $("setExams").checked = settings.examsEnabled;
    $("setQuestionsOnly").checked = settings.questionsOnly;
    $("setBroadcast").value = settings.broadcastMessage;
  }
  $("saveSettingsBtn").onclick = async function () {
    this.disabled = true;
    try {
      settings = {
        uploadsEnabled: $("setUploads").checked,
        examsEnabled: $("setExams").checked,
        questionsOnly: $("setQuestionsOnly").checked,
        broadcastMessage: $("setBroadcast").value.trim().slice(0, 500)
      };
      await db.collection("examAppSettings").doc("global").set(Object.assign({}, settings, {
        updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
        updatedBy: admin.email
      }), { merge: true });
      toast("اتحفظ التحكم واتطبق على الطلبة");
    } catch (e) {
      toast("معرفناش نحفظ التحكم. اتأكد إن قواعد Firestore الجديدة منشورة.", true);
    } finally { this.disabled = false; }
  };

  /* ---------- الطلبة وحساب كل طالب ---------- */
  async function loadStudents() {
    try {
      var snap = await db.collection("examAppStudents").limit(500).get();
      students = snap.docs.map(function (d) { return Object.assign({ uid: d.id }, d.data()); })
        .sort(function (a, b) { return String(a.name || "").localeCompare(String(b.name || ""), "ar"); });
      renderStudents();
      renderMessageTargets();
      renderStats();
    } catch (e) {
      $("studentsList").innerHTML = '<p class="muted">معرفناش نحمّل الطلبة. اتأكد إن قواعد Firestore منشورة.</p>';
    }
  }
  function renderStudents() {
    var q = $("studentSearch").value.trim();
    var level = $("studentLevelFilter").value;
    var list = students.filter(function (s) {
      if (level && Number(s.level) !== Number(level)) return false;
      if (q && String(s.name || "").indexOf(q) < 0 && String(s.universityId || "").indexOf(q) < 0) return false;
      return true;
    });
    $("studentsList").innerHTML = list.length ? list.map(function (s) {
      return '<div class="student-item"><div class="avatar" aria-hidden="true">' +
        esc((s.name || "ط").trim().charAt(0)) + "</div>" +
        "<div style=\"flex:1;text-align:right\"><strong>" + esc(s.name || "بدون اسم") + "</strong> " +
        '<span class="badge level">' + L.levelLabel(s.level) + "</span> " +
        (s.blocked ? '<span class="badge blocked">محظور</span>' : '<span class="badge published">شغال</span>') +
        '<div class="muted small">ID الجامعة: ' + esc(s.universityId || "") + "</div></div>" +
        '<button data-student="' + s.uid + '">حسابه</button></div>';
    }).join("") : '<p class="muted">مفيش طلبة مطابقين.</p>';
    $("studentsList").querySelectorAll("[data-student]").forEach(function (btn) {
      btn.onclick = function () { showStudent(btn.dataset.student); };
    });
  }
  $("studentSearch").oninput = renderStudents;
  $("studentLevelFilter").onchange = renderStudents;

  async function showStudent(uid) {
    var s = students.find(function (x) { return x.uid === uid; });
    if (!s) return;
    $("studentDetail").innerHTML = '<div class="card"><p class="muted">بنفتح حساب ' + esc(s.name) + "…</p></div>";
    var myExams = [], myResults = [];
    try {
      var exSnap = await db.collection("examAppExams").where("createdBy", "==", uid).get();
      myExams = sortDesc(exSnap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }));
      var reSnap = await db.collection("examAppResults").where("studentUid", "==", uid).get();
      myResults = sortDesc(reSnap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }));
    } catch (e) { /* البيانات الأساسية ظاهرة حتى لو التحميل الجزئي فشل */ }

    $("studentDetail").innerHTML =
      '<div class="card"><h2>حساب ' + esc(s.name || "") + "</h2>" +
      '<label>الاسم</label><input id="editName" value="' + esc(s.name || "") + '">' +
      '<label>ID الجامعة</label><input id="editUniversityId" value="' + esc(s.universityId || "") + '">' +
      '<label>الفرقة</label><select id="editLevel">' +
      L.LEVELS.map(function (l) {
        return '<option value="' + l.value + '"' + (Number(s.level) === l.value ? " selected" : "") +
          ">" + l.label + "</option>";
      }).join("") + "</select>" +
      '<p class="muted small">الحالة: ' + (s.blocked ? "محظور" : "شغال") +
      " · رقم الجلسة: " + L.sessionVersionOf(s) + "</p>" +
      '<div class="row"><button id="saveStudentBtn">حفظ بياناته</button>' +
      '<button class="secondary" id="kickStudentBtn">اخرّجه من حسابه</button>' +
      (s.blocked
        ? '<button class="gold" id="unblockStudentBtn">فك الحظر</button>'
        : '<button class="danger" id="blockStudentBtn">احظره</button>') +
      "</div>" +
      '<label>ابعتله رسالة خاصة</label>' +
      '<textarea id="privateMsgText" maxlength="1000" placeholder="رسالتك لـ' + esc(s.name || "الطالب") + '"></textarea>' +
      '<div style="height:10px"></div><button id="privateMsgBtn" style="width:100%">ابعت الرسالة الخاصة</button>' +
      "<h2 style=\"margin-top:24px\">امتحاناته (" + myExams.length + ")</h2>" +
      (myExams.length ? myExams.map(function (ex) {
        return '<div class="exam-item"><div><strong>' + esc(ex.title) + "</strong>" +
          '<div class="muted small">' + ex.questionCount + " سؤال · " + fmtDate(ex.createdAt) +
          '</div></div><button class="danger narrow" data-delete-exam="' + ex.id + '">حذف</button></div>';
      }).join("") : '<p class="muted">لسه ما رفعش امتحانات.</p>') +
      "<h2 style=\"margin-top:24px\">نتائجه (" + myResults.length + ")</h2>" +
      (myResults.length ? myResults.map(function (r) {
        return '<div class="result-item"><div><strong>' + esc(r.examTitle) + "</strong>" +
          '<div class="muted small">' + fmtDate(r.createdAt) + "</div></div>" +
          (r.published
            ? '<span class="badge published">' + r.grade + " من " + r.totalQuestions + " (" + r.percent + "٪)</span>"
            : '<span class="badge pending">قيد المراجعة</span>') + "</div>";
      }).join("") : '<p class="muted">لسه مفيش نتائج.</p>') +
      "</div>";
    $("studentDetail").scrollIntoView({ behavior: "smooth" });

    $("saveStudentBtn").onclick = async function () {
      var name = $("editName").value.trim();
      var universityId = $("editUniversityId").value.trim();
      var level = Number($("editLevel").value);
      var err = L.validateRegistration(name, universityId, level);
      if (err) return toast(err, true);
      await updateStudent(uid, { name: name, universityId: universityId, level: level }, "اتحفظت بياناته");
    };
    $("kickStudentBtn").onclick = async function () {
      if (!confirm("تخرّج " + s.name + " من حسابه دلوقتي؟")) return;
      await updateStudent(uid, { sessionVersion: L.sessionVersionOf(s) + 1 }, "اتخرّج من حسابه");
    };
    var blockBtn = $("blockStudentBtn"), unblockBtn = $("unblockStudentBtn");
    if (blockBtn) blockBtn.onclick = async function () {
      if (!confirm("تحظر " + s.name + "؟ مش هيقدر يدخل ولا يختبر ولا يرفع.")) return;
      await updateStudent(uid, { blocked: true, sessionVersion: L.sessionVersionOf(s) + 1 }, "اتحظر واتخرّج");
    };
    if (unblockBtn) unblockBtn.onclick = async function () {
      await updateStudent(uid, { blocked: false }, "اتفك الحظر");
    };
    $("privateMsgBtn").onclick = async function () {
      var text = $("privateMsgText").value.trim();
      if (!text) return toast("اكتب الرسالة الأول", true);
      await sendMessage("student", s, text);
      $("privateMsgText").value = "";
    };
    bindDeleteExams($("studentDetail"), function () { showStudent(uid); });
  }
  async function updateStudent(uid, fields, okMsg) {
    try {
      await db.collection("examAppStudents").doc(uid).update(Object.assign({}, fields, {
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }));
      toast(okMsg);
      await loadStudents();
      showStudent(uid);
    } catch (e) {
      toast("معرفناش ننفذ. اتأكد إن قواعد Firestore الجديدة منشورة.", true);
    }
  }

  /* ---------- الرسائل ---------- */
  function renderMessageTargets() {
    var current = $("msgTarget").value;
    $("msgTarget").innerHTML = '<option value="all">كل الطلبة (رسالة جماعية)</option>' +
      students.map(function (s) {
        return '<option value="' + s.uid + '">' + esc(s.name || "طالب") + " — " +
          L.levelLabel(s.level) + " — ID " + esc(s.universityId || "") + "</option>";
      }).join("");
    if (current) $("msgTarget").value = current;
  }
  async function sendMessage(targetType, student, text) {
    await db.collection("examAppMessages").add({
      targetType: targetType,
      targetUid: targetType === "student" ? student.uid : null,
      targetName: targetType === "student" ? (student.name || "") : "كل الطلبة",
      text: text.slice(0, 1000),
      createdBy: admin.email,
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    toast(targetType === "all" ? "اتبعتت الرسالة لكل الطلبة" : "اتبعتت الرسالة الخاصة");
    loadMessages();
  }
  $("sendMsgBtn").onclick = async function () {
    var text = $("msgText").value.trim();
    if (!text) return toast("اكتب الرسالة الأول", true);
    var target = $("msgTarget").value;
    this.disabled = true;
    try {
      if (target === "all") await sendMessage("all", null, text);
      else {
        var s = students.find(function (x) { return x.uid === target; });
        if (!s) return toast("اختار الطالب الأول", true);
        await sendMessage("student", s, text);
      }
      $("msgText").value = "";
    } catch (e) {
      toast("معرفناش نبعت الرسالة. اتأكد إن قواعد Firestore الجديدة منشورة.", true);
    } finally { this.disabled = false; }
  };
  async function loadMessages() {
    try {
      var snap = await db.collection("examAppMessages").limit(100).get();
      var list = sortDesc(snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }));
      $("adminMessagesList").innerHTML = list.length ? list.map(function (m) {
        return '<div class="message-item"><div><span class="badge ' +
          (m.targetType === "all" ? "level" : "live") + '">' +
          (m.targetType === "all" ? "لكل الطلبة" : "خاصة لـ" + esc(m.targetName || "طالب")) + "</span>" +
          "<div style=\"margin-top:8px\">" + esc(m.text) + "</div>" +
          '<div class="muted small">' + fmtDate(m.createdAt) + '</div></div>' +
          '<button class="danger narrow" data-delete-msg="' + m.id + '">حذف</button></div>';
      }).join("") : '<p class="muted">لسه ما بعتش رسائل.</p>';
      $("adminMessagesList").querySelectorAll("[data-delete-msg]").forEach(function (btn) {
        btn.onclick = async function () {
          if (!confirm("تحذف الرسالة دي؟")) return;
          await db.collection("examAppMessages").doc(btn.dataset.deleteMsg).delete();
          toast("اتحذفت الرسالة");
          loadMessages();
        };
      });
    } catch (e) {
      $("adminMessagesList").innerHTML = '<p class="muted">معرفناش نحمّل الرسائل.</p>';
    }
  }

  /* ---------- النتائج والدرجات ---------- */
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
  function studentMeta(r) {
    return "ID الجامعة: " + esc(r.universityId) +
      (r.level ? " · " + L.levelLabel(r.level) : "") + " · " + esc(r.examTitle) + " · " + fmtDate(r.createdAt);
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
          '<div class="muted small">' + studentMeta(r) + "</div>" +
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
      resultsCache = sortDesc(snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }));
      $("allList").innerHTML = resultsCache.length ? resultsCache.map(function (r) {
        return '<div class="result-item"><div><strong>' + esc(r.studentName) + "</strong>" +
          '<div class="muted small">' + studentMeta(r) + "</div></div>" +
          (r.published
            ? '<span class="badge published">' + r.grade + " من " + r.totalQuestions + " (" + r.percent + "٪)</span>"
            : '<span class="badge pending">قيد المراجعة</span>') +
          '<button class="danger narrow" data-delete-result="' + r.id + '">حذف</button></div>';
      }).join("") : '<p class="muted">لسه مفيش نتائج.</p>';
      bindDeleteResults($("allList"));
      renderStats();
    } catch (e) {
      $("allList").innerHTML = '<p class="muted">معرفناش نحمّل النتائج.</p>';
    }
  }

  /* ---------- الامتحانات ---------- */
  function bindDeleteExams(container, after) {
    container.querySelectorAll("[data-delete-exam]").forEach(function (btn) {
      btn.onclick = async function () {
        if (!confirm("تحذف الامتحان ومفتاح إجاباته نهائيًا؟")) return;
        var batch = db.batch();
        batch.delete(db.collection("examAppExams").doc(btn.dataset.deleteExam));
        batch.delete(db.collection("examAppAnswerKeys").doc(btn.dataset.deleteExam));
        await batch.commit();
        delete keyCache[btn.dataset.deleteExam];
        toast("اتحذف الامتحان");
        loadExams();
        if (after) after();
      };
    });
  }
  async function loadExams() {
    try {
      var snap = await db.collection("examAppExams").orderBy("createdAt", "desc").limit(100).get();
      examsCache = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
      $("adminExamsList").innerHTML = examsCache.length ? examsCache.map(function (ex) {
        return '<div class="exam-item"><div><strong>' + esc(ex.title) + "</strong>" +
          '<div class="muted small">' + ex.questionCount + " سؤال · رفعه " + esc(ex.createdByName || "") +
          (ex.createdByLevel ? " · " + L.levelLabel(ex.createdByLevel) : "") +
          " · " + fmtDate(ex.createdAt) + '</div></div>' +
          '<button class="danger narrow" data-delete-exam="' + ex.id + '">حذف الامتحان</button></div>';
      }).join("") : '<p class="muted">لسه مفيش امتحانات محفوظة.</p>';
      bindDeleteExams($("adminExamsList"));
      renderStats();
    } catch (e) {
      $("adminExamsList").innerHTML = '<p class="muted">معرفناش نحمّل الامتحانات.</p>';
    }
  }
})();
