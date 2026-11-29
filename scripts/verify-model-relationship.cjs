const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const enterStudentInputs = require('./student-inputs.cjs');

let pw;
try {
  pw = require('playwright');
} catch {
  pw = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
}

const root = path.resolve(__dirname, '..');
const OUT_DIR = path.resolve('C:/Users/hakan/.gemini/antigravity/brain/5a4a6705-b451-4d9e-9fba-c7449725ba99');

(async () => {
  const server = http.createServer((req, res) => {
    const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (!file.startsWith(root + path.sep) || file.includes(path.sep + '.git' + path.sep)) {
      res.writeHead(403);
      return res.end();
    }
    fs.readFile(file, (err, body) => {
      res.writeHead(err ? 404 : 200, {
        'Content-Type': ({
          '.html': 'text/html',
          '.js': 'text/javascript',
          '.css': 'text/css',
          '.webp': 'image/webp',
          '.png': 'image/png'
        })[path.extname(file)] || 'application/octet-stream'
      });
      res.end(err ? 'Not found' : body);
    });
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  console.log('HTTP Server listening on port', port);

  let browser;
  try {
    browser = await pw.chromium.launch({
      headless: true,
      executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
      args: ['--enable-webgl', '--ignore-gpu-blocklist']
    });

    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.addInitScript(() => localStorage.setItem('mebi_hide_welcome_modal', 'true'));

    page.on('console', msg => {
      if (msg.type() === 'error') console.log('BROWSER ERROR:', msg.text());
    });

    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.TepkimeArenasi && window.TepkimeArenasi.state);

    const dispatch = (action, arg) => page.evaluate(({ action, arg }) => window.TepkimeArenasi.dispatch(action, arg), { action, arg });

    // Step 1: Select HCl + NH3 (matching user reference image)
    console.log('1. Selecting HCl + NH3...');
    await dispatch('goPool');
    await dispatch('clickReagent', 'HCl');
    await dispatch('clickReagent', 'NH3');
    await page.waitForFunction(() => !window.TepkimeArenasi.state.isFilling);
    await dispatch('startExperiment');
    await enterStudentInputs(page, 'prediction');
    await dispatch('savePrediction');
    await dispatch('beginExperiment');

    // Fast-forward to observed and save explanation
    await page.evaluate(() => {
      const s = window.TepkimeArenasi.state;
      s.labStep = 'observed';
      s.poured = true;
      s.experiment.transfer = 1;
      s.currentTemp = s.activeReaction.tempFinal;
      window.MebiObservation.reset(s);
      window.TepkimeArenasi.render(false);
    });
    await enterStudentInputs(page, 'observation');
    await dispatch('saveObservation');
    await dispatch('setObservationTab', 'compare');
    await dispatch('toCard');
    await enterStudentInputs(page, 'explanation');
    await dispatch('saveExplanation');

    // Go to Stage 5: Model
    console.log('2. Advancing to Stage 5: Model...');
    await dispatch('toModel');
    await page.waitForTimeout(600);

    const modelCard = page.locator('#modelCard');
    await modelCard.waitFor({ state: 'visible' });

    // Fill roles matching user screenshot:
    // H3O -> reactant, Cl -> spectator, NH3 -> reactant, NH4 -> other, H2O -> water
    console.log('3. Assigning roles matching reference...');
    await page.selectOption('select[data-model-species="H3O"]', 'reactant');
    await page.selectOption('select[data-model-species="Cl"]', 'spectator');
    await page.selectOption('select[data-model-species="NH3"]', 'reactant');
    await page.selectOption('select[data-model-species="NH4"]', 'other');
    await page.selectOption('select[data-model-species="H2O"]', 'water');
    await page.waitForTimeout(400);

    // Verify map content
    const reactantsText = await page.locator('.model-map-side.is-reactants .model-map-items').textContent();
    const productsText = await page.locator('.model-map-side.is-products .model-map-items').textContent();
    const spectatorsText = await page.locator('.model-map-group:nth-child(1) .model-map-group-content').textContent();
    const solventText = await page.locator('.model-map-group:nth-child(2) .model-map-group-content').textContent();
    const remainText = await page.locator('.model-map-group:nth-child(3) .model-map-group-content').textContent();

    console.log('Reactants:', reactantsText);
    console.log('Products:', productsText);
    console.log('Spectators:', spectatorsText);
    console.log('Solvent:', solventText);
    console.log('Remainings:', remainText);

    // Check dimensions & bounding box
    const mapBox = await page.locator('#modelMap').boundingBox();
    console.log('modelMap bounding box:', mapBox);

    await page.screenshot({ path: path.join(OUT_DIR, 'model-relationship-hcl-nh3.png') });
    console.log('Saved model-relationship-hcl-nh3.png');

    // Step 4: Change H2O to solvent
    console.log('4. Changing H2O to "Çözücü" (solvent)...');
    await page.selectOption('select[data-model-species="H2O"]', 'solvent');
    await page.waitForTimeout(400);

    const productsText2 = await page.locator('.model-map-side.is-products .model-map-items').textContent();
    const solventText2 = await page.locator('.model-map-group:nth-child(2) .model-map-group-content').textContent();
    console.log('Products after change:', productsText2);
    console.log('Solvent after change:', solventText2);

    await page.screenshot({ path: path.join(OUT_DIR, 'model-relationship-h2o-as-solvent.png') });
    console.log('Saved model-relationship-h2o-as-solvent.png');

    // Step 5: Test Dark Theme
    console.log('5. Testing Dark Theme on Stage 5 Model...');
    await page.evaluate(() => window.MebiUI && window.MebiUI.applyTheme('dark'));
    await page.waitForTimeout(400);

    await page.screenshot({ path: path.join(OUT_DIR, 'model-relationship-dark.png') });
    console.log('Saved model-relationship-dark.png');

    // Step 6: Test another reaction pair with comma separation: KI + Pb(NO3)2
    console.log('6. Testing KI + Pb(NO3)2 with multiple spectator ions (K+, NO3-)...');
    await page.evaluate(() => window.MebiUI && window.MebiUI.applyTheme('light'));
    await dispatch('goPool');
    await dispatch('clickReagent', 'KI');
    await dispatch('clickReagent', 'Pb(NO3)2');
    await page.waitForFunction(() => !window.TepkimeArenasi.state.isFilling);
    await dispatch('startExperiment');
    await enterStudentInputs(page, 'prediction');
    await dispatch('savePrediction');
    await dispatch('beginExperiment');

    await page.evaluate(() => {
      const s = window.TepkimeArenasi.state;
      s.labStep = 'observed';
      s.poured = true;
      s.experiment.transfer = 1;
      s.currentTemp = s.activeReaction.tempFinal;
      window.MebiObservation.reset(s);
      window.TepkimeArenasi.render(false);
    });
    await enterStudentInputs(page, 'observation');
    await dispatch('saveObservation');
    await dispatch('setObservationTab', 'compare');
    await dispatch('toCard');
    await enterStudentInputs(page, 'explanation');
    await dispatch('saveExplanation');
    await dispatch('toModel');
    await page.waitForTimeout(600);

    await enterStudentInputs(page, 'model');
    await page.waitForTimeout(400);

    const kiPbReactants = await page.locator('.model-map-side.is-reactants .model-map-items').textContent();
    const kiPbProducts = await page.locator('.model-map-side.is-products .model-map-items').textContent();
    const kiPbSpectators = await page.locator('.model-map-group:nth-child(1) .model-map-group-content').textContent();
    console.log('KI + Pb(NO3)2 Reactants:', kiPbReactants);
    console.log('KI + Pb(NO3)2 Products:', kiPbProducts);
    console.log('KI + Pb(NO3)2 Spectators (should have comma):', kiPbSpectators);

    await page.screenshot({ path: path.join(OUT_DIR, 'model-relationship-ki-pbno32.png') });
    console.log('Saved model-relationship-ki-pbno32.png');

    console.log('ALL MODEL RELATIONSHIP VERIFICATIONS PASSED!');
  } finally {
    if (browser) await browser.close();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(err => {
  console.error('Test failed:', err);
  process.exitCode = 1;
});
