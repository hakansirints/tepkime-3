// Regression: the footer "Denklemi Tepkime Koleksiyonuma Kaydet" button must save the
// balanced equation into the collection (NaHCO₃ + NaOH, solid reagent first).
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http');
const enterStudentInputs = require('./student-inputs.cjs');
const { assignModelRole } = enterStudentInputs;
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
  const errors = [];
  try {
    const [vw, vh] = (process.env.VIEWPORT || '1318x673').split('x').map(Number);
    const page = await browser.newPage({ viewport: { width: vw, height: vh } });
    await page.addInitScript(() => localStorage.setItem('mebi_hide_welcome_modal', 'true'));
    page.on('pageerror', e => errors.push(e.message + '\n' + (e.stack || '')));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.TepkimeArenasi && window.TepkimeArenasi.state);
    const dispatch = (action, arg) => page.evaluate(({ action, arg }) => window.TepkimeArenasi.dispatch(action, arg), { action, arg });

    await dispatch('goPool');
    await dispatch('clickReagent', 'NaHCO3');
    await dispatch('clickReagent', 'NaOH');
    await page.waitForFunction(() => !window.TepkimeArenasi.state.isFilling);
    await dispatch('startExperiment');
    await enterStudentInputs(page, 'prediction');
    await dispatch('savePrediction');
    await dispatch('beginExperiment');
    await page.evaluate(() => {
      const s = window.TepkimeArenasi.state;
      s.labStep = 'observed'; s.poured = true; s.experiment.transfer = 1; s.currentTemp = s.activeReaction.tempFinal;
      window.MebiObservation.reset(s); window.TepkimeArenasi.render(false);
    });
    await enterStudentInputs(page, 'observation');
    await dispatch('saveObservation');
    await dispatch('setObservationTab', 'compare');
    await dispatch('toCard');
    await enterStudentInputs(page, 'explanation');
    await dispatch('toModel');
    await page.waitForTimeout(400);

    for (const [kind, role] of [['HCO3', 'reactant'], ['OH', 'reactant'], ['Na', 'spectator'], ['CO3', 'other'], ['H2O', 'water']]) {
      await assignModelRole(page, kind, role);
    }
    await dispatch('setModelSubView', 'equation');
    await page.waitForTimeout(300);
    // Second scenario: the student used the ✦ "örnek doldur" button during this attempt.
    if (process.env.EXAMPLE) await page.evaluate(() => { window.TepkimeArenasi.state.exampleAttempt = true; });
    for (const [group, kind] of [['reactants', 'OH'], ['reactants', 'HCO3'], ['products', 'CO3'], ['products', 'H2O']]) {
      await page.click(`.equation-source-chips[data-source-group="${group}"] button[data-kind="${kind}"]`);
      await page.waitForTimeout(150);
    }
    const footer = '.prediction-actions [data-action="saveEquation"]';
    await page.waitForSelector(footer, { timeout: 3000 });
    const hit = await page.evaluate(sel => {
      const b = document.querySelector(sel), r = b.getBoundingClientRect();
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], topElement: top ? top.tagName + '.' + top.className : null, reachable: !!top && (top === b || b.contains(top)) };
    }, footer);
    console.log('footer button hit test:', JSON.stringify(hit));
    await page.click(footer);
    await page.waitForTimeout(1500);
    const result = await page.evaluate(() => {
      const S = window.TepkimeArenasi.state;
      return { collection: S.collection.length, completed: S.experimentCompleted, completionModal: !!document.querySelector('.equation-modal-card.is-completion'),
        celebration: !!document.querySelector('.equation-modal-card.is-celebration'), feedback: (window.MebiModel.get(S).equationFeedback || {}).message };
    });
    console.log(JSON.stringify({ result, errors }, null, 1));
    if (!result.completed || result.collection < 1 || errors.length) process.exitCode = 1;
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
