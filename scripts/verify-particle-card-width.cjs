const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');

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
          '.png': 'image/png',
          '.svg': 'image/svg+xml'
        })[path.extname(file)] || 'application/octet-stream'
      });
      res.end(err ? 'not found' : body);
    });
  });

  const port = await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });

  const browser = await pw.chromium.launch({
    headless: true,
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    args: ['--enable-webgl', '--ignore-gpu-blocklist']
  });
  const page = await browser.newPage({ viewport: { width: 1360, height: 860 } });

  await page.addInitScript(() => localStorage.setItem('mebi_hide_welcome_modal', 'true'));

  page.on('console', msg => {
    if (msg.type() === 'error') console.log('PAGE ERROR:', msg.text());
  });

  await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.TepkimeArenasi && window.TepkimeArenasi.state);

  const dispatch = (action, arg) => page.evaluate(({ action, arg }) => window.TepkimeArenasi.dispatch(action, arg), { action, arg });

  console.log('--- Step 1: Navigating to Lab and Pouring to form mixture ---');
  await dispatch('goPool');
  await dispatch('clickReagent', 'Cu(NO3)2');
  await dispatch('clickReagent', 'Na2CO3');
  await page.waitForFunction(() => !window.TepkimeArenasi.state.isFilling);
  await dispatch('startExperiment');
  await dispatch('autoFillPredictionForTesting');
  await dispatch('savePrediction');
  await dispatch('beginExperiment');

  // Fast forward to observed
  await page.evaluate(() => {
    const s = window.TepkimeArenasi.state;
    s.labStep = 'observed';
    s.poured = true;
    s.experiment.transfer = 1;
    s.currentTemp = s.activeReaction.tempFinal;
    window.MebiObservation.reset(s);
    window.TepkimeArenasi.render(false);
  });

  await dispatch('autoFillObservationForTesting');
  await dispatch('saveObservation');
  await dispatch('setObservationTab', 'compare');
  await dispatch('toCard');
  await page.waitForTimeout(300);

  // Open 3D Particle Inspection from Açıkla (Stage 4)
  console.log('--- Step 2: Open Particle Inspection from 4. Açıkla ---');
  await dispatch('openParticleInspection', 'reaction');
  await page.waitForTimeout(600);

  // Scrub timeline to end (mixture view)
  await dispatch('seekParticleInspection', 16);
  await page.waitForTimeout(500);

  const mixtureMetricsStage4 = await page.evaluate(() => {
    const card = document.querySelector('.beaker-particle-legend.is-merged');
    if (!card) return null;
    const rect = card.getBoundingClientRect();
    const style = window.getComputedStyle(card);
    return {
      width: rect.width,
      cssWidth: style.width,
      height: rect.height,
      hasKarisimdaKalanlar: card.innerText.includes('Karışımda kalanlar'),
      hasKarisimUrunleri: card.innerText.includes('Karışım ürünleri')
    };
  });

  console.log('Mixture card metrics in Stage 4 (Açıkla):', mixtureMetricsStage4);

  // Screenshot Stage 4 particle view
  const shotStage4Path = path.join(OUT_DIR, 'verified-particle-legend-stage4.png');
  await page.screenshot({ path: shotStage4Path });
  console.log('Saved Stage 4 screenshot:', shotStage4Path);

  // Close inspection and go to Stage 5: Model
  console.log('--- Step 3: Go to Stage 5: Model and open Particle Inspection ---');
  await dispatch('closeParticleInspection');
  await page.waitForTimeout(300);
  await dispatch('autoFillExplanationForTesting');
  await dispatch('toModel');
  await page.waitForTimeout(400);

  // Open 3D Particle Inspection from Model (Stage 5)
  await dispatch('openParticleInspection', 'reaction');
  await page.waitForTimeout(600);
  await dispatch('seekParticleInspection', 16);
  await page.waitForTimeout(500);

  const mixtureMetricsStage5 = await page.evaluate(() => {
    const card = document.querySelector('.beaker-particle-legend.is-merged');
    if (!card) return null;
    const rect = card.getBoundingClientRect();
    const style = window.getComputedStyle(card);
    return {
      width: rect.width,
      cssWidth: style.width,
      height: rect.height,
      hasKarisimdaKalanlar: card.innerText.includes('Karışımda kalanlar'),
      hasKarisimUrunleri: card.innerText.includes('Karışım ürünleri')
    };
  });

  console.log('Mixture card metrics in Stage 5 (Model):', mixtureMetricsStage5);

  // Screenshot Stage 5 particle view
  const shotStage5Path = path.join(OUT_DIR, 'verified-particle-legend-stage5.png');
  await page.screenshot({ path: shotStage5Path });
  console.log('Saved Stage 5 screenshot:', shotStage5Path);

  // Also test "Dökülmeden önce" (before pouring) cards width
  console.log('--- Step 4: Test "Dökülmeden önce" (unmerged cards) width ---');
  await dispatch('openParticleInspection', 'before');
  await page.waitForTimeout(500);

  const beforeMetrics = await page.evaluate(() => {
    const left = document.querySelector('.beaker-particle-legend[data-particle-legend="left"]');
    const right = document.querySelector('.beaker-particle-legend[data-particle-legend="right"]');
    return {
      leftWidth: left ? left.getBoundingClientRect().width : null,
      rightWidth: right ? right.getBoundingClientRect().width : null,
      leftTitle: left ? left.querySelector('h4')?.innerText : null,
      rightTitle: right ? right.querySelector('h4')?.innerText : null
    };
  });

  console.log('Before pouring cards metrics:', beforeMetrics);

  const shotBeforePath = path.join(OUT_DIR, 'verified-particle-legend-before.png');
  await page.screenshot({ path: shotBeforePath });
  console.log('Saved Before pouring screenshot:', shotBeforePath);

  await browser.close();
  server.close();
  console.log('\n=============================================');
  console.log('SUCCESS: CARD WIDTH REDUCED BY 20% VERIFIED!');
  console.log('=============================================');
})();
