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
  var editingExamId = "";
  var editExamSelectedStudentIds = [];
  function busyBtn(btn, label) {
    if (!btn) return function () {};
    var old = btn.textContent;
    btn.disabled = true; btn.textContent = label; btn.setAttribute("aria-busy", "true");
    return function () { btn.disabled = false; btn.textContent = old; btn.removeAttribute("aria-busy"); };
  }
  function withTimeout(promise, ms, label) {
    return Promise.race([promise, new Promise(function (_, reject) {
      setTimeout(function () { var e = new Error(label || "timeout"); e.code = "timeout"; reject(e); }, ms || 20000);
    })]);
  }
  function publishError(e, what) {
    var code = String((e && (e.code || e.message)) || "");
    if (/permission-denied/i.test(code)) return "معرفناش ننشر " + what + ": قواعد Firestore القديمة رفضت الحفظ. انشر قواعد firestore-rules-exam.txt الجديدة في Firebase Console وجرّب تاني";
    if (/timeout|deadline/i.test(code)) return "معرفناش ننشر " + what + ": النت بطيء أو الخدمة ما ردتش، جرّب تاني";
    if (/unavailable|network|offline/i.test(code)) return "معرفناش ننشر " + what + ": مفيش نت واصل دلوقتي";
    if (/no-key/i.test(code)) return "معرفناش ننشر " + what + ": مفتاح إجابات الامتحان مش موجود";
    return "معرفناش ننشر " + what + (code ? " (" + code + ")" : "") + "، جرّب تاني";
  }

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
      /* الأساسي فورًا بالتوازي، والباقي وقت الفراغ أو عند فتح تبويبه */
      loadSettings(); loadStudents();
      whenIdle(function () {
        loadMessages(); loadPending(); loadAll();
        loadExams(); loadAudioLinks(); loadIntroLikes();
      });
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
      ["control", "students", "messages", "pending", "all", "exams", "audio", "flos"].forEach(function (t) {
        $("tab-" + t).classList.toggle("hidden", t !== btn.dataset.tab);
      });
      if (btn.dataset.tab === "control") loadSettings();
      if (btn.dataset.tab === "students") loadStudents();
      if (btn.dataset.tab === "messages") { loadStudents(); loadMessages(); }
      if (btn.dataset.tab === "pending") loadPending();
      if (btn.dataset.tab === "all") loadAll();
      if (btn.dataset.tab === "exams") loadExams();
      if (btn.dataset.tab === "audio") loadAudioLinks();
      if (btn.dataset.tab === "flos") loadFloos();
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
    $("setShowAudio").checked = settings.showAudio;
    $("setShowMessages").checked = settings.showMessages;
    $("setShowResults").checked = settings.showResults;
    $("setWelcomeTitle").value = settings.welcomeTitle;
    $("setWelcomeMessage").value = settings.welcomeMessage;
    $("setDefaultDuration").value = settings.defaultDurationMinutes;
    $("setBroadcastDelay").value = settings.broadcastStartsAtMs > Date.now()
      ? Math.ceil((settings.broadcastStartsAtMs - Date.now()) / 60000) : 0;
    $("setIntroEnabled").checked = settings.introEnabled;
    $("setIntroTitle").value = settings.introTitle;
    renderIntroAdminStatus();
    renderFloosSettings();
  }
  async function loadIntroLikes() {
    try {
      var snap = await db.collection("examAppIntroLikes").limit(1000).get();
      $("introLikeAdminCount").textContent = snap.size;
    } catch (e) { $("introLikeAdminCount").textContent = "–"; }
  }
  function renderIntroAdminStatus(extra) {
    var text = !settings.introEnabled ? "فيديو intro مخفي من الطلبة دلوقتي"
      : settings.introSource === "none" ? "مفيش فيديو intro حاليًا (اتشال)"
      : settings.introSource === "custom" ? "الفيديو الحالي: اللي رفعته انت"
      : "الفيديو الحالي: الافتراضي intro.mp4";
    $("introAdminStatus").textContent = extra || text;
  }
  function settingsFromForm() {
    return {
      uploadsEnabled: $("setUploads").checked,
      examsEnabled: $("setExams").checked,
      questionsOnly: $("setQuestionsOnly").checked,
      broadcastMessage: $("setBroadcast").value.trim().slice(0, 500),
      showAudio: $("setShowAudio").checked,
      showMessages: $("setShowMessages").checked,
      showResults: $("setShowResults").checked,
      welcomeTitle: $("setWelcomeTitle").value.trim().slice(0, 80),
      welcomeMessage: $("setWelcomeMessage").value.trim().slice(0, 500),
      defaultDurationMinutes: L.clampDuration($("setDefaultDuration").value),
      introEnabled: $("setIntroEnabled").checked,
      introSource: settings.introSource,
      introVideoId: settings.introVideoId,
      introTitle: $("setIntroTitle").value.trim().slice(0, 80) || "قرآن",
      floosEnabled: settings.floosEnabled === true,
      floosMessage: settings.floosMessage || "",
      broadcastStartsAtMs: $("setBroadcast").value.trim() &&
          Number($("setBroadcastDelay").value) > 0
        ? Date.now() + Math.min(10080, Number($("setBroadcastDelay").value)) * 60000
        : 0
    };
  }
  async function saveSettings(next, okMsg, requireFloos) {
    var normalized = L.normalizeSettings(next);
    try {
      await db.collection("examAppSettings").doc("global").set(Object.assign({}, normalized, {
        updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
        updatedBy: admin.email
      }), { merge: true });
    } catch (e) {
      /* القواعد القديمة ما تعرفش حقول فلوس: حفظ التحكم العادي يفضل شغال
         من غيرها، وتشغيل فلوس أو حفظ رسالتها لازم يفشل بوضوح لحد نشر القواعد. */
      if (requireFloos || !/permission-denied/i.test(String(e && e.code || ""))) throw e;
      var legacy = Object.assign({}, normalized);
      delete legacy.floosEnabled; delete legacy.floosMessage;
      await db.collection("examAppSettings").doc("global").set(Object.assign({}, legacy, {
        updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
        updatedBy: admin.email
      }), { merge: true });
    }
    settings = normalized;
    toast(okMsg);
  }
  $("saveSettingsBtn").onclick = async function () {
    this.disabled = true;
    try {
      await saveSettings(settingsFromForm(), "اتحفظ التحكم واتطبق على الطلبة");
    } catch (e) {
      toast("معرفناش نحفظ التحكم. اتأكد إن قواعد Firestore الجديدة منشورة.", true);
    } finally { this.disabled = false; }
  };

  $("clearBroadcastBtn").onclick = async function () {
    if (!$("setBroadcast").value.trim() && !settings.broadcastMessage) {
      return toast("مفيش رسالة عامة منشورة أصلًا");
    }
    if (!confirm("تحذف الرسالة العامة من عند كل الطلبة دلوقتي؟")) return;
    this.disabled = true;
    try {
      var next = settingsFromForm();
      next.broadcastMessage = "";
      await saveSettings(next, "اتحذفت الرسالة العامة من عند الطلبة");
      $("setBroadcast").value = "";
      loadMessages(true);
    } catch (e) {
      toast("معرفناش نحذف الرسالة العامة. اتأكد إن قواعد Firestore الجديدة منشورة.", true);
    } finally { this.disabled = false; }
  };

  /* ---------- التحكم في فيديو intro: إخفاء/حذف/رفع/افتراضي ---------- */
  function introFileToBase64Chunk(file, start, end) {
    return file.slice(start, end).arrayBuffer().then(function (buf) {
      var bytes = new Uint8Array(buf), bin = "";
      for (var i = 0; i < bytes.length; i += 0x8000) {
        bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      }
      return btoa(bin);
    });
  }
  async function deleteIntroVideo(videoId) {
    if (!videoId) return;
    var ref = db.collection("examAppIntroVideo").doc(videoId);
    var snap = await ref.collection("chunks").get();
    for (var i = 0; i < snap.docs.length; i++) await snap.docs[i].ref.delete();
    await ref.delete();
  }
  async function applyIntroSettings(source, videoId, okMsg) {
    var next = settingsFromForm();
    next.introSource = source;
    next.introVideoId = videoId || "";
    if (source !== "none") next.introEnabled = true;
    await saveSettings(next, okMsg);
    $("setIntroEnabled").checked = settings.introEnabled;
    renderIntroAdminStatus();
  }
  $("uploadIntroBtn").onclick = async function () {
    var file = $("introFile").files && $("introFile").files[0];
    var err = L.validateIntroVideo(file);
    if (err) return toast(err, true);
    var oldVideoId = settings.introSource === "custom" ? settings.introVideoId : "";
    var videoId = "intro-" + Date.now().toString(36) + "-" +
      Math.random().toString(36).slice(2, 10);
    var version = videoId;
    var chunkCount = L.introChunkCount(file.size);
    var title = $("setIntroTitle").value.trim().slice(0, 80) || "قرآن";
    this.disabled = true;
    try {
      var ref = db.collection("examAppIntroVideo").doc(videoId);
      await ref.set({
        title: title,
        fileName: String(file.name || "intro.mp4").slice(0, 160),
        mimeType: L.introMimeOf(file),
        sizeBytes: file.size,
        chunkCount: chunkCount,
        chunkBytes: L.INTRO_CHUNK_BYTES,
        version: version,
        updatedBy: admin.email,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      for (var i = 0; i < chunkCount; i++) {
        renderIntroAdminStatus("بنرفع الفيديو… جزء " + (i + 1) + " من " + chunkCount);
        var data = await introFileToBase64Chunk(
          file, i * L.INTRO_CHUNK_BYTES, Math.min(file.size, (i + 1) * L.INTRO_CHUNK_BYTES));
        await ref.collection("chunks").doc(String(i).padStart(3, "0")).set({
          index: i, data: data, version: version
        });
      }
      /* ما نبدّلش عند الطلبة غير بعد ما كل المقاطع توصل */
      await applyIntroSettings("custom", videoId, "اترفع الفيديو وبقى هو الـintro عند الطلبة");
      $("introFile").value = "";
      if (oldVideoId && oldVideoId !== videoId) {
        try { await deleteIntroVideo(oldVideoId); } catch (e) { /* القديم يتنضف بعدين */ }
      }
    } catch (e) {
      renderIntroAdminStatus();
      toast("معرفناش نرفع الفيديو. اتأكد من النت وإن قواعد Firestore الجديدة منشورة، وجرّب تاني.", true);
      try { await deleteIntroVideo(videoId); } catch (e2) {}
    } finally { this.disabled = false; }
  };
  $("removeIntroBtn").onclick = async function () {
    if (!confirm("تشيل فيديو الـintro من عند الطلبة خالص؟")) return;
    var oldVideoId = settings.introSource === "custom" ? settings.introVideoId : "";
    this.disabled = true;
    try {
      await applyIntroSettings("none", "", "اتشال فيديو الـintro من عند الطلبة");
      if (oldVideoId) { try { await deleteIntroVideo(oldVideoId); } catch (e) {} }
    } catch (e) {
      toast("معرفناش نشيل الفيديو. اتأكد إن قواعد Firestore الجديدة منشورة.", true);
    } finally { this.disabled = false; }
  };
  $("restoreIntroBtn").onclick = async function () {
    var oldVideoId = settings.introSource === "custom" ? settings.introVideoId : "";
    this.disabled = true;
    try {
      await applyIntroSettings("default", "", "رجع فيديو الـintro الافتراضي عند الطلبة");
      if (oldVideoId) { try { await deleteIntroVideo(oldVideoId); } catch (e) {} }
    } catch (e) {
      toast("معرفناش نرجّع الفيديو الافتراضي. اتأكد إن قواعد Firestore الجديدة منشورة.", true);
    } finally { this.disabled = false; }
  };

  /* ---------- فلوس: كل بطاقة لخاصية بسعرها ---------- */
  var floosCardsAdmin = [], floosCodesAdmin = [], floosRequestsAdmin = [];
  var floosSecretsAdmin = {}, floosEntitlementsAdmin = [];
  var floosEditingCardId = "", floosMessageDirty = false;
  function floosRulesError(e) {
    return /permission-denied/i.test(String(e && e.code || ""))
      ? "قواعد Firestore الجديدة لسه ما اتنشرتش، فالحفظ اترفض. انشر قواعد firestore-rules-exam.txt الجديدة في Firebase Console وجرّب تاني، وفلوس فضلت زي ما هي ما اتغيّرتش."
      : "معرفناش ننفذ دلوقتي، اتأكد من النت وجرّب تاني.";
  }
  function renderFloosSettings() {
    var on = settings.floosEnabled === true;
    $("floosStateText").textContent = on
      ? "شغالة دلوقتي: الموقع مقفول بالبطاقات على اللي ما فعّلش"
      : "مقفولة دلوقتي: الموقع مفتوح للكل زي ما هو";
    $("floosToggleBtn").textContent = on ? "اقفل فلوس" : "شغّل فلوس";
    if (!floosMessageDirty) {
      $("floosMessageInput").value = settings.floosMessage || "";
      $("floosMessagePreview").innerHTML = L.floosMessageHtml(settings.floosMessage);
    }
  }
  $("floosMessageInput").addEventListener("input", function () {
    floosMessageDirty = true;
    $("floosMessagePreview").innerHTML = L.floosMessageHtml(this.value);
  });
  $("floosToggleBtn").onclick = async function () {
    var turnOn = !settings.floosEnabled;
    if (turnOn && !confirm("تشغّل «فلوس»؟ الموقع هيتقفل على أي طالب لسه ما فعّلش بطاقة، وهيشوف البطاقات والأسعار ورسالتك. إنت تقدر تقفلها في أي وقت من هنا.")) return;
    var done = busyBtn(this, turnOn ? "بنشغّل فلوس…" : "بنقفل فلوس…");
    $("floosStatus").textContent = turnOn ? "بنشغّل فلوس…" : "بنقفل فلوس…";
    try {
      var next = Object.assign({}, settingsFromForm(), { floosEnabled: turnOn });
      await saveSettings(next, turnOn ? "فلوس اشتغلت، والموقع اتقفل بالبطاقات" : "فلوس اتقفلت، والموقع رجع مفتوح للكل", true);
      $("floosStatus").textContent = turnOn
        ? "فلوس شغالة دلوقتي. اتأكد إن عندك بطاقات بأسعارها منشورة تحت."
        : "فلوس مقفولة، والموقع مفتوح للكل زي ما كان. البطاقات والتفعيلات محفوظة.";
      renderFloosSettings();
    } catch (e) {
      $("floosStatus").textContent = floosRulesError(e);
      toast(floosRulesError(e), true);
      await loadSettings();
    } finally { done(); renderFloosSettings(); }
  };
  $("floosMessageSaveBtn").onclick = async function () {
    var done = busyBtn(this, "بنحفظ الرسالة…");
    $("floosMessageStatus").textContent = "بنحفظ الرسالة…";
    try {
      var next = Object.assign({}, settingsFromForm(), {
        floosMessage: $("floosMessageInput").value.trim().slice(0, 1000)
      });
      await saveSettings(next, "اتحفظت رسالتك وهتظهر تحت شاشة القفل", true);
      floosMessageDirty = false;
      $("floosMessageStatus").textContent = "اتحفظت الرسالة ✅";
      renderFloosSettings();
    } catch (e) {
      $("floosMessageStatus").textContent = floosRulesError(e);
      toast(floosRulesError(e), true);
    } finally { done(); }
  };

  function renderFloosPresets() {
    $("floosPresetRow").innerHTML = L.FLOOS_PRESETS.map(function (preset, i) {
      return '<button type="button" class="secondary" data-floos-preset="' + i + '">' +
        esc(preset.name) + "</button>";
    }).join("");
    $("floosPresetRow").querySelectorAll("[data-floos-preset]").forEach(function (btn) {
      btn.onclick = function () {
        var preset = L.FLOOS_PRESETS[Number(btn.dataset.floosPreset)];
        floosEditingCardId = "";
        $("floosCardFormTitle").textContent = "بطاقة جديدة من قالب «" + preset.name + "»";
        $("floosCardCancelBtn").classList.add("hidden");
        $("floosCardName").value = preset.name;
        $("floosCardPrice").value = "";
        $("floosCardDesc").value = preset.description;
        document.querySelectorAll("[data-floos-feature]").forEach(function (box) {
          box.checked = preset.features.indexOf(box.dataset.floosFeature) >= 0;
        });
        setFloosAttemptsForm(preset.attemptsLimit);
        $("floosCardVisible").checked = true;
        $("floosCardStatus").textContent = "حط سعر البطاقة بالجنيه وبعدين دوس «احفظ البطاقة».";
        $("floosCardPrice").focus();
        $("floosCardPrice").scrollIntoView({ behavior: "smooth", block: "center" });
      };
    });
    $("floosCardFeatures").innerHTML = L.FLOOS_FEATURES.map(function (f) {
      return '<label><input type="checkbox" data-floos-feature="' + f.key + '"> ' +
        esc(f.label) + "</label>";
    }).join("");
  }
  function setFloosAttemptsForm(limit) {
    var n = Number(limit);
    if (n === 0 || n === 1 || n === 2 || n === 3) {
      $("floosCardAttempts").value = String(n);
      $("floosCardAttemptsCustomRow").classList.add("hidden");
    } else {
      $("floosCardAttempts").value = "custom";
      $("floosCardAttemptsCustom").value = n || "";
      $("floosCardAttemptsCustomRow").classList.remove("hidden");
    }
  }
  $("floosCardAttempts").onchange = function () {
    $("floosCardAttemptsCustomRow").classList.toggle("hidden", this.value !== "custom");
  };
  function floosAttemptsFromForm() {
    if ($("floosCardAttempts").value === "custom") {
      var n = Math.floor(Number($("floosCardAttemptsCustom").value));
      return Number.isInteger(n) && n >= 1 && n <= 100 ? n : null;
    }
    return Number($("floosCardAttempts").value);
  }
  function resetFloosCardForm() {
    floosEditingCardId = "";
    $("floosCardFormTitle").textContent = "بطاقة جديدة";
    $("floosCardCancelBtn").classList.add("hidden");
    $("floosCardName").value = ""; $("floosCardPrice").value = "";
    $("floosCardDesc").value = "";
    document.querySelectorAll("[data-floos-feature]").forEach(function (b) { b.checked = false; });
    setFloosAttemptsForm(1);
    $("floosCardVisible").checked = true;
  }
  $("floosCardCancelBtn").onclick = resetFloosCardForm;
  $("floosCardSaveBtn").onclick = async function () {
    var name = $("floosCardName").value.trim().slice(0, 80);
    var priceRaw = $("floosCardPrice").value.trim();
    var price = priceRaw === "" ? null : Number(priceRaw);
    var features = Array.from(document.querySelectorAll("[data-floos-feature]:checked"))
      .map(function (b) { return b.dataset.floosFeature; });
    var attempts = floosAttemptsFromForm();
    if (name.length < 2) return toast("اكتب اسم البطاقة الأول", true);
    if (price !== null && (!Number.isFinite(price) || price < 0)) return toast("اكتب سعر البطاقة بالجنيه صح، أو سيبه فاضي لحد ما تحدده", true);
    if (!features.length) return toast("علّم على خاصية واحدة على الأقل البطاقة دي تفتحها", true);
    if (attempts === null) return toast("اكتب عدد المحاولات من 1 لـ100", true);
    var done = busyBtn(this, "بنحفظ البطاقة…");
    $("floosCardStatus").textContent = "بنحفظ البطاقة…";
    try {
      var data = {
        name: name, price: price,
        description: $("floosCardDesc").value.trim().slice(0, 500),
        features: L.normalizeFloosFeatures(features),
        attemptsLimit: attempts,
        visible: $("floosCardVisible").checked,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
        updatedBy: admin.email
      };
      if (floosEditingCardId) {
        await db.collection("examAppFloosCards").doc(floosEditingCardId).update(data);
      } else {
        data.createdAt = firebase.firestore.FieldValue.serverTimestamp();
        data.createdBy = admin.email;
        await db.collection("examAppFloosCards").add(data);
      }
      $("floosCardStatus").textContent = price === null
        ? "اتحفظت البطاقة، بس لسه من غير سعر فالطالب ما يقدرش يطلبها لحد ما تحط سعرها."
        : "اتحفظت بطاقة «" + name + "» بسعر " + price + " جنيه ✅";
      toast("اتحفظت البطاقة");
      resetFloosCardForm();
      await loadFloos();
    } catch (e) {
      $("floosCardStatus").textContent = floosRulesError(e);
      toast(floosRulesError(e), true);
    } finally { done(); }
  };
  function floosPriceAdmin(card) {
    return card.price == null ? "السعر لسه ما اتحددش" : Number(card.price).toLocaleString("ar-EG") + " جنيه";
  }
  function renderFloosCardsAdmin() {
    var box = $("floosCardsList");
    box.innerHTML = floosCardsAdmin.length ? '<div class="floos-admin-grid">' +
      floosCardsAdmin.map(function (card) {
        return '<div class="floos-admin-item"><strong>' + esc(card.name) + "</strong> " +
          (card.visible ? '<span class="badge published">ظاهرة</span>' : '<span class="badge blocked">مخفية</span>') +
          '<div class="floos-price">' + esc(floosPriceAdmin(card)) + "</div>" +
          (card.description ? '<div style="white-space:pre-wrap">' + esc(card.description) + "</div>" : "") +
          '<div class="muted small">' + L.normalizeFloosFeatures(card.features)
            .map(L.floosFeatureLabel).map(esc).join(" · ") + "</div>" +
          '<div class="muted small">' + (Number(card.attemptsLimit) === 0
            ? "محاولات مفتوحة في المرفوع" : "المحاولات في كل امتحان: " + (Number(card.attemptsLimit) || 1)) + "</div>" +
          '<div class="row" style="margin-top:10px">' +
          '<button type="button" data-floos-edit="' + card.id + '">تعديل</button>' +
          '<button type="button" class="secondary" data-floos-hide="' + card.id + '">' +
            (card.visible ? "اخفيها" : "اظهرها") + "</button>" +
          '<button type="button" class="danger narrow" data-floos-delete="' + card.id + '">حذف</button></div></div>';
      }).join("") + "</div>"
      : '<p class="muted">لسه مفيش بطاقات. اختار قالب من فوق، حط سعره، واحفظه.</p>';
    box.querySelectorAll("[data-floos-edit]").forEach(function (btn) {
      btn.onclick = function () {
        var card = floosCardsAdmin.find(function (c) { return c.id === btn.dataset.floosEdit; });
        if (!card) return;
        floosEditingCardId = card.id;
        $("floosCardFormTitle").textContent = "تعديل بطاقة «" + card.name + "»";
        $("floosCardCancelBtn").classList.remove("hidden");
        $("floosCardName").value = card.name || "";
        $("floosCardPrice").value = card.price == null ? "" : card.price;
        $("floosCardDesc").value = card.description || "";
        document.querySelectorAll("[data-floos-feature]").forEach(function (b) {
          b.checked = L.normalizeFloosFeatures(card.features).indexOf(b.dataset.floosFeature) >= 0;
        });
        setFloosAttemptsForm(card.attemptsLimit);
        $("floosCardVisible").checked = card.visible !== false;
        $("floosCardName").scrollIntoView({ behavior: "smooth", block: "center" });
      };
    });
    box.querySelectorAll("[data-floos-hide]").forEach(function (btn) {
      btn.onclick = async function () {
        var card = floosCardsAdmin.find(function (c) { return c.id === btn.dataset.floosHide; });
        btn.disabled = true;
        try {
          await db.collection("examAppFloosCards").doc(card.id).update({
            visible: !card.visible,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp(), updatedBy: admin.email
          });
          toast(card.visible ? "اتخفت البطاقة من الطلبة" : "البطاقة بقت ظاهرة للطلبة");
          await loadFloos();
        } catch (e) { btn.disabled = false; toast(floosRulesError(e), true); }
      };
    });
    box.querySelectorAll("[data-floos-delete]").forEach(function (btn) {
      btn.onclick = async function () {
        var card = floosCardsAdmin.find(function (c) { return c.id === btn.dataset.floosDelete; });
        if (!confirm("تحذف بطاقة «" + card.name + "»؟ اللي فعّلوها قبل كده تفعيلهم يفضل شغال، والبطاقة بس هتتشال من العرض.")) return;
        btn.disabled = true;
        try {
          await db.collection("examAppFloosCards").doc(card.id).delete();
          toast("اتحذفت البطاقة");
          await loadFloos();
        } catch (e) { btn.disabled = false; toast(floosRulesError(e), true); }
      };
    });
    var select = $("floosCodeCard");
    var current = select.value;
    select.innerHTML = floosCardsAdmin.length ? floosCardsAdmin.map(function (card) {
      return '<option value="' + card.id + '">' + esc(card.name) + " — " + esc(floosPriceAdmin(card)) + "</option>";
    }).join("") : '<option value="">اعمل بطاقة الأول</option>';
    if (current) select.value = current;
  }

  async function floosHash(code) {
    var buf = await crypto.subtle.digest("SHA-256",
      new TextEncoder().encode(L.normalizeFloosCode(code)));
    return Array.from(new Uint8Array(buf)).map(function (b) {
      return b.toString(16).padStart(2, "0");
    }).join("");
  }
  function floosRandomCode() {
    var bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return L.floosCodeFromBytes(bytes);
  }
  async function copyFloosText(text, okMsg) {
    try { await navigator.clipboard.writeText(text); toast(okMsg || "اتنسخ ✅"); }
    catch (e) {
      var ta = document.createElement("textarea");
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); toast(okMsg || "اتنسخ ✅"); }
      catch (e2) { toast("انسخه بنفسك: " + text, true); }
      ta.remove();
    }
  }
  async function generateFloosCodes(count, btn) {
    var card = floosCardsAdmin.find(function (c) { return c.id === $("floosCodeCard").value; });
    if (!card) return toast("اعمل بطاقة الأول وبعدين اعمل أرقامها السرية", true);
    var done = busyBtn(btn, "بنعمل الأرقام…");
    $("floosCodeStatus").textContent = "بنعمل " + count + " رقم سري لبطاقة «" + card.name + "»…";
    try {
      var made = [];
      for (var i = 0; i < count; i++) {
        var code = floosRandomCode(), hash = await floosHash(code);
        await db.collection("examAppFloosCodes").doc(hash).set({
          code: code, cardId: card.id, cardName: card.name,
          price: card.price == null ? null : Number(card.price),
          features: L.normalizeFloosFeatures(card.features),
          attemptsLimit: Number(card.attemptsLimit) || 0,
          status: "unused", revealed: true, boundUid: "", boundUniversityId: "",
          requestId: "", usedBy: "", usedName: "", usedUniversityId: "",
          createdAt: firebase.firestore.FieldValue.serverTimestamp(),
          createdBy: admin.email
        });
        made.push(L.formatFloosCode(code));
      }
      $("floosCodeStatus").textContent = "اتعمل " + made.length + " رقم سري لبطاقة «" + card.name + "»: " + made.join(" ، ");
      await copyFloosText(made.join("\n"), "اتعملت الأرقام واتنسخت ✅");
      await loadFloos();
    } catch (e) {
      $("floosCodeStatus").textContent = floosRulesError(e);
      toast(floosRulesError(e), true);
    } finally { done(); }
  }
  $("floosGenOneBtn").onclick = function () { generateFloosCodes(1, this); };
  $("floosGenTenBtn").onclick = function () { generateFloosCodes(10, this); };
  function renderFloosCodesAdmin() {
    var box = $("floosCodesList");
    var list = floosCodesAdmin.slice().sort(function (a, b) {
      var rank = { unused: 0, used: 1, revoked: 2 };
      return (rank[a.status] - rank[b.status]) ||
        (((b.createdAt && b.createdAt.seconds) || 0) - ((a.createdAt && a.createdAt.seconds) || 0));
    });
    box.innerHTML = list.length ? '<div class="floos-admin-grid">' + list.map(function (c) {
      var state = c.status === "used" ? '<span class="badge blocked">اتستخدم</span>'
        : c.status === "revoked" ? '<span class="badge blocked">ملغي</span>'
        : '<span class="badge published">لسه ما اتستخدمش</span>';
      return '<div class="floos-admin-item"><div class="floos-code-reveal" dir="ltr">' +
        esc(L.formatFloosCode(c.code || "")) + "</div>" +
        "<div><strong>" + esc(c.cardName || "بطاقة") + "</strong> " + state + "</div>" +
        '<div class="muted small">' + (c.boundUid ? "مربوط بطلب طالب" : "رقم يدوي") +
        (c.createdAt ? " · " + fmtDate(c.createdAt) : "") + "</div>" +
        (c.status === "used"
          ? '<div class="muted small">استخدمه ' + esc(c.usedName || "") + " · ID " +
            esc(c.usedUniversityId || "") + (c.usedAt ? " · " + fmtDate(c.usedAt) : "") + "</div>" : "") +
        '<div class="row" style="margin-top:10px">' +
        '<button type="button" class="secondary" data-floos-copy="' + esc(c.code || "") + '">انسخ الرقم</button>' +
        (c.status === "unused"
          ? '<button type="button" class="danger narrow" data-floos-code-delete="' + c.id + '">حذف</button>' : "") +
        "</div></div>";
    }).join("") + "</div>"
      : '<p class="muted">لسه مفيش أرقام سرية. اختار بطاقة ودوس «اعمل رقم سري واحد».</p>';
    box.querySelectorAll("[data-floos-copy]").forEach(function (btn) {
      btn.onclick = function () { copyFloosText(L.formatFloosCode(btn.dataset.floosCopy), "اتنسخ الرقم السري ✅"); };
    });
    box.querySelectorAll("[data-floos-code-delete]").forEach(function (btn) {
      btn.onclick = async function () {
        if (!confirm("تحذف الرقم السري ده؟ اللي معاه الرقم مش هيقدر يفعّل بيه.")) return;
        btn.disabled = true;
        try {
          await db.collection("examAppFloosCodes").doc(btn.dataset.floosCodeDelete).delete();
          toast("اتحذف الرقم السري");
          await loadFloos();
        } catch (e) { btn.disabled = false; toast(floosRulesError(e), true); }
      };
    });
  }

  async function ensureFloosRequestCode(req) {
    var secretRef = db.collection("examAppFloosRequestSecrets").doc(req.id);
    var existing = await secretRef.get();
    if (existing.exists) return existing.data();
    var code = floosRandomCode(), hash = await floosHash(code);
    var secret = {
      code: code, codeHash: hash, requestId: req.id, uid: req.uid, cardId: req.cardId,
      createdAt: firebase.firestore.FieldValue.serverTimestamp(), createdBy: admin.email
    };
    var batch = db.batch();
    batch.set(db.collection("examAppFloosCodes").doc(hash), {
      code: code, cardId: req.cardId, cardName: req.cardName,
      price: req.price == null ? null : Number(req.price),
      features: L.normalizeFloosFeatures(req.features),
      attemptsLimit: Number(req.attemptsLimit) || 0,
      status: "unused", revealed: false, boundUid: req.uid,
      boundUniversityId: String(req.universityId || ""), requestId: req.id,
      usedBy: "", usedName: "", usedUniversityId: "",
      createdAt: firebase.firestore.FieldValue.serverTimestamp(), createdBy: admin.email
    });
    batch.set(secretRef, secret);
    batch.update(db.collection("examAppFloosRequests").doc(req.id), {
      codeReady: true, updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    await batch.commit();
    return secret;
  }
  function renderFloosRequestsAdmin() {
    var box = $("floosRequestsList");
    var list = floosRequestsAdmin.slice().sort(function (a, b) {
      var rank = { pending: 0, approved: 1, rejected: 2 };
      return (rank[a.status] - rank[b.status]) ||
        (((b.createdAt && b.createdAt.seconds) || 0) - ((a.createdAt && a.createdAt.seconds) || 0));
    });
    box.innerHTML = list.length ? '<div class="floos-admin-grid">' + list.map(function (req) {
      var secret = floosSecretsAdmin[req.id];
      var code = req.status === "approved" && req.revealedCode ? req.revealedCode
        : secret && secret.code;
      var badge = req.status === "pending" ? '<span class="badge pending">⏳ مستني موافقتك</span>'
        : req.status === "approved" ? '<span class="badge published">✅ موافق — الرقم وصل للطالب</span>'
        : '<span class="badge blocked">❌ مرفوض</span>';
      return '<div class="floos-admin-item"><strong>' + esc(req.name || "طالب") + "</strong> " + badge +
        '<div class="muted small">🪪 ID الجامعة: ' + esc(req.universityId || "—") +
        " · LEVEL: " + esc(req.profileLevel || "—") + " · CGPA: " + esc(req.cgpa == null ? "—" : req.cgpa) +
        " · TPH: " + esc(req.tph == null ? "—" : req.tph) + " · " + esc(req.faculty || "") + "</div>" +
        "<div>البطاقة: <strong>" + esc(req.cardName || "") + "</strong> — " +
        esc(req.price == null ? "السعر لسه ما اتحددش" : Number(req.price).toLocaleString("ar-EG") + " جنيه") + "</div>" +
        '<div class="muted small">' + (req.createdAt ? fmtDate(req.createdAt) : "") + "</div>" +
        (code ? '<div class="floos-code-reveal" dir="ltr">' + esc(L.formatFloosCode(code)) + "</div>" +
          '<div class="muted small">' + (req.status === "pending"
            ? "الرقم ده ظاهر لك إنت بس لحد ما توافق." : "الرقم ده وصل للطالب جوه الموقع.") + "</div>" : "") +
        '<div class="row" style="margin-top:10px">' +
        (req.status === "pending"
          ? '<button type="button" class="gold" data-floos-approve="' + req.id + '">موافقة</button>' +
            '<button type="button" class="danger" data-floos-reject="' + req.id + '">رفض</button>' : "") +
        (code ? '<button type="button" class="secondary" data-floos-copy="' + esc(code) + '">انسخ الرقم</button>' : "") +
        "</div></div>";
    }).join("") + "</div>"
      : '<p class="muted">لسه مفيش طلبات تفعيل من الطلبة.</p>';
    box.querySelectorAll("[data-floos-copy]").forEach(function (btn) {
      btn.onclick = function () { copyFloosText(L.formatFloosCode(btn.dataset.floosCopy), "اتنسخ الرقم السري ✅"); };
    });
    box.querySelectorAll("[data-floos-approve]").forEach(function (btn) {
      btn.onclick = async function () {
        var req = floosRequestsAdmin.find(function (r) { return r.id === btn.dataset.floosApprove; });
        var done = busyBtn(btn, "بنوافق وبنبعت الرقم…");
        try {
          var secret = await ensureFloosRequestCode(req);
          var batch = db.batch();
          batch.update(db.collection("examAppFloosCodes").doc(secret.codeHash), { revealed: true });
          batch.update(db.collection("examAppFloosRequests").doc(req.id), {
            status: "approved", codeReady: true, revealedCode: secret.code,
            decidedAtMs: Date.now(), decidedBy: admin.email,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
          });
          await batch.commit();
          toast("اتكتبت الموافقة والرقم السري وصل للطالب جوه الموقع ✅");
          await loadFloos();
        } catch (e) { toast(floosRulesError(e), true); }
        finally { done(); }
      };
    });
    box.querySelectorAll("[data-floos-reject]").forEach(function (btn) {
      btn.onclick = async function () {
        var req = floosRequestsAdmin.find(function (r) { return r.id === btn.dataset.floosReject; });
        if (!confirm("ترفض طلب " + (req.name || "الطالب") + " لبطاقة «" + (req.cardName || "") + "»؟ الرقم السري هيتلغي والطالب يقدر يطلب تاني.")) return;
        var done = busyBtn(btn, "بنرفض…");
        try {
          var secret = floosSecretsAdmin[req.id];
          var batch = db.batch();
          batch.update(db.collection("examAppFloosRequests").doc(req.id), {
            status: "rejected", codeReady: false, revealedCode: "",
            decidedAtMs: Date.now(), decidedBy: admin.email,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
          });
          if (secret && secret.codeHash) {
            batch.update(db.collection("examAppFloosCodes").doc(secret.codeHash),
              { status: "revoked", revealed: false });
            batch.delete(db.collection("examAppFloosRequestSecrets").doc(req.id));
          }
          await batch.commit();
          toast("اترفض الطلب والرقم اتلغى");
          await loadFloos();
        } catch (e) { toast(floosRulesError(e), true); }
        finally { done(); }
      };
    });
  }

  function floosSameStudent(e, student) {
    return e.uid === student.uid ||
      (!!e.universityId && !!student.universityId &&
       String(e.universityId) === String(student.universityId));
  }
  async function setFloosEntitlement(student, card, active, btn, entIdOverride) {
    var done = busyBtn(btn, active ? "بنفعّل…" : "بنلغي التفعيل…");
    try {
      var entId = entIdOverride || student.uid + "_" + card.id;
      var nextEnt = {
        uid: student.uid, name: student.name || "", universityId: student.universityId || "",
        cardId: card.id, cardName: card.name,
        features: L.normalizeFloosFeatures(card.features),
        attemptsLimit: Number(card.attemptsLimit) || 0,
        active: active, source: "manual", codeHash: "",
        activatedAt: firebase.firestore.FieldValue.serverTimestamp(),
        activatedBy: admin.email,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      };
      var list = floosEntitlementsAdmin.filter(function (e) {
        return !(floosSameStudent(e, student) && e.cardId === card.id);
      }).concat([nextEnt]);
      var access = L.floosAccessFromEntitlements(list.filter(function (e) {
        return floosSameStudent(e, student);
      }));
      var batch = db.batch();
      batch.set(db.collection("examAppFloosEntitlements").doc(entId), nextEnt, { merge: true });
      var accessDoc = {
        uid: student.uid, name: student.name || "", universityId: student.universityId || "",
        features: access.features, cards: access.cards,
        attemptsLimit: access.attemptsLimit, lastCodeHash: "", healEntitlementId: "",
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      };
      batch.set(db.collection("examAppFloosAccess").doc(student.uid), accessDoc, { merge: true });
      /* الخلاصة برقم الجامعة كمان عشان تفضل شغالة لو الـuid اتغير */
      if (student.universityId && String(student.universityId) !== String(student.uid))
        batch.set(db.collection("examAppFloosAccess").doc(String(student.universityId)),
          accessDoc, { merge: true });
      await batch.commit();
      toast(active ? "اتفعّلت بطاقة «" + card.name + "» لـ" + student.name + " ✅"
        : "اتلغى تفعيل بطاقة «" + card.name + "» من " + student.name);
      await loadFloos();
    } catch (e) { toast(floosRulesError(e), true); }
    finally { done(); }
  }
  function renderFloosStudentsAdmin() {
    var box = $("floosStudentsList");
    var q = $("floosStudentSearch").value.trim();
    var list = students.filter(function (s) {
      return !q || String(s.name || "").indexOf(q) >= 0 ||
        String(s.universityId || "").indexOf(q) >= 0;
    }).slice(0, 100);
    box.innerHTML = list.length ? '<div class="floos-admin-grid">' + list.map(function (s) {
      var entsByCard = {};
      floosEntitlementsAdmin.filter(function (e) {
        return floosSameStudent(e, s);
      }).forEach(function (e) {
        var old = entsByCard[e.cardId];
        var t = e.updatedAt && e.updatedAt.seconds || 0;
        var ot = old && old.updatedAt && old.updatedAt.seconds || 0;
        if (!old || t > ot || (t === ot && e.active === true)) entsByCard[e.cardId] = e;
      });
      Object.keys(entsByCard).forEach(function (k) {
        if (entsByCard[k].active !== true) delete entsByCard[k];
      });
      var ents = Object.keys(entsByCard).map(function (k) { return entsByCard[k]; });
      return '<div class="floos-admin-item">' + studentAvatarHtml(s) +
        "<div><strong>" + esc(s.name || "طالب") + "</strong>" +
        '<div class="muted small">🪪 ID الجامعة: ' + esc(s.universityId || "—") + "</div>" +
        (ents.length ? ents.map(function (e) {
          return '<div>✅ ' + esc(e.cardName || e.cardId) +
            ' <button type="button" class="danger narrow" data-floos-revoke="' +
            esc(e.id) + '">الغي التفعيل</button></div>';
        }).join("") : '<div class="muted small">لسه ما فعّلش أي بطاقة</div>') +
        '<div class="row" style="margin-top:10px"><select data-floos-student-card="' + esc(s.uid) + '">' +
        floosCardsAdmin.map(function (card) {
          return '<option value="' + card.id + '">' + esc(card.name) + " — " + esc(floosPriceAdmin(card)) + "</option>";
        }).join("") + "</select>" +
        '<button type="button" data-floos-activate="' + esc(s.uid) + '">فعّل البطاقة دي له</button></div>' +
        "</div></div>";
    }).join("") + "</div>"
      : '<p class="muted">مفيش طلبة مطابقين.</p>';
    box.querySelectorAll("[data-floos-activate]").forEach(function (btn) {
      btn.onclick = function () {
        var student = students.find(function (s) { return s.uid === btn.dataset.floosActivate; });
        var select = box.querySelector('[data-floos-student-card="' + student.uid + '"]');
        var card = floosCardsAdmin.find(function (c) { return c.id === (select && select.value); });
        if (!card) return toast("اعمل بطاقة الأول", true);
        setFloosEntitlement(student, card, true, btn);
      };
    });
    box.querySelectorAll("[data-floos-revoke]").forEach(function (btn) {
      btn.onclick = function () {
        var ent = floosEntitlementsAdmin.find(function (e) {
          return e.id === btn.dataset.floosRevoke;
        });
        if (!ent) return;
        var student = students.find(function (s) { return floosSameStudent(ent, s); }) ||
          { uid: ent.uid, name: ent.name, universityId: ent.universityId };
        var card = floosCardsAdmin.find(function (c) { return c.id === ent.cardId; }) ||
          { id: ent.cardId, name: ent.cardName, features: ent.features,
            attemptsLimit: ent.attemptsLimit };
        if (!confirm("تلغي تفعيل بطاقة «" + card.name + "» من " + student.name + "؟ الخاصية هتتقفل عليه لما فلوس تكون شغالة.")) return;
        setFloosEntitlement(student, card, false, btn, ent.id);
      };
    });
  }
  $("floosStudentSearch").addEventListener("input", renderFloosStudentsAdmin);

  async function loadFloos() {
    renderFloosSettings();
    try {
      if (!students.length) await loadStudents();
      var snaps = await Promise.all([
        db.collection("examAppFloosCards").limit(100).get(),
        db.collection("examAppFloosCodes").limit(500).get(),
        db.collection("examAppFloosRequests").limit(500).get(),
        db.collection("examAppFloosRequestSecrets").limit(500).get(),
        db.collection("examAppFloosEntitlements").limit(1000).get()
      ]);
      floosCardsAdmin = snaps[0].docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
      floosCodesAdmin = snaps[1].docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
      floosRequestsAdmin = snaps[2].docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
      floosSecretsAdmin = {};
      snaps[3].docs.forEach(function (d) { floosSecretsAdmin[d.id] = d.data(); });
      floosEntitlementsAdmin = snaps[4].docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
      /* كل طلب مستني يتولّد له رقم سري يظهر لأحمد بس قبل الموافقة */
      var pending = floosRequestsAdmin.filter(function (r) {
        return r.status === "pending" && !floosSecretsAdmin[r.id];
      });
      for (var i = 0; i < pending.length; i++) {
        floosSecretsAdmin[pending[i].id] = await ensureFloosRequestCode(pending[i]);
        pending[i].codeReady = true;
      }
      if (pending.length) {
        var codeSnap = await db.collection("examAppFloosCodes").limit(500).get();
        floosCodesAdmin = codeSnap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
      }
      $("floosStatus").textContent = settings.floosEnabled
        ? "فلوس شغالة دلوقتي." : "فلوس مقفولة، والموقع مفتوح للكل. جهّز بطاقاتك وأسعارها وبعدين شغّلها.";
    } catch (e) {
      $("floosStatus").textContent = floosRulesError(e);
      $("floosCardsList").innerHTML = '<p class="muted">' + esc(floosRulesError(e)) + "</p>";
      $("floosRequestsList").innerHTML = '<p class="muted">الطلبات هتظهر هنا بعد نشر القواعد الجديدة.</p>';
      $("floosCodesList").innerHTML = '<p class="muted">الأرقام السرية هتظهر هنا بعد نشر القواعد الجديدة.</p>';
      $("floosStudentsList").innerHTML = '<p class="muted">تفعيلات الطلبة هتظهر هنا بعد نشر القواعد الجديدة.</p>';
      return;
    }
    renderFloosCardsAdmin();
    renderFloosRequestsAdmin();
    renderFloosCodesAdmin();
    renderFloosStudentsAdmin();
  }
  renderFloosPresets();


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
  function studentPhoto(s) {
    return (typeof s.photo === "string" && s.photo.indexOf("data:image/") === 0) ? s.photo : "";
  }
  function studentAvatarHtml(s, cls) {
    var ph = studentPhoto(s);
    return ph
      ? '<img class="avatar ' + (cls || "") + '" src="' + ph + '" alt="صورة ' + esc(s.name || "الطالب") + '" style="object-fit:cover">'
      : '<div class="avatar ' + (cls || "") + '" aria-hidden="true">' + esc((s.name || "ط").trim().charAt(0)) + "</div>";
  }
  function studentInfoLine(s) {
    return "ID الجامعة: " + esc(s.universityId || "—") +
      " · LEVEL: " + esc(s.profileLevel || s.level || "—") +
      " · CGPA: " + esc(s.cgpa === undefined || s.cgpa === "" ? "—" : s.cgpa) +
      " · TPH: " + esc(s.tph === undefined || s.tph === "" ? "—" : s.tph) +
      " · FACULTY: " + esc(s.faculty || "—");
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
      return '<div class="student-item">' + studentAvatarHtml(s) +
        "<div style=\"flex:1;text-align:right\"><strong>" + esc(s.name || "بدون اسم") + "</strong> " +
        '<span class="badge level">' + L.levelLabel(s.level) + "</span> " +
        (s.blocked ? '<span class="badge blocked">محظور</span>' : '<span class="badge published">شغال</span>') +
        '<div class="muted small">' + studentInfoLine(s) + "</div></div>" +
        '<button data-student="' + s.uid + '">كل معلوماته</button></div>';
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
    var myExams = [], myResults = [], myCards = [], myRequests = [], myAttempts = [], myMistakes = [];
    var uni = String(s.universityId || "");
    async function qDocs(q) {
      try { var snap = await q.get(); return snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }); }
      catch (e) { return []; }
    }
    function dedupe(list) {
      var seen = {}; return list.filter(function (x) { if (seen[x.id]) return false; seen[x.id] = 1; return true; });
    }
    var loads = await Promise.all([
      qDocs(db.collection("examAppExams").where("createdBy", "==", uid).limit(100)),
      uni ? qDocs(db.collection("examAppExams").where("createdByUniversityId", "==", uni).limit(100)) : [],
      qDocs(db.collection("examAppResults").where("studentUid", "==", uid).limit(200)),
      qDocs(db.collection("examAppFloosEntitlements").where("uid", "==", uid).limit(100)),
      uni ? qDocs(db.collection("examAppFloosEntitlements").where("universityId", "==", uni).limit(100)) : [],
      qDocs(db.collection("examAppFloosRequests").where("uid", "==", uid).limit(100)),
      uni ? qDocs(db.collection("examAppFloosRequests").where("universityId", "==", uni).limit(100)) : [],
      qDocs(db.collection("examAppExamAttempts").where("studentUid", "==", uid).limit(200))
    ]);
    myExams = sortDesc(dedupe(loads[0].concat(loads[1])));
    myResults = sortDesc(loads[2]);
    myCards = dedupe(loads[3].concat(loads[4]));
    myRequests = sortDesc(dedupe(loads[5].concat(loads[6])));
    myAttempts = sortDesc(loads[7]);
    /* ملفات الأخطاء: بتتحسب من نتايجه ومفتاح الإجابات، عرض للإدارة بس */
    for (var ri = 0; ri < Math.min(myResults.length, 50); ri++) {
      var r0 = myResults[ri];
      try {
        var pair = await Promise.all([getExam(r0.examId), getKey(r0.examId)]);
        var ex0 = pair[0], key0 = pair[1];
        if (!ex0 || !Array.isArray(ex0.questions) || !key0) continue;
        L.repairResultAnswers(r0, ex0.questions);
        var g0 = ExamParser.gradeAnswers(ex0.questions, r0.answers || [], key0, r0.questionIndices);
        var idxs = (Array.isArray(r0.questionIndices) && r0.questionIndices.length)
          ? r0.questionIndices : ex0.questions.map(function (q, i) { return i; });
        var wrong = idxs.filter(function (i) {
          var d = g0.details[i]; return d && !d.essay && !d.skipped && !d.ok;
        }).map(function (i) {
          var q = ex0.questions[i], d = g0.details[i];
          function ch(ci) { return (ci != null && ci >= 0 && q.choices && q.choices[ci] != null)
            ? "abcdefgh"[ci] + ". " + q.choices[ci] : "من غير إجابة"; }
          return { n: q.number || i + 1, text: q.text || "", chosen: ch(d.chosen), correct: ch(d.correct) };
        });
        var essayAns = idxs.filter(function (i) {
          return ex0.questions[i] && ex0.questions[i].type === "essay" &&
            (r0.answers || [])[i] !== "\u0000__not_selected__";
        }).map(function (i) {
          return { n: ex0.questions[i].number || i + 1, text: ex0.questions[i].text || "",
            answer: String((r0.answers || [])[i] || "— ما جاوبش —") };
        });
        if (wrong.length || essayAns.length)
          myMistakes.push({ title: r0.examTitle || ex0.title || "امتحان", at: r0.createdAt, wrong: wrong, essay: essayAns });
      } catch (e) { /* نتيجة واحدة ما توقفش الباقي */ }
    }
    await recalcResults(myResults);
    var activeCards = myCards.filter(function (c) { return c.active === true; });
    var pendingReqs = myRequests.filter(function (r) { return r.status === "pending"; });
    var mistakeCount = myMistakes.reduce(function (a, m) { return a + m.wrong.length; }, 0);

    $("studentDetail").innerHTML =
      '<div class="card"><h2>حساب ' + esc(s.name || "") + "</h2>" +
      '<section class="card student-profile" dir="ltr" style="margin:12px 0">' +
      '<div class="profile-head">' + studentAvatarHtml(s, "profile-photo") +
      '<div class="profile-id"><strong>' + esc(s.name || "بدون اسم") + "</strong>" +
      '<div class="muted small">🪪 ' + esc(s.universityId || "—") + "</div>" +
      '<span class="badge level">' + L.levelLabel(s.level) + "</span> " +
      (s.blocked ? '<span class="badge blocked">محظور</span>' : '<span class="badge published">شغال</span>') +
      "</div></div>" +
      '<div class="profile-stats">' +
      "<div><b>" + esc(s.profileLevel || s.level || "—") + "</b><small>LEVEL</small></div>" +
      "<div><b>" + esc(s.cgpa === undefined || s.cgpa === "" ? "—" : s.cgpa) + "</b><small>CGPA</small></div>" +
      "<div><b>" + esc(s.tph === undefined || s.tph === "" ? "—" : s.tph) + "</b><small>TPH</small></div></div>" +
      '<h3 class="profile-about">ABOUT ME</h3>' +
      "<p>FACULTY: <b>" + esc(s.faculty || "—") + "</b></p>" +
      "<p>YEAR: <b>" + L.levelLabel(s.level) + "</b></p>" +
      '<p>STATUS: <span class="status-dot"></span> ' + (s.blocked ? "Blocked" : "Regular") + "</p>" +
      (studentPhoto(s) ? "" : '<p class="muted small" dir="rtl">لسه ما حطش صورة، أو صورته محفوظة على جهازه بس ولسه ما اتزامنتش.</p>') +
      "</section>" +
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
            ? '<span class="badge published">' + r.grade + " من " + r.totalQuestions + " (" + r.percent + "٪)</span>" +
              (r.essayTotal ? ' <span class="badge">درجة المقال: ' +
                (r.essayGrade != null ? r.essayGrade : "—") + " من " + r.essayTotal + "</span>" : "")
            : '<span class="badge pending">قيد المراجعة</span>' +
              (r.essayTotal ? ' <span class="badge">درجة المقال: قيد المراجعة</span>' : "")) + "</div>";
      }).join("") : '<p class="muted">لسه مفيش نتائج.</p>') +
      '<h2 style="margin-top:24px">✅ التأكد من بياناته عندك</h2>' +
      '<p class="muted small">دي صفحة عرض للإدارة بس، مش دخول بحسابه ومفيش كلمات سر. ' +
      "الملف: " + (s.name && s.universityId ? "موجود ✅" : "ناقص ⚠️") +
      " · الصورة: " + (studentPhoto(s) ? "موجودة ✅" : "مش موجودة") +
      " · الكلية: " + esc(s.faculty || "—") +
      " · امتحاناته المرفوعة: " + myExams.length +
      " · محاولاته ونتايجه: " + myResults.length +
      " · أخطاؤه: " + mistakeCount +
      " · بطاقات مفعّلة: " + activeCards.length +
      " · طلبات مستنية: " + pendingReqs.length + "</p>" +
      '<h2 style="margin-top:24px">💳 بطاقاته وطلباته</h2>' +
      (myCards.length ? myCards.map(function (c) {
        return '<div class="result-item"><div><strong>' + esc(c.cardName || c.cardId) + "</strong>" +
          '<div class="muted small">' + fmtDate(c.updatedAt || c.activatedAt) + "</div></div>" +
          (c.active === true ? '<span class="badge published">مفعّلة ✅</span>'
            : '<span class="badge blocked">مش مفعّلة</span>') + "</div>";
      }).join("") : '<p class="muted">لسه ما فعّلش أي بطاقة.</p>') +
      (myRequests.length ? myRequests.map(function (r) {
        var st = r.status === "approved" ? "✅ موافق" : r.status === "rejected" ? "❌ مرفوض" : "⏳ مستني موافقتك";
        return '<div class="result-item"><div><strong>طلب ' + esc(r.cardName || r.cardId) + "</strong>" +
          '<div class="muted small">' + fmtDate(r.createdAt) + " · السعر وقت الطلب: " +
          esc(r.price == null ? "—" : r.price) + '</div></div><span class="badge">' + st + "</span></div>";
      }).join("") : '<p class="muted">مفيش طلبات بطاقات منه.</p>') +
      '<h2 style="margin-top:24px">📋 ملفات أخطائه (' + mistakeCount + " غلطة)</h2>" +
      (myMistakes.length ? myMistakes.map(function (m) {
        return '<div class="card" style="margin:10px 0"><strong>' + esc(m.title) + "</strong>" +
          '<div class="muted small">' + fmtDate(m.at) + "</div>" +
          m.wrong.map(function (w) {
            return '<div style="margin-top:8px"><strong>سؤال ' + esc(w.n) + ":</strong> " + esc(w.text) +
              '<div class="muted small">إجابته: ' + esc(w.chosen) + " · الصح: " + esc(w.correct) + "</div></div>";
          }).join("") +
          m.essay.map(function (w) {
            return '<div style="margin-top:8px"><strong>مقالي ' + esc(w.n) + ":</strong> " + esc(w.text) +
              '<div style="white-space:pre-wrap;background:#fff;border:1px solid #ddd;border-radius:8px;padding:8px;margin-top:4px">' +
              esc(w.answer) + "</div></div>";
          }).join("") + "</div>";
      }).join("") : '<p class="muted">مفيش أخطاء محسوبة له لحد دلوقتي.</p>') +
      (myAttempts.length ? '<h2 style="margin-top:24px">محاولات الامتحانات الإجبارية (' +
        myAttempts.length + ")</h2>" + myAttempts.map(function (a) {
          return '<div class="result-item"><div><strong>' + esc(a.examTitle || a.examId || "امتحان") +
            '</strong><div class="muted small">محاولة ' + esc(a.attemptNumber || 1) + " · " +
            fmtDate(a.createdAt || a.startedAt) + '</div></div><span class="badge">' +
            esc(a.status || "—") + "</span></div>";
        }).join("") : "") +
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
      await loadStudents(true);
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
    renderMandatoryStudentOptions();
  }
  function renderMandatoryStudentOptions() {
    var box = $("mandatoryTargetStudents");
    if (!box) return;
    var selected = Array.from(box.selectedOptions || []).map(function (o) { return o.value; });
    var q = ($("mandatoryStudentSearch").value || "").trim();
    box.innerHTML = students.filter(function (s) {
      return !q || String(s.name || "").indexOf(q) >= 0 ||
        String(s.universityId || "").indexOf(q) >= 0;
    }).map(function (s) {
      return '<option value="' + s.uid + '"' +
        (selected.indexOf(s.uid) >= 0 ? " selected" : "") + ">" +
        esc(s.name || "طالب") + " — " + L.levelLabel(s.level) +
        " — ID " + esc(s.universityId || "") + "</option>";
    }).join("");
  }
  $("mandatoryStudentSearch").oninput = renderMandatoryStudentOptions;
  $("mandatoryTargetType").onchange = function () {
    $("mandatoryLevelRow").classList.toggle("hidden", this.value !== "level");
    $("mandatoryStudentsRow").classList.toggle("hidden", this.value !== "students");
    if (this.value === "students") { loadStudents(); }
  };
  async function sendMessage(targetType, student, text, delayMinutes) {
    var delay = Math.min(10080, Math.max(0, Number(delayMinutes) || 0));
    await db.collection("examAppMessages").add({
      targetType: targetType,
      targetUid: targetType === "student" ? student.uid : null,
      targetName: targetType === "student" ? (student.name || "") : "كل الطلبة",
      text: text.slice(0, 1000),
      scheduledAtMs: delay > 0 ? Date.now() + delay * 60000 : 0,
      createdBy: admin.email,
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    toast(delay > 0 ? "اتجدولت الرسالة تظهر بعد " + delay + " دقيقة"
      : targetType === "all" ? "اتبعتت الرسالة لكل الطلبة" : "اتبعتت الرسالة الخاصة");
    loadMessages(true);
  }
  $("sendMsgBtn").onclick = async function () {
    var text = $("msgText").value.trim();
    if (!text) return toast("اكتب الرسالة الأول", true);
    var target = $("msgTarget").value;
    this.disabled = true;
    try {
      var delay = Number($("msgDelay").value) || 0;
      if (target === "all") await sendMessage("all", null, text, delay);
      else {
        var s = students.find(function (x) { return x.uid === target; });
        if (!s) return toast("اختار الطالب الأول", true);
        await sendMessage("student", s, text, delay);
      }
      $("msgText").value = ""; $("msgDelay").value = "0";
    } catch (e) {
      toast("معرفناش نبعت الرسالة. اتأكد إن قواعد Firestore الجديدة منشورة.", true);
    } finally { this.disabled = false; }
  };
  async function loadMessages() {
    loadSuggestions();
    try {
      var both = await Promise.all([
        db.collection("examAppMessages").limit(100).get(),
        db.collection("examAppSettings").doc("global").get()
          .catch(function () { return null; })
      ]);
      var snap = both[0];
      var list = sortDesc(snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }));
      if (both[1]) settings = L.normalizeSettings(both[1].exists ? both[1].data() : null);
      var broadcastRow = settings.broadcastMessage
        ? '<div class="message-item"><div><span class="badge level">رسالة عامة ثابتة</span>' +
          "<div style=\"margin-top:8px\">" + esc(settings.broadcastMessage) + "</div>" +
          '<div class="muted small">دي من إعدادات التحكم، وحذفها يشيلها من عند الطلبة فورًا</div></div>' +
          '<button class="danger narrow" data-delete-broadcast="1">حذف</button></div>'
        : "";
      $("adminMessagesList").innerHTML = broadcastRow + (list.length ? list.map(function (m) {
        return '<div class="message-item"><div><span class="badge ' +
          (m.targetType === "all" ? "level" : "live") + '">' +
          (m.targetType === "all" ? "لكل الطلبة" : "خاصة لـ" + esc(m.targetName || "طالب")) + "</span>" +
          "<div style=\"margin-top:8px\">" + esc(m.text) + "</div>" +
          '<div class="muted small">' + fmtDate(m.createdAt) +
          (Number(m.scheduledAtMs) > Date.now()
            ? " · هتظهر " + fmtDate(new Date(Number(m.scheduledAtMs))) : "") +
          '</div></div>' +
          '<button class="danger narrow" data-delete-msg="' + m.id + '">حذف</button></div>';
      }).join("") : (broadcastRow ? "" : '<p class="muted">لسه ما بعتش رسائل.</p>'));
      $("adminMessagesList").querySelectorAll("[data-delete-msg]").forEach(function (btn) {
        btn.onclick = async function () {
          if (!confirm("تحذف الرسالة دي من عند الطلبة؟")) return;
          btn.disabled = true;
          try {
            await db.collection("examAppMessages").doc(btn.dataset.deleteMsg).delete();
            toast("اتحذفت الرسالة من عند الطلبة");
            await loadMessages(true);
          } catch (e) {
            btn.disabled = false;
            toast("معرفناش نحذف الرسالة، فلسه ظاهرة عند الطلبة. اتأكد من النت والقواعد.", true);
          }
        };
      });
      $("adminMessagesList").querySelectorAll("[data-delete-broadcast]").forEach(function (btn) {
        btn.onclick = async function () {
          if (!confirm("تحذف الرسالة العامة الثابتة من عند كل الطلبة؟")) return;
          btn.disabled = true;
          try {
            await loadSettings(true);
            var next = Object.assign({}, settings, { broadcastMessage: "" });
            await saveSettings(next, "اتحذفت الرسالة العامة من عند الطلبة");
            $("setBroadcast").value = "";
            await loadMessages(true);
          } catch (e) {
            btn.disabled = false;
            toast("معرفناش نحذف الرسالة العامة، فلسه ظاهرة عند الطلبة.", true);
          }
        };
      });
    } catch (e) {
      $("adminMessagesList").innerHTML = '<p class="muted">معرفناش نحمّل الرسائل.</p>';
    }
  }

  /* ---------- اقتراحات وطلبات تطوير الطلبة ----------
     الطالب يبعت من صفحة «اقتراح عمل للمطور»، وأحمد يرد بـ«موافق»
     أو «رفض» ورد اختياري، فيظهر للطالب في الشات بتاعه. */
  function suggestionStatusBadge(status) {
    if (status === "approved") return '<span class="badge published">✅ موافق</span>';
    if (status === "rejected") return '<span class="badge blocked">❌ مرفوض</span>';
    return '<span class="badge level">⏳ مستني قرارك</span>';
  }
  async function loadSuggestions() {
    var box = $("adminSuggestionsList");
    if (!box) return;
    try {
      if (!students.length) await loadStudents();
      var snap = await db.collection("examAppSuggestions").limit(200).get();
      var list = sortDesc(snap.docs.map(function (d) {
        return Object.assign({ id: d.id }, d.data());
      }));
      box.innerHTML = list.length ? list.map(function (s) {
        var stu = students.find(function (x) { return x.uid === s.studentUid; }) ||
          { name: s.studentName, universityId: s.universityId, level: s.level };
        return '<div class="message-item suggestion-item">' + studentAvatarHtml(stu) +
          '<div style="flex:1;min-width:0"><strong>' + esc(stu.name || s.studentName || "طالب") +
          "</strong> " + suggestionStatusBadge(s.status) +
          '<div class="muted small">🪪 ID الجامعة: ' + esc(stu.universityId || s.universityId || "—") +
          " · " + L.levelLabel(stu.level || s.level) + " · " + fmtDate(s.createdAt) + "</div>" +
          '<div style="margin-top:8px;white-space:pre-wrap">' + esc(s.text) + "</div>" +
          (s.replyText
            ? '<div class="muted small" style="margin-top:6px">ردك: ' + esc(s.replyText) + "</div>"
            : "") +
          '<div class="suggestion-reply-row">' +
          '<textarea maxlength="1000" placeholder="اكتب ردك للطالب (اختياري)" data-suggestion-reply="' +
          s.id + '">' + esc(s.replyText || "") + "</textarea>" +
          '<button type="button" data-suggestion-approve="' + s.id + '">✅ موافق</button>' +
          '<button type="button" class="danger" data-suggestion-reject="' + s.id + '">❌ رفض</button>' +
          '<button type="button" class="ghost narrow" data-suggestion-delete="' + s.id + '">حذف</button>' +
          "</div></div></div>";
      }).join("") : '<p class="muted">لسه ما فيش اقتراحات أو طلبات تطوير من الطلبة.</p>';
      function decide(id, status, btn) {
        var replyBox = box.querySelector('[data-suggestion-reply="' + id + '"]');
        var reply = replyBox ? replyBox.value.trim().slice(0, 1000) : "";
        btn.disabled = true;
        db.collection("examAppSuggestions").doc(id).update({
          status: status,
          replyText: reply,
          repliedAtMs: Date.now(),
          repliedBy: admin.email
        }).then(function () {
          toast(status === "approved" ? "اتكتب «موافق» ووصل للطالب" : "اتكتب «رفض» ووصل للطالب");
          loadSuggestions(true);
        }).catch(function () {
          btn.disabled = false;
          toast("معرفناش نحفظ القرار. اتأكد إن قواعد Firestore الجديدة منشورة.", true);
        });
      }
      box.querySelectorAll("[data-suggestion-approve]").forEach(function (btn) {
        btn.onclick = function () { decide(btn.dataset.suggestionApprove, "approved", btn); };
      });
      box.querySelectorAll("[data-suggestion-reject]").forEach(function (btn) {
        btn.onclick = function () { decide(btn.dataset.suggestionReject, "rejected", btn); };
      });
      box.querySelectorAll("[data-suggestion-delete]").forEach(function (btn) {
        btn.onclick = async function () {
          if (!confirm("تحذف الطلب ده؟")) return;
          btn.disabled = true;
          try {
            await db.collection("examAppSuggestions").doc(btn.dataset.suggestionDelete).delete();
            toast("اتحذف الطلب");
            loadSuggestions(true);
          } catch (e) {
            btn.disabled = false;
            toast("معرفناش نحذف الطلب.", true);
          }
        };
      });
    } catch (e) {
      box.innerHTML = '<p class="muted">معرفناش نحمّل الاقتراحات. ' +
        "اتأكد إن قواعد Firestore الجديدة منشورة.</p>";
    }
  }

  /* ---------- النتائج والدرجات ---------- */
  async function getKey(examId) {
    if (keyCache[examId]) return keyCache[examId];
    var doc = await db.collection("examAppAnswerKeys").doc(examId).get();
    keyCache[examId] = doc.exists ? doc.data().correct : null;
    return keyCache[examId];
  }
  var examCacheById = {};
  async function getExam(examId) {
    if (examCacheById[examId]) return examCacheById[examId];
    var doc = await db.collection("examAppExams").doc(examId).get();
    examCacheById[examId] = doc.exists ? doc.data() : null;
    return examCacheById[examId];
  }
  async function graded(result) {
    var pair = await Promise.all([getKey(result.examId), getExam(result.examId)]);
    var key = pair[0];
    if (!key) return null;
    var exam = pair[1];
    var questions = exam && Array.isArray(exam.questions)
      ? exam.questions : key.map(function () { return {}; });
    L.repairResultAnswers(result, questions);
    var g = ExamParser.gradeAnswers(questions, result.answers, key, result.questionIndices);
    /* نتيجة قديمة درجتها غلط: صححها واحفظ التصحيح تلقائيًا
       (من غير لمس الحالة/النشر/درجة المقال) */
    if (result.id && (result.__answersRepaired || result.grade !== g.score ||
        result.percent !== g.percent || result.objectiveTotal !== g.total)) {
      result.grade = g.score; result.percent = g.percent;
      result.objectiveTotal = g.total; result.details = g.details;
      try {
        await db.collection("examAppResults").doc(result.id).update({
          grade: g.score, percent: g.percent, objectiveTotal: g.total,
          details: g.details, answers: result.answers, answersAligned: true
        });
        result.__answersRepaired = false;
      } catch (e) { /* العرض مصحح حتى لو الحفظ اترفض */ }
    }
    return g;
  }
  async function recalcResults(list) {
    await Promise.all((list || []).map(function (r) {
      return graded(r).catch(function () { return null; });
    }));
  }
  function essayBlockHtml(result, exam) {
    L.repairResultAnswers(result, exam && exam.questions);
    if (!exam || !L.essayCount(exam.questions)) return "";
    var items = exam.questions.map(function (q, i) {
      if (q.type !== "essay") return "";
      if ((result.answers || [])[i] === "\u0000__not_selected__") return "";
      return '<div class="muted small" style="margin-top:8px"><strong>مقالي ' +
        (q.number || i + 1) + ":</strong> " + esc(q.text) +
        '<div style="white-space:pre-wrap;background:#fff;border:1px solid #ddd;border-radius:8px;padding:8px;margin-top:4px">' +
        esc((result.answers || [])[i] || "— ما جاوبش —") + "</div></div>";
    }).join("");
    if (!items) return "";
    var essayMax = result.essayTotal != null ? result.essayTotal
      : L.essayTotalMarks(exam.questions);
    return items + '<label style="display:block;margin-top:10px">درجة المقال لوحدها ' +
      "(من " + essayMax + ')</label>' +
      '<input class="essay-grade-input" type="number" min="0" step="0.5" max="' +
      essayMax + '" data-essay-grade="' + result.id +
      '" placeholder="درجة المقال">';
  }
  function studentMeta(r) {
    return "ID الجامعة: " + esc(r.universityId) +
      (r.level ? " · " + L.levelLabel(r.level) : "") + " · " + esc(r.examTitle) + " · " + fmtDate(r.createdAt);
  }

  async function loadPending() {
    try {
      var snap = await db.collection("examAppResults").where("status", "==", "pending").limit(200).get();
      var results = sortDesc(snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }));
      if (!results.length) {
        $("pendingList").innerHTML = '<p class="muted">مفيش نتائج مستنية موافقتك دلوقتي.</p>';
        return;
      }
      var rows = await Promise.all(results.map(async function (r) {
        var pair = await Promise.all([graded(r), getExam(r.examId)]);
        var g = pair[0], examForEssay = pair[1];
        return ('<div class="result-item"><div><strong>' + esc(r.studentName) + "</strong>" +
          '<div class="muted small">' + studentMeta(r) + "</div>" +
          (g ? '<div>الدرجة عندك: <strong>' + g.score + " من " + g.total + " (" + g.percent + "٪)</strong></div>"
             : '<div class="muted">مفتاح إجابات الامتحان مش موجود</div>') +
          essayBlockHtml(r, examForEssay) +
          '</div><div class="row" style="flex:0 0 auto">' +
          '<button data-approve="' + r.id + '"' + (g ? "" : " disabled") + ">" + (g && g.essayTotal > 0 ? "حفظ درجة المقال" : "اعتماد النتيجة (اختياري)") + "</button>" +
          '<button class="danger narrow" data-delete-result="' + r.id + '">حذف</button></div></div>');
      }));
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
    if (!result) return toast("النتيجة دي مش موجودة، حدّث القائمة وجرّب تاني", true);
    var doneBtn = busyBtn(btn, "بننشر الدرجة…");
    try {
      var g = await graded(result);
      if (!g) throw new Error("no-key");
      var essayGrade = null;
      if (g.essayTotal > 0) {
        var input = document.querySelector('[data-essay-grade="' + result.id + '"]');
        essayGrade = input && input.value !== "" ? Number(input.value) : NaN;
        if (!Number.isFinite(essayGrade) || essayGrade < 0 || essayGrade > g.essayTotal) {
          doneBtn();
          return toast("اكتب درجة المقال لوحدها من 0 لـ " + g.essayTotal + " قبل النشر", true);
        }
      }
      var publishData = {
        status: "published", published: true, grade: g.score, percent: g.percent,
        objectiveTotal: g.total, essayGrade: essayGrade, essayTotal: g.essayTotal,
        details: g.details,
        publishedAt: firebase.firestore.FieldValue.serverTimestamp(),
        publishedBy: admin.email
      };
      try {
        await withTimeout(db.collection("examAppResults").doc(result.id).update(publishData), 20000);
      } catch (pubErr) {
        if (!/permission-denied/i.test(String(pubErr && (pubErr.code || pubErr.message)))) throw pubErr;
        /* قواعد قديمة ما تعرفش الحقول الجديدة: انشر الأساسي بس */
        var basic = { status: "published", published: true, grade: g.score,
          percent: g.percent, details: g.details,
          publishedAt: firebase.firestore.FieldValue.serverTimestamp(),
          publishedBy: admin.email };
        await withTimeout(db.collection("examAppResults").doc(result.id).update(basic), 20000);
        toast("اتنشرت الدرجة، بس درجة المقال محتاجة نشر قواعد Firestore الجديدة", true);
      }
      toast("اتحفظت نتيجة " + result.studentName + " (الدرجة ظاهرة للطالب على طول أصلًا)");
      loadPending(true); loadAll(true);
    } catch (e) {
      toast(publishError(e, "الدرجة"), true);
    } finally { doneBtn(); }
  }

  function bindDeleteResults(container) {
    container.querySelectorAll("[data-delete-result]").forEach(function (btn) {
      btn.onclick = async function () {
        if (!confirm("تحذف النتيجة دي نهائيًا؟")) return;
        await db.collection("examAppResults").doc(btn.dataset.deleteResult).delete();
        toast("اتحذفت النتيجة");
        loadPending(true); loadAll(true);
      };
    });
  }

  async function loadAll() {
    try {
      var snap = await db.collection("examAppResults").limit(200).get();
      resultsCache = sortDesc(snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }));
      await recalcResults(resultsCache);
      $("allList").innerHTML = resultsCache.length ? resultsCache.map(function (r) {
        return '<div class="result-item"><div><strong>' + esc(r.studentName) + "</strong>" +
          '<div class="muted small">' + studentMeta(r) + "</div></div>" +
          (r.published
            ? '<span class="badge published">' + r.grade + " من " +
              (r.objectiveTotal || r.totalQuestions) + " (" + r.percent + "٪)</span>" +
              (r.essayTotal ? ' <span class="badge">درجة المقال: ' +
                (r.essayGrade != null ? r.essayGrade : "—") + " من " + r.essayTotal + "</span>" : "")
            : '<span class="badge pending">قيد المراجعة</span>') +
          '<button class="danger narrow" data-delete-result="' + r.id + '">حذف</button></div>';
      }).join("") : '<p class="muted">لسه مفيش نتائج.</p>';
      bindDeleteResults($("allList"));
      renderStats();
    } catch (e) {
      $("allList").innerHTML = '<p class="muted">معرفناش نحمّل النتائج.</p>';
    }
  }

  /* ---------- روابط صوتية: تظهر للطلبة كصوت بس ---------- */
  var AUDIO_KIND_LABELS = { audio: "صوت مباشر", youtube: "يوتيوب — صوت بس", facebook: "فيسبوك — صوت بس" };
  $("addAudioBtn").onclick = async function () {
    var title = $("audioTitle").value.trim();
    var url = $("audioUrl").value.trim();
    var err = L.validateAudioLink(title, url);
    if (err) return toast(err, true);
    var info = L.classifyAudioLink(url);
    var doneAudio = busyBtn(this, "بننشر الرابط…");
    try {
      await withTimeout(db.collection("examAppAudioLinks").add({
        title: title.slice(0, 80),
        url: info.url.slice(0, 1000),
        kind: info.kind,
        createdBy: admin.email,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      }), 20000);
      $("audioTitle").value = ""; $("audioUrl").value = "";
      toast("اتنشر الرابط الصوتي عند الطلبة");
      loadAudioLinks(true);
    } catch (e) {
      toast(publishError(e, "الرابط"), true);
    } finally { doneAudio(); }
  };
  async function loadAudioLinks() {
    try {
      var snap = await db.collection("examAppAudioLinks").orderBy("createdAt", "desc").limit(100).get();
      var list = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
      $("adminAudioList").innerHTML = list.length ? list.map(function (item) {
        return '<div class="audio-item"><div class="audio-icon" aria-hidden="true">🎧</div>' +
          '<div class="audio-body"><strong>' + esc(item.title || "صوتيات") + "</strong> " +
          '<span class="badge level">' + esc(AUDIO_KIND_LABELS[item.kind] || item.kind || "") + "</span>" +
          '<div class="muted small" dir="ltr" style="text-align:right">' + esc(item.url || "") + "</div>" +
          '<div class="muted small">' + fmtDate(item.createdAt) + "</div></div>" +
          '<button class="danger narrow" data-delete-audio="' + item.id + '">حذف</button></div>';
      }).join("") : '<p class="muted">لسه ما نشرت روابط صوتية.</p>';
      $("adminAudioList").querySelectorAll("[data-delete-audio]").forEach(function (btn) {
        btn.onclick = async function () {
          if (!confirm("تحذف الرابط الصوتي ده من عند الطلبة؟")) return;
          await db.collection("examAppAudioLinks").doc(btn.dataset.deleteAudio).delete();
          toast("اتحذف الرابط الصوتي");
          loadAudioLinks(true);
        };
      });
    } catch (e) {
      $("adminAudioList").innerHTML = '<p class="muted">معرفناش نحمّل الروابط الصوتية. اتأكد إن قواعد Firestore الجديدة منشورة.</p>';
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
        loadExams(true);
        if (after) after();
      };
    });
  }
  /* ---------- امتحان إجباري: رفع ملف + مدة ثابتة + استهداف + جدولة ---------- */
  document.querySelectorAll('input[name="mandatoryCountMode"]').forEach(function (r) {
    r.onchange = function () {
      var mode = document.querySelector('input[name="mandatoryCountMode"]:checked');
      $("mandatoryCountRow").classList.toggle("hidden", !mode || mode.value !== "first");
    };
  });
  $("publishMandatoryBtn").onclick = async function () {
    var title = L.clampText($("mandatoryTitle").value, 160, "");
    var duration = Number($("mandatoryDuration").value);
    var attempts = Number($("mandatoryAttempts").value);
    var delay = Math.min(10080, Math.max(0, Number($("mandatoryDelay").value) || 0));
    var opensAtMs = $("mandatoryOpensAt").value
      ? new Date($("mandatoryOpensAt").value).getTime() || 0 : 0;
    var closesAtMs = $("mandatoryClosesAt").value
      ? new Date($("mandatoryClosesAt").value).getTime() || 0 : 0;
    var targetType = $("mandatoryTargetType").value;
    var targetLevel = targetType === "level" ? Number($("mandatoryTargetLevel").value) : null;
    var targetIds = targetType === "students"
      ? Array.from($("mandatoryTargetStudents").selectedOptions).map(function (o) { return o.value; })
      : [];
    var file = $("mandatoryFile").files && $("mandatoryFile").files[0];
    if (!admin) { $("mandatoryStatus").textContent = "سجّل دخول الأدمن الأول"; return toast("سجّل دخول الأدمن الأول", true); }
    if (!file && !$("mandatoryPaste").value.trim()) {
      $("mandatoryStatus").textContent = "اختار ملف أسئلة أو الصق الأسئلة الأول";
      return toast("اختار ملف أسئلة أو الصق الأسئلة الأول", true);
    }
    if (targetType === "students" && !targetIds.length) {
      $("mandatoryStatus").textContent = "اختار طالب واحد على الأقل للامتحان الإجباري";
      return toast("اختار طالب واحد على الأقل للامتحان الإجباري", true);
    }
    var err = L.validateMandatoryExam(title, duration, 1, attempts) ||
      L.validateMandatoryWindow(opensAtMs, closesAtMs);
    if (err) { $("mandatoryStatus").textContent = err; return toast(err, true); }
    var doneMandatory = busyBtn(this, "بننشر الامتحان…");
    $("mandatoryStatus").textContent = "بنقرأ ملف الأسئلة…";
    try {
      var extracted = file
        ? await extractQuestionsFromFile(file, function (page, total, message) {
            $("mandatoryStatus").textContent = message ||
              ("بنقرأ الملف… صفحة " + page + " من " + total);
          })
        : ExamParser.parseTextToQuestions($("mandatoryPaste").value);
      var skippedEssay = (extracted && extracted.skippedEssay) || 0;
      var sanitized = L.sanitizeReadyQuestions(Array.from(extracted || []));
      var orderEl = document.querySelector('input[name="mandatoryQuestionOrder"]:checked');
      var countModeEl = document.querySelector('input[name="mandatoryCountMode"]:checked');
      var firstCount = countModeEl && countModeEl.value === "first"
        ? Math.floor(Number($("mandatoryQuestionCount").value) || 0) : 0;
      if (countModeEl && countModeEl.value === "first" && !(firstCount >= 1)) {
        $("mandatoryStatus").textContent = "اكتب عدد الأسئلة الأول (مثال: 20)";
        return toast("اكتب عدد الأسئلة الأول (مثال: 20)", true);
      }
      var ready = L.selectQuestions(sanitized.ready,
        orderEl ? orderEl.value : "file", firstCount);
      err = L.validateMandatoryExam(title, duration, ready.length, attempts);
      if (err) {
        $("mandatoryStatus").textContent = err;
        return toast(err + (skippedEssay ? " (وفيه " + skippedEssay + " سؤال مقالي اتخطى)" : ""), true);
      }
      if (L.chunkReadyQuestions(ready, title, admin.displayName || "الأدمن").length > 1) {
        $("mandatoryStatus").textContent = "الملف كبير قوي لامتحان إجباري واحد، قسّمه أو قلّل الأسئلة";
        return toast("الملف كبير قوي لامتحان إجباري واحد، قسّمه أو قلّل الأسئلة", true);
      }
      /* امتحان إجباري نشط واحد: القديم يتلغي إجباره قبل نشر الجديد */
      var oldSnap = await db.collection("examAppExams").where("mandatory", "==", true).get();
      var examRef = db.collection("examAppExams").doc();
      var batch = db.batch();
      oldSnap.docs.forEach(function (d) { batch.update(d.ref, { mandatory: false }); });
      batch.set(examRef, {
        title: title,
        questions: ready.map(function (q) {
          var out = { text: q.text, choices: q.choices || [] };
          if (q.type) out.type = q.type;
          if (q.marks) out.marks = q.marks;
          if (q.number) out.number = q.number;
          if (q.choiceLabels) out.choiceLabels = q.choiceLabels;
          if (q.section) out.section = q.section;
          if (q.modelAnswer) out.modelAnswer = String(q.modelAnswer).slice(0, 4000);
          if (typeof q.image === "string" && /^data:image\//.test(q.image)) out.image = q.image;
          return out;
        }),
        questionCount: ready.length,
        createdBy: admin.uid,
        createdByName: L.clampText(admin.displayName || "المهندس أحمد", 80, "المهندس أحمد"),
        createdByLevel: 0,
        mandatory: true,
        examSource: "admin",
        durationMinutes: duration,
        mandatoryAttempts: attempts,
        reviewEnabled: $("mandatoryReview").checked,
        mandatoryTargetType: targetType,
        mandatoryTargetLevel: targetLevel,
        mandatoryTargetStudentIds: targetIds,
        startsAtMs: delay > 0 ? Date.now() + delay * 60000 : 0,
        opensAtMs: opensAtMs,
        closesAtMs: closesAtMs,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      batch.set(db.collection("examAppAnswerKeys").doc(examRef.id), {
        examId: examRef.id,
        correct: ready.map(function (q) { return q.type === "essay" ? -2 : q.correctIndex; }),
        createdBy: admin.uid,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
      try { await withTimeout(batch.commit(), 30000); } catch (commitError) {
        if (!/permission-denied/i.test(String(commitError && (commitError.code || commitError.message))))
          throw commitError;
        /* قواعد قديمة ما تعرفش حقل المصدر: الإجباري بيستنتج أدمن من mandatory */
        var retryBatch = db.batch();
        oldSnap.docs.forEach(function (d) { retryBatch.update(d.ref, { mandatory: false }); });
        var examData2 = {
          title: title, questions: ready.map(function (q) {
            var out = { text: q.text, choices: q.choices || [] };
            if (q.type) out.type = q.type; if (q.marks) out.marks = q.marks;
            if (q.number) out.number = q.number;
            if (q.choiceLabels) out.choiceLabels = q.choiceLabels;
            if (q.section) out.section = q.section;
            if (q.modelAnswer) out.modelAnswer = String(q.modelAnswer).slice(0, 4000);
          if (q.modelAnswer) out.modelAnswer = String(q.modelAnswer).slice(0, 4000);
            if (typeof q.image === "string" && /^data:image\//.test(q.image)) out.image = q.image;
            return out;
          }), questionCount: ready.length, createdBy: admin.uid,
          createdByName: L.clampText(admin.displayName || "المهندس أحمد", 80, "المهندس أحمد"),
          createdByLevel: 0, mandatory: true, durationMinutes: duration,
          mandatoryAttempts: attempts, reviewEnabled: $("mandatoryReview").checked,
          mandatoryTargetType: targetType, mandatoryTargetLevel: targetLevel,
          mandatoryTargetStudentIds: targetIds,
          startsAtMs: delay > 0 ? Date.now() + delay * 60000 : 0,
          opensAtMs: opensAtMs, closesAtMs: closesAtMs,
          createdAt: firebase.firestore.FieldValue.serverTimestamp()
        };
        retryBatch.set(examRef, examData2);
        retryBatch.set(db.collection("examAppAnswerKeys").doc(examRef.id), {
          examId: examRef.id,
          correct: ready.map(function (q) { return q.type === "essay" ? -2 : q.correctIndex; }),
          createdBy: admin.uid,
          createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        await withTimeout(retryBatch.commit(), 30000);
      }
      var completeness = L.completenessCheck(extracted);
      $("mandatoryStatus").textContent = "اتنشر الامتحان الإجباري: " + ready.length +
        (completeness.missing.length
          ? " · ⚠️ أرقام ناقصة: " + completeness.missing.slice(0, 20).join("، ") : "") +
        " سؤال · " + duration + " دقيقة ثابتة · " + attempts + " محاولة لكل طالب" +
        (opensAtMs > Date.now() ? " · هيفتح " + fmtDate(new Date(opensAtMs))
          : delay > 0 ? " · هيظهر بعد " + delay + " دقيقة" : " · ظاهر دلوقتي") +
        (closesAtMs ? " · هيقفل " + fmtDate(new Date(closesAtMs)) : "") +
        (sanitized.missingAnswer ? " · " + sanitized.missingAnswer + " سؤال بلا إجابة مكتشفة اتخطى" : "") +
        (ready.some(function (q) { return q.type === "essay"; })
          ? " · فيه مقالي بمجال إجابة ودرجته لوحدها" : "");
      toast("اتنشر الامتحان الإجباري");
      $("mandatoryFile").value = ""; $("mandatoryPaste").value = "";
      loadExams(true);
    } catch (e) {
      var mandatoryError = /permission-denied|timeout|unavailable/i.test(String(e && (e.code || e.message)))
        ? publishError(e, "الامتحان") : L.uploadErrorMessage("extract", e);
      $("mandatoryStatus").textContent = mandatoryError;
      toast(mandatoryError, true);
    } finally { doneMandatory(); }
  };
  /* ---------- تعديل امتحان موجود وهو شغال ---------- */
  function toDateTimeLocal(ms) {
    ms = Number(ms) || 0;
    if (!ms) return "";
    var d = new Date(ms);
    function pad(n) { return String(n).padStart(2, "0"); }
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) +
      "T" + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }
  function renderEditExamStudentOptions() {
    var box = $("editExamTargetStudents");
    if (!box) return;
    var q = ($("editExamStudentSearch").value || "").trim();
    box.innerHTML = students.filter(function (st) {
      return !q || String(st.name || "").indexOf(q) >= 0 ||
        String(st.universityId || "").indexOf(q) >= 0;
    }).map(function (st) {
      return '<option value="' + st.uid + '"' +
        (editExamSelectedStudentIds.indexOf(st.uid) >= 0 ? " selected" : "") + ">" +
        esc(st.name || "طالب") + " — " + L.levelLabel(st.level) +
        " — ID " + esc(st.universityId || "") + "</option>";
    }).join("");
  }
  function syncEditExamTargetRows() {
    var type = $("editExamTargetType").value;
    $("editExamLevelRow").classList.toggle("hidden", type !== "level");
    $("editExamStudentsRow").classList.toggle("hidden", type !== "students");
  }
  async function openEditExam(examId) {
    var ex = examsCache.find(function (e) { return String(e.id) === String(examId); });
    if (!ex) return toast("الامتحان ده مش موجود، حدّث القائمة", true);
    if (!students.length) await loadStudents();
    editingExamId = ex.id;
    editExamSelectedStudentIds = (Array.isArray(ex.mandatoryTargetStudentIds)
      ? ex.mandatoryTargetStudentIds : []).map(String);
    $("editExamTitle").value = ex.title || "";
    $("editExamMandatory").checked = ex.mandatory === true;
    $("editExamDuration").value = L.clampDuration(ex.durationMinutes || settings.defaultDurationMinutes);
    $("editExamAttempts").value = L.mandatoryAttemptsLimit(ex);
    $("editExamReview").checked = L.reviewEnabled(ex);
    $("editExamTargetType").value = ex.mandatoryTargetType || "all";
    $("editExamTargetLevel").value = String(ex.mandatoryTargetLevel || 1);
    $("editExamStudentSearch").value = "";
    /* وقت الفتح المعروض هو الفتح الفعلي (الأحدث بين الجدولة ووقت الفتح) */
    $("editExamOpensAt").value = toDateTimeLocal(L.mandatoryOpensAt(ex));
    $("editExamClosesAt").value = toDateTimeLocal(L.mandatoryClosesAt(ex));
    $("editExamStatus").textContent = "بتعدّل: " + (ex.title || "") +
      " · " + (ex.questionCount || 0) + " سؤال";
    syncEditExamTargetRows();
    renderEditExamStudentOptions();
    $("editExamPanel").classList.remove("hidden");
    $("editExamPanel").scrollIntoView({ behavior: "smooth" });
  }
  $("editExamTargetType").onchange = function () {
    syncEditExamTargetRows();
    if (this.value === "students") { loadStudents().then(renderEditExamStudentOptions); }
  };
  $("editExamStudentSearch").oninput = renderEditExamStudentOptions;
  $("editExamTargetStudents").onchange = function () {
    var visible = Array.from(this.options).map(function (o) { return o.value; });
    var chosen = Array.from(this.selectedOptions).map(function (o) { return o.value; });
    editExamSelectedStudentIds = editExamSelectedStudentIds
      .filter(function (id) { return visible.indexOf(id) < 0; }).concat(chosen);
  };
  $("cancelEditExamBtn").onclick = function () {
    editingExamId = "";
    $("editExamPanel").classList.add("hidden");
  };
  $("saveEditExamBtn").onclick = async function () {
    if (!editingExamId) return toast("اختار امتحان تعدّله الأول", true);
    var result = L.examEditFields({
      title: $("editExamTitle").value,
      mandatory: $("editExamMandatory").checked,
      durationMinutes: Number($("editExamDuration").value),
      mandatoryAttempts: Number($("editExamAttempts").value),
      reviewEnabled: $("editExamReview").checked,
      mandatoryTargetType: $("editExamTargetType").value,
      mandatoryTargetLevel: Number($("editExamTargetLevel").value),
      mandatoryTargetStudentIds: editExamSelectedStudentIds,
      examSource: L.examSource(examsCache.find(function (e) {
        return String(e.id) === String(editingExamId);
      })),
      opensAtMs: $("editExamOpensAt").value
        ? new Date($("editExamOpensAt").value).getTime() || 0 : 0,
      closesAtMs: $("editExamClosesAt").value
        ? new Date($("editExamClosesAt").value).getTime() || 0 : 0
    });
    if (result.error) return toast(result.error, true);
    this.disabled = true;
    $("editExamStatus").textContent = "بنحفظ التعديل…";
    try {
      var batch = db.batch();
      if (result.fields.mandatory) {
        /* امتحان إجباري نشط واحد: تفعيل ده يلغي إجباري أي امتحان تاني */
        var oldSnap = await db.collection("examAppExams")
          .where("mandatory", "==", true).get();
        oldSnap.docs.forEach(function (d) {
          if (String(d.id) !== String(editingExamId)) {
            batch.update(d.ref, { mandatory: false });
          }
        });
      }
      batch.update(db.collection("examAppExams").doc(editingExamId),
        Object.assign({}, result.fields, {
          updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
          updatedBy: admin.email
        }));
      try {
        await batch.commit();
      } catch (e) {
        if (!/permission-denied/i.test(String(e && (e.code || e.message)))) throw e;
        /* قواعد قديمة ما تعرفش حقل المصدر: احفظ الباقي من غيره */
        var fields2 = Object.assign({}, result.fields);
        delete fields2.examSource;
        await db.collection("examAppExams").doc(editingExamId).update(
          Object.assign({}, fields2, {
            updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
            updatedBy: admin.email
          }));
        toast("اتحفظ التعديل، بس حقل المصدر محتاج نشر قواعد Firestore الجديدة", true);
        editingExamId = "";
        $("editExamPanel").classList.add("hidden");
        loadExams(true);
        return;
      }
      toast("اتحفظ تعديل الامتحان ووصل للطلبة");
      editingExamId = "";
      $("editExamPanel").classList.add("hidden");
      loadExams(true);
    } catch (e) {
      $("editExamStatus").textContent = "";
      toast("معرفناش نحفظ التعديل. اتأكد إن قواعد Firestore الجديدة منشورة.", true);
    } finally { this.disabled = false; }
  };
  function mandatoryTargetLabel(ex) {
    if (ex.mandatoryTargetType === "level") return L.levelLabel(ex.mandatoryTargetLevel) + " بس";
    if (ex.mandatoryTargetType === "students") {
      return (ex.mandatoryTargetStudentIds || []).length + " طالب محدد";
    }
    return "كل الطلبة";
  }

  async function shareExamAdmin(ex) {
    var url = "https://noor.ahmedmohmedaboelezz6.workers.dev/?exam=" + encodeURIComponent(ex.id);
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
  async function loadExams() {
    try {
      var snap = await db.collection("examAppExams").orderBy("createdAt", "desc").limit(100).get();
      examsCache = snap.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
      /* امتحانات قديمة بلا رقم جامعة الرافع: نكمله من ملف الطالب عشان
         تفضل ظاهرة لصاحبها في بطاقة «رفع الملفات» لو الـuid اتغير. */
      try {
        if (!students.length) await loadStudents();
        var uniByUid = {};
        students.forEach(function (s) { if (s.universityId) uniByUid[s.uid] = String(s.universityId); });
        var backfill = examsCache.filter(function (ex) {
          return !ex.createdByUniversityId && uniByUid[ex.createdBy];
        });
        for (var bi = 0; bi < backfill.length; bi++) {
          await db.collection("examAppExams").doc(backfill[bi].id)
            .update({ createdByUniversityId: uniByUid[backfill[bi].createdBy] });
          backfill[bi].createdByUniversityId = uniByUid[backfill[bi].createdBy];
        }
      } catch (e) { /* القواعد لسه ما اتنشرتش: التكملة تحصل بعد النشر */ }
      $("adminExamsList").innerHTML = examsCache.length ? examsCache.map(function (ex) {
        return '<div class="exam-item"><div><strong>' + esc(ex.title) + "</strong> " +
          '<span class="badge level">' + (L.isUploadedExam(ex)
            ? "ملف مرفوع · محاولات مفتوحة · الدرجة على طول"
            : "لوحة التحكم · " + L.mandatoryAttemptsLimit(ex) + " محاولة لكل طالب") + "</span> " +
          '<span class="badge">' + (ex.visibility === "private" ? "🔒 خاص بصاحبه"
            : ex.visibility === "specific" ? "👥 ناس معينين (" +
              (Array.isArray(ex.visibilityStudentIds) ? ex.visibilityStudentIds.length : 0) + ")"
            : "🌍 عام") + "</span> " +
          '<span class="badge' + (L.reviewEnabled(ex) ? " published" : " blocked") + '">المراجعة ' +
          (L.reviewEnabled(ex) ? "مفتوحة" : "مقفولة") + "</span> " +
          '<span class="badge published">الدرجة وPreview والأخطاء على طول</span> ' +
          (ex.mandatory ? '<span class="badge blocked">إجباري · ' + ex.durationMinutes +
            " دقيقة · " + mandatoryTargetLabel(ex) +
            (L.mandatoryWindowState(ex) === "closed" ? " · قفل " +
                fmtDate(new Date(L.mandatoryClosesAt(ex)))
              : L.mandatoryWindowState(ex) === "before" ? " · هيفتح " +
                fmtDate(new Date(L.mandatoryOpensAt(ex)))
              : L.mandatoryClosesAt(ex) ? " · هيقفل " +
                fmtDate(new Date(L.mandatoryClosesAt(ex))) : "") + "</span>" : "") +
          '<div class="muted small">' + ex.questionCount + " سؤال · رفعه " + esc(ex.createdByName || "") +
          (ex.createdByLevel ? " · " + L.levelLabel(ex.createdByLevel) : "") +
          " · " + fmtDate(ex.createdAt) + '</div></div>' +
          '<button class="secondary narrow" data-share-exam="' + esc(ex.id) + '">🔗 مشاركة</button>' +
          '<button class="secondary narrow" data-edit-exam="' + ex.id + '">تعديل</button>' +
          (ex.mandatory ? '<button class="secondary narrow" data-cancel-mandatory="' + ex.id +
            '">إلغاء الإجباري</button>' : "") +
          '<button class="danger narrow" data-delete-exam="' + ex.id + '">حذف الامتحان</button></div>';
      }).join("") : '<p class="muted">لسه مفيش امتحانات محفوظة.</p>';
      bindDeleteExams($("adminExamsList"));
      $("adminExamsList").querySelectorAll("[data-share-exam]").forEach(function (btn) {
        btn.onclick = function () {
          var ex = examsCache.find(function (e) { return String(e.id) === String(btn.dataset.shareExam); });
          if (ex) shareExamAdmin(ex);
        };
      });
      $("adminExamsList").querySelectorAll("[data-edit-exam]").forEach(function (btn) {
        btn.onclick = function () { openEditExam(btn.dataset.editExam); };
      });
      $("adminExamsList").querySelectorAll("[data-cancel-mandatory]").forEach(function (btn) {
        btn.onclick = async function () {
          if (!confirm("تلغي إجباري الامتحان ده؟ هيبقى امتحان عادي.")) return;
          await db.collection("examAppExams").doc(btn.dataset.cancelMandatory)
            .update({ mandatory: false });
          toast("اتلغى الإجباري");
          loadExams(true);
        };
      });
      renderStats();
    } catch (e) {
      $("adminExamsList").innerHTML = '<p class="muted">معرفناش نحمّل الامتحانات.</p>';
    }
  }

  /* منع إعادة الجلب: طلب واحد شغال في المرة، وفتح التبويب المتكرر
     يستخدم اللي اتجاب من أقل من 15 ثانية؛ بعد أي تعديل بنبعت
     force=true فالتحديث يحصل فورًا. */
  function wrapLoader(fn) {
    var at = 0, inFlight = null;
    var wrapped = function (force) {
      if (inFlight) {
        return force ? inFlight.then(function () { return wrapped(true); }) : inFlight;
      }
      if (!force && at && Date.now() - at < 15000) return Promise.resolve();
      inFlight = Promise.resolve().then(fn).then(function (v) {
        at = Date.now(); inFlight = null; return v;
      }, function (e) { inFlight = null; throw e; });
      return inFlight;
    };
    return wrapped;
  }
  loadSettings = wrapLoader(loadSettings);
  loadStudents = wrapLoader(loadStudents);
  loadMessages = wrapLoader(loadMessages);
  loadSuggestions = wrapLoader(loadSuggestions);
  loadPending = wrapLoader(loadPending);
  loadAll = wrapLoader(loadAll);
  loadExams = wrapLoader(loadExams);
  loadAudioLinks = wrapLoader(loadAudioLinks);
  loadIntroLikes = wrapLoader(loadIntroLikes);
})();
