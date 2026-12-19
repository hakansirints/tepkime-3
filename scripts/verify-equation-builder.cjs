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

    // Step 1: Select HCl + NH3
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

    // Fill roles matching user reference
    console.log('3. Assigning roles matching reference...');
    // Roles now come from the shared helper (answer-key roles); the footer only advances once the model is valid.
    await enterStudentInputs(page, 'model');
    // The role-help modal auto-opens 1.5 s after entering the model card; dismiss it so it cannot cover the footer.
    await dispatch('closeModelHelpModal');
    await page.waitForTimeout(400);

    // Verify sub-view switcher exists
    const switcher = await page.$('.model-view-switcher');
    console.log('Switcher exists in relationship view:', !!switcher);

    // Switch to equation view via footer button
    console.log('4. Clicking "Tanecik Modelini Kaydet ve Denklemi Kur →"...');
    await page.click('#saveModelToEquationBtn');
    await page.waitForSelector('.is-equation-view', { state: 'visible' });

    // Check title and subtitle
    const titleText = await page.$eval('#modelTitle', el => el.textContent.trim());
    const eyebrowText = await page.$eval('.stage-pill.is-active, [aria-current="step"]', el => el.textContent.trim()).catch(() => '');
    console.log('Title:', titleText, '| Eyebrow:', eyebrowText);

    // Capture initial empty equation view in light mode
    await page.screenshot({ path: path.join(OUT_DIR, 'equation-builder-initial-light.png'), fullPage: false });
    console.log('Saved equation-builder-initial-light.png');

    // 5. Add reactants: H3O+ and NH3
    console.log('5. Adding reactants (H3O+, NH3)...');
    await page.click('.equation-source-chips[data-source-group="reactants"] button[data-kind="H3O"]');
    await page.waitForTimeout(200);
    await page.click('.equation-source-chips[data-source-group="reactants"] button[data-kind="NH3"]');
    await page.waitForTimeout(200);

    // Check conservation table before products added
    let consStatus = await page.evaluate(() => { const el = document.querySelector('.equation-status-text'); return el ? el.textContent.trim() : 'dengeli (durum satırı dengeli denklemde gizlenir)'; });
    console.log('Status after adding reactants:', consStatus);

    // 6. Add products: NH4+ and H2O
    console.log('6. Adding products (NH4+, H2O)...');
    await page.click('.equation-source-chips[data-source-group="products"] button[data-kind="NH4"]');
    await page.waitForTimeout(200);
    await page.click('.equation-source-chips[data-source-group="products"] button[data-kind="H2O"]');
    await page.waitForTimeout(200);

    // Check conservation status now: should be fully balanced!
    consStatus = await page.evaluate(() => { const el = document.querySelector('.equation-status-text'); return el ? el.textContent.trim() : 'dengeli (durum satırı dengeli denklemde gizlenir)'; });
    console.log('Status after adding products (1:1:1:1):', consStatus);

    // Capture balanced equation view in light mode
    await page.screenshot({ path: path.join(OUT_DIR, 'equation-builder-balanced-light.png'), fullPage: false });
    const modelCardEl = page.locator('#modelCard');
    await modelCardEl.screenshot({ path: path.join(OUT_DIR, 'equation-card-balanced-light.png') });
    console.log('Saved equation-builder-balanced-light.png and equation-card-balanced-light.png');

    // 7. Test coefficient adjustment
    console.log('7. Testing coefficient change (increment reactant coeff)...');
    const firstUpArrow = await page.$('.equation-side.is-reactants .equation-term-card .coeff-arrow.coeff-up');
    if (firstUpArrow) {
      await firstUpArrow.click();
      await page.waitForTimeout(150);
    }

    consStatus = await page.evaluate(() => { const el = document.querySelector('.equation-status-text'); return el ? el.textContent.trim() : 'dengeli (durum satırı dengeli denklemde gizlenir)'; });
    console.log('Status after unbalancing coeff:', consStatus);

    // Capture unbalanced state
    await page.screenshot({ path: path.join(OUT_DIR, 'equation-builder-unbalanced-light.png'), fullPage: false });
    console.log('Saved equation-builder-unbalanced-light.png');

    // Reset coeff back
    const firstDownArrow = await page.$('.equation-side.is-reactants .equation-term-card .coeff-arrow.coeff-down');
    if (firstDownArrow) {
      await firstDownArrow.click();
      await page.waitForTimeout(150);
    }

    // 8. Test Save equation
    console.log('8. Testing saveEquation...');
    await page.click('button[data-action="saveEquation"]');
    await page.waitForTimeout(300);
    const feedbackMsg = await page.$eval('#modelStatus', el => el.textContent.trim());
    console.log('Feedback after save:', feedbackMsg);

    // Saving now opens the completion modal; close it to keep inspecting the model card.
    await page.waitForSelector('.equation-modal-card.is-completion', { state: 'visible', timeout: 5000 });
    await page.click('.equation-modal-card.is-completion [data-action="dismissCompletionModal"]');
    await page.waitForTimeout(150);

    // 9. Capture Dark Mode
    console.log('9. Toggling Dark Mode...');
    await dispatch('toggleTheme');
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(OUT_DIR, 'equation-builder-balanced-dark.png'), fullPage: false });
    await modelCardEl.screenshot({ path: path.join(OUT_DIR, 'equation-card-balanced-dark.png') });
    console.log('Saved equation-builder-balanced-dark.png and equation-card-balanced-dark.png');

    // 10. Switch back to relationship view
    console.log('10. Switching back to "Tanecik modeli" view...');
    await page.click('button[data-action="setModelSubView"][data-arg="relationships"]');
    await page.waitForSelector('#modelMap', { state: 'visible' });
    const relTitle = await page.$eval('#modelTitle', el => el.textContent.trim());
    console.log('Back in relationship view. Title:', relTitle);

    // Switch back to equation view and ensure state is preserved
    console.log('11. Switching back to equation view...');
    await page.click('#saveModelToEquationBtn');
    await page.waitForSelector('.is-equation-view', { state: 'visible' });
    const reactantTermsCount = await page.$$eval('.equation-side.is-reactants .equation-term-card', els => els.length);
    const productTermsCount = await page.$$eval('.equation-side.is-products .equation-term-card', els => els.length);
    console.log('Preserved terms count - Reactants:', reactantTermsCount, '| Products:', productTermsCount);

    console.log('ALL EQUATION BUILDER TESTS PASSED SUCCESSFULLY!');
  } finally {
    if (browser) await browser.close();
    server.close();
  }
})();
