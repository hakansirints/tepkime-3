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

  let browser;
  try {
    browser = await pw.chromium.launch({
      headless: true,
      executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
      args: ['--enable-webgl', '--ignore-gpu-blocklist']
    });

    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.addInitScript(() => localStorage.setItem('mebi_hide_welcome_modal', 'true'));

    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.TepkimeArenasi && window.TepkimeArenasi.state);

    const dispatch = (action, arg) => page.evaluate(({ action, arg }) => window.TepkimeArenasi.dispatch(action, arg), { action, arg });

    // Step 1: Select reagents and proceed to lab
    console.log('1. Setting up lab...');
    await dispatch('goPool');
    await dispatch('clickReagent', 'Na2CO3');
    await dispatch('clickReagent', 'HCl');
    await page.waitForFunction(() => !window.TepkimeArenasi.state.isFilling);
    await dispatch('startExperiment');
    await enterStudentInputs(page, 'prediction');
    await dispatch('savePrediction');
    await dispatch('beginExperiment');
    await page.waitForTimeout(500);

    // Step 2: Trigger Pour to open safety card (0/4: Before state)
    console.log('2. Opening safety modal (0/4)...');
    await dispatch('triggerPour');
    await page.waitForTimeout(400);

    const safetyCard = page.locator('.experiment-safety-card');
    await safetyCard.waitFor({ state: 'visible' });

    await page.screenshot({ path: path.join(OUT_DIR, 'safety-card-before-light.png') });
    console.log('Saved safety-card-before-light.png');

    // Step 3: Check 2 items (Partial state: 2/4)
    console.log('3. Checking items 0 and 1...');
    await dispatch('toggleSafetyCheck', 0);
    await dispatch('toggleSafetyCheck', 1);
    await page.waitForTimeout(300);

    await page.screenshot({ path: path.join(OUT_DIR, 'safety-card-partial-light.png') });
    console.log('Saved safety-card-partial-light.png');

    // Step 4: Check all items (4/4: Complete state -> transforms to Emerald)
    console.log('4. Checking all items (4/4)...');
    await dispatch('toggleAllSafetyChecks');
    await page.waitForTimeout(400);

    await page.screenshot({ path: path.join(OUT_DIR, 'safety-card-after-light.png') });
    console.log('Saved safety-card-after-light.png');

    // Step 5: Switch to Dark Mode (with 4/4 checked)
    console.log('5. Testing Dark Mode with 4/4 checked...');
    await page.evaluate(() => window.MebiUI && window.MebiUI.applyTheme('dark'));
    await page.waitForTimeout(400);

    await page.screenshot({ path: path.join(OUT_DIR, 'safety-card-after-dark.png') });
    console.log('Saved safety-card-after-dark.png');

    // Step 6: Uncheck all in Dark Mode (0/4 in Dark Mode)
    console.log('6. Unchecking all in Dark Mode (0/4)...');
    await dispatch('toggleAllSafetyChecks');
    await page.waitForTimeout(400);

    await page.screenshot({ path: path.join(OUT_DIR, 'safety-card-before-dark.png') });
    console.log('Saved safety-card-before-dark.png');

    console.log('All safety card screenshots saved successfully!');

  } finally {
    if (browser) await browser.close();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(err => {
  console.error('Test failed:', err);
  process.exitCode = 1;
});
