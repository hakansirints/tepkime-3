/* Tasarım yenilemesi (2026-12-22): "yatay çevir" kalkanı yok, sıradaki iş bandı her ekranda doğru yerde,
   yatay telefonda üst çubuğa toplanır; seçim kartı açıkken ana düğme basılabilir; boş not kırmızı kalır. */
const enterStudentInputs = require('./student-inputs.cjs');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert/strict');
let playwright;
try { playwright = require('playwright'); } catch { playwright = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const root = path.resolve(__dirname, '..'), shots = process.env.TASARIM_SHOTS;
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  const file = path.join(root, req.url === '/' ? 'index.html' : decodeURIComponent(req.url.split('?')[0]));
  fs.readFile(file, (err, body) => { res.writeHead(err ? 404 : 200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(err ? 'not found' : body); });
});

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await playwright.chromium.launch({ headless: true, executablePath: process.env.EDGE_BINARY || (process.platform === 'win32' ? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' : undefined), args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
  const run = async (width, height, touch) => {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch }), page = await context.newPage(), errors = [], tag = width + 'x' + height;
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => localStorage.setItem('mebi_hide_welcome_modal', 'true'));
    await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.LabScene?.available && window.MebiExplanationModel);
    const dispatch = (a, b) => page.evaluate(([a, b]) => TepkimeArenasi.dispatch(a, b), [a, b]);
    let n = 0;
    const look = async name => {
      await page.waitForTimeout(350);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false, tag + ' yana taşma yok · ' + name);
      if (shots) await page.screenshot({ path: path.join(shots, `site-${width}-${++n}.png`) });
    };
    assert.equal(await page.locator('.mebi-orientation-overlay').count(), 0, tag + ' çevirme kalkanı yok');
    await look('giriş');
    await page.getByRole('button', { name: /Deneye Başla/i }).first().click();
    await page.locator('.reagent-gallery-card[data-arg="KI"]').click(); await page.locator('.reagent-gallery-card[data-arg="Pb(NO3)2"]').click();
    await page.waitForFunction(() => !TepkimeArenasi.state.isFilling); await page.waitForTimeout(400);
    if (await page.locator('#safetyNoticeDialog').count()) await page.locator('.safety-sheet-ok').click();
    await look('seç');
    await page.locator('.masa-eylem .mebi-btn-primary').click(); // seçim kartı açıkken de basılabilir
    await page.waitForSelector('.ts-tablo');

    // Sıradaki iş: yatay telefonda üst çubukta düğme, öteki ekranlarda bant.
    const phoneWide = await page.evaluate(() => document.documentElement.dataset.ekran === 'yatay'), band = page.locator('.masa > .yol'), button = page.locator('.yol-ac');
    assert.equal(await band.isVisible(), !phoneWide, tag + ' adım bandı'); await page.waitForTimeout(100); assert.equal(await button.count(), phoneWide ? 1 : 0, tag + ' adım düğmesi');
    if (phoneWide) {
      assert.match(await button.innerText(), /1\/3\s*Tahminini seç/);
      await button.click(); assert(await band.isVisible(), 'liste açılır'); await page.touchscreen.tap(20, height - 90); assert.equal(await band.isVisible(), false, 'dışına dokununca kapanır');
    }
    await look('tahmin'); await enterStudentInputs(page, 'prediction'); await page.waitForTimeout(150);
    assert.match(await page.locator('.yol [data-durum="simdi"]').textContent(), /3\s*Kaydet/, tag + ' adım ilerler');
    await look('tahmin dolu'); await page.locator('#beginExperimentButton').click(); await page.waitForFunction(() => TepkimeArenasi.state.labStep === 'ready'); await page.waitForTimeout(900); await look('deney');
    if (phoneWide) { // sağdaki şerit gerçekten dokunmayı alır; Ölçüm düğmesi yalnız işe yaradığında görünür
      const strip = page.locator('.deney-yan-serit'), panel = page.locator('.masa-yan'), toggle = page.locator('.olcum-ac');
      await strip.tap(); assert(await panel.isVisible(), 'şerit paneli açar'); await strip.tap(); assert.equal(await panel.isVisible(), false, 'şerit paneli kapatır');
      assert.equal(await toggle.isVisible(), false, 'okuma beklerken düğme yok');
      await page.evaluate(() => { const s = TepkimeArenasi.state; MebiExperiment.reading(s).initial = { value: s.activeReaction.tempInit, tries: 1 }; TepkimeArenasi.render(false); });
      const width = () => page.locator('.masa-sol').evaluate(e => e.getBoundingClientRect().width), narrow = await width();
      assert.equal(await page.locator('.masa-sol .experiment-live-data').evaluate(e => e.scrollWidth > e.clientWidth + 1), false, 'dar alanda taşma yok');
      await toggle.tap(); assert(await width() > narrow + 80, 'alan genişler'); await toggle.tap(); assert.equal(await width(), narrow, 'alan daralır');
    }
    await page.evaluate(() => { const s = TepkimeArenasi.state; s.labStep = 'observed'; s.poured = true; s.experiment.transfer = 1; s.currentTemp = s.activeReaction.tempFinal; MebiObservation.reset(s); const r = MebiExperiment.reading(s); r.initial = { value: s.activeReaction.tempInit, tries: 1 }; r.final = { value: s.currentTemp, tries: 1 }; TepkimeArenasi.render(false); });
    await page.waitForTimeout(900);
    assert.deepEqual(await page.locator('.observation-matrix thead .learning-choice-heading').evaluateAll(h => h.map(x => x.textContent.trim())), ['Gözledim', 'Gözlemedim', 'Emin değilim']);
    await dispatch('saveObservationAndProceed'); await page.waitForTimeout(200);
    if (await page.locator('#observationNote.has-error').count()) assert.equal(await page.locator('#observationNote').evaluate(e => getComputedStyle(e).backgroundColor), 'rgb(254, 242, 242)', 'boş not kırmızı kalır');
    await enterStudentInputs(page, 'observation'); await look('gözlem');
    await dispatch('saveObservation'); await dispatch('setObservationTab', 'compare'); await look('karşılaştır');
    await dispatch('toCard'); await enterStudentInputs(page, 'explanation'); await look('açıkla');
    await dispatch('saveExplanation'); await page.waitForTimeout(300); await look('dönüt'); await dispatch('toModel');
    await page.evaluate(() => document.querySelector('.model-info-modal-overlay:not(.is-hidden) [data-action]')?.click());
    await look('model'); await enterStudentInputs(page, 'model'); await dispatch('saveModelAndToEquation'); await look('denklem');
    assert.deepEqual(errors, [], tag); await context.close();
  };
  try {
    await Promise.all([run(390, 780, true), run(844, 390, true)]);
    await Promise.all([run(820, 1180, true), run(1440, 810, false)]);
    console.log('verify-tasarim: OK');
  } finally { await browser.close(); server.closeAllConnections(); await new Promise(r => server.close(r)); }
})().catch(e => { console.error(e); process.exitCode = 1; });
