import assert from "node:assert";
import fs from "node:fs";
const index=fs.readFileSync(new URL("../index.html",import.meta.url),"utf8");
const admin=fs.readFileSync(new URL("../admin.html",import.meta.url),"utf8");
// No visible admin-login link anywhere student-facing (entry, app, floos lock screen)
assert.ok(!index.includes("دخول الإدارة"),"no admin-login link text on student page");
assert.ok(!index.includes('href="admin.html"'),"no link to admin.html on student page");
assert.ok(!index.includes("floos-admin-link"),"admin link class gone");
// Student entry / auto-login / logout-switch untouched
assert.ok(index.includes('id="loginBtn"'),"student entry kept");
assert.ok(index.includes('id="logoutBtn"'),"logout/switch kept in app");
assert.ok(index.includes('id="floosLockLogout"'),"logout/switch kept on lock screen");
// Direct admin route still works: admin.html has its own login, floos is second tab
assert.ok(admin.includes("دخول الأدمن")&&admin.includes('id="googleBtn"'),"admin login kept on admin.html");
const tabs=[...admin.matchAll(/data-tab="([a-z]+)"/g)].map(m=>m[1]);
assert.equal(tabs[0],"control","control tab first");
assert.equal(tabs[1],"flos","floos tab second");
console.log("no-admin-link ok");
