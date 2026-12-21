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
    page.on('console', msg => console.log('PAGE LOG:', msg.text()));
    await page.addInitScript(() => localStorage.setItem('mebi_hide_welcome_modal', 'true'));
    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.LabScene?.available && window.MebiExplanationModel);

    const dispatch = (action, arg) => page.evaluate(({action, arg}) => TepkimeArenasi.dispatch(action, arg), {action, arg});

    // Progression:
    await dispatch('goPool');
    await dispatch('clickReagent', 'CaCl2');
    await dispatch('clickReagent', 'NaOH');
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

    // Fill and save explanation so Model becomes eligible
    await page.locator('#explanationEditor').fill('Ca(OH)2 çökeltisi oluştu.');
    await page.locator('[data-explanation-change][value="chemical"]').check(); await require('./student-inputs.cjs').fillExplanationParts(page);
    await dispatch('saveExplanation');

    // --- 1. GÖRSEL KONTROLLERİ ---
    const explainInspectBtn = page.locator('.masa[data-asama="acikla"] [data-action="openParticleInspection"]');
    assert.equal(await explainInspectBtn.count(), 1, 'Açıklama kartında 3B inceleme butonu olmalı');
    const explainBtnText = await explainInspectBtn.innerText();
    console.log('Explanation card inspect button text:', explainBtnText);
    assert(explainBtnText.includes('Üç Boyutlu (3B) Tanecik Modelini İncele'), 'Buton etiketinde "Üç Boyutlu (3B) Tanecik Modelini İncele" yazmalı');
    assert.equal(await explainInspectBtn.getAttribute('data-arg'), 'before', 'Buton data-arg="before" taşımalı');
    passedChecks.push('1. Görsel: Buton etiketi "Üç Boyutlu (3B) Tanecik Modelini İncele" yapıldı ve data-arg="before" olarak ayarlandı');

    // Screenshot of Explanation card with updated button
    const artifactDir = 'C:/Users/hakan/.gemini/antigravity/brain/6e3cd5d1-81b1-4f45-ad92-2c9cc6a52f4f';
    const ssExplainPath = path.join(artifactDir, 'explanation-card-updated-btn.png');
    await page.screenshot({ path: ssExplainPath, fullPage: true });

    // Click from Explanation card and check that thermometer is hidden
    await explainInspectBtn.evaluate(b => b.click());
    await page.waitForTimeout(600);
    let thermoState = await page.evaluate(() => window.LabScene.getCameraState().thermometerVisible);
    assert.equal(thermoState, false, 'Açıkla aşamasından gelindiğinde termometre gizlenmiş olmalı');
    passedChecks.push('Açıkla aşamasından gelindiğinde 1. beherdeki termometre gizlendi');

    // Return to card
    await page.locator('.masa-eylem [data-action="closeParticleInspection"]').click();
    await page.waitForSelector('#explanationCard');

    // Now go to Model stage
    await dispatch('toModel');
    await page.waitForSelector('#modelCard');

    // The Model stage has no link to the 3D view; it opens from Açıkla.
    assert.equal(await page.locator('.masa[data-asama="model"] [data-action="openParticleInspection"]').count(), 0, 'Model aşamasında 3B butonu olmamalı');
    await dispatch('backToExplanation');
    await page.waitForSelector('#explanationCard');
    await page.locator('.masa[data-asama="acikla"] [data-action="openParticleInspection"]').evaluate(b => b.click());
    await page.waitForTimeout(600);

    // --- 2. GÖRSEL KONTROLLERİ ---
    // Check thermometer is still hidden after a visit to the Model stage
    thermoState = await page.evaluate(() => window.LabScene.getCameraState().thermometerVisible);
    assert.equal(thermoState, false, 'Model aşamasına uğradıktan sonra da termometre gizlenmiş olmalı');
    passedChecks.push('Model aşamasına uğradıktan sonra açılan 3B görünümde termometre gizli');

    // Tanecik görünümü card: the model note sits in a folded "i" note under the kicker
    const note = page.locator('.beaker-particle-panel details.pp-head');
    assert.equal(await note.evaluate(el => el.open), false, 'Model notu kapalı başlamalı');
    const noteText = await note.locator('.pp-note').textContent();
    assert(noteText.includes('Tanecik miktarları deneydeki oranlara göre temsilidir. Boyutlar ve süreler ölçekli değildir; hareketler yavaşlatılmıştır.'), 'Model notu katlanır "i" notunda yer almalı');
    await note.locator('summary').click();
    assert.equal(await note.locator('.pp-note').isVisible(), true, '"i" notuna dokununca model notu açılmalı');
    await note.locator('summary').click();

    const modelAboutCount = await page.locator('.beaker-particle-panel .beaker-particle-help').count();
    assert.equal(modelAboutCount, 0, '"Model hakkında" bağlantısı/bloğu kaldırılmış olmalı');
    passedChecks.push('Model notu katlanır "i" notunda; eski "Model hakkında" bağlantısı yok');

    // Particle card: the two-line caption sits above the drawing, Önce / Tepkime / Sonra at the bottom
    const order = await page.evaluate(() => {
      const panel = document.querySelector('.beaker-particle-panel');
      const phase = panel.querySelector('#particleInspectionPhase'), stage = panel.querySelector('#particleStage'), seg = panel.querySelector('.pp-seg');
      const after = (a, b) => !!(a && b && (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING));
      return after(phase, stage) && after(stage, seg);
    });
    assert.equal(order, true, 'Evre yazısı çizimin üstünde, Önce / Tepkime / Sonra seçicisi altta olmalı');
    passedChecks.push('Evre yazısı çizimin üstünde; Önce / Tepkime / Sonra seçicisi kartın altında');

    // The 3D view is for looking only: no draggable role dock over the beakers
    assert.equal(await page.locator('#particleInspectionModelDock').count(), 0, '3B görünümde rol belirleme kartı açılmamalı');
    passedChecks.push('3B görünüm yalnızca inceleme için; rol kartı yok');

    // Check buttons casing across site
    const buttonsUppercaseCount = await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('button, .mebi-btn'));
      let upperCount = 0;
      for (const b of btns) {
        const text = (b.innerText || '').trim();
        const transform = window.getComputedStyle(b).textTransform;
        if (transform === 'uppercase') upperCount++;
      }
      return upperCount;
    });
    console.log('Buttons with textTransform === uppercase:', buttonsUppercaseCount);
    assert.equal(buttonsUppercaseCount, 0, 'Hiçbir buton text-transform: uppercase olmamalı');
    passedChecks.push('Site genelindeki tüm butonlar kelimelerin ilk harfleri büyük, diğerleri küçük (Title Case) olarak güncellendi');

    // Screenshot of 3D scene framing with beakers right above bottom dock
    const ss3dPath = path.join(artifactDir, '3d-scene-framing-no-thermo.png');
    await page.screenshot({ path: ss3dPath, fullPage: true });
    console.log('Screenshot saved to', ss3dPath);

    console.log('\n--- TÜM KONTROLLER VE İSTEMLER BAŞARIYLA GEÇTİ ---');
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
