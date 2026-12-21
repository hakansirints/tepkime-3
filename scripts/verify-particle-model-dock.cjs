const enterStudentInputs = require('./student-inputs.cjs');
const { assignModelRole } = enterStudentInputs;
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

  const passedChecks = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await page.addInitScript(() => localStorage.setItem('mebi_hide_welcome_modal', 'true'));
    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.LabScene?.available && window.MebiExplanationModel);

    const dispatch = (action, arg) => page.evaluate(({action, arg}) => TepkimeArenasi.dispatch(action, arg), {action, arg});

    // 1. Select NaHCO3 and CaCl2 (matches the reaction from user's Image 2 & 3)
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

    // Complete explanation step
    await page.locator('#explanationEditor').fill('Karışım sonucunda çökelme ve gaz çıkışı gözlendi.');
    await page.locator('[data-explanation-change][value="chemical"]').check(); await require('./student-inputs.cjs').fillExplanationParts(page);
    await dispatch('saveExplanation');

    // Go to Model stage
    await dispatch('toModel');
    await page.waitForSelector('#modelCard');
    passedChecks.push('Model kartı başarıyla açıldı');

    // The Model stage has no link to the 3D view; it opens from Açıkla.
    assert.equal(await page.locator('.masa[data-asama="model"] [data-action="openParticleInspection"]').count(), 0, 'Model aşamasında 3B butonu olmamalı');
    await dispatch('backToExplanation');
    await page.waitForSelector('#explanationCard');
    const inspectBtn = page.locator('.masa[data-asama="acikla"] [data-action="openParticleInspection"]');
    assert.equal(await inspectBtn.count(), 1, '3 Boyutlu Tanecik Modellerini İncele butonu mevcut olmalı');
    const arg = await inspectBtn.getAttribute('data-arg');
    assert.equal(arg, 'before', 'Buton data-arg="before" taşımalı');
    passedChecks.push('3 Boyutlu Tanecik Modellerini İncele butonu data-arg="before" olarak ayarlı');

    // Click "3 Boyutlu Tanecik Modellerini İncele"
    await inspectBtn.click();
    await page.waitForTimeout(500);

    // Verify 3D Particle Inspection state
    const state = await page.evaluate(() => TepkimeArenasi.state);
    assert.equal(state.screen, 'lab', 'Ekran lab (3B) olmalı');
    assert.equal(state.particleInspection.view, 'before', 'particleInspection.view "before" (dökülmeden önce) olmalı');
    assert.equal(state.particleInspection.returnScreen, 'card', 'returnScreen "card" olmalı');
    passedChecks.push('3B Tanecik görünümü deney öncesi (before) durumunda açıldı');

    // The 3D view is for looking only: no role dock opens over the beakers
    assert.equal(await page.locator('#particleInspectionModelDock').count(), 0, '3B görünümde rol belirleme kartı açılmamalı');
    passedChecks.push('3B görünüm yalnızca inceleme için açıldı; rol kartı yok');

    const artifactDir = 'C:/Users/hakan/.gemini/antigravity/brain/6e3cd5d1-81b1-4f45-ad92-2c9cc6a52f4f';
    const screenshot1Path = path.join(artifactDir, '3d-particle-view-with-dock.png');
    await page.screenshot({ path: screenshot1Path, fullPage: true });

    // Click "Açıklamaya dön"
    const returnBtn = page.locator('.masa-eylem [data-action="closeParticleInspection"]');
    assert((await returnBtn.innerText()).includes('Açıklamaya dön'), 'Eylem çubuğunda "Açıklamaya dön" düğmesi olmalı');
    await returnBtn.click();
    await page.waitForSelector('#explanationCard');
    await dispatch('toModel');
    await page.waitForSelector('#modelCard');
    passedChecks.push('Açıklamaya dön butonu ile geri dönüldü, Model yeniden açıldı');

    // Roles are set on the card's relationship board
    // For NaHCO3 + CaCl2: species are Na+, HCO3-, Ca2+, Cl-, CaCO3, CO2, H2O
    const speciesAssignments = {
      'Na': 'spectator',
      'HCO3': 'reactant',
      'Ca': 'reactant',
      'Cl': 'spectator',
      'CaCO3': 'solid',
      'CO2': 'gas',
      'H2O': 'water'
    };
    const available = await page.evaluate(() => MebiModel.data(TepkimeArenasi.state).species.map(p => p.key || p.kind));
    for (const [speciesKind, role] of Object.entries(speciesAssignments)) {
      if (available.includes(speciesKind)) await assignModelRole(page, speciesKind, role);
    }
    const currentAssignments = await page.evaluate(() => TepkimeArenasi.state.particleModel.assignments);
    assert.equal(currentAssignments['Na'], 'spectator');
    assert.equal(currentAssignments['HCO3'], 'reactant');
    assert.equal(currentAssignments['Ca'], 'reactant');
    assert.equal(currentAssignments['CaCO3'], 'solid');
    passedChecks.push('Karttaki ilişkilendirme panosunda seçilen roller kaydedildi');
    // Verify "Benim tanecik ilişkim" section reflects the chosen roles
    const modelMap = page.locator('#modelMap');
    const modelMapText = await modelMap.innerText();
    console.log('Model map text:\n', modelMapText);

    // Check that reactant group contains HCO3- and Ca2+
    const reactantText = await modelMap.locator('.mra-zone.is-reactant').innerText();
    assert(reactantText.includes('HCO3') || reactantText.includes('HCO₃'), 'Tepkimeye katılanlarda HCO3- olmalı');
    assert(reactantText.includes('Ca'), 'Tepkimeye katılanlarda Ca2+ olmalı');

    // Check that products group contains CaCO3, CO2, H2O
    const productsText = await modelMap.locator('.mra-zone.is-product').innerText();
    assert(productsText.includes('CaCO3') || productsText.includes('CaCO₃'), 'Ürünlerde CaCO3 olmalı');
    assert(productsText.includes('CO2') || productsText.includes('CO₂'), 'Ürünlerde CO2 olmalı');

    // Check that spectator group contains Na+ and Cl-
    const spectatorText = await modelMap.locator('.mra-zone.is-spectator').innerText();
    assert(spectatorText.includes('Na'), 'Seyirci iyonlarda Na+ olmalı');
    assert(spectatorText.includes('Cl'), 'Seyirci iyonlarda Cl- olmalı');
    passedChecks.push('Benim tanecik ilişkim şemasında seçilen tüm roller doğru gruplarda gösterildi');

    // The relationship board on the Model card shows each particle in the zone of its role
    const zoneOf = {reactant:'reactant', solid:'product', gas:'product', water:'product', other:'product', spectator:'spectator', solvent:'solvent', catalyst:'kept', unchanged:'kept'};
    for (const [speciesKind, role] of Object.entries(speciesAssignments)) {
      const chip = page.locator(`#modelCard .mra-zone.is-${zoneOf[role]} [data-mra-chip="${speciesKind}"]`);
      assert.equal(await chip.count(), 1, `${speciesKind} ${zoneOf[role]} kutusunda olmalı`);
    }
    passedChecks.push('Model kartındaki rol kutuları da seçilen rolleri korudu');

    // Capture screenshot of the Model Card with the populated schema
    const screenshot2Path = path.join(artifactDir, 'model-card-with-roles.png');
    await page.screenshot({ path: screenshot2Path, fullPage: true });
    console.log(`Screenshot saved to ${screenshot2Path}`);

    console.log('\n--- TÜM KONTROLLER BAŞARIYLA GEÇTİ ---');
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
