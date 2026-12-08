/* Run before the site goes to teachers or is published: node scripts/release-check.cjs
 * Development-only helpers must be gone. Not part of the verify-* suite, which runs while
 * they are still in use. */
const fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..');
const problems = [];
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
if (/js\/test-fill\.js/.test(html)) problems.push('index.html still loads js/test-fill.js (T / Alt+T test filling).');
if (fs.existsSync(path.join(root, 'js', 'test-fill.js'))) problems.push('js/test-fill.js still exists.');
if (fs.existsSync(path.join(root, 'scripts', 'verify-test-fill-browser.cjs'))) problems.push('scripts/verify-test-fill-browser.cjs still exists (remove with test-fill.js).');
if (problems.length) {
  console.error('release-check: FAIL — remove before publishing:\n- ' + problems.join('\n- '));
  process.exit(1);
}
console.log('release-check: PASS');
