// Regression: in the particle view, the merged "Karışımda kalanlar" legend must not land in
// front of the first beaker while the second beaker is still in its pouring position, and it
// must already be where it belongs without the user moving the camera.
const enterStudentInputs = require('./student-inputs.cjs');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http');
let pw; try { pw = require('playwright'); } catch { pw = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const root = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };

(async () => {
  const server = http.createServer((req, res) => {
    const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, body) => { res.writeHead(err ? 404 : 200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(err ? 'not found' : body); });
  });
  const port = await new Promise(r => server.listen(0, '127.0.0.1', () => r(server.address().port)));
  const browser = await pw.chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
  let failed = false;
  try {
    const page = await browser.newPage({ viewport: { width: 1318, height: 673 } });
    await page.addInitScript(() => localStorage.setItem('mebi_hide_welcome_modal', 'true'));
    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.LabScene?.available && window.MebiExplanationModel);
    const dispatch = (action, arg) => page.evaluate(({ action, arg }) => TepkimeArenasi.dispatch(action, arg), { action, arg });
    await dispatch('goPool'); await dispatch('clickReagent', 'NH3'); await dispatch('clickReagent', 'Na2CO3');
    await page.waitForFunction(() => !TepkimeArenasi.state.isFilling);
    await dispatch('startExperiment'); await enterStudentInputs(page, 'prediction'); await dispatch('savePrediction'); await dispatch('beginExperiment');
    await page.evaluate(() => { const s = TepkimeArenasi.state; s.labStep = 'observed'; s.poured = true; s.experiment.transfer = 1; s.currentTemp = s.activeReaction.tempFinal; MebiObservation.reset(s); TepkimeArenasi.render(false); });
    await enterStudentInputs(page, 'observation'); await dispatch('saveObservation'); await dispatch('setObservationTab', 'compare'); await dispatch('toCard');
    await enterStudentInputs(page, 'explanation'); await page.waitForTimeout(600);
    await page.locator('[data-action="openParticleInspection"]').first().click();
    await page.waitForFunction(() => LabScene.getParticleState()?.macroAtomsVisible);
    await dispatch('openParticleInspection', 'reaction');

    const probe = () => page.evaluate(() => {
      const left = document.querySelector('[data-particle-legend="left"]'), r = left.getBoundingClientRect();
      const b = LabScene.getCameraFraming().beakers[0];
      const overlapX = Math.max(0, Math.min(r.right, b.right) - Math.max(r.left, b.left));
      return { merged: left.classList.contains('is-merged'), left: Math.round(r.left), top: Math.round(r.top), coverOfBeaker: +(overlapX / Math.max(1, b.right - b.left)).toFixed(2) };
    });
    // Step through the pour like the playback does; remember the first merged layout.
    let firstMerged = null;
    for (let t = 0; t <= 16; t += 0.25) {
      await dispatch('seekParticleInspection', t);
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      const p = await probe();
      if (p.merged && !firstMerged) firstMerged = { t, ...p };
    }
    const settled = await probe();
    // Force a fresh layout (what moving the scene used to do) and compare the horizontal
    // position; a resize also reframes the camera, so a small vertical shift is expected.
    const camBefore = await page.evaluate(() => JSON.stringify(LabScene.getCameraState()));
    await page.setViewportSize({ width: 1319, height: 673 }); await page.waitForTimeout(200);
    await page.setViewportSize({ width: 1318, height: 673 }); await page.waitForTimeout(300);
    const camAfter = await page.evaluate(() => JSON.stringify(LabScene.getCameraState()));
    const relaid = await probe();
    console.log(JSON.stringify({ firstMerged, settled, relaid, cameraChangedByResize: camBefore !== camAfter }));
    if (!firstMerged) { console.log('merged legend never appeared'); failed = true; }
    else {
      if (Math.abs(firstMerged.left - relaid.left) > 4 || Math.abs(settled.left - relaid.left) > 4) { console.log('legend moved after re-layout'); failed = true; }
      if (firstMerged.coverOfBeaker > 0.5) { console.log('legend covers the first beaker'); failed = true; }
    }
  } finally { await browser.close(); server.close(); }
  if (failed) process.exit(1);
  console.log('verify-particle-legend-pour: OK');
})().catch(e => { console.error(e); process.exit(1); });
