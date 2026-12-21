const enterStudentInputs = require('./student-inputs.cjs');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const os = require('node:os');
let playwright;
try { playwright = require('playwright'); } catch { playwright = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const { chromium } = playwright;

const root = path.resolve(__dirname, '..');
const server = http.createServer((req, res) => {
  const file = path.join(root, req.url === '/' ? 'index.html' : req.url.split('?')[0]);
  if (!fs.existsSync(file)) { res.writeHead(404); return res.end('Not found'); }
  const ext = path.extname(file);
  const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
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

  const passedChecks = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.addInitScript(() => localStorage.setItem('mebi_hide_welcome_modal', 'true'));
    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.LabScene?.available && window.MebiExplanationModel);

    const dispatch = (action, arg) => page.evaluate(({action, arg}) => TepkimeArenasi.dispatch(action, arg), {action, arg});

    // 1. Select NaHCO3 and CaCl2
    await dispatch('goPool');
    await dispatch('clickReagent', 'NaHCO3');
    await dispatch('clickReagent', 'CaCl2');
    await dispatch('startExperiment');
    await enterStudentInputs(page, 'prediction');
    await dispatch('beginExperiment');
    await page.evaluate(() => {
      const s = TepkimeArenasi.state;
      s.labStep = 'observed';
      s.poured = true;
      s.experiment.transfer = 1;
      s.currentTemp = s.activeReaction.tempFinal;
      MebiObservation.reset(s);
      TepkimeArenasi.render(false);
    });
    await enterStudentInputs(page, 'observation');
    await dispatch('saveObservation');
    await dispatch('setObservationTab', 'compare');
    await dispatch('toCard');
    await page.waitForSelector('#explanationCard');

    await page.locator('#explanationEditor').fill('Kompleks oluşumu');
    await page.locator('[data-explanation-change][value="chemical"]').check(); await require('./student-inputs.cjs').fillExplanationParts(page);
    await dispatch('saveExplanation');

    await dispatch('toModel');
    await page.waitForSelector('#modelCard');

    // The Model stage has no link to the 3D view; it opens from Açıkla.
    assert.equal(await page.locator('.masa[data-asama="model"] [data-action="openParticleInspection"]').count(), 0, 'Model aşamasında 3B butonu olmamalı');
    await dispatch('backToExplanation');
    await page.waitForSelector('#explanationCard');
    await page.locator('.masa[data-asama="acikla"] [data-action="openParticleInspection"]').evaluate(b => b.click());
    await page.waitForTimeout(500);

    // --- KONTROL 1: 1. Görsel Başlığın sağında "Model kartına dön" bağlantısı ---
    // The 3D view is for looking only: no role dock, the panel's own link returns to the card.
    assert.equal(await page.locator('#particleInspectionModelDock').count(), 0, '3B görünümde rol belirleme kartı açılmamalı');
    passedChecks.push('1. Görsel: 3B görünümde rol kartı yok; dönüş alt çubuktaki "Açıklamaya dön" ile');

    // --- KONTROL 2: 2. Görsel Beherlerin İçini İncele, Canlı görünüm ve Normal görünüm kaldırıldı ---
    const titleExists = await page.evaluate(() => !!document.querySelector('.beaker-particle-panel .dock-title'));
    assert.equal(titleExists, false, '"Beherlerin İçini İncele" başlığı kaldırılmış olmalı');
    const liveExists = await page.evaluate(() => !!document.querySelector('.beaker-particle-actions') || !!document.querySelector('.beaker-particle-live') || !!document.getElementById('particleNormalButton'));
    assert.equal(liveExists, false, 'Canlı görünüm ve Normal görünüm butonu kaldırılmış olmalı');
    passedChecks.push('2. Görsel: "Beherlerin İçini İncele", "Canlı görünüm" ve "Normal görünüm" butonu kaldırıldı');

    // Segmented Önce / Tepkime toggle and the return link: casing and text-transform
    const beforeBtn = page.locator('.beaker-particle-panel .pp-seg button[data-arg="before"]');
    const reactionBtn = page.locator('.beaker-particle-panel .pp-seg button[data-arg="reaction"]');
    const dockReturnBtn = page.locator('.masa-eylem [data-action="closeParticleInspection"]');

    const beforeText = await beforeBtn.innerText();
    const reactionText = await reactionBtn.innerText();
    const dockReturnText = await dockReturnBtn.innerText();

    console.log('Button texts:', { beforeText, reactionText, dockReturnText });
    assert.equal(beforeText.trim(), 'Önce', 'Seçicide "Önce" yazmalı');
    assert.equal(await beforeBtn.getAttribute('title'), 'Karıştırmadan önce', '"Önce" düğmesinin tam adı "Karıştırmadan önce" olmalı');
    assert.equal(await beforeBtn.getAttribute('aria-pressed'), 'true', 'Açılınca "Önce" seçili olmalı');
    assert.equal(reactionText.trim(), 'Tepkime', 'Seçicide "Tepkime" yazmalı');
    assert.equal(await reactionBtn.getAttribute('title'), 'Tepkimeyi izle', '"Tepkime" düğmesinin tam adı "Tepkimeyi izle" olmalı');
    assert.equal(await page.locator('.beaker-particle-panel .pp-seg button[data-arg="after"]').innerText(), 'Sonra', 'Seçicide "Sonra" yazmalı');
    assert(dockReturnText.includes('Açıklamaya dön'), 'Açıklamaya dön ilk harfi büyük olmalı');

    const btnStyles = await page.evaluate(() => {
      const b1 = document.querySelector('.beaker-particle-panel .pp-seg button[data-arg="before"]');
      const b2 = document.querySelector('.masa-eylem [data-action="closeParticleInspection"]');
      const s1 = window.getComputedStyle(b1);
      const s2 = window.getComputedStyle(b2);
      return {
        b1Transform: s1.textTransform,
        b1FontSize: s1.fontSize,
        b2Transform: s2.textTransform,
        b2FontSize: s2.fontSize
      };
    });
    console.log('Button computed styles:', btnStyles);
    assert.equal(btnStyles.b1Transform, 'none', 'Buton text-transform: none olmalı');
    assert.equal(btnStyles.b2Transform, 'none', 'Model kartına dön butonu text-transform: none olmalı');
    passedChecks.push('2. Görsel: Önce / Tepkime seçicisi ve dönüş bağlantısı büyük harfe çevrilmeden gösteriliyor');

    // --- KONTROL 3: Tanecikler laboratuvara değil, kartın kendi çizimine eklenir ---
    await page.waitForFunction(() => LabScene.getParticleState()?.panes?.length === 2);
    const cardState = await page.evaluate(() => ({ legends: document.querySelectorAll('.beaker-particle-legend').length, canvases: document.querySelectorAll('.pc-card .pc-win canvas').length, lab: document.querySelectorAll('#labWorld canvas').length }));
    assert.deepEqual(cardState, { legends: 0, canvases: 2, lab: 1 }, 'Tanecikler sağdaki kartta 2D çizilmeli: ' + JSON.stringify(cardState));
    passedChecks.push('3. Görsel: Beherlerin üstündeki kartlar kalktı; tanecikler sağdaki kartta çiziliyor');

    // --- KONTROL 4: Etiketler yalnızca formül ve sayı; dokununca o tanecik çizimde öne çıkar ---
    const firstChip = page.locator('.pc-card .pc-chip').first();
    assert.equal(await page.locator('.pc-card .pc-chip svg').count(), 0, 'Etiketlerde atom çizimi olmamalı');
    assert.doesNotMatch(await page.locator('.pc-card').innerText(), /×\s*\d/, 'Kart tanecik sayısı göstermemeli');
    const kind = await firstChip.getAttribute('data-kind');
    await firstChip.click();
    await page.waitForFunction(k => LabScene.getParticleState()?.focus === k, kind);
    assert.equal(await page.locator('.pc-card .pc-chip.is-on').getAttribute('aria-pressed'), 'true', 'Seçilen etiket basılı görünmeli');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => LabScene.getParticleState()?.focus === null);
    await page.locator('.pc-card .pc-chip').first().focus(); await page.keyboard.press('Enter');
    await page.waitForFunction(k => LabScene.getParticleState()?.focus === k, kind);
    await page.keyboard.press('Escape');
    passedChecks.push('4. Görsel: Etiketler yalnızca formül ve sayı; dokununca veya klavyeyle o tanecik öne çıkar');

    // Ekran görüntüleri kaydet
    const artifactDir = 'C:/Users/hakan/.gemini/antigravity/brain/6e3cd5d1-81b1-4f45-ad92-2c9cc6a52f4f';
    const screenshotPath = path.join(artifactDir, '3d-particle-view-updated.png');
    await page.screenshot({ path: screenshotPath, fullPage: true });
    console.log('Screenshot saved to', screenshotPath);

    // The panel's return link brings the student back to Açıkla
    await dockReturnBtn.click();
    await page.waitForSelector('#explanationCard');
    assert.equal(await page.locator('#explanationCard').isVisible(), true, 'Açıkla sayfasına başarıyla dönüldü');
    passedChecks.push('"Açıklamaya dön" düğmesi Açıkla sayfasına götürüyor');

    console.log('\n--- TÜM İSTEMLER BAŞARIYLA DOĞRULANDI ---');
    passedChecks.forEach(c => console.log('✓ ' + c));
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
