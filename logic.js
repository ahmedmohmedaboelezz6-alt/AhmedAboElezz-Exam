/* منطق v2 المشترك: الإعدادات، الفرق، الجلسات، الرسائل — نقي وقابل للاختبار */
(function (root) {
  "use strict";

  var LEVELS = [
    { value: 1, label: "الفرقة الأولى" },
    { value: 2, label: "الفرقة التانية" },
    { value: 3, label: "الفرقة التالتة" },
    { value: 4, label: "الفرقة الرابعة" },
    { value: 5, label: "الفرقة الخامسة" },
    { value: 6, label: "الفرقة السادسة" },
    { value: 7, label: "الفرقة السابعة" },
    { value: 8, label: "الفرقة التامنة" }
  ];

  function levelLabel(level) {
    var found = LEVELS.find(function (l) { return l.value === Number(level); });
    return found ? found.label : "الفرقة مش متحددة";
  }
  function validLevel(level) {
    return [1, 2, 3, 4, 5, 6, 7, 8].indexOf(Number(level)) >= 0;
  }

  function defaultSettings() {
    return {
      uploadsEnabled: true,
      examsEnabled: true,
      questionsOnly: false,
      broadcastMessage: "",
      showAudio: true,
      showMessages: true,
      showResults: true,
      welcomeTitle: "",
      welcomeMessage: "",
      defaultDurationMinutes: 30,
      introEnabled: true,
      introSource: "default",
      introVideoId: "",
      introTitle: "قرآن",
      broadcastStartsAtMs: 0,
      floosEnabled: false,
      floosMessage: ""
    };
  }
  function normalizeSettings(data) {
    var d = defaultSettings();
    if (!data) return d;
    return {
      uploadsEnabled: data.uploadsEnabled !== false,
      examsEnabled: data.examsEnabled !== false,
      questionsOnly: data.questionsOnly === true,
      broadcastMessage: typeof data.broadcastMessage === "string" ? data.broadcastMessage.slice(0, 500) : "",
      showAudio: data.showAudio !== false,
      showMessages: data.showMessages !== false,
      showResults: data.showResults !== false,
      welcomeTitle: typeof data.welcomeTitle === "string" ? data.welcomeTitle.slice(0, 80) : "",
      welcomeMessage: typeof data.welcomeMessage === "string" ? data.welcomeMessage.slice(0, 500) : "",
      defaultDurationMinutes: clampDuration(data.defaultDurationMinutes),
      introEnabled: data.introEnabled !== false,
      introSource: ["default", "custom", "none"].indexOf(data.introSource) >= 0
        ? data.introSource : "default",
      introVideoId: typeof data.introVideoId === "string" ? data.introVideoId.slice(0, 128) : "",
      introTitle: typeof data.introTitle === "string" && data.introTitle.trim()
        ? data.introTitle.slice(0, 80) : "قرآن",
      broadcastStartsAtMs: Number.isFinite(Number(data.broadcastStartsAtMs))
        ? Math.max(0, Math.round(Number(data.broadcastStartsAtMs))) : 0,
      floosEnabled: data.floosEnabled === true,
      floosMessage: typeof data.floosMessage === "string" ? data.floosMessage.slice(0, 1000) : ""
    };
  }

  /* ---------- فلوس: بطاقة لكل خاصية بسعرها ---------- */
  var FLOOS_FEATURES = [
    { key: "upload", label: "رفع ملفات / رفع الأسئلة" },
    { key: "examsOwn", label: "حل امتحاناتي اللي رفعتها بس" },
    { key: "examsOthers", label: "حل امتحانات غيري والعامة" },
    { key: "results", label: "نتايجي وقايمة أخطائي" },
    { key: "audio", label: "صوتيات" },
    { key: "assistant", label: "مساعد ذكي" },
    { key: "messages", label: "رسائلي" },
    { key: "all", label: "الموقع كله" }
  ];
  /* قوالب البطاقات اللي أحمد طلبها: هو بيحط السعر ويعدّل الاسم والوصف،
     ومفيش سعر جاهز من عندنا. attemptsLimit صفر يعني محاولات مفتوحة. */
  var FLOOS_PRESETS = [
    { name: "رفع الملفات", description: "ارفع ملفاتك وحل الامتحانات اللي رفعتها بنفسك بس.",
      features: ["upload", "examsOwn"], attemptsLimit: 1 },
    { name: "رفع الملفات + امتحانات غيره", description: "ارفع ملفاتك وحل امتحاناتك وامتحانات غيرك العامة.",
      features: ["upload", "examsOthers"], attemptsLimit: 2 },
    { name: "رفع الملفات + امتحانات غيره + كل المميزات", description: "رفع وحل امتحانات غيرك، ونتايجي وأخطائي وصوتيات ومساعد ذكي ورسائلي.",
      features: ["upload", "examsOthers", "results", "audio", "assistant", "messages"], attemptsLimit: 3 },
    { name: "VIP", description: "الموقع كله، ومحاولات إعادة مفتوحة في الامتحانات المرفوعة.",
      features: ["all"], attemptsLimit: 0 }
  ];
  function floosFeatureLabel(key) {
    var f = FLOOS_FEATURES.find(function (x) { return x.key === key; });
    return f ? f.label : String(key || "");
  }
  function normalizeFloosFeatures(list) {
    var out = [];
    (Array.isArray(list) ? list : []).forEach(function (k) {
      if (FLOOS_FEATURES.some(function (f) { return f.key === k; }) && out.indexOf(k) < 0) out.push(k);
    });
    return out;
  }
  /* فلوس مقفولة = كل حاجة مفتوحة زي ما هي. شغالة = الخاصية لازم تكون مفعّلة
     للطالب، وبطاقة «الموقع كله» تفتح الكل. */
  function floosCanUse(settings, accessFeatures, feature) {
    if (!normalizeSettings(settings).floosEnabled) return true;
    var a = accessFeatures || {};
    if (a.all === true) return true;
    if (feature === "examsOwn") return a.examsOwn === true || a.examsOthers === true;
    return a[feature] === true;
  }
  function floosHasAnyAccess(settings, accessFeatures) {
    if (!normalizeSettings(settings).floosEnabled) return true;
    var a = accessFeatures || {};
    return FLOOS_FEATURES.some(function (f) { return a[f.key] === true; });
  }
  /* أعلى عدد محاولات من بطاقات الطالب: صفر (مفتوح) يكسب أي رقم */
  function floosHighestAttempts(limits) {
    var list = (Array.isArray(limits) ? limits : [])
      .filter(function (n) { return n !== null && n !== undefined && n !== ""; })
      .map(Number)
      .filter(function (n) { return Number.isInteger(n) && n >= 0; });
    if (!list.length) return null;
    if (list.indexOf(0) >= 0) return 0;
    return Math.max.apply(null, list);
  }
  /* حد المحاولات الفعلي: فلوس مقفولة = القاعدة القديمة بالظبط (مرفوع مفتوح،
     لوحة تحكم بعدد أحمد). شغالة: المرفوع بعدد البطاقة، ولوحة التحكم
     الأقل بين عدد أحمد وعدد البطاقة، وVIP ما يعدّيش عدد أحمد في الإجباري. */
  function floosEffectiveAttemptsLimit(exam, settings, access) {
    if (!normalizeSettings(settings).floosEnabled) return attemptsLimit(exam);
    var tier = access && access.attemptsLimit != null ? Number(access.attemptsLimit) : null;
    if (isUploadedExam(exam)) {
      if (tier === 0) return null;
      return Number.isInteger(tier) && tier >= 1 ? tier : 1;
    }
    var adminLimit = mandatoryAttemptsLimit(exam);
    if (tier === 0 || tier == null) return adminLimit;
    return Math.min(adminLimit, Math.max(1, tier));
  }
  function floosCanTakeExam(settings, accessFeatures, exam, uid, universityId) {
    if (!normalizeSettings(settings).floosEnabled) return true;
    /* الملكية برقم الجامعة كمان: الـuid المجهول بيتغير لو الطالب خرج ودخل
       أو الإدارة سجلت بجوجل في نفس المتصفح، وامتحاناته اللي رفعها قبل كده
       لسه بتاعته برقم جامعته. */
    var own = exam && isUploadedExam(exam) &&
      ((uid && String(exam.createdBy || "") === String(uid)) ||
       (universityId && String(exam.createdByUniversityId || "") === String(universityId)));
    return own ? floosCanUse(settings, accessFeatures, "examsOwn")
      : floosCanUse(settings, accessFeatures, "examsOthers");
  }
  var FLOOS_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ0123456789";
  function floosCodeFromBytes(bytes) {
    var out = "";
    for (var i = 0; i < 16; i++) {
      var b = bytes && bytes[i] != null ? Number(bytes[i]) : Math.floor(Math.random() * 256);
      out += FLOOS_CODE_ALPHABET[Math.abs(Math.floor(b)) % FLOOS_CODE_ALPHABET.length];
    }
    return out;
  }
  function normalizeFloosCode(code) {
    /* أرقام عربية (٠١٢) وفارسية (۰۱۲) تتحول لأرقام عادية، والمسافات
       والشرطات وحالة الحروف ما تفرقش، وO تتحسب صفر وI/L تتحسب واحد. */
    return String(code || "")
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x660); })
      .replace(/[\u06f0-\u06f9]/g, function (d) { return String(d.charCodeAt(0) - 0x6f0); })
      .toUpperCase().replace(/[^A-Z0-9]/g, "")
      .replace(/O/g, "0").replace(/[IL]/g, "1");
  }
  /* الرقم مربوط بصاحبه برقم الجامعة أولًا: حساب الطالب المجهول (uid) بيتغير
     لو خرج ودخل أو الإدارة سجلت بجوجل في نفس المتصفح، لكن رقم الجامعة ثابت.
     الرقم اليدوي من غير ربط يفعّله أول طالب يدخّله. */
  function floosCodeBoundTo(code, uid, universityId) {
    if (!code) return false;
    var boundUid = String(code.boundUid || "");
    var boundUniversityId = String(code.boundUniversityId || "");
    if (!boundUid && !boundUniversityId) return true;
    return (!!boundUid && boundUid === String(uid || "")) ||
      (!!boundUniversityId && boundUniversityId === String(universityId || ""));
  }
  /* خلاصة تفعيل الطالب من بطاقاته المفعّلة: اتحاد الخصائص وأعلى محاولات */
  function floosAccessFromEntitlements(entitlements) {
    var features = {}, cards = {}, limits = [];
    (Array.isArray(entitlements) ? entitlements : [])
      .filter(function (e) { return e && e.active === true; })
      .forEach(function (e) {
        normalizeFloosFeatures(e.features).forEach(function (f) { features[f] = true; });
        if (e.cardId) cards[e.cardId] = true;
        limits.push(Number(e.attemptsLimit) || 0);
      });
    return { features: features, cards: cards, attemptsLimit: floosHighestAttempts(limits) };
  }
  /* كل سبب رفض له رسالته لوحده، مفيش رسالة واحدة مخلوطة */
  function floosRedeemErrorText(kind) {
    var texts = {
      wrong: "الرقم السري ده مش صح، اتأكد منه وجرّب تاني",
      used: "الرقم ده اتستخدم قبل كده",
      bound: "الرقم ده مربوط برقم جامعة طالب تاني، ما ينفعش يفتح حسابك",
      unavailable: "الرقم ده لسه مش متاح للتفعيل، استنى موافقة الإدارة الأول",
      already: "البطاقة دي مفعّلة على حسابك خلاص، الرقم ما اتحرقش",
      permission: "حصلت مشكلة في صلاحيات التفعيل، الإدارة محتاجة تنشر قواعد Firestore الجديدة",
      "permission-profile": "حصلت مشكلة في صلاحيات ملف الطالب، كلّم الإدارة",
      "permission-code": "حصلت مشكلة في صلاحيات قراءة الرقم السري، الإدارة محتاجة تنشر قواعد Firestore الجديدة",
      "permission-transaction": "حصلت مشكلة في صلاحيات حرق الرقم وتفعيل البطاقة، الإدارة محتاجة تنشر قواعد Firestore الجديدة",
      "permission-access": "حصلت مشكلة في صلاحيات خلاصة التفعيل، الإدارة محتاجة تنشر قواعد Firestore الجديدة",
      network: "النت مش واصل دلوقتي، جرّب تاني لما يرجع",
      unknown: "معرفناش نفعّل دلوقتي، جرّب تاني"
    };
    return texts[kind] || texts.unknown;
  }
  /* سبب فشل تحميل الامتحانات برسالة لوحده: صلاحيات/فهرس/نت */
  function examsLoadErrorText(code, message, stage) {
    var c = String(code || ""), m = String(message || "");
    var stages = { profile: "مزامنة ملف الطالب", "access-read": "قراءة خلاصة التفعيل",
      "access-write": "كتابة خلاصة التفعيل", entitlements: "قراءة بطاقات التفعيل",
      "exams-uid": "امتحاناتك بحسابك الحالي",
      "exams-university": "امتحاناتك برقم الجامعة", exams: "قائمة الامتحانات" };
    var suffix = stage ? " (المرحلة: " + (stages[stage] || stage) +
      (c ? "، " + c : "") + ")" : "";
    if (/failed-precondition/i.test(c) || /requires an index/i.test(m))
      return "تحميل الامتحانات محتاج فهرس في Firestore، كلّم الإدارة" + suffix;
    if (/permission-denied/i.test(c))
      return "صلاحيات تحميل الامتحانات مش كاملة على حسابك، دوس إعادة المحاولة ولو فضلت كده كلّم الإدارة" + suffix;
    if (/unavailable|network|offline|deadline/i.test(c))
      return "النت مش واصل دلوقتي، دوس إعادة المحاولة لما يرجع" + suffix;
    return "معرفناش نحمّل الامتحانات، دوس إعادة المحاولة" + suffix;
  }
  function validFloosCode(code) {
    var c = normalizeFloosCode(code);
    return c.length === 16 && c.split("").every(function (ch) {
      return FLOOS_CODE_ALPHABET.indexOf(ch) >= 0;
    });
  }
  function formatFloosCode(code) {
    var c = normalizeFloosCode(code);
    return c.replace(/(.{4})(?=.)/g, "$1-");
  }
  function escapeHtmlText(text) {
    return String(text == null ? "" : text)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  /* رسالة أحمد تحت قفل فلوس: نص آمن، سطور محفوظة، روابط https وأرقام
     تليفون بس اللي تبقى قابلة للدوس. */
  function floosMessageHtml(message) {
    var text = String(message || "").trim() || "للتفعيل كلّم الإدارة";
    var parts = text.split(/(https:\/\/[^\s<]+)/g);
    return parts.map(function (part) {
      if (/^https:\/\//.test(part)) {
        var clean = part.replace(/[).،؛]+$/, "");
        var tail = part.slice(clean.length);
        return '<a href="' + escapeHtmlText(clean) + '" target="_blank" rel="noopener noreferrer">' +
          escapeHtmlText(clean) + "</a>" + escapeHtmlText(tail);
      }
      return escapeHtmlText(part).replace(/(\+?\d[\d\s-]{6,}\d)/g, function (m) {
        var digits = m.replace(/[^\d+]/g, "");
        if (digits.replace(/\D/g, "").length < 8 || digits.replace(/\D/g, "").length > 15) return m;
        return '<a href="tel:' + digits + '">' + m + "</a>";
      });
    }).join("");
  }

  function clampDuration(value) {
    var n = Math.round(Number(value));
    return Number.isFinite(n) && n >= 1 ? Math.min(600, n) : 30;
  }

  /* وضع الامتحانات: اختبار / عرض أسئلة بس / موقوفة */
  function examMode(settings) {
    var s = normalizeSettings(settings);
    if (s.questionsOnly) return "view-only";
    if (!s.examsEnabled) return "stopped";
    return "test";
  }
  function canUpload(settings, student) {
    return normalizeSettings(settings).uploadsEnabled && !(student && student.blocked);
  }
  /* الامتحان الإجباري المستهدف للطالب والمفتوح دلوقتي استثناء من وضع
     «عرض الأسئلة بس»: يبدأ كاختبار عادي، وباقي الامتحانات عرض أسئلة.
     وقف الامتحانات أو حظر الطالب يوقف الإجباري كمان. */
  function canTakeExam(settings, student, exam, nowMs) {
    var s = normalizeSettings(settings);
    if (!s.examsEnabled || (student && student.blocked)) return false;
    if (!s.questionsOnly) return true;
    return mandatoryAppliesTo(exam, student) &&
      mandatoryWindowState(exam, nowMs) === "open";
  }
  function canViewQuestions(settings, student, exam) {
    if (mandatoryAppliesTo(exam, student)) return false;
    return examMode(settings) === "view-only" && !(student && student.blocked);
  }

  /* الجلسة: الأدمن يخرّج الطالب برفع sessionVersion، والعميل يقارن بالمحفوظ عنده */
  function sessionVersionOf(profile) {
    var v = profile && Number(profile.sessionVersion);
    return Number.isInteger(v) && v >= 1 ? v : 1;
  }
  function sessionState(profile, localVersion) {
    if (!profile) return "missing";
    if (profile.blocked === true) return "blocked";
    if (localVersion != null && Number(localVersion) !== sessionVersionOf(profile)) return "kicked";
    return "ok";
  }

  function messageVisibleTo(message, uid) {
    if (!message) return false;
    if (message.targetType === "all") return true;
    return message.targetType === "student" && !!uid && message.targetUid === uid;
  }

  function messageTime(message) {
    var at = message && message.createdAt;
    if (!at) return 0;
    if (typeof at.seconds === "number") return at.seconds * 1000;
    if (typeof at.toMillis === "function") return at.toMillis();
    var parsed = Date.parse(at);
    return isNaN(parsed) ? 0 : parsed;
  }

  /* رسائل النافذة الحاجبة: الأقدم أولًا، ومن غير تكرار أو رسائل اتقفلت قبل كده */
  function unseenMessages(messages, dismissedIds) {
    var dismissed = {};
    (Array.isArray(dismissedIds) ? dismissedIds : []).forEach(function (id) {
      dismissed[String(id)] = true;
    });
    var seenInList = {};
    return (Array.isArray(messages) ? messages : [])
      .filter(function (message) {
        if (!message || !message.id || dismissed[String(message.id)] || seenInList[String(message.id)]) return false;
        seenInList[String(message.id)] = true;
        return true;
      })
      .sort(function (a, b) {
        return messageTime(a) - messageTime(b) || String(a.id).localeCompare(String(b.id));
      });
  }

  /* بعد حذف رسالة من الإدارة: نظّف حالة المقروء من أي ID ما عادش موجود،
     وخلي بس الرسائل الحالية ورسالة الإعدادات العامة لو لسه منشورة. */
  function pruneDismissedIds(dismissedIds, existingIds, broadcastId) {
    var keep = {};
    (Array.isArray(existingIds) ? existingIds : []).forEach(function (id) { keep[String(id)] = true; });
    if (broadcastId) keep[String(broadcastId)] = true;
    var seen = {};
    return (Array.isArray(dismissedIds) ? dismissedIds : []).map(String).filter(function (id) {
      if (!keep[id] || seen[id]) return false;
      seen[id] = true;
      return true;
    });
  }
  /* الرسائل الباقية بعد حذف: اللي اتحذفت تطلع من الطابور والنافذة فورًا */
  function remainingMessages(queue, existingIds) {
    var keep = {};
    (Array.isArray(existingIds) ? existingIds : []).forEach(function (id) { keep[String(id)] = true; });
    return (Array.isArray(queue) ? queue : []).filter(function (m) {
      return m && (m.broadcast || keep[String(m.id)]);
    });
  }

  /* مفتاح ثابت لرسالة الإعدادات العامة، عشان نفس النص ما يظهرش تاني بعد قفله */
  function broadcastMessageId(text) {
    var clean = String(text || "").trim();
    if (!clean) return "";
    var hash = 5381;
    for (var i = 0; i < clean.length; i++) hash = ((hash << 5) + hash + clean.charCodeAt(i)) >>> 0;
    return "broadcast:" + hash.toString(36) + ":" + clean.length;
  }

  function validateRegistration(name, universityId, level) {
    if (!name || String(name).trim().length < 2) return "اكتب اسمك الأول";
    if (String(name).trim().length > 80) return "الاسم طويل قوي، اختصره شوية";
    if (!universityId || String(universityId).trim().length < 3) return "اكتب ID الجامعة صح";
    if (String(universityId).trim().length > 30) return "ID الجامعة طويل قوي، اتأكد منه";
    /* الفرقة اتشالت من التسجيل: القيمة الداخلية الافتراضية 1 */
    return "";
  }

  /* ---------- حفظ الامتحانات الكبيرة بأمان داخل حدود Firestore والقواعد ---------- */
  var MAX_QUESTIONS_PER_EXAM = 500;      // حد القواعد
  var MAX_EXAM_DOC_BYTES = 700 * 1024;   // هامش أمان كبير تحت حد مستند Firestore ‏(1MiB)

  function clampText(value, maxLen, fallback) {
    var text = String(value == null ? "" : value).replace(/\s+/g, " ").trim();
    if (!text) text = String(fallback || "").trim();
    return text.slice(0, maxLen).trim() || String(fallback || "").slice(0, maxLen);
  }

  /* قواعد Firestore بتقيس طول النص بالبايت: اسم/عنوان عربي طويل ممكن
     يعدّي الحد رغم إن عدد حروفه أقل. نقصّ بالبايت عشان الحفظ ما يترفضش. */
  function clampTextBytes(value, maxBytes, fallback) {
    var text = clampText(value, maxBytes, fallback);
    while (text && utf8Bytes(text) > maxBytes) text = text.slice(0, -1).trim();
    return text || clampText(fallback, maxBytes, "");
  }

  /* ينظّف الأسئلة: نصوص فقط، اختيارات كثيفة بلا فراغات/undefined، وإجابة داخل الاختيارات */
  function sanitizeReadyQuestions(questions) {
    var ready = [], missingAnswer = 0;
    (Array.isArray(questions) ? questions : []).forEach(function (q) {
      if (!q) return;
      var text = String(q.text == null ? "" : q.text).trim();
      if (q.type === "essay") {
        if (!text) return;
        var essayQ = { text: text, choices: [], correctIndex: -1, type: "essay" };
        if (Number(q.number) > 0) essayQ.number = Number(q.number);
        if (Number(q.marks) > 0) essayQ.marks = Number(q.marks);
        if (q.section) essayQ.section = String(q.section).slice(0, 220);
        if (q.modelAnswer) essayQ.modelAnswer = String(q.modelAnswer).slice(0, 4000);
        if (typeof q.image === "string" && /^data:image\//.test(q.image)) essayQ.image = q.image;
        ready.push(essayQ);
        return;
      }
      var rawChoices = Array.isArray(q.choices) ? q.choices : [];
      var choices = [], correctIndex = -1;
      rawChoices.forEach(function (choice, index) {
        var cleanChoice = String(choice == null ? "" : choice).trim();
        if (!cleanChoice || cleanChoice === "—") return;
        if (Number(q.correctIndex) === index) correctIndex = choices.length;
        choices.push(cleanChoice);
      });
      if (!text || choices.length < 2) return;
      if (correctIndex < 0 || correctIndex >= choices.length) { missingAnswer++; return; }
      var cleanQ = { text: text, choices: choices, correctIndex: correctIndex, type: "objective" };
      if (Number(q.number) > 0) cleanQ.number = Number(q.number);
      if (Array.isArray(q.choiceLabels) && q.choiceLabels.some(Boolean)) {
        cleanQ.choiceLabels = choices.map(function (_, i) { return String(q.choiceLabels[i] || ""); });
      }
      if (q.section) cleanQ.section = String(q.section).slice(0, 220);
      if (q.modelAnswer) cleanQ.modelAnswer = String(q.modelAnswer).slice(0, 4000);
      if (typeof q.image === "string" && /^data:image\//.test(q.image)) cleanQ.image = q.image;
      ready.push(cleanQ);
    });
    return { ready: ready, missingAnswer: missingAnswer };
  }

  function utf8Bytes(text) {
    var bytes = 0;
    for (var i = 0; i < text.length; i++) {
      var code = text.charCodeAt(i);
      if (code < 0x80) bytes += 1;
      else if (code < 0x800) bytes += 2;
      else if (code >= 0xd800 && code <= 0xdbff) { bytes += 4; i++; }
      else bytes += 3;
    }
    return bytes;
  }

  /* تقدير محافظ لحجم مستند الامتحان + مفتاحه، شامل أسماء الحقول والطوابع */
  function estimateExamBytes(title, questions, createdByName) {
    var exam = {
      title: title || "",
      questions: (questions || []).map(function (q) {
        var out = { text: q.text, choices: q.choices };
        if (q.type) out.type = q.type;
        if (q.marks) out.marks = q.marks;
        if (q.number) out.number = q.number;
        if (q.choiceLabels) out.choiceLabels = q.choiceLabels;
        if (q.section) out.section = q.section;
        if (q.modelAnswer) out.modelAnswer = q.modelAnswer;
        if (q.image) out.image = q.image;
        return out;
      }),
      questionCount: (questions || []).length,
      createdBy: "x".repeat(28),
      createdByName: createdByName || "",
      createdByLevel: 1,
      createdAt: "2026-12-17T00:00:00.000Z"
    };
    var key = {
      examId: "x".repeat(20),
      correct: (questions || []).map(function (q) { return q.correctIndex; }),
      createdBy: "x".repeat(28),
      createdAt: "2026-12-17T00:00:00.000Z"
    };
    return utf8Bytes(JSON.stringify(exam)) + utf8Bytes(JSON.stringify(key)) + 1024;
  }

  /* اختيار الرافع: أول N سؤال من الملف (أو الكل)، وبترتيب الملف
     زي ما هو أو عشوائي. العشوائي يبدّل الاختياري بينه وبين بعضه
     والمقالي بينه وبين بعضه عشان أقسام الامتحان ما تتكسرش،
     والترقيم بعد الاختيار ورا بعضه 1،2،3... */
  /* فحص اكتمال: أرقام الأسئلة في الملف متسلسلة؟ نبلّغ عن الناقص
     بدل ما سؤال يضيع في صمت. الترقيم اللي بيبدأ من جديد في كل
     قسم (Model A/B) ما يتحسبش ناقص. */
  function completenessCheck(questions) {
    var list = Array.isArray(questions) ? questions : [];
    var nums = list.map(function (q) {
      return Number(q && (q.sourceNumber || q.number)) || 0;
    }).filter(function (n) { return n > 0; });
    var missing = [];
    if (nums.length >= 3) {
      var seen = {};
      nums.forEach(function (n) { seen[n] = (seen[n] || 0) + 1; });
      var max = Math.max.apply(null, nums);
      var restarts = nums.filter(function (n) { return n === 1; }).length;
      if (restarts <= 1 && max <= 1000) {
        for (var i = 1; i <= max; i++) if (!seen[i]) missing.push(i);
      }
    }
    return { count: list.length, numbered: nums.length,
      maxNumber: nums.length ? Math.max.apply(null, nums) : 0, missing: missing };
  }
  /* نوع السؤال للطالب: 1 اختياري، 2 صح/غلط، 3 مقالي. صح/غلط متخزن
     تاريخيًا كاختياري بإجابتين True/False، فبنعرفه من الاختيارات نفسها
     من غير ما نغيّر بيانات الامتحانات القديمة. */
  function questionKind(q) {
    if (!q || q.type === "essay" || !Array.isArray(q.choices) ||
        q.choices.length < 2) return "essay";
    if (q.type === "tf" || q.type === "trueFalse" || q.kind === "tf") return "tf";
    if (q.choices.length === 2) {
      var words = q.choices.map(function (c) {
        return String(c || "").trim().toLowerCase()
          .replace(/^[\s()[\]{}:：.\-–—]+|[\s()[\]{}:：.\-–—]+$/g, "");
      });
      var trueWords = ["true", "t", "yes", "y", "صح", "صواب", "نعم"];
      var falseWords = ["false", "f", "no", "n", "خطأ", "خطا", "غلط", "لا"];
      var hasTrue = words.some(function (w) { return trueWords.indexOf(w) >= 0; });
      var hasFalse = words.some(function (w) { return falseWords.indexOf(w) >= 0; });
      if (hasTrue && hasFalse) return "tf";
      if (/true\s*(?:&|and|\/)\s*false|صح\s*(?:و|\/)\s*(?:خطأ|غلط)/i
          .test(String(q.section || ""))) return "tf";
    }
    return "mcq";
  }
  function normalizeQuestionKind(kind) {
    return ["mcq", "tf", "essay"].indexOf(kind) >= 0 ? kind : "all";
  }
  function questionKindCounts(questions) {
    var counts = { all: 0, mcq: 0, tf: 0, essay: 0 };
    (Array.isArray(questions) ? questions : []).forEach(function (q) {
      counts.all++;
      counts[questionKind(q)]++;
    });
    return counts;
  }
  /* كل الأسئلة أسئلة عادية مرقمة ورا بعضها بترتيب الملف نفسه،
     وصح/غلط مش جزء منفصل ولا في مستطيل لوحده. «أول 80» والنطاق
     (من 20 إلى 40 مثلًا) بيتحسبوا على كل أسئلة الملف بترتيبه،
     فبيشملوا اختياري وصح/غلط ومقالي زي ما هم، من غير اختيار نوع. */
  function orderedQuestionIndices(questions, kindInput) {
    var kind = normalizeQuestionKind(kindInput);
    var out = [];
    (Array.isArray(questions) ? questions : []).forEach(function (q, i) {
      if (kind === "all" || questionKind(q) === kind) out.push(i);
    });
    return out;
  }
  function normalizeQuestionRange(total, from, to) {
    var size = Math.floor(Number(total) || 0);
    var start = Math.floor(Number(from) || 0);
    var end = Math.floor(Number(to) || 0);
    if (size < 1 || start < 1 || end < start || start > size) return null;
    end = Math.min(end, size);
    return { from: start, to: end, count: end - start + 1 };
  }
  function selectQuestions(questions, order, count, random, rangeInput, kindInput) {
    var source = Array.isArray(questions) ? questions : [];
    var n = Math.floor(Number(count) || 0);
    /* كل الأنواع تيجي مع بعض في قلب الامتحان مرقمة بترتيب الملف:
       مفيش اختيار نوع، وأي نوع قديم محفوظ بيتلغي هنا. */
    var kind = "all";
    var ordered = orderedQuestionIndices(source, kind);
    var range = rangeInput
      ? normalizeQuestionRange(ordered.length, rangeInput.from, rangeInput.to)
      : null;
    var chosen = range
      ? ordered.slice(range.from - 1, range.to)
      : (n > 0 ? ordered.slice(0, n) : ordered);
    var firstDisplayNumber = range ? range.from : 1;
    var list = chosen.map(function (origIndex, pos) {
      return Object.assign({}, source[origIndex], {
        __origIndex: origIndex,
        __kind: questionKind(source[origIndex]),
        __displayNumber: firstDisplayNumber + pos
      });
    });
    if (order === "shuffle" && list.length > 1) {
      var rand = typeof random === "function" ? random : Math.random;
      ["mcq", "tf", "essay"].forEach(function (shuffleKind) {
        var slots = [], pool = [];
        list.forEach(function (q, i) {
          if (questionKind(q) === shuffleKind) { slots.push(i); pool.push(q); }
        });
        for (var i = pool.length - 1; i > 0; i--) {
          var j = Math.floor(rand() * (i + 1));
          var tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
        }
        slots.forEach(function (slot, k) { list[slot] = pool[k]; });
      });
    }
    return list.map(function (q) {
      var out = Object.assign({}, q, { number: q.__displayNumber });
      if (order === "shuffle") delete out.section;
      return out;
    });
  }

  /* إجابات الطالب بتتجمع بترتيب العرض (ترتيب الملف الموحد،
     أو نطاق/نوع/عشوائي)، لكن مفتاح الإجابات بترتيب الامتحان الأصلي.
     لازم كل إجابة ترجع لمكان سؤالها الأصلي قبل الحفظ والتصحيح،
     حتى لو اختار كل الأسئلة؛ غير المختار يتعلم مستبعد. */
  function alignAnswersToOriginal(fullQuestions, selectedIndices, selectedAnswers) {
    var full = Array.isArray(fullQuestions) ? fullQuestions : [];
    var indices = Array.isArray(selectedIndices) ? selectedIndices : [];
    var answers = Array.isArray(selectedAnswers) ? selectedAnswers : [];
    var aligned = full.map(function (q) {
      return q && q.type === "essay" ? "\u0000__not_selected__" : -2;
    });
    indices.forEach(function (orig, pos) {
      var i = Math.floor(Number(orig));
      if (i >= 0 && i < aligned.length && pos < answers.length) {
        aligned[i] = answers[pos];
      }
    });
    return aligned;
  }
  /* نتائج اتسلّمت قبل إصلاح المحاذاة واختارت كل الأسئلة بترتيب عرض
     مختلف: إجاباتها متخزنة بترتيب العرض وquestionIndices بيقول مكان
     كل سؤال الأصلي، فنرجّعها لأماكنها قبل الدرجة والأخطاء. النتائج
     الجديدة عليها answersAligned فما بتتلمسش، والجزئية أصلًا محاذاة. */
  function repairResultAnswers(result, questions) {
    if (!result || !Array.isArray(result.answers) ||
        !Array.isArray(result.questionIndices) ||
        result.questionIndices.length !== result.answers.length ||
        !result.answers.length) return result;
    var indices = result.questionIndices.map(function (i) {
      return Math.floor(Number(i));
    });
    var seen = {};
    var validIndices = indices.every(function (i) {
      if (i < 0 || seen[i]) return false;
      seen[i] = true;
      return true;
    });
    if (!validIndices) return result;
    var maxIndex = Math.max.apply(null, indices);
    if (maxIndex >= indices.length) {
      if (result.answersAligned === true) return result;
      /* نتيجة قديمة جزئية إجاباتها بطول المختار وبترتيب العرض:
         نمدّها لأماكنها الأصلية ونعلّم الباقي مستبعد. */
      var expanded = [];
      for (var ei = 0; ei <= maxIndex; ei++) expanded.push(-2);
      indices.forEach(function (orig, pos) { expanded[orig] = result.answers[pos]; });
      result.answers = expanded;
      result.answersAligned = true;
      result.__answersRepaired = true;
      delete result.grade;
      delete result.percent;
      delete result.details;
      return result;
    }
    if (indices.every(function (orig, pos) { return orig === pos; })) {
      result.answersAligned = true;
      return result;
    }
    /* نفس الطول والترتيب مختلف: الإجابات ممكن تكون بترتيب العرض
       (نتيجة قديمة) أو محاذاة أصلًا وضاعت علامتها، وترتيب المحاذاة
       تاني بيبوّظها (الصح يطلع 14 من 21 مثلًا) وبعدين يتحفظ مبدّل.
       نفرّق بصلاحية الإجابة لسؤالها: إجابة 2 أو 3 على سؤال صح/غلط
       (اختيارين) مستحيلة، فالترتيب اللي بيطلّعها غلط. */
    var permuted = new Array(indices.length);
    indices.forEach(function (orig, pos) { permuted[orig] = result.answers[pos]; });
    var inverse = new Array(indices.length);
    indices.forEach(function (orig, pos) { inverse[pos] = result.answers[orig]; });
    function answersFit(arr) {
      if (!Array.isArray(questions) || !questions.length) return null;
      return indices.every(function (orig) {
        var q = questions[orig];
        if (!q) return true;
        var a = arr[orig];
        if (q.type === "essay") return typeof a === "string" || a === -1 || a === -2;
        var n = Array.isArray(q.choices) ? q.choices.length : 0;
        return a === -1 || (Number.isInteger(a) && a >= 0 && (!n || a < n));
      });
    }
    var fitAsIs = answersFit(result.answers);
    var chosen = null;
    if (fitAsIs === false) {
      /* الترتيب الحالي مستحيل: جرّب فك التبديلة اللي اتحفظت غلط
         الأول، وبعدين تبديلة العرض للمحاذاة. */
      if (answersFit(inverse) === true) chosen = inverse;
      else if (answersFit(permuted) === true) chosen = permuted;
    } else if (result.answersAligned === true) {
      return result;
    } else if (fitAsIs === true && answersFit(permuted) === false) {
      /* محاذاة أصلًا: ما نبدّلهاش */
      result.answersAligned = true;
      return result;
    } else {
      /* الاتنين صالحين شكليًا: نتيجة اتسلّمت بعد ما المحاذاة
         والعلامة دخلوا (2027-01-01) إجاباتها محاذاة، والأقدم
         بترتيب العرض. */
      var createdSec = result.createdAt && Number(result.createdAt.seconds);
      if (createdSec && createdSec >= 1798846860) {
        result.answersAligned = true;
        return result;
      }
      chosen = permuted;
    }
    if (!chosen) return result;
    result.answers = chosen;
    result.answersAligned = true;
    result.__answersRepaired = true;
    delete result.grade;
    delete result.percent;
    delete result.details;
    return result;
  }
  /* تأكيد عدم الأخطاء: الصح يتشال من قايمة الأخطاء، والغلط أو اللي من
     غير إجابة يفضل ويتكرر في الجولة اللي بعدها. */
  function mistakesRetestOutcome(items, answers) {
    var correctKeys = [], wrongItems = [], correctItems = [];
    (Array.isArray(items) ? items : []).forEach(function (item, i) {
      var chosen = answers && Number.isInteger(Number(answers[i]))
        ? Number(answers[i]) : -1;
      if (item && chosen >= 0 && chosen === Number(item.correctIndex)) {
        correctItems.push(item);
        (item.keys || []).forEach(function (key) {
          if (correctKeys.indexOf(key) < 0) correctKeys.push(key);
        });
      } else if (item) {
        wrongItems.push(item);
      }
    });
    return { correctKeys: correctKeys, correctItems: correctItems,
      wrongItems: wrongItems };
  }

  /* يقسّم فقط لو العدد/الحجم يحتاج؛ ملف 300 سؤال العادي يفضل امتحانًا واحدًا */
  function chunkReadyQuestions(questions, title, createdByName) {
    var chunks = [], current = [];
    (questions || []).forEach(function (q) {
      var candidate = current.concat(q);
      if (current.length && (candidate.length > MAX_QUESTIONS_PER_EXAM ||
          estimateExamBytes(title, candidate, createdByName) > MAX_EXAM_DOC_BYTES)) {
        chunks.push(current);
        current = [q];
      } else {
        current = candidate;
      }
    });
    if (current.length) chunks.push(current);
    return chunks;
  }

  /* ---------- قراءة PDF: worker أولًا، ورجوع تلقائي للقراءة في الصفحة ----------
     كل محاولة لها مهلة خمول: أي تقدّم (heartbeat) يمدّها، ولو علّقت أو فشلت
     نلغيها ونجرّب اللي بعدها. أخطاء الملف نفسه (كلمة سر/صور بلا نص) لا تُعاد. */
  function pdfErrorCode(error) {
    return String((error && (error.code || error.name || error.message)) || "").toLowerCase();
  }
  function isDefinitivePdfError(error) {
    var text = pdfErrorCode(error) + " " + String((error && error.message) || "").toLowerCase();
    return text.indexOf("password") >= 0 || text.indexOf("encrypted") >= 0 ||
      text.indexOf("pdf-scanned-no-text") >= 0;
  }
  function runPdfAttempts(attempts, options) {
    var opts = options || {};
    var failures = [];
    function tryAttempt(index) {
      if (index >= attempts.length) {
        var finalError = new Error("pdf-read-failed: " + failures.map(function (f) {
          return f.name + "=" + f.message;
        }).join("; "));
        finalError.code = "pdf-read-failed";
        finalError.failures = failures;
        throw finalError;
      }
      var attempt = attempts[index];
      var timeoutMs = attempt.timeoutMs || opts.timeoutMs || 30000;
      return new Promise(function (resolve, reject) {
        var settled = false, cancel = null, timer = null;
        function arm() {
          clearTimeout(timer);
          timer = setTimeout(function () {
            if (settled) return;
            settled = true;
            if (cancel) { try { cancel(); } catch (e) {} }
            var err = new Error("pdf-timeout");
            err.code = "pdf-timeout";
            reject(err);
          }, timeoutMs);
        }
        var controls = {
          heartbeat: function () { if (!settled) arm(); },
          onCancel: function (fn) { cancel = fn; }
        };
        arm();
        Promise.resolve()
          .then(function () { return attempt.run(controls); })
          .then(function (result) {
            if (settled) return;
            settled = true; clearTimeout(timer); resolve(result);
          }, function (error) {
            if (settled) return;
            settled = true; clearTimeout(timer); reject(error);
          });
      }).catch(function (error) {
        failures.push({
          name: attempt.name,
          message: String((error && (error.code || error.message)) || error || "unknown")
        });
        if (isDefinitivePdfError(error) || index === attempts.length - 1) {
          if (failures.length > 1 || attempt.name === "page") {
            var wrapped = new Error("pdf-read-failed: " + failures.map(function (f) {
              return f.name + "=" + f.message;
            }).join("; "));
            wrapped.code = isDefinitivePdfError(error)
              ? String((error && (error.code || error.message)) || "pdf-read-failed")
              : "pdf-read-failed";
            wrapped.failures = failures;
            throw wrapped;
          }
          throw error;
        }
        if (opts.onFallback) opts.onFallback(attempt.name, error);
        return tryAttempt(index + 1);
      });
    }
    return tryAttempt(0);
  }

  function uploadErrorMessage(stage, error) {
    var code = String((error && (error.code || error.name)) || "").toLowerCase();
    var message = String((error && error.message) || "").toLowerCase();
    if (stage === "profile") {
      if (message.indexOf("blocked") >= 0) return "حسابك محظور، كلّم الإدارة";
      if (code.indexOf("permission-denied") >= 0) {
        return "قاعدة البيانات رفضت إصلاح حسابك، جرّب تاني ولو فضلت كده كلّم الإدارة";
      }
      return "معرفناش نتأكد من حسابك قبل الرفع، اتأكد من النت وجرّب تاني";
    }
    if (stage === "extract") {
      if (message.indexOf("unsupported-format") >= 0) return "صيغة الملف مش مدعومة، ارفع PDF أو Word أو Excel أو نص";
      if (message.indexOf("password") >= 0 || message.indexOf("encrypted") >= 0 ||
          code.indexOf("password") >= 0) {
        return "الملف محمي بكلمة سر، شيل الحماية وارفعه تاني";
      }
      if (message.indexOf("pdf-scanned-no-text") >= 0 || code.indexOf("pdf-scanned") >= 0) {
        return "الملف ده صور ممسوحة من غير نص، ارفع نسخة فيها نص أو الصق الأسئلة كنص";
      }
      if (message.indexOf("invalidpdf") >= 0 || message.indexOf("invalid pdf") >= 0 ||
          message.indexOf("missingpdf") >= 0 || message.indexOf("formaterror") >= 0) {
        return "الملف مش PDF سليم أو تالف، ارفع نسخة تانية منه";
      }
      if (message.indexOf("ocr-incomplete") >= 0 || code.indexOf("ocr-incomplete") >= 0) {
        return "قراءة التصوير (OCR) ما كمّلتش كل الصفحات، ارفع نفس الملف تاني وهيكمّل من اللي خلص بدل ما يبدأ من الصفر";
      }
      if (message.indexOf("ocr-failed") >= 0 || code.indexOf("ocr-failed") >= 0) {
        return "قراءة التصوير (OCR) وقفت على الجهاز ده، ارفع نفس الملف تاني وهيكمّل من اللي خلص، أو جرّب من كمبيوتر";
      }
      if (message.indexOf("pdf-read-failed") >= 0) {
        return "معرفناش نقرأ PDF على الجهاز ده لا بالطريقة السريعة ولا البديلة، حدّث الصفحة وجرّب تاني أو الصق الأسئلة كنص";
      }
      if (message.indexOf("pdf-timeout") >= 0) {
        return "قراءة الملف علّقت على الجهاز ده وجرّبنا الطريقة البديلة، اقفل الصفحة وافتحها وارفع الملف تاني أو الصق الأسئلة كنص";
      }
      return "معرفناش نقرأ الملف على الجهاز ده، جرّب تاني أو الصق الأسئلة كنص";
    }
    if (stage === "access-sync") {
      return "مزامنة بطاقة التفعيل قبل الرفع ما كمّلتش (" + (code || "unknown") +
        ")، حدّث الصفحة وجرّب تاني";
    }
    if (code.indexOf("permission-denied") >= 0) {
      var stageName = stage === "save-key" ? "حفظ مفتاح إجابات الامتحان"
        : stage === "save-exam" || stage === "save" ? "حفظ الامتحان نفسه"
        : "حفظ الامتحان";
      return "قاعدة البيانات رفضت " + stageName + " (permission-denied): " +
        "اتأكد إن بطاقة «رفع الملفات» مفعّلة على حسابك وإن الرفع مفتوح، وبعدين جرّب تاني";
    }
    if (code.indexOf("unavailable") >= 0 || code.indexOf("deadline-exceeded") >= 0 ||
        code.indexOf("network") >= 0 || message.indexOf("network") >= 0 ||
        message.indexOf("offline") >= 0) {
      return "الاتصال قطع أثناء حفظ الامتحان، اتأكد من النت ودوس ارفع تاني";
    }
    if (code.indexOf("invalid-argument") >= 0 || message.indexOf("maximum") >= 0 ||
        message.indexOf("too large") >= 0 || message.indexOf("exceeds") >= 0) {
      return "بيانات الامتحان أكبر من حد الحفظ، قسّم الملف جزأين وارفع كل جزء لوحده";
    }
    if (code.indexOf("resource-exhausted") >= 0) {
      return "قاعدة البيانات وصلت لحد الاستخدام دلوقتي، استنى شوية وجرّب تاني";
    }
    return "معرفناش نحفظ الامتحان في قاعدة البيانات، جرّب تاني";
  }

  /* ---------- روابط صوتية: صوت بس، من غير أي فيديو ظاهر عند الطالب ---------- */
  /* مقدمة القرآن بقت فيديو intro.mp4 داخل التطبيق، مش رابط افتراضي */
  var DEFAULT_AUDIO_LINKS = [];
  function classifyAudioLink(rawUrl) {
    var url;
    try { url = new URL(String(rawUrl || "").trim()); } catch (e) { return null; }
    if (url.protocol !== "https:") return null;
    var host = url.hostname.toLowerCase().replace(/^www\./, "").replace(/^m\./, "");
    var path = url.pathname;
    if (host === "youtu.be" || host === "youtube.com" || host === "youtube-nocookie.com" ||
        host === "music.youtube.com") {
      var id = "";
      if (host === "youtu.be") id = path.split("/").filter(Boolean)[0] || "";
      else if (path === "/watch") id = url.searchParams.get("v") || "";
      else {
        var parts = path.split("/").filter(Boolean);
        if (["shorts", "embed", "live", "v"].indexOf(parts[0]) >= 0) id = parts[1] || "";
      }
      if (!/^[A-Za-z0-9_-]{6,20}$/.test(id)) return null;
      return { kind: "youtube", url: url.href, videoId: id,
        embedUrl: "https://www.youtube-nocookie.com/embed/" + id +
          "?autoplay=1&controls=0&rel=0&playsinline=1" };
    }
    if (host === "facebook.com" || host === "fb.watch" || host === "fb.com") {
      /* رابط مشاركة القرآن اللي بعته أحمد يتحول للرابط الأصلي، لأن التضمين
         برابط المشاركة لا يشتغل صوتًا في الغالب */
      var fbUrl = url.href;
      if (/^\/share\/v\/1FhGL2s2Jm\/?$/.test(path)) {
        fbUrl = "https://www.facebook.com/reel/2059263018092235/";
      }
      return { kind: "facebook", url: fbUrl,
        embedUrl: "https://www.facebook.com/plugins/video.php?href=" +
          encodeURIComponent(fbUrl) +
          "&show_text=false&autoplay=true&mute=false&playsinline=true&width=560" };
    }
    if (/\.(mp3|m4a|aac|ogg|oga|opus|wav|flac)(\?|#|$)/i.test(url.href)) {
      return { kind: "audio", url: url.href, embedUrl: "" };
    }
    return null;
  }
  function audioLinkKey(rawUrl) {
    var info = classifyAudioLink(rawUrl);
    if (!info) return "";
    if (info.kind === "youtube") return "youtube:" + info.videoId;
    var url;
    try { url = new URL(info.url); } catch (e) { return info.kind + ":" + info.url; }
    if (info.kind === "facebook") {
      var m = url.pathname.match(/\/(?:reel|videos?)\/(\d+)/) ||
        (url.searchParams.get("v") ? [null, url.searchParams.get("v")] : null);
      if (m) return "facebook:" + m[1];
    }
    return info.kind + ":" + url.origin + url.pathname.replace(/\/$/, "");
  }
  /* الافتراضي «قرآن» أول واحد دايمًا، ولو الأدمن نشره بنفسه ما يتكررش */
  function mergeAudioLinks(published) {
    var seen = {}, out = [];
    DEFAULT_AUDIO_LINKS.concat(Array.isArray(published) ? published : []).forEach(function (item) {
      if (!item || !classifyAudioLink(item.url)) return;
      var key = audioLinkKey(item.url);
      if (key && seen[key]) return;
      if (key) seen[key] = true;
      out.push(item);
    });
    return out;
  }
  function validateAudioLink(title, rawUrl) {
    if (!String(title || "").trim()) return "اكتب اسم الرابط، مثال: قرآن";
    if (String(title).trim().length > 80) return "اسم الرابط طويل قوي، اختصره";
    if (!classifyAudioLink(rawUrl)) {
      return "الرابط ده مش مدعوم: حط رابط صوت مباشر MP3 أو رابط فيسبوك أو يوتيوب يبدأ بـ https";
    }
    return "";
  }

  /* ---------- فيديو intro يتحكم فيه الأدمن: مقاطع Firestore ----------
     المقطع 300KiB ثنائي = 409600 حرف base64، مستند آمن تحت حد 1MiB.
     الحد الأقصى 10MiB = 35 مقطعًا بالكتير. */
  var INTRO_MAX_BYTES = 10 * 1024 * 1024;
  var INTRO_CHUNK_BYTES = 300 * 1024;
  var INTRO_MIME_TYPES = ["video/mp4", "video/webm", "video/quicktime"];
  function introChunkCount(sizeBytes) {
    var n = Number(sizeBytes);
    return Number.isFinite(n) && n > 0 ? Math.ceil(n / INTRO_CHUNK_BYTES) : 0;
  }
  function introMimeOf(file) {
    var type = String((file && file.type) || "").toLowerCase();
    if (INTRO_MIME_TYPES.indexOf(type) >= 0) return type;
    var name = String((file && file.name) || "").toLowerCase();
    if (/\.mp4$/.test(name)) return "video/mp4";
    if (/\.webm$/.test(name)) return "video/webm";
    if (/\.mov$/.test(name)) return "video/quicktime";
    return "";
  }
  function validateIntroVideo(file) {
    if (!file || !Number(file.size)) return "اختار ملف فيديو الأول";
    if (!introMimeOf(file)) return "الصيغة دي مش مدعومة: ارفع فيديو MP4 (الأفضل) أو WebM أو MOV";
    if (Number(file.size) > INTRO_MAX_BYTES) {
      return "الفيديو كبير قوي (" + (Number(file.size) / 1048576).toFixed(1) +
        " ميجا)، الحد الأقصى 10 ميجا. قصّره أو اضغطه وارفعه تاني";
    }
    return "";
  }

  /* ---------- امتحان إجباري من الأدمن بمدة ثابتة ---------- */
  function isMandatoryExam(exam) { return !!(exam && exam.mandatory === true); }
  /* مصدر الامتحان: لوحة التحكم (إجباري/أدمن) له عدد محاولات؛ ملف
     رفعه طالب محاولاته مفتوحة. الدرجة وPreview والأخطاء في الكل على طول.
     القديم بلا حقل مصدر: الإجباري أو createdByLevel=0 (الأدمن) = لوحة
     تحكم، وغيره ملف مرفوع فيبقى مفتوح على طول. */
  function examSource(exam) {
    if (!exam) return "upload";
    var s = exam.examSource || exam.source;
    if (s === "admin" || s === "upload") return s;
    return (exam.mandatory === true || Number(exam.createdByLevel) === 0)
      ? "admin" : "upload";
  }
  function isAdminExam(exam) { return examSource(exam) === "admin"; }
  function isUploadedExam(exam) { return examSource(exam) === "upload"; }
  /* حد المحاولات: null = مفتوح بلا حد (ملف مرفوع) */
  function attemptsLimit(exam) {
    return isUploadedExam(exam) ? null : mandatoryAttemptsLimit(exam);
  }
  function mandatoryDuration(exam) {
    return isMandatoryExam(exam) ? clampDuration(exam.durationMinutes) : null;
  }
  function mandatoryAppliesTo(exam, student) {
    if (!isMandatoryExam(exam) || !student) return false;
    var type = exam.mandatoryTargetType || "all";
    if (type === "level") return Number(student.level) === Number(exam.mandatoryTargetLevel);
    if (type === "students") {
      return (Array.isArray(exam.mandatoryTargetStudentIds)
        ? exam.mandatoryTargetStudentIds : []).map(String).indexOf(String(student.uid)) >= 0;
    }
    return true;
  }
  function examStarted(exam, nowMs) {
    var at = Number(exam && exam.startsAtMs) || 0;
    return at <= (Number(nowMs) || Date.now());
  }
  /* نافذة الامتحان الإجباري: وقت فتح ووقت قفل يحددهما الأدمن (0 = بلا حد).
     الفتح الفعلي هو الأحدث بين جدولة «بعد كام دقيقة» ووقت الفتح. */
  function mandatoryOpensAt(exam) {
    return Math.max(Number(exam && exam.startsAtMs) || 0,
      Number(exam && exam.opensAtMs) || 0);
  }
  function mandatoryClosesAt(exam) {
    return Number(exam && exam.closesAtMs) || 0;
  }
  function mandatoryWindowState(exam, nowMs) {
    var now = Number(nowMs) || Date.now();
    var closes = mandatoryClosesAt(exam);
    if (closes > 0 && now >= closes) return "closed";
    if (now < mandatoryOpensAt(exam)) return "before";
    return "open";
  }
  function validateMandatoryWindow(opensAtMs, closesAtMs, nowMs) {
    var opens = Number(opensAtMs) || 0, closes = Number(closesAtMs) || 0;
    var now = Number(nowMs) || Date.now();
    if (closes > 0 && closes <= now) return "وقت قفل الامتحان لازم يكون في المستقبل";
    if (opens > 0 && closes > 0 && closes <= opens) {
      return "وقت قفل الامتحان لازم يكون بعد وقت فتحه";
    }
    return "";
  }
  /* موعد قفل الاختبار الجاري: الأقرب بين انتهاء المدة ووقت قفل الامتحان */
  function examDeadlineMs(startedAtMs, durationMinutes, closesAtMs) {
    var start = Number(startedAtMs) || Date.now();
    var byDuration = start + clampDuration(durationMinutes) * 60000;
    var closes = Number(closesAtMs) || 0;
    return closes > 0 ? Math.min(byDuration, closes) : byDuration;
  }
  function examTimeLeftMs(deadlineMs, nowMs) {
    return Math.max(0, (Number(deadlineMs) || 0) - (Number(nowMs) || Date.now()));
  }
  function formatCountdown(ms) {
    var total = Math.ceil(Math.max(0, Number(ms) || 0) / 1000);
    var h = Math.floor(total / 3600), m = Math.floor(total % 3600 / 60), s = total % 60;
    var mm = String(m).padStart(2, "0"), ss = String(s).padStart(2, "0");
    return h > 0 ? h + ":" + mm + ":" + ss : mm + ":" + ss;
  }
  function messageDue(message, nowMs) {
    var at = Number(message && message.scheduledAtMs) || 0;
    return at <= (Number(nowMs) || Date.now());
  }
  /* عدد محاولات الامتحان الإجباري يكتبه الأدمن (افتراضي 1، حد أقصى 20).
     كل بدء يتسجل مستند محاولة برقم محدد، فالطالب ما يقدرش يتجاوز العدد،
     والمحاولة اللي وقتها/قفل الامتحان خلص وهي شغالة تتحسب مستخدمة. */
  var MAX_MANDATORY_ATTEMPTS = 20;
  function mandatoryAttemptsLimit(exam) {
    var n = Number(exam && exam.mandatoryAttempts);
    return Number.isInteger(n) && n >= 1
      ? Math.min(MAX_MANDATORY_ATTEMPTS, n) : 1;
  }
  function validateMandatoryAttempts(value) {
    var n = Number(value);
    return Number.isInteger(n) && n >= 1 && n <= MAX_MANDATORY_ATTEMPTS
      ? "" : "اكتب عدد محاولات الامتحان من 1 لـ" + MAX_MANDATORY_ATTEMPTS;
  }
  function mandatoryAttemptId(examId, studentUid, attemptNumber) {
    return String(examId) + "_" + String(studentUid) + "_" + Number(attemptNumber);
  }
  function mandatoryAttemptState(exam, attempts, submittedCount, nowMs) {
    var now = Number(nowMs) || Date.now();
    var limit = mandatoryAttemptsLimit(exam);
    var list = (Array.isArray(attempts) ? attempts : []).filter(function (a) {
      return a && String(a.examId) === String(exam && exam.id);
    });
    var numbers = {}, usedNumbers = [];
    list.forEach(function (a) {
      var n = Number(a.attemptNumber);
      if (Number.isInteger(n) && n >= 1 && !numbers[n]) {
        numbers[n] = true; usedNumbers.push(n);
      }
    });
    var submitted = Math.max(0, Math.floor(Number(submittedCount) || 0));
    /* نتائج قديمة قبل تسجيل المحاولات تتحسب محاولات مستخدمة برضه */
    var used = Math.max(usedNumbers.length, submitted);
    var active = list.filter(function (a) {
      return a.status === "started" && Number(a.deadlineMs) > now;
    }).sort(function (a, b) {
      return Number(b.attemptNumber) - Number(a.attemptNumber);
    })[0] || null;
    var nextAttemptNumber = 1;
    while (numbers[nextAttemptNumber]) nextAttemptNumber++;
    var windowState = mandatoryWindowState(exam, now);
    var exhausted = !active && used >= limit;
    return {
      limit: limit,
      used: Math.min(used, limit),
      submittedCount: submitted,
      remaining: Math.max(0, limit - used),
      activeAttempt: active,
      nextAttemptNumber: nextAttemptNumber,
      windowState: windowState,
      exhausted: exhausted,
      canResume: !!active && windowState === "open",
      canStart: !active && !exhausted && windowState === "open" &&
        nextAttemptNumber <= limit
    };
  }
  function pendingMandatoryExam(exams, submittedExamIds, student, nowMs,
      attemptsByExamId, submittedCountsByExamId) {
    var done = {};
    (Array.isArray(submittedExamIds) ? submittedExamIds : []).forEach(function (id) {
      done[String(id)] = true;
    });
    return (Array.isArray(exams) ? exams : []).find(function (ex) {
      if (!mandatoryAppliesTo(ex, student) ||
          mandatoryWindowState(ex, nowMs) !== "open") return false;
      var attempts = attemptsByExamId && attemptsByExamId[String(ex.id)];
      var submittedCount = submittedCountsByExamId
        ? Number(submittedCountsByExamId[String(ex.id)]) || 0
        : (done[String(ex.id)] ? 1 : 0);
      var state = mandatoryAttemptState(ex, attempts || [], submittedCount, nowMs);
      /* اللي سلّم مرة مش مجبر يعيد باقي المحاولات؛ الإعادة اختيارية
         لحد عدد المحاولات. واللي محاولاته خلصت ما يعطّلش باقي الامتحانات. */
      return !!state.activeAttempt ||
        (!done[String(ex.id)] && !state.exhausted);
    }) || null;
  }
  /* إجابات الامتحان: نسخة جديدة لكل اختيار حتى لا تضيع إجابة سؤال عند التنقل */
  function normalizeAnswers(questions, saved) {
    var list = Array.isArray(questions) ? questions : [];
    var old = Array.isArray(saved) ? saved : [];
    return list.map(function (q, i) {
      if (q && q.type === "essay") {
        return typeof old[i] === "string" ? old[i].slice(0, 5000) : "";
      }
      var choice = old[i] === null || old[i] === undefined || old[i] === "" ? -1 : Number(old[i]);
      var count = q && Array.isArray(q.choices) ? q.choices.length : 0;
      return Number.isInteger(choice) && choice >= 0 && choice < count ? choice : -1;
    });
  }
  function setAnswer(answers, questionIndex, choiceIndex, choiceCount) {
    var next = Array.isArray(answers) ? answers.slice() : [];
    var qi = Number(questionIndex), ci = Number(choiceIndex), count = Number(choiceCount);
    if (!Number.isInteger(qi) || qi < 0 || qi >= next.length) return next;
    if (!Number.isInteger(ci) || ci < 0 || (Number.isInteger(count) && count > 0 && ci >= count)) return next;
    next[qi] = ci;
    return next;
  }
  function answeredCount(answers) {
    return (Array.isArray(answers) ? answers : []).filter(function (a) {
      return typeof a === "string" ? a.trim().length > 0 : Number(a) >= 0;
    }).length;
  }
  function objectiveCount(questions) {
    return (Array.isArray(questions) ? questions : [])
      .filter(function (q) { return !q || q.type !== "essay"; }).length;
  }
  function essayCount(questions) {
    return (Array.isArray(questions) ? questions : [])
      .filter(function (q) { return q && q.type === "essay"; }).length;
  }
  function essayTotalMarks(questions) {
    return (Array.isArray(questions) ? questions : []).reduce(function (sum, q) {
      return sum + (q && q.type === "essay"
        ? (Number(q.marks) > 0 ? Number(q.marks) : 1) : 0);
    }, 0);
  }


  /* حمولة نتيجة التسليم: قيم مضمونة ضمن حدود قواعد Firestore
     (عنوان <=160، اسم 2..80، ID من 3..30، فرقة 1..4، مدة 1..600)
     ومن غير undefined. legacy=true يشيل objectiveTotal/essayTotal
     عشان القواعد القديمة المنشورة قبل حقول المقالي ما ترفضش
     التسليم؛ الأدمن بيحسبهم من أسئلة الامتحان وقت النشر. */
  function resultPayload(input, legacy) {
    input = input || {};
    var answers = (Array.isArray(input.answers) ? input.answers : []).map(function (a) {
      return typeof a === "string" ? a.slice(0, 5000)
        : (Number.isInteger(Number(a)) ? Number(a) : -1);
    });
    /* سقف حجم مستند Firestore ‏1MiB: لو إجابات المقالي طويلة جدًا
       نقصّرها تدريجيًا بدل ما التسليم يقع كله */
    var size = JSON.stringify(answers).length;
    var cap = 5000;
    while (size > 850000 && cap > 200) {
      cap = Math.floor(cap / 2);
      answers = answers.map(function (a) {
        return typeof a === "string" ? a.slice(0, cap) : a;
      });
      size = JSON.stringify(answers).length;
    }
    var name = clampText(input.studentName, 80, "طالب");
    if (name.length < 2) name = (name + "طالب").slice(0, 80);
    var uidText = clampText(input.universityId, 30, "000");
    while (uidText.length < 3) uidText += "0";
    var out = {
      examId: String(input.examId || ""),
      examTitle: clampText(input.examTitle, 160, "امتحان"),
      studentUid: String(input.studentUid || ""),
      studentName: name,
      universityId: uidText,
      level: validLevel(input.level) ? Number(input.level) : 1,
      answers: answers,
      totalQuestions: answers.length,
      durationMinutes: Math.min(600, Math.max(1,
        parseInt(input.durationMinutes, 10) || 30)),
      status: "pending", grade: null, percent: null, published: false
    };
    if (!legacy) {
      out.objectiveTotal = Math.max(0, parseInt(input.objectiveTotal, 10) || 0);
      out.essayTotal = Math.max(0, Number(input.essayTotal) || 0);
      if (Array.isArray(input.questionIndices) && input.questionIndices.length) {
        out.questionIndices = input.questionIndices
          .map(function (i) { return Math.floor(Number(i)); })
          .filter(function (i) { return i >= 0 && i < 500; }).slice(0, 500);
      }
      out.selectionKind = normalizeQuestionKind(input.selectionKind);
      if (input.answersAligned === true) out.answersAligned = true;
    }
    if (input.attemptId) {
      out.attemptId = String(input.attemptId);
      out.attemptNumber = Math.max(1, parseInt(input.attemptNumber, 10) || 1);
    }
    return out;
  }
  function submitErrorMessage(error) {
    var code = error && error.code ? String(error.code) : "";
    if (code.indexOf("permission-denied") >= 0)
      return "التسليم اترفض من قواعد الموقع (permission-denied): غالبًا قواعد Firestore لسه قديمة أو الامتحانات موقوفة من الإدارة. حدّث الصفحة وحاول تاني، ولو فضل كده الإدارة تنشر قواعد firestore-rules-exam.txt الجديدة.";
    if (code.indexOf("unavailable") >= 0 || code.indexOf("deadline") >= 0)
      return "النت قطع وقت التسليم، إجاباتك لسه موجودة. اضغط تسليم الإجابات تاني لما النت يرجع.";
    if (code.indexOf("unauthenticated") >= 0)
      return "جلستك خلصت، حدّث الصفحة وادخل تاني وبعدين سلّم.";
    if (code.indexOf("resource-exhausted") >= 0)
      return "الموقع مضغوط دلوقتي، استنى دقيقة واضغط تسليم الإجابات تاني.";
    return "معرفناش نسلّم" + (code ? " (" + code + ")" : "") +
      "، إجاباتك لسه موجودة، اضغط تسليم الإجابات تاني.";
  }

  /* تعديل امتحان موجود وهو شغال: الأدمن يغيّر العنوان والمدة ووقت
     الفتح/القفل والاستهداف وتفعيل/إلغاء الإجباري، من غير لمس الأسئلة.
     وقت الفتح المختار في نموذج التعديل هو الفتح الفعلي، فبنصفّر جدولة
     «بعد كام دقيقة» القديمة startsAtMs. القفل في الماضي مسموح في التعديل
     عشان الأدمن يقدر يقفل الامتحان فورًا. */
  /* مراجعة الطالب لإجاباته (Preview): شغالة افتراضيًا، والأدمن يقفلها
     لكل امتحان لوحده بـ reviewEnabled=false. الامتحانات القديمة بلا
     الحقل تعتبر المراجعة مفتوحة زي ما كانت. */
  function reviewEnabled(exam) {
    return !exam || exam.reviewEnabled !== false;
  }
  /* الدرجة وPreview والأخطاء يظهروا للطالب على طول من غير موافقة
     ولا نشر من الإدارة، في كل الامتحانات بما فيها القديمة اللي عمرها
     ما اتوافق عليها. مفيش اختيار إظهار/إخفاء. درجة المقال لوحدها
     يدوية وتفضل قيد المراجعة لحد ما الأدمن يكتبها. */
  function gradeVisible(result) {
    return !!result;
  }

  function examEditFields(edit) {
    edit = edit || {};
    var title = clampText(edit.title, 160, "");
    if (!title) return { error: "اكتب عنوان الامتحان" };
    var mandatory = edit.mandatory === true;
    var duration = Number(edit.durationMinutes);
    if (!Number.isInteger(duration) || duration < 1 || duration > 600) {
      return { error: "حدد مدة الامتحان بالدقائق من 1 لـ600" };
    }
    var attempts = edit.mandatoryAttempts === undefined ? 1 : Number(edit.mandatoryAttempts);
    var attemptsError = validateMandatoryAttempts(attempts);
    if (attemptsError) return { error: attemptsError };
    var targetType = ["all", "level", "students"].indexOf(edit.mandatoryTargetType) >= 0
      ? edit.mandatoryTargetType : "all";
    var targetLevel = targetType === "level" ? Number(edit.mandatoryTargetLevel) : null;
    if (targetType === "level" && !validLevel(targetLevel)) {
      return { error: "اختار الفرقة المستهدفة" };
    }
    var seen = {}, targetIds = [];
    (Array.isArray(edit.mandatoryTargetStudentIds) ? edit.mandatoryTargetStudentIds : [])
      .forEach(function (id) {
        id = String(id || "").trim();
        if (id && !seen[id] && targetIds.length < 500) { seen[id] = true; targetIds.push(id); }
      });
    if (targetType === "students" && !targetIds.length) {
      return { error: "اختار طالب واحد على الأقل للامتحان الإجباري" };
    }
    var opensAtMs = Math.max(0, Math.floor(Number(edit.opensAtMs) || 0));
    var closesAtMs = Math.max(0, Math.floor(Number(edit.closesAtMs) || 0));
    if (opensAtMs > 4102444800000 || closesAtMs > 4102444800000) {
      return { error: "وقت فتح/قفل الامتحان مش مظبوط" };
    }
    if (opensAtMs > 0 && closesAtMs > 0 && closesAtMs <= opensAtMs) {
      return { error: "وقت قفل الامتحان لازم يكون بعد وقت فتحه" };
    }
    return { fields: {
      title: title,
      mandatory: mandatory,
      examSource: mandatory ? "admin"
        : (edit.examSource === "admin" || edit.examSource === "upload"
          ? edit.examSource : "upload"),
      durationMinutes: duration,
      mandatoryAttempts: attempts,
      reviewEnabled: edit.reviewEnabled !== false,
      mandatoryTargetType: targetType,
      mandatoryTargetLevel: targetLevel,
      mandatoryTargetStudentIds: targetType === "students" ? targetIds : [],
      startsAtMs: 0,
      opensAtMs: opensAtMs,
      closesAtMs: closesAtMs
    } };
  }

  function validateMandatoryExam(title, durationMinutes, questionCount, attempts) {
    if (!String(title || "").trim()) return "اكتب عنوان الامتحان الإجباري";
    var d = Number(durationMinutes);
    if (!Number.isInteger(d) || d < 1 || d > 600) return "حدد مدة الامتحان بالدقائق من 1 لـ600";
    if (attempts !== undefined) {
      var attemptsError = validateMandatoryAttempts(attempts);
      if (attemptsError) return attemptsError;
    }
    if (!Number(questionCount)) return "مفيش أسئلة اختيارات جاهزة في الملف ده";
    if (Number(questionCount) > MAX_QUESTIONS_PER_EXAM) {
      return "الامتحان الإجباري حدّه 500 سؤال، قسّم الملف أو قلّل الأسئلة";
    }
    return "";
  }

  var api = {
    LEVELS: LEVELS,
    levelLabel: levelLabel,
    validLevel: validLevel,
    defaultSettings: defaultSettings,
    normalizeSettings: normalizeSettings,
    FLOOS_FEATURES: FLOOS_FEATURES, FLOOS_PRESETS: FLOOS_PRESETS, floosFeatureLabel: floosFeatureLabel,
    normalizeFloosFeatures: normalizeFloosFeatures,
    floosCanUse: floosCanUse, floosHasAnyAccess: floosHasAnyAccess,
    floosHighestAttempts: floosHighestAttempts,
    floosEffectiveAttemptsLimit: floosEffectiveAttemptsLimit,
    floosCanTakeExam: floosCanTakeExam,
    floosCodeFromBytes: floosCodeFromBytes, normalizeFloosCode: normalizeFloosCode,
    validFloosCode: validFloosCode, formatFloosCode: formatFloosCode,
    floosCodeBoundTo: floosCodeBoundTo,
    floosAccessFromEntitlements: floosAccessFromEntitlements,
    floosRedeemErrorText: floosRedeemErrorText,
    examsLoadErrorText: examsLoadErrorText,
    floosMessageHtml: floosMessageHtml,
    examMode: examMode,
    canUpload: canUpload,
    canTakeExam: canTakeExam,
    canViewQuestions: canViewQuestions,
    sessionVersionOf: sessionVersionOf,
    sessionState: sessionState,
    messageVisibleTo: messageVisibleTo,
    unseenMessages: unseenMessages,
    pruneDismissedIds: pruneDismissedIds,
    remainingMessages: remainingMessages,
    clampDuration: clampDuration,
    broadcastMessageId: broadcastMessageId,
    validateRegistration: validateRegistration,
    MAX_QUESTIONS_PER_EXAM: MAX_QUESTIONS_PER_EXAM,
    MAX_EXAM_DOC_BYTES: MAX_EXAM_DOC_BYTES,
    clampText: clampText, clampTextBytes: clampTextBytes,
    sanitizeReadyQuestions: sanitizeReadyQuestions,
    selectQuestions: selectQuestions, completenessCheck: completenessCheck,
    orderedQuestionIndices: orderedQuestionIndices,
    normalizeQuestionRange: normalizeQuestionRange,
    questionKind: questionKind, normalizeQuestionKind: normalizeQuestionKind,
    questionKindCounts: questionKindCounts,
    alignAnswersToOriginal: alignAnswersToOriginal,
    repairResultAnswers: repairResultAnswers,
    mistakesRetestOutcome: mistakesRetestOutcome,
    estimateExamBytes: estimateExamBytes,
    chunkReadyQuestions: chunkReadyQuestions,
    runPdfAttempts: runPdfAttempts,
    isDefinitivePdfError: isDefinitivePdfError,
    uploadErrorMessage: uploadErrorMessage,
    DEFAULT_AUDIO_LINKS: DEFAULT_AUDIO_LINKS,
    classifyAudioLink: classifyAudioLink,
    audioLinkKey: audioLinkKey,
    mergeAudioLinks: mergeAudioLinks,
    validateAudioLink: validateAudioLink,
    INTRO_MAX_BYTES: INTRO_MAX_BYTES,
    INTRO_CHUNK_BYTES: INTRO_CHUNK_BYTES,
    INTRO_MIME_TYPES: INTRO_MIME_TYPES,
    introChunkCount: introChunkCount,
    introMimeOf: introMimeOf,
    validateIntroVideo: validateIntroVideo,
    isMandatoryExam: isMandatoryExam,
    mandatoryDuration: mandatoryDuration,
    MAX_MANDATORY_ATTEMPTS: MAX_MANDATORY_ATTEMPTS,
    mandatoryAttemptsLimit: mandatoryAttemptsLimit,
    examSource: examSource, isAdminExam: isAdminExam,
    isUploadedExam: isUploadedExam, attemptsLimit: attemptsLimit,
    validateMandatoryAttempts: validateMandatoryAttempts,
    mandatoryAttemptId: mandatoryAttemptId,
    mandatoryAttemptState: mandatoryAttemptState,
    pendingMandatoryExam: pendingMandatoryExam,
    validateMandatoryExam: validateMandatoryExam,
    examEditFields: examEditFields,
    reviewEnabled: reviewEnabled,
    gradeVisible: gradeVisible,
    mandatoryAppliesTo: mandatoryAppliesTo,
    examStarted: examStarted,
    mandatoryOpensAt: mandatoryOpensAt,
    mandatoryClosesAt: mandatoryClosesAt,
    mandatoryWindowState: mandatoryWindowState,
    validateMandatoryWindow: validateMandatoryWindow,
    examDeadlineMs: examDeadlineMs,
    examTimeLeftMs: examTimeLeftMs,
    formatCountdown: formatCountdown,
    messageDue: messageDue,
    normalizeAnswers: normalizeAnswers,
    setAnswer: setAnswer,
    answeredCount: answeredCount,
    objectiveCount: objectiveCount, essayCount: essayCount,
    essayTotalMarks: essayTotalMarks,
    resultPayload: resultPayload, submitErrorMessage: submitErrorMessage
  };
  root.ExamLogic = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
