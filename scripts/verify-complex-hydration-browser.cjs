// Complex ions in the particle card (excess NH₃): the complex is drawn, the summary names its
// geometry and, for copper, the high-school abbreviation and the full formula; a plain
// precipitate pair shows no complex row. Water stays the solvent in every pane.
const enterStudentInputs = require('./student-inputs.cjs');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http');
let pw; try { pw = require('playwright'); } catch { pw = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const root = path.resolve(__dirname, '..'), output = path.join(root, 'artifacts', 'complex-hydration-qa'); fs.mkdirSync(output, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const PAIRS = [['NH3', 'Cu(NO3)2', 'copper', 'CuNH3'], ['NH3', 'AgNO3', 'silver', 'AgNH3'], ['KI', 'AgNO3', 'precipitate', null]];

(async () => {
  const server = http.createServer((req, res) => {
    const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, body) => { res.writeHead(err ? 404 : 200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(err ? 'not found' : body); });
  });
  const port = await new Promise(r => server.listen(0, '127.0.0.1', () => r(server.address().port)));
  const browser = await pw.chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
  const problems = [], report = {};
  try {
    for (const [a, b, tag, complex] of PAIRS) {
      const page = await browser.newPage({ viewport: { width: 1318, height: 673 } });
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(() => localStorage.setItem('mebi_hide_welcome_modal', 'true'));
      await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.LabScene?.available && window.MebiExplanationModel);
      const dispatch = (action, arg) => page.evaluate(({ action, arg }) => TepkimeArenasi.dispatch(action, arg), { action, arg });
      await dispatch('goPool'); await dispatch('clickReagent', a); await dispatch('clickReagent', b);
      await page.waitForFunction(() => !TepkimeArenasi.state.isFilling);
      // The condition is chosen in the Seç step, before the prediction (teacher review).
      if (complex) await dispatch('setSelectionCondition', 'excess');
      await dispatch('startExperiment'); await enterStudentInputs(page, 'prediction'); await dispatch('savePrediction'); await dispatch('beginExperiment');
      if (complex) { const c = await page.evaluate(() => MebiData.reactionCondition(TepkimeArenasi.state.selectedSlot1, TepkimeArenasi.state.selectedSlot2)); if (c !== 'excess') problems.push(tag + ': could not select excess NH₃ (' + c + ')'); }
      await page.evaluate(() => { const s = TepkimeArenasi.state; s.labStep = 'observed'; s.poured = true; s.experiment.transfer = 1; s.currentTemp = s.activeReaction.tempFinal; MebiObservation.reset(s); TepkimeArenasi.render(false); });
      await enterStudentInputs(page, 'observation'); await dispatch('saveObservation'); await dispatch('setObservationTab', 'compare'); await dispatch('toCard');
      await enterStudentInputs(page, 'explanation'); await page.waitForTimeout(600);
      await page.locator('[data-action="openParticleInspection"]').first().click();
      await page.waitForFunction(() => LabScene.getParticleState()?.renderer === '2d');
      await dispatch('openParticleInspection', 'before'); await page.waitForFunction(() => LabScene.getParticleState()?.panes?.length === 2);
      const before = await page.evaluate(() => LabScene.getParticleState());
      if (!before.panes.some(p => p.counts.H2O > 0)) problems.push(tag + ': no water molecules before mixing');
      await page.screenshot({ path: path.join(output, tag + '-before.png') });
      await dispatch('openParticleInspection', 'after'); await page.waitForFunction(() => LabScene.getParticleState()?.step === 'after');
      await page.waitForTimeout(300);
      const after = await page.evaluate(() => LabScene.getParticleState());
      const rows = await page.locator('.pc-row.is-complex').allInnerTexts();
      report[tag] = { counts: after.panes[0].counts, rows };
      if (complex) {
        if (!(after.panes[0].counts[complex] > 0)) problems.push(tag + ': complex ion not drawn');
        if (!rows.length) problems.push(tag + ': complex row missing');
        if (tag === 'copper' && !(rows.join(' ').includes('kısaltma') && rows.join(' ').includes('[Cu(NH₃)₄(H₂O)₂]²⁺') && rows.join(' ').includes('eksenel H₂O'))) problems.push('copper: abbreviation or geometry note missing');
        if (tag === 'silver' && !/doğrusal/.test(rows.join(' '))) problems.push('silver: linear geometry note missing');
        if (!/⇌/.test(await page.locator('.pc-eq p').textContent())) problems.push(tag + ': equilibrium arrow missing');
      } else if (rows.length) problems.push(tag + ': complex row on a precipitate pair');
      await page.screenshot({ path: path.join(output, tag + '-after.png') });
      if (errors.length) problems.push(tag + ': page errors: ' + errors.join(' | '));
      await page.close();
    }
  } finally { await browser.close(); server.close(); }
  console.log(JSON.stringify(report));
  if (problems.length) { console.log(problems.join('\n')); process.exit(1); }
  console.log('verify-complex-hydration-browser: OK → ' + output);
})().catch(e => { console.error(e); process.exit(1); });
