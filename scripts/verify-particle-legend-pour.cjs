// Regression: during the particle replay the particle card stays put beside the beakers: it never
// lands in front of the first beaker while the second one pours, and a re-layout does not move it.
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
    // This check is about the lab-shown layout (the hidden-lab card covers the screen by design).
    await page.addInitScript(() => { localStorage.setItem('mebi_hide_welcome_modal', 'true'); localStorage.setItem('mebi_particle_lab', '1'); });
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
    await page.waitForFunction(() => LabScene.getParticleState()?.renderer === '2d');
    await dispatch('openParticleInspection', 'reaction');

    const probe = () => page.evaluate(() => {
      const r = document.querySelector('.pc-card').getBoundingClientRect(), b = LabScene.getParticleState().beakerBounds[0];
      const overlapX = Math.max(0, Math.min(r.right, b.right) - Math.max(r.left, b.left));
      return { left: Math.round(r.left), top: Math.round(r.top), width: Math.round(r.width), coverOfBeaker: +(overlapX / Math.max(1, b.right - b.left)).toFixed(2) };
    });
    const seen = [];
    for (let t = 0; t <= 16; t += 0.5) {
      await dispatch('seekParticleInspection', t);
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      seen.push({ t, ...await probe() });
    }
    await page.setViewportSize({ width: 1319, height: 673 }); await page.waitForTimeout(200);
    await page.setViewportSize({ width: 1318, height: 673 }); await page.waitForTimeout(300);
    const relaid = await probe();
    console.log(JSON.stringify({ first: seen[0], last: seen[seen.length - 1], relaid }));
    if (seen.some(p => p.coverOfBeaker > 0)) { console.log('card covers the first beaker', JSON.stringify(seen.filter(p => p.coverOfBeaker > 0))); failed = true; }
    if (seen.some(p => p.left !== seen[0].left || p.top !== seen[0].top || p.width !== seen[0].width)) { console.log('card moved during the replay'); failed = true; }
    if (Math.abs(relaid.left - seen[0].left) > 1) { console.log('card moved after re-layout'); failed = true; }
  } finally { await browser.close(); server.close(); }
  if (failed) process.exit(1);
  console.log('verify-particle-legend-pour: OK');
})().catch(e => { console.error(e); process.exit(1); });
