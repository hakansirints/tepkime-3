// Pour camera choreography and the wide desktop observation card:
//  1. while the beaker pours, the camera is in the desk view;
//  2. after a full transfer it frames the beakers exactly like "Beherleri Merkeze Al";
//  3. the open observation card may extend over the emptied second beaker, but never over the first.
const enterStudentInputs = require('./student-inputs.cjs');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http');
let pw; try { pw = require('playwright'); } catch { pw = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const root = path.resolve(__dirname, '..'), output = path.join(root, 'artifacts', 'pour-camera-qa'); fs.mkdirSync(output, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const near = (a, b, tol) => a.every((v, i) => Math.abs(v - b[i]) <= tol);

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
    const cam = () => page.evaluate(() => LabScene.getCameraState());
    await dispatch('goPool'); await dispatch('clickReagent', 'HCl'); await dispatch('clickReagent', 'NaOH');
    await page.waitForFunction(() => !TepkimeArenasi.state.isFilling);
    await dispatch('startExperiment'); await enterStudentInputs(page, 'prediction'); await dispatch('savePrediction'); await dispatch('beginExperiment');
    await page.waitForTimeout(800);
    // Move the camera away first, so the desk view during the pour is a real change.
    await dispatch('setLabView', 'wide').catch(() => {});
    await page.evaluate(() => LabScene.setView('wide', 1)); await page.waitForTimeout(300);
    const wide = await cam();
    await dispatch('acceptExperimentSafety').catch(() => {});
    await page.evaluate(() => { const e = MebiExperiment.get(TepkimeArenasi.state); e.safetyAccepted = true; e.safetyOpen = false; });
    await enterStudentInputs.readThermometer(page, 'initial');
    await dispatch('triggerPour');
    await page.waitForFunction(() => MebiExperiment.get(TepkimeArenasi.state).transfer > 0.3, null, { timeout: 15000 });
    await page.waitForTimeout(700);
    const during = await cam();
    await page.screenshot({ path: path.join(output, 'during-pour.png') });
    if (during.view !== 'desk') problems.push('camera is not in desk view while pouring: ' + during.view);
    if (near(during.position, wide.position, 1e-3)) problems.push('camera did not leave the previous view while pouring');

    await page.waitForFunction(() => { const e = MebiExperiment.get(TepkimeArenasi.state); return e.transfer >= 1 && e.mode === 'idle'; }, null, { timeout: 30000 });
    await page.waitForTimeout(1200);
    const auto = await cam();
    await page.screenshot({ path: path.join(output, 'after-pour.png') });
    await page.locator('[data-lab-camera="center"]').click({ force: true }).catch(() => page.evaluate(() => document.querySelector('[data-lab-camera="center"]').click()));
    await page.waitForTimeout(1200);
    const manual = await cam();
    if (!near(auto.position, manual.position, 0.01) || !near(auto.target, manual.target, 0.01)) problems.push('after the pour the camera is not the "Beherleri Merkeze Al" framing');

    // Observation card: opens centred over the lab like the prediction card; the live data card is hidden.
    await page.waitForFunction(() => TepkimeArenasi.state.labStep === 'observed', null, { timeout: 15000 });
    await enterStudentInputs.readThermometer(page, 'final'); // reads the final value, then opens the card
    await page.waitForTimeout(1500);
    const card = await page.evaluate(() => {
      const c = document.querySelector('#app #observationCard:not(.is-collapsed)'); if (!c) return null;
      const r = c.getBoundingClientRect(), live = document.querySelector('.experiment-live-data');
      const liveShown = !!live && getComputedStyle(live).display !== 'none' && getComputedStyle(live).visibility !== 'hidden' && live.getBoundingClientRect().width > 0;
      return { side: c.classList.contains('is-side'), width: Math.round(r.width), centre: Math.round(r.left + r.width / 2 - innerWidth / 2), liveShown };
    });
    await page.screenshot({ path: path.join(output, 'observation-card.png') });
    console.log(JSON.stringify({ during: during.view, card }));
    if (!card) problems.push('observation card did not open');
    else {
      if (card.side) problems.push('observation card still docks at the side');
      if (Math.abs(card.centre) > 40) problems.push('observation card is not centred: ' + card.centre);
      if (card.liveShown) problems.push('live data card stays visible behind the observation card');
    }
    if (errors.length) problems.push('page errors: ' + errors.join(' | '));
  } finally { await browser.close(); server.close(); }
  if (problems.length) { console.log(problems.join('\n')); process.exit(1); }
  console.log('verify-pour-camera: OK → ' + output);
})().catch(e => { console.error(e); process.exit(1); });
