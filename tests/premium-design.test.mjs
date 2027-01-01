import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const admin = readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

for (const token of [
  '--bg:#030604', '--premium-accent:#19e68c', 'radial-gradient(circle',
  'repeating-radial-gradient', 'premiumReveal', 'premiumFloat',
  '.premium-footer-giant', 'border-radius:999px', 'font-style:italic',
  'premiumOutlineFirst', 'premiumGlowParallax', 'premiumFooterSlideUp',
  'cubic-bezier(.22,1,.36,1)',
]) assert.ok(css.includes(token), `missing premium design token: ${token}`);

assert.ok(index.includes('premium-stats'));
assert.ok(index.includes('premium-footer-giant'));
assert.ok(admin.includes('premium-footer-giant'));
assert.ok(index.includes('style.css?v=58'));
assert.ok(admin.includes('style.css?v=58'));
assert.ok(sw.includes('exam-app-v71'));
assert.ok(sw.includes('style.css?v=58'));

// Mobile readability and touch targets must not regress.
assert.match(css, /button,\.intro-open-link[\s\S]*?min-height:56px/);
assert.match(css, /\.tabs button\{[\s\S]*?min-height:58px/);
assert.match(css, /\.dulms-pr\{font-size:16px/);
assert.match(css, /\.dulms-o\{min-height:56px/);
assert.match(css, /\.dulms-o \.dulms-m\{font-size:15px/);
assert.match(css, /@media\(prefers-reduced-motion:reduce\)/);

console.log('premium-design.test.mjs passed');
