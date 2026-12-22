/* Run before the site is published: node scripts/release-check.cjs
 * Development-only helpers must not be part of the site. */
const fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..');
const problems = [];
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
if (/test-fill/.test(html)) problems.push('index.html loads the test filling helper.');
if (fs.existsSync(path.join(root, 'js', 'test-fill.js'))) problems.push('js/test-fill.js exists (it belongs in scripts/).');
if (fs.existsSync(path.join(root, 'masa-onizleme.html'))) problems.push('masa-onizleme.html exists in the site folder (it belongs in scripts/).');
if (problems.length) {
  console.error('release-check: FAIL — fix before publishing:\n- ' + problems.join('\n- '));
  process.exit(1);
}
console.log('release-check: PASS');
