// Live scene audit of hydration and complex geometry, frame by frame, in the particle view:
// waters next to a cation show their O end, next to an anion an H end; NH₃/H₂O ligands point
// their donor atom at the metal; Ag complex stays linear; nothing leaves the beaker; the legend
// shows the metal–N / metal–O key and the copper abbreviation note.
const enterStudentInputs = require('./student-inputs.cjs');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http');
let pw; try { pw = require('playwright'); } catch { pw = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const root = path.resolve(__dirname, '..'), output = path.join(root, 'artifacts', 'complex-hydration-qa'); fs.mkdirSync(output, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const PAIRS = [['NH3', 'Cu(NO3)2', 'copper'], ['NH3', 'AgNO3', 'silver'], ['KI', 'AgNO3', 'precipitate']];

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
    for (const [a, b, tag] of PAIRS) {
      const page = await browser.newPage({ viewport: { width: 1318, height: 673 } });
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(() => localStorage.setItem('mebi_hide_welcome_modal', 'true'));
      await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.LabScene?.available && window.MebiExplanationModel);
      const dispatch = (action, arg) => page.evaluate(({ action, arg }) => TepkimeArenasi.dispatch(action, arg), { action, arg });
      await dispatch('goPool'); await dispatch('clickReagent', a); await dispatch('clickReagent', b);
      await page.waitForFunction(() => !TepkimeArenasi.state.isFilling);
      await dispatch('startExperiment'); await enterStudentInputs(page, 'prediction'); await dispatch('savePrediction'); await dispatch('beginExperiment');
      if (tag !== 'precipitate') { await dispatch('setReactionCondition', 'excess'); const c = await page.evaluate(() => MebiData.reactionCondition(TepkimeArenasi.state.selectedSlot1, TepkimeArenasi.state.selectedSlot2)); if (c !== 'excess') problems.push(tag + ': could not select excess NH₃ (' + c + ')'); }
      await page.evaluate(() => { const s = TepkimeArenasi.state; s.labStep = 'observed'; s.poured = true; s.experiment.transfer = 1; s.currentTemp = s.activeReaction.tempFinal; MebiObservation.reset(s); TepkimeArenasi.render(false); });
      await enterStudentInputs(page, 'observation'); await dispatch('saveObservation'); await dispatch('setObservationTab', 'compare'); await dispatch('toCard');
      await enterStudentInputs(page, 'explanation'); await page.waitForTimeout(600);
      await page.locator('[data-action="openParticleInspection"]').first().click();
      await page.waitForFunction(() => LabScene.getParticleState()?.geometry);
      const frames = async label => { const out = []; for (let i = 0; i < 6; i++) { await page.waitForTimeout(180); out.push(await page.evaluate(() => { const s = LabScene.getParticleState(); return { ...s.geometry, outside: s.outsideVessel }; })); } report[tag + ':' + label] = out[out.length - 1]; return out; };
      const before = await frames('before');
      if (!before.some(f => f.hydration.checked > 0)) problems.push(tag + ': no hydration waters before mixing');
      if (before.some(f => f.hydration.violations)) problems.push(tag + ': hydration orientation wrong before mixing');
      if (before.some(f => f.outside)) problems.push(tag + ': particles outside the beaker before mixing');
      await page.screenshot({ path: path.join(output, tag + '-before.png') });
      await dispatch('openParticleInspection', 'reaction'); await dispatch('seekParticleInspection', 16); await page.waitForTimeout(500);
      const after = await frames('after');
      if (after.some(f => f.hydration.violations)) problems.push(tag + ': hydration orientation wrong after mixing');
      if (after.some(f => f.outside)) problems.push(tag + ': particles outside the beaker after mixing');
      if (tag !== 'precipitate') {
        if (!after.some(f => f.complexes.checked > 0)) problems.push(tag + ': complex not audited');
        if (after.some(f => f.complexes.violations)) problems.push(tag + ': ligand donor direction or Ag linearity wrong');
        const legend = await page.locator('[data-particle-legend="left"]').textContent();
        if (!/–N \(NH₃\)/.test(legend)) problems.push(tag + ': metal–N bond key missing');
        if (tag === 'copper' && !(/Cu–O \(eksenel su\)/.test(legend) && /kısaltma/.test(legend) && /\[Cu\(NH₃\)₄\(H₂O\)₂\]²⁺/.test(legend))) problems.push('copper: Cu–O key or abbreviation note missing');
        if (tag === 'silver' && !/doğrusal/.test(legend)) problems.push('silver: linear geometry note missing');
      }
      await page.screenshot({ path: path.join(output, tag + '-after.png') });
      if (errors.length) problems.push(tag + ': page errors: ' + errors.join(' | '));
      await page.close();
    }
  } finally { await browser.close(); server.close(); }
  console.log(JSON.stringify(report));
  if (problems.length) { console.log(problems.join('\n')); process.exit(1); }
  console.log('verify-complex-hydration-browser: OK → ' + output);
})().catch(e => { console.error(e); process.exit(1); });
