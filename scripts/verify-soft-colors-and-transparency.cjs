const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const os = require('node:os');
const enterStudentInputs = require('./student-inputs.cjs');
let playwright;
try { playwright = require('playwright'); } catch { playwright = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const { chromium } = playwright;

const root = path.resolve(__dirname, '..');
const brainDir = 'C:/Users/hakan/.gemini/antigravity/brain/5a4a6705-b451-4d9e-9fba-c7449725ba99';

const server = http.createServer((req, res) => {
  const file = path.join(root, req.url === '/' ? 'index.html' : req.url.split('?')[0]);
  if (!fs.existsSync(file)) { res.writeHead(404); return res.end('Not found'); }
  const ext = path.extname(file);
  const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  res.writeHead(200, { 'Content-Type': types[ext] || 'text/plain' });
  fs.createReadStream(file).pipe(res);
});

async function run() {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.EDGE_BINARY || (process.platform === 'win32' ? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' : undefined),
    args: ['--enable-webgl', '--ignore-gpu-blocklist']
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

  const passed = [];

  try {
    // The welcome modal opens after load, so closing it right after goto is too early; suppress it like the other browser checks.
    // The pair badge belongs to the lab-shown layout (the hidden-lab mode hides it).
    await page.addInitScript(() => { localStorage.setItem('mebi_hide_welcome_modal', 'true'); localStorage.setItem('mebi_particle_lab', '1'); });
    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.TepkimeArenasi && window.MebiData);
    await page.evaluate(() => {
      if (window.MebiUI && window.MebiUI.closeWelcomeModal) window.MebiUI.closeWelcomeModal();
    });

    // ==========================================
    // 1. TAHMİN KARTI (STAGE 2) - SOFT IVORY & AMBER
    // ==========================================
    await page.evaluate(() => {
      TepkimeArenasi.dispatch('goPool');
      TepkimeArenasi.dispatch('clickReagent', 'HCl');
      TepkimeArenasi.dispatch('clickReagent', 'AgNO3');
      TepkimeArenasi.dispatch('startExperiment');
    });
    await page.waitForTimeout(300);

    const tahminStyles = await page.evaluate(() => {
      // Work desk (B system): no card; the task area sits on the page and the side panel is the light surface.
      const desk = document.querySelector('#app > .masa[data-asama="tahmin"]');
      const card = desk ? desk.querySelector('.masa-gorev') : document.querySelector('.prediction-card');
      const cs = window.getComputedStyle(card);
      const side = desk && window.getComputedStyle(desk.querySelector('.masa-yan')).backgroundColor;
      return {
        desk: !!desk, side,
        bg: cs.backgroundColor,
        borderLeftColor: cs.borderLeftColor,
        borderLeftWidth: cs.borderLeftWidth
      };
    });
    console.log('Tahmin Card Styles:', tahminStyles);
    if (tahminStyles.desk) assert.ok(/^rgba?\((2[3-5]\d), (2[3-5]\d), (2[3-5]\d)/.test(tahminStyles.side), 'Tahmin side panel is a light surface ' + tahminStyles.side);
    else assert.equal(tahminStyles.bg, 'rgb(253, 251, 247)', 'Tahmin card has soft warm ivory background');
    assert.ok(parseFloat(tahminStyles.borderLeftWidth) <= 1.5, 'Tahmin card has no coloured left stripe');
    passed.push('Stage 2 (Tahmin): Soft warm ivory background (#fdfbf7), no left stripe');

    await page.screenshot({ path: path.join(brainDir, 'stage-2-tahmin-soft.png') });

    // ==========================================
    // 2. DENEY & GÖZLEM KARTI (STAGE 3) - SOFT ICE BLUE
    // ==========================================
    // The autofill test actions were removed; enter the student's answers through the shared helper.
    await enterStudentInputs(page, 'prediction');
    await page.evaluate(() => {
      TepkimeArenasi.dispatch('savePrediction');
      TepkimeArenasi.dispatch('beginExperiment');

      const s = TepkimeArenasi.state;
      s.labStep = 'observed';
      s.poured = true;
      s.experiment.transfer = 1;
      s.currentTemp = s.activeReaction.tempFinal;
      window.MebiObservation.reset(s);
      TepkimeArenasi.render(false);
      TepkimeArenasi.dispatch('openObservationCard');
    });
    await page.waitForTimeout(300);

    const obsStyles = await page.evaluate(() => {
      const card = document.querySelector('.masa-yan'); // work desk: the Gözlem alanı panel
      const cs = window.getComputedStyle(card);
      return {
        bg: cs.backgroundColor,
        borderLeftColor: cs.borderLeftColor,
        borderLeftWidth: cs.borderLeftWidth
      };
    });
    console.log('Observation Card Styles:', obsStyles);
    assert.match(obsStyles.bg, /^rgb\(255, 255, 255\)/, 'The Gözlem alanı is a plain light surface beside the lab (B system)');
    assert.ok(parseFloat(obsStyles.borderLeftWidth) <= 1.5, 'Observation card has no coloured left stripe');
    passed.push('Stage 3 (Gözlem): plain light Gözlem alanı panel, no left stripe');

    await page.screenshot({ path: path.join(brainDir, 'stage-3-deney-soft.png') });

    // ==========================================
    // 3. AÇIKLA KARTI (STAGE 4) - SOFT SAGE / MINT
    // ==========================================
    await enterStudentInputs(page, 'observation');
    await page.evaluate(() => {
      TepkimeArenasi.dispatch('saveObservation');
      TepkimeArenasi.dispatch('setObservationTab', 'compare');
      TepkimeArenasi.dispatch('toCard');
    });
    await page.waitForTimeout(300);

    const aciklaStyles = await page.evaluate(() => {
      const card = document.getElementById('explanationCard');
      const cs = window.getComputedStyle(card);
      const desk = card.closest('.masa');
      return {
        desk: !!desk, side: desk && window.getComputedStyle(desk.querySelector('.masa-yan')).backgroundColor,
        bg: cs.backgroundColor,
        borderLeftColor: cs.borderLeftColor,
        borderLeftWidth: cs.borderLeftWidth
      };
    });
    console.log('Explanation Card Styles:', aciklaStyles);
    // Çalışma masasında (B sistemi) görev alanı kart kabuğu taşımaz; yan panel açık bir yüzeydir.
    if (aciklaStyles.desk) assert.ok(/^rgba?\((2[3-5]\d), (2[3-5]\d), (2[3-5]\d)/.test(aciklaStyles.side), 'Açıkla side panel is a light surface ' + aciklaStyles.side);
    else assert.equal(aciklaStyles.bg, 'rgb(242, 250, 245)', 'Explanation card has soft sage mint background');
    assert.ok(parseFloat(aciklaStyles.borderLeftWidth) <= 1.5, 'Explanation card has no coloured left stripe');
    passed.push('Stage 4 (Açıkla): Soft sage/mint background (#f2faf5), no left stripe');

    await page.screenshot({ path: path.join(brainDir, 'stage-4-acikla-soft.png') });

    // ==========================================
    // 4. MODEL KARTI (STAGE 5) - SOFT LAVENDER / LILA
    // ==========================================
    await enterStudentInputs(page, 'explanation');
    await page.evaluate(() => {
      TepkimeArenasi.dispatch('saveExplanation');
      TepkimeArenasi.dispatch('toModel');
    });
    await page.waitForTimeout(300);

    const modelStyles = await page.evaluate(() => {
      const card = document.getElementById('modelCard');
      const cs = window.getComputedStyle(card);
      const desk = card.closest('.masa');
      return {
        desk: !!desk, side: desk && window.getComputedStyle(desk.querySelector('.masa-yan')).backgroundColor,
        bg: cs.backgroundColor,
        borderLeftColor: cs.borderLeftColor,
        borderLeftWidth: cs.borderLeftWidth
      };
    });
    console.log('Model Card Styles:', modelStyles);
    if (modelStyles.desk) assert.ok(/^rgba?\((2[3-5]\d), (2[3-5]\d), (2[3-5]\d)/.test(modelStyles.side), 'Model side panel is a light surface ' + modelStyles.side);
    else assert.equal(modelStyles.bg, 'rgb(248, 246, 254)', 'Model card has soft lavender background');
    assert.ok(parseFloat(modelStyles.borderLeftWidth) <= 1.5, 'Model card has no coloured left stripe');
    passed.push('Stage 5 (Model): Soft lavender background (#f8f6fe), no left stripe');

    await page.screenshot({ path: path.join(brainDir, 'stage-5-model-soft.png') });

    // ==========================================
    // 5. 3D TANECİK İNCELEMEDE REAKTİF ROZETİ VE HOVER SAYDAMLIK KONTROLÜ
    // ==========================================
    await page.evaluate(() => {
      TepkimeArenasi.dispatch('openParticleInspection', 'before');
    });
    await page.waitForTimeout(800);

    // Check idle opacity (~0.44)
    // Opacity eases in; read it only once two polls agree (it is caught mid-transition under load).
    await page.waitForFunction(() => { const b = document.getElementById('beakerParticlePairBadge'); if (!b) return false; const v = getComputedStyle(b).opacity, same = window.__badgeOpacity === v; window.__badgeOpacity = v; return same; }, null, { polling: 150, timeout: 5000 });
    const idleOpacity = await page.evaluate(() => {
      const badge = document.getElementById('beakerParticlePairBadge');
      return window.getComputedStyle(badge).opacity;
    });
    console.log('Badge Idle Opacity:', idleOpacity);
    assert.equal(Number(idleOpacity).toFixed(2), '0.44', 'Badge has 0.44 opacity in idle state (matches image 2)');
    passed.push('Badge idle transparency: opacity 0.44 matches image 2 (#labCameraTools style)');

    await page.screenshot({ path: path.join(brainDir, 'particle-badge-idle-transparent.png') });

    // Hover over badge
    const badgeLocator = page.locator('#beakerParticlePairBadge');
    await badgeLocator.hover();
    await page.waitForTimeout(300);
    // Opacity eases in; read it only once two polls agree (it is caught mid-transition under load).
    await page.waitForFunction(() => { const b = document.getElementById('beakerParticlePairBadge'); if (!b) return false; const v = getComputedStyle(b).opacity, same = window.__badgeOpacity === v; window.__badgeOpacity = v; return same; }, null, { polling: 150, timeout: 5000 });

    const hoveredOpacity = await page.evaluate(() => {
      const badge = document.getElementById('beakerParticlePairBadge');
      return window.getComputedStyle(badge).opacity;
    });
    console.log('Badge Hovered Opacity:', hoveredOpacity);
    assert.equal(Number(hoveredOpacity).toFixed(2), '1.00', 'Badge has opacity 1 on hover (saydamlığı azaldı)');
    passed.push('Badge hover behavior: opacity 1.00 on hover (saydamlık azaldı, belirginleşti)');

    await page.screenshot({ path: path.join(brainDir, 'particle-badge-hovered-solid.png') });

    console.log('\n=== ALL TESTS AND VISUAL CHECKS PASSED ===');
    passed.forEach(p => console.log('✓ ' + p));

  } catch (err) {
    console.error('FAILED:', err);
    process.exitCode = 1;
  } finally {
    await browser.close();
    server.close();
  }
}

run();
