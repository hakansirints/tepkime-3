// The time-compression pill ("×N hızlı") is a minimal thin-framed pill right under the reacting
// (first) beaker, not a dark bar at the bottom centre of the screen, and it follows the camera.
const enterStudentInputs = require('./student-inputs.cjs');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http');
let pw; try { pw = require('playwright'); } catch { pw = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const root = path.resolve(__dirname, '..'), output = path.join(root, 'artifacts', 'time-scale-pill-qa'); fs.mkdirSync(output, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };

(async () => {
  const server = http.createServer((req, res) => {
    const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, body) => { res.writeHead(err ? 404 : 200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(err ? 'not found' : body); });
  });
  const port = await new Promise(r => server.listen(0, '127.0.0.1', () => r(server.address().port)));
  const browser = await pw.chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
  const problems = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1318, height: 673 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => localStorage.setItem('mebi_hide_welcome_modal', 'true'));
    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.LabScene?.available);
    const dispatch = (action, arg) => page.evaluate(({ action, arg }) => TepkimeArenasi.dispatch(action, arg), { action, arg });
    await dispatch('goPool'); await dispatch('clickReagent', 'KI'); await dispatch('clickReagent', 'Pb(NO3)2');
    await page.waitForFunction(() => !TepkimeArenasi.state.isFilling);
    await dispatch('startExperiment'); await enterStudentInputs(page, 'prediction'); await dispatch('savePrediction'); await dispatch('beginExperiment');
    await page.waitForTimeout(600);
    await page.evaluate(() => { const e = MebiExperiment.get(TepkimeArenasi.state); e.safetyAccepted = true; e.safetyOpen = false; });
    await enterStudentInputs.readThermometer(page, 'initial');
    await dispatch('triggerPour');
    await page.waitForFunction(() => { const el = document.querySelector('.lab-time-scale'); return el && !el.hidden && /×\d+ hızlı/.test(el.textContent); }, null, { timeout: 30000 });
    await page.waitForTimeout(400);
    const probe = () => page.evaluate(() => {
      const el = document.querySelector('.lab-time-scale'), r = el.getBoundingClientRect(), s = getComputedStyle(el), b = LabScene.getCameraFraming().beakers[0];
      return { text: el.textContent, aria: el.getAttribute('aria-label'), center: (r.left + r.right) / 2, top: r.top, height: r.height, beaker: { left: b.left, right: b.right, bottom: b.bottom }, bg: s.backgroundColor, border: s.borderTopWidth };
    });
    const first = await probe();
    await page.screenshot({ path: path.join(output, 'pill.png') });
    console.log(JSON.stringify(first));
    if (first.center < first.beaker.left || first.center > first.beaker.right) problems.push('pill is not under the reacting beaker');
    if (first.beaker.bottom != null && (first.top < first.beaker.bottom - 40 || first.top > first.beaker.bottom + 60)) problems.push('pill is not right below the beaker');
    if (first.height > 26) problems.push('pill is not minimal: ' + first.height + 'px');
    if (!/kat hızlandırıldı/.test(first.aria || '')) problems.push('screen reader label lost');
    if (first.border !== '1px') problems.push('thin frame missing');
    // Follows the camera.
    await page.evaluate(() => LabScene.setView('wide', 1)); await page.waitForTimeout(900);
    const moved = await probe();
    if (moved.center < moved.beaker.left || moved.center > moved.beaker.right) problems.push('pill does not follow the beaker after a camera change');
    if (errors.length) problems.push('page errors: ' + errors.join(' | '));
  } finally { await browser.close(); server.close(); }
  if (problems.length) { console.log(problems.join('\n')); process.exit(1); }
  console.log('verify-time-scale-pill: OK → ' + output);
})().catch(e => { console.error(e); process.exit(1); });
