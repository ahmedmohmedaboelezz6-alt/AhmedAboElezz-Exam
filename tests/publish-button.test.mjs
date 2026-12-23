import assert from "node:assert";
import fs from "node:fs";
const s=fs.readFileSync(new URL("../admin.js",import.meta.url),"utf8");
assert.match(s,/busyBtn\(btn, "بننشر الدرجة…"\)/);
assert.match(s,/busyBtn\(this, "بننشر الامتحان…"\)/);
assert.match(s,/withTimeout/);
assert.match(s,/publishError/);
assert.match(s,/قواعد قديمة ما تعرفش الحقول الجديدة/);
console.log("publish-button ok");
