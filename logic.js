/* منطق v2 المشترك: الإعدادات، الفرق، الجلسات، الرسائل — نقي وقابل للاختبار */
(function (root) {
  "use strict";

  var LEVELS = [
    { value: 1, label: "الفرقة الأولى" },
    { value: 2, label: "الفرقة التانية" },
    { value: 3, label: "الفرقة التالتة" },
    { value: 4, label: "الفرقة الرابعة" }
  ];

  function levelLabel(level) {
    var found = LEVELS.find(function (l) { return l.value === Number(level); });
    return found ? found.label : "الفرقة مش متحددة";
  }
  function validLevel(level) {
    return [1, 2, 3, 4].indexOf(Number(level)) >= 0;
  }

  function defaultSettings() {
    return {
      uploadsEnabled: true,
      examsEnabled: true,
      questionsOnly: false,
      broadcastMessage: ""
    };
  }
  function normalizeSettings(data) {
    var d = defaultSettings();
    if (!data) return d;
    return {
      uploadsEnabled: data.uploadsEnabled !== false,
      examsEnabled: data.examsEnabled !== false,
      questionsOnly: data.questionsOnly === true,
      broadcastMessage: typeof data.broadcastMessage === "string" ? data.broadcastMessage : ""
    };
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
  function canTakeExam(settings, student) {
    return examMode(settings) === "test" && !(student && student.blocked);
  }
  function canViewQuestions(settings, student) {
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

  function validateRegistration(name, universityId, level) {
    if (!name || String(name).trim().length < 2) return "اكتب اسمك الأول";
    if (!universityId || String(universityId).trim().length < 3) return "اكتب ID الجامعة صح";
    if (!validLevel(level)) return "اختار الفرقة بتاعتك";
    return "";
  }

  var api = {
    LEVELS: LEVELS,
    levelLabel: levelLabel,
    validLevel: validLevel,
    defaultSettings: defaultSettings,
    normalizeSettings: normalizeSettings,
    examMode: examMode,
    canUpload: canUpload,
    canTakeExam: canTakeExam,
    canViewQuestions: canViewQuestions,
    sessionVersionOf: sessionVersionOf,
    sessionState: sessionState,
    messageVisibleTo: messageVisibleTo,
    validateRegistration: validateRegistration
  };
  root.ExamLogic = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
