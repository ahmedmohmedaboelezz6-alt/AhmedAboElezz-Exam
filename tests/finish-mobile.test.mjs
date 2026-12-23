import assert from "node:assert"; import fs from "node:fs";
const css=fs.readFileSync(new URL("../style.css",import.meta.url),"utf8");
const modal=+css.match(/\.submit-confirm-modal\{[^}]*z-index:(\d+)/)[1];
const exam=+css.match(/#examCard\.dulms-card\{[^}]*z-index:(\d+)/)[1];
const toast=+css.match(/\.toast-stack\{[^}]*z-index:(\d+)/)[1];
assert.ok(modal>exam,`modal ${modal} under exam ${exam}`);
assert.ok(toast>exam,`toast ${toast} under exam ${exam}`);
assert.match(css,/\.dulms-fin button\{font-size:13px;min-height:48px/);
console.log("✓ finish-mobile: modal/toast above exam, 48px tap");
