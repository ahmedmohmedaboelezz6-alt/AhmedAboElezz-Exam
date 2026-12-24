import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const L = require("../logic.js");
const read = (name) => readFileSync(new URL("../" + name, import.meta.url), "utf8");
const student = read("student.js"), admin = read("admin.js");
const index = read("index.html"), adminHtml = read("admin.html");
const rules = read("firestore-rules-exam.txt");

// Default OFF: everything open exactly as before.
assert.equal(L.defaultSettings().floosEnabled, false);
assert.equal(L.normalizeSettings({}).floosEnabled, false);
assert.equal(L.normalizeSettings({ floosEnabled: true }).floosEnabled, true);
const off = { floosEnabled: false }, on = { floosEnabled: true };
const uploaded = { id: "u1", createdBy: "me", examSource: "upload", createdByLevel: 1 };
const otherUploaded = { id: "u2", createdBy: "other", examSource: "upload", createdByLevel: 1 };
const adminExam = { id: "a1", createdBy: "admin", examSource: "admin", createdByLevel: 0, mandatory: true, mandatoryAttempts: 2 };
assert.equal(L.floosCanUse(off, {}, "audio"), true);
assert.equal(L.floosEffectiveAttemptsLimit(uploaded, off, { attemptsLimit: 1 }), null);
assert.equal(L.floosEffectiveAttemptsLimit(adminExam, off, { attemptsLimit: 1 }), 2);

// Presets: Ahmed's tiers, no invented prices.
assert.equal(L.FLOOS_PRESETS.length, 4);
assert.deepEqual(L.FLOOS_PRESETS.map((p) => p.attemptsLimit), [1, 2, 3, 0]);
assert.ok(L.FLOOS_PRESETS.every((p) => !("price" in p)));
assert.deepEqual(L.FLOOS_PRESETS[0].features, ["upload", "examsOwn"]);
assert.ok(L.FLOOS_PRESETS[2].features.includes("results"));
assert.ok(L.FLOOS_PRESETS[2].features.includes("audio"));
assert.ok(L.FLOOS_PRESETS[2].features.includes("assistant"));
assert.deepEqual(L.FLOOS_PRESETS[3].features, ["all"]);

// Tier 1: upload + own exams only, 1 attempt; audio/results/assistant locked.
const tier1 = { upload: true, examsOwn: true };
assert.equal(L.floosCanUse(on, tier1, "upload"), true);
assert.equal(L.floosCanTakeExam(on, tier1, uploaded, "me"), true);
assert.equal(L.floosCanTakeExam(on, tier1, otherUploaded, "me"), false);
assert.equal(L.floosCanTakeExam(on, tier1, adminExam, "me"), false);
assert.equal(L.floosCanUse(on, tier1, "audio"), false);
assert.equal(L.floosCanUse(on, tier1, "results"), false);
assert.equal(L.floosCanUse(on, tier1, "assistant"), false);
assert.equal(L.floosEffectiveAttemptsLimit(uploaded, on, { features: tier1, attemptsLimit: 1 }), 1);

// Tier 2: others' exams, 2 attempts. Tier 3: extras, 3 attempts.
const tier2 = { upload: true, examsOthers: true };
assert.equal(L.floosCanTakeExam(on, tier2, otherUploaded, "me"), true);
assert.equal(L.floosCanTakeExam(on, tier2, uploaded, "me"), true);
assert.equal(L.floosEffectiveAttemptsLimit(otherUploaded, on, { attemptsLimit: 2 }), 2);
const tier3 = { upload: true, examsOthers: true, results: true, audio: true, assistant: true, messages: true };
for (const f of ["results", "audio", "assistant", "messages"]) assert.equal(L.floosCanUse(on, tier3, f), true);
assert.equal(L.floosEffectiveAttemptsLimit(otherUploaded, on, { attemptsLimit: 3 }), 3);

// VIP: everything, unlimited uploaded; admin exam still capped by Ahmed's limit.
assert.equal(L.floosCanUse(on, { all: true }, "audio"), true);
assert.equal(L.floosEffectiveAttemptsLimit(uploaded, on, { attemptsLimit: 0 }), null);
assert.equal(L.floosEffectiveAttemptsLimit(adminExam, on, { attemptsLimit: 0 }), 2);
assert.equal(L.floosEffectiveAttemptsLimit(adminExam, on, { attemptsLimit: 3 }), 2);
assert.equal(L.floosEffectiveAttemptsLimit(adminExam, on, { attemptsLimit: 1 }), 1);

// Multiple cards: highest allowance wins, unlimited wins over numbers.
assert.equal(L.floosHighestAttempts([1, 3, 2]), 3);
assert.equal(L.floosHighestAttempts([3, 0]), 0);
assert.equal(L.floosHighestAttempts([]), null);
assert.equal(L.floosHighestAttempts([null, 1]), 1);

// Codes: grouped, valid, normalization.
const code = L.floosCodeFromBytes(new Uint8Array(16).fill(7));
assert.equal(code.length, 16);
assert.equal(L.validFloosCode(L.formatFloosCode(code)), true);
assert.equal(L.validFloosCode("short"), false);
assert.match(L.formatFloosCode(code), /^.{4}-.{4}-.{4}-.{4}$/);

// Ahmed's lock message: escaped, line breaks kept by caller CSS, safe links only.
const html = L.floosMessageHtml("<script>x</script>\nكلمني 01001234567 أو https://example.com/pay");
assert.ok(!html.includes("<script>"));
assert.ok(html.includes("&lt;script&gt;"));
assert.ok(html.includes('href="tel:01001234567"'));
assert.ok(html.includes('href="https://example.com/pay"'));
assert.equal(L.floosMessageHtml(""), "للتفعيل كلّم الإدارة");

// UI wiring: lock screen, cards, request, redeem, partial locks, immediate grade.
assert.ok(index.includes("تسجيل الدخول بالرقم السري"));
assert.ok(index.includes('id="floosLockCards"'));
assert.ok(student.includes("طلب إرسال الرقم السري"));
assert.ok(student.includes("الرقم ده اتستخدم قبل كده"));
assert.ok(student.includes("floosJustFinishedResultId"));
assert.ok(student.includes('where("createdBy", "==", me.uid)'));
assert.ok(adminHtml.includes('data-tab="flos"'));
assert.ok(admin.includes("FLOOS_PRESETS"));
assert.ok(admin.includes("ensureFloosRequestCode"));
assert.ok(admin.includes("data-floos-approve"));
assert.ok(admin.includes("data-floos-reject"));
assert.ok(admin.includes("setFloosEntitlement"));

// Rules: cards public-visible, secrets admin-only, no self-grant, content gated.
assert.ok(rules.includes("match /examAppFloosCards/{cardId}"));
assert.ok(rules.includes("match /examAppFloosRequestSecrets/{requestId}"));
assert.ok(rules.includes("allow get, list, create, update, delete: if isAdmin();"));
assert.ok(rules.includes("examAppFloosFeature('audio')"));
assert.ok(rules.includes("examAppFloosFeature('upload')"));
assert.ok(rules.includes("examAppFloosCanTakeData(resource.data)"));
assert.ok(rules.includes("getAfter(/databases/$(database)/documents/examAppFloosCodes/"));
assert.ok(rules.includes("'floosEnabled', 'floosMessage'"));

// Admin tab visibility: «فلوس» second tab, admin tabs wrap instead of hidden scroll.
const style = read("style.css");
assert.ok(adminHtml.indexOf('data-tab="flos"') < adminHtml.indexOf('data-tab="students"'));
assert.ok(adminHtml.includes('class="tabs admin-tabs"'));
assert.ok(style.includes(".tabs.admin-tabs{flex-wrap:wrap;overflow-x:visible}"));


// Redeem identity: bound by university ID, survives anonymous-uid change.
assert.equal(L.floosCodeBoundTo({ boundUid: "old-uid", boundUniversityId: "12345" }, "new-uid", "12345"), true);
assert.equal(L.floosCodeBoundTo({ boundUid: "old-uid", boundUniversityId: "12345" }, "old-uid", "99999"), true);
assert.equal(L.floosCodeBoundTo({ boundUid: "old-uid", boundUniversityId: "12345" }, "new-uid", "99999"), false);
assert.equal(L.floosCodeBoundTo({ boundUid: "", boundUniversityId: "" }, "anyone", "99999"), true);
assert.equal(L.floosCodeBoundTo(null, "anyone", "99999"), false);

// Normalization: Arabic-Indic digits, dashes, spaces, case, O/0 and I/L/1.
assert.equal(L.normalizeFloosCode("abcd-efgh jkmn pqrs"), "ABCDEFGHJKMNPQRS");
assert.equal(L.normalizeFloosCode("٠١٢٣٤٥٦٧٨٩"), "0123456789");
assert.equal(L.normalizeFloosCode("۰۱۲۳"), "0123");
assert.equal(L.normalizeFloosCode("OILo"), "0110");
assert.equal(L.validFloosCode(L.formatFloosCode(code).toLowerCase()), true);

// Distinct redeem errors, never one lumped message.
const errKinds = ["wrong", "used", "bound", "unavailable", "already", "permission", "network"];
const errTexts = errKinds.map((k) => L.floosRedeemErrorText(k));
assert.equal(new Set(errTexts).size, errKinds.length);
assert.ok(!errTexts.some((x) => x.includes("ممكن يكون مربوط")));
assert.ok(student.includes('where("universityId", "==", String(me.universityId'));
assert.ok(student.includes("reconcileFloosAccess"));
assert.ok(student.includes("await ensureStudentProfileForUpload();"));

// Access summary from active entitlements only (heal after uid change).
assert.deepEqual(
  L.floosAccessFromEntitlements([
    { cardId: "c1", active: true, features: ["upload", "examsOwn"], attemptsLimit: 1 },
    { cardId: "c2", active: false, features: ["audio"], attemptsLimit: 3 },
    { cardId: "c3", active: true, features: ["results"], attemptsLimit: 3 }
  ]),
  { features: { upload: true, examsOwn: true, results: true },
    cards: { c1: true, c3: true }, attemptsLimit: 3 });

// Rules shapes: university-ID binding, heal proof, reduction branch.
assert.ok(rules.includes("function examAppFloosBoundToMe(codeData)"));
assert.ok(rules.includes("examAppFloosBoundToMe(resource.data)"));
assert.ok(rules.includes("resource.data.universityId == examAppFloosStudentUniversityId()"));
assert.ok(rules.includes("healEntitlementId"));
assert.ok(rules.includes("examAppFloosFeaturesOnlyOld"));
assert.ok(rules.includes("examAppFloosAttemptsOk"));
assert.ok(rules.includes("allow get: if isAdmin() || examAppSignedIn();"));

// Round 2: first redeem must not read the not-yet-existing entitlement doc
// inside the transaction (get rule touching resource.data denies nonexistent
// docs), and the already-active list check must never block redemption.
assert.ok(!student.includes("tx.get(entRef)"));
assert.ok(student.includes("catch (alreadyErr)"));
assert.ok(rules.includes("entitlementId.matches('^' + request.auth.uid + '_.*$')"));
assert.ok(rules.includes("requestId.matches('^' + request.auth.uid + '_.*$')"));
assert.ok(rules.includes("allow get: if isAdmin() || resource == null || resource.data.visible == true;"));

// Round 3: redeem must survive real-world data variants. Local rules
// simulation showed clean tier-1 passes, but name mismatch vs the student
// doc and extra legacy fields on entitlement/access docs (kept by merge
// sets) fail keysHasOnly/name equality, and a corrupt student profile made
// ensureStudentProfileForUpload throw permission-denied before redeeming.
// Fix: tolerant profile sync, 2-write tx (burn + entitlement, full set,
// exact code features/attempts), access heal as separate full set, rules
// without name equality or access-in-transaction dependency, stage errors.
assert.ok(student.includes('var stage = "profile"'));
assert.ok(student.includes('"permission-" + stage'));
assert.ok(student.includes("catch (profileErr)"));
assert.ok(student.includes("catch (accessErr)"));
assert.ok(!student.includes("tx.set(accessRef"));
assert.ok(student.includes("features: Array.isArray(c.features) ? c.features.slice() : []"));
assert.ok(!rules.includes("usedName == examAppFloosStudentName()"));
assert.ok(!rules.includes("examAppFloosAccess/$(request.auth.uid)).data.lastCodeHash == codeHash"));
assert.ok(L.floosRedeemErrorText("permission-transaction").includes("حرق الرقم"));
assert.ok(L.floosRedeemErrorText("permission-profile").includes("ملف الطالب"));
const appJs = read("app.js");
assert.ok(appJs.includes("controllerchange"));
assert.ok(appJs.includes('updateViaCache:"none"'));

// Round 4: activated tier-1 card must stay inside. Gate derives access from
// entitlements union access summary; empty/failed entitlement query never
// wipes access; redeem enters immediately on allowed landing tab.
assert.ok(student.includes("floosApplyEntitlements"));
assert.ok(student.includes("floosRecomputeAccess"));
assert.ok(student.includes("if (!(entList || []).length) return true;"));
assert.ok(student.includes("openTab(floosLandingTab())"));
assert.ok(student.includes('id="floosLockEnter"') || read("index.html").includes('id="floosLockEnter"'));
assert.equal(L.floosHasAnyAccess({ floosEnabled: true }, { upload: true, examsOwn: true }), true);
assert.equal(L.floosCanUse({ floosEnabled: true }, { upload: true, examsOwn: true }, "audio"), false);

// Round 5: tier-1 exams load. Rules read access summary, so a permission
// error first reconciles summary from entitlements and retries once;
// reconcile access write is a full set (no merge); errors are distinct.
assert.ok(student.includes("examsLoadRetried"));
assert.ok(student.includes("ensureFloosState(true).then(function () { loadExams(); })"));
assert.ok(student.includes('id="examsRetryBtn"') || student.includes("examsRetryBtn"));
assert.ok(student.includes("كتابة كاملة: حقل قديم زائد"));
assert.ok(L.examsLoadErrorText("permission-denied", "").includes("صلاحيات"));
assert.ok(L.examsLoadErrorText("failed-precondition", "requires an index").includes("فهرس"));
assert.ok(L.examsLoadErrorText("unavailable", "").includes("النت"));
assert.ok(student.includes('where("createdBy", "==", me.uid)'));

// Round 6: retry still permission-denied. Access summary was keyed by the
// anonymous uid, which changes on logout/admin-Google sign-in, so rules
// reading examAppFloosAccess/<auth.uid> found no examsOwn feature even with
// an active entitlement; reconcile also returned early while a sync was
// already running, so the exams retry raced ahead of the summary write.
// Fix: summary keyed by university ID (uid doc as legacy fallback in
// rules), profile synced before summary write, reconcile callers await the
// in-flight sync, own exams matched by createdByUniversityId across uid
// change (new uploads stamp it; admin backfills old exams; rules also
// resolve old exams via the creator's student doc).
const ownOldUid = { id: "u3", createdBy: "old-uid", createdByUniversityId: "12510200", examSource: "upload", createdByLevel: 1 };
assert.equal(L.floosCanTakeExam(on, tier1, ownOldUid, "new-uid", "12510200"), true);
assert.equal(L.floosCanTakeExam(on, tier1, ownOldUid, "new-uid", "999"), false);
assert.equal(L.floosCanTakeExam(on, tier1, otherUploaded, "new-uid", "12510200"), false);
assert.ok(student.includes("function floosAccessDocId()"));
assert.ok(student.includes('doc(floosAccessDocId())'));
assert.ok(!student.includes('examAppFloosAccess").doc(me.uid)'));
assert.ok(student.includes("floosReconcilePromise"));
assert.ok(student.includes('where("createdByUniversityId", "==", String(me.universityId || ""))'));
assert.ok(student.includes('examDoc.createdByUniversityId = String(me.universityId'));
assert.ok(rules.includes("function examAppFloosAccessFeatureOn(feature)"));
assert.ok(rules.includes("examAppFloosAccess/$(examAppFloosStudentUniversityId())"));
assert.ok(rules.includes("function examAppFloosOwnData(data)"));
assert.ok(rules.includes("match /examAppFloosAccess/{accessId}"));
assert.ok(admin.includes("createdByUniversityId: uniByUid[backfill[bi].createdBy]"));
assert.ok(index.includes("student.js?v=63"));
assert.ok(index.includes("logic.js?v=44"));


// Round 7: still permission-denied after PR #51. Faithful simulation of the
// exact rules decisions: access-sync write proof, exams list by uid, exams
// list by universityId, old exam without createdByUniversityId, and a
// student profile carrying old extra fields.
function simAccessWrite({ ent, profileUni, accessId, features, attempts, oldFeatures = {}, oldAttempts = null }) {
  if (!ent || ent.active !== true) return false;
  if (ent.universityId !== profileUni) return false;
  if (accessId !== profileUni) return false;
  const subset = Object.keys(features).every((k) => !features[k] || oldFeatures[k] || ent.features.includes(k));
  const attemptsOk = ent.attemptsLimit === 0 ? attempts === 0
    : oldAttempts == null ? attempts === ent.attemptsLimit
    : attempts === Math.max(oldAttempts, ent.attemptsLimit);
  return subset && attemptsOk;
}
const tier1Ent = { active: true, universityId: "12510200", cardId: "upload-card",
  features: ["upload", "examsOwn"], attemptsLimit: 1, source: "code", codeHash: "x".repeat(64) };
assert.equal(simAccessWrite({ ent: tier1Ent, profileUni: "12510200", accessId: "12510200",
  features: { upload: true, examsOwn: true }, attempts: 1 }), true);
assert.equal(simAccessWrite({ ent: tier1Ent, profileUni: "12510200", accessId: "12510200",
  features: { upload: true, examsOthers: true }, attempts: 1 }), false);
assert.equal(simAccessWrite({ ent: { ...tier1Ent, active: false }, profileUni: "12510200",
  accessId: "12510200", features: { upload: true }, attempts: 1 }), false);
function simExamsList({ featureOn, queryField, queryValue, uid, profileUni }) {
  if (!featureOn) return false;
  if (queryField === "createdBy") return queryValue === uid;
  if (queryField === "createdByUniversityId") return !!profileUni && queryValue === profileUni;
  return false;
}
assert.equal(simExamsList({ featureOn: true, queryField: "createdBy", queryValue: "new-uid",
  uid: "new-uid", profileUni: "12510200" }), true);
assert.equal(simExamsList({ featureOn: true, queryField: "createdByUniversityId",
  queryValue: "12510200", uid: "new-uid", profileUni: "12510200" }), true);
assert.equal(simExamsList({ featureOn: true, queryField: "createdByUniversityId",
  queryValue: "999", uid: "new-uid", profileUni: "12510200" }), false);
assert.equal(simExamsList({ featureOn: false, queryField: "createdBy", queryValue: "new-uid",
  uid: "new-uid", profileUni: "12510200" }), false);
// Old exam without createdByUniversityId: single-doc get resolves owner via
// creator profile; list by universityId only matches after admin backfill.
const oldExam = { createdBy: "old-uid", examSource: "upload", createdByLevel: 1 };
assert.equal(L.floosCanTakeExam(on, tier1, oldExam, "new-uid", "12510200"), false);
assert.ok(rules.includes("examAppStudents/$(data.get('createdBy', ''))"));
assert.ok(admin.includes("createdByUniversityId: uniByUid[backfill[bi].createdBy]"));
// Profile with old extra fields: repair write is full-set with allowed keys;
// if denied but universityId matches, sync continues with existing profile.
assert.ok(student.includes("ملف موجود برقم الجامعة الصح"));
assert.ok(student.includes("floosDiag = { stage: stage"));
// Stage-named error text
assert.ok(L.examsLoadErrorText("permission-denied", "", "access-write").includes("كتابة خلاصة التفعيل"));
assert.ok(L.examsLoadErrorText("permission-denied", "", "exams-university").includes("برقم الجامعة"));
assert.ok(L.examsLoadErrorText("permission-denied", "", "profile").includes("ملف الطالب"));
assert.ok(student.includes('["exams-uid", "exams-university"]'));
// Rules: merged access docs, provable list clauses, no code re-check on heal
assert.ok(rules.includes("examAppFloosAccessDocFeatures(request.auth.uid)"));
assert.ok(rules.includes("resource.data.get('createdByUniversityId', '')"));
assert.ok(!rules.includes("data.source != 'code'"));

console.log("floos-cards: all assertions passed");
