/* Kontrol formu, masaüstü geniş ekran (2026-12-21): net düzeltmeler.
   Alt düğmeler içerikle hizalı, Ölçüm alanı genişleyip daralıyor, geri dönülen tahmin ilk ekranla aynı ama kilitli,
   tanecik sayfasında laboratuvar düğmesi yok, Model'de 3B düğmesi ve "Modelin kaydedildi" yazısı yok. */
const enterStudentInputs = require('./student-inputs.cjs');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert/strict');
let playwright;
try { playwright = require('playwright'); } catch { playwright = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }

const root = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  const file = path.join(root, req.url === '/' ? 'index.html' : decodeURIComponent(req.url.split('?')[0]));
  fs.readFile(file, (err, body) => { res.writeHead(err ? 404 : 200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(err ? 'not found' : body); });
});

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await playwright.chromium.launch({ headless: true, executablePath: process.env.EDGE_BINARY || (process.platform === 'win32' ? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' : undefined), args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1760, height: 860 } }), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    // Eski "Laboratuvarı göster" tercihi açık kalmış bir tarayıcı.
    await page.addInitScript(() => { localStorage.setItem('mebi_hide_welcome_modal', 'true'); localStorage.setItem('mebi_particle_lab', '1'); });
    await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.LabScene?.available && window.MebiExplanationModel);
    const dispatch = (action, arg) => page.evaluate(([a, b]) => TepkimeArenasi.dispatch(a, b), [action, arg]);
    const aligned = async name => {
      const m = await page.evaluate(() => {
        const box = document.querySelector('.masa-gorev-ic'), style = getComputedStyle(box), left = box.getBoundingClientRect().left + box.clientLeft;
        const last = [...document.querySelectorAll('.masa-eylem-dugmeler button')].pop();
        return { content: left + box.clientWidth - parseFloat(style.paddingRight), button: last.getBoundingClientRect().right };
      });
      assert(Math.abs(m.content - m.button) < 1.5, name + ': son düğme içeriğin sağ kenarında ' + JSON.stringify(m));
    };
    const table = () => page.evaluate(() => {
      const box = s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.width].map(Math.round); };
      return { title: document.querySelector('.ts h1').textContent, box: box('.ts-tablo'),
        picked: [...document.querySelectorAll('.ts-satir')].map(r => r.querySelector('[aria-pressed="true"], [data-secili]').lastElementChild.textContent), reasons: [...document.querySelectorAll('.prediction-reason, .ts-kayit')].map(t => t.value ?? t.lastChild.textContent) };
    });

    await dispatch('goPool'); await dispatch('clickReagent', 'KI'); await dispatch('clickReagent', 'Cu(NO3)2');
    await page.waitForFunction(() => !TepkimeArenasi.state.isFilling);
    await dispatch('startExperiment'); await enterStudentInputs(page, 'prediction');
    await aligned('Tahmin');
    const first = await table();
    await dispatch('savePrediction'); await dispatch('beginExperiment');
    // Madde kartı bütün Deney adımlarında laboratuvarın üstünde: yarı saydam, üzerine gelince netleşir ve adlar açılır.
    const card = async step => {
      await page.mouse.move(5, 5); await page.evaluate(() => document.activeElement?.blur()); await page.waitForTimeout(250);
      const kart = page.locator('.masa-sahne .deney-madde'), look = () => kart.evaluate(e => +getComputedStyle(e).opacity), names = page.locator('.deney-madde-ayrinti');
      assert.equal(await kart.count(), 1, 'madde kartı ' + step); assert.equal(await page.locator('.masa-yan .deney-denklem').count(), 0, 'yan panelde aynı satır yok');
      assert.match((await kart.innerText()).replace(/\s/g, ''), /KI.*Cu\(NO₃\)₂/);
      assert(await look() < .9, 'durgunken yarı saydam'); assert.equal(await names.isVisible(), false);
      const m = await page.evaluate(() => { const q = x => document.querySelector(x).getBoundingClientRect(), a = q('.deney-madde'), b = q('.masa-sahne'), c = q('#labCameraTools'); return { ic: a.left >= b.left && a.right <= b.right && a.top >= b.top, arac: a.right <= c.left || a.bottom <= c.top || a.left >= c.right || a.top >= c.bottom }; });
      assert.deepEqual(m, { ic: true, arac: true }, 'kart sahnenin içinde, kamera araçlarıyla çakışmaz ' + step);
      await kart.hover(); await page.waitForTimeout(250); assert.equal(await look(), 1); assert.match(await names.innerText(), /Potasyum iyodür/); await page.mouse.move(5, 5);
    };
    await card('dökmeden önce');
    await page.evaluate(() => { const s = TepkimeArenasi.state; s.labStep = 'observed'; s.poured = true; s.experiment.transfer = 1; s.currentTemp = s.activeReaction.tempFinal; MebiObservation.reset(s); TepkimeArenasi.render(false); });
    await enterStudentInputs(page, 'observation');
    // Gözlem alanı tek sütun: not alanı tablonun altında; masaüstünde kaydırmadan sığar.
    for (const [w, h] of [[844, 390], [390, 844], [1366, 768], [1760, 860]]) {
      await page.setViewportSize({ width: w, height: h }); await page.evaluate(() => TepkimeArenasi.render(false)); await card('gözlem ' + w);
      const g = await page.evaluate(() => { const a = document.querySelector('.observation-signs').getBoundingClientRect(), b = document.querySelector('.observation-notes').getBoundingClientRect(), i = document.querySelector('.masa-yan-ic').parentElement; return { alt: b.top >= a.bottom, hiza: Math.abs(a.left - b.left) < 2 && Math.abs(a.width - b.width) < 3, tasma: document.documentElement.scrollWidth > innerWidth + 1, kayar: i.scrollHeight > i.clientHeight + 1, fazla: i.scrollHeight - i.clientHeight }; });
      assert(g.alt && g.hiza && !g.tasma, 'not alanı tablonun altında ' + JSON.stringify([w, g])); if (w > 900) assert(!g.kayar, 'gözlem alanı kaydırmadan sığar ' + w + ' · fazla ' + g.fazla + ' px');
    }

    // Ölçüm alanı: dar hâlde kesik yazı yok; düğme genişletir, dışına tıklamak ve Esc daraltır.
    const width = () => page.locator('.masa-sol').evaluate(e => Math.round(e.getBoundingClientRect().width));
    assert.equal(await width(), 150);
    assert.equal(await page.locator('.masa-sol .experiment-temperature .experiment-row-name small').isVisible(), false, 'dar alanda kesilen yazı görünmez');
    await page.locator('.olcum-ac').click(); assert.equal(await width(), 300);
    assert(await page.locator('.masa-sol .is-first').isVisible(), 'geniş alanda beherler de görünür');
    await page.mouse.click(700, 500); assert.equal(await width(), 150, 'dışına tıklayınca daralır');
    await page.locator('.olcum-ac').click(); await page.keyboard.press('Escape'); assert.equal(await width(), 150, 'Esc daraltır');

    await dispatch('saveObservation'); await dispatch('setObservationTab', 'compare'); await aligned('Karşılaştırma');
    await dispatch('toCard'); await enterStudentInputs(page, 'explanation'); await aligned('Açıkla');

    // Tahmine geri dönüş: aynı ekran, aynı yanıtlar, kilitli.
    const record = await page.evaluate(() => JSON.stringify(TepkimeArenasi.state.predictionRecord));
    await dispatch('navigateStage', 1); await page.waitForTimeout(600);
    assert.deepEqual(await table(), first, 'geri dönülen tahmin ilk ekranla aynı');
    assert.equal(await page.locator('.ts-kilitli').locator('button, textarea, input, [data-action], [contenteditable]').count(), 0, 'seçim ve yazı kilitli');
    assert.equal(await page.locator('.ts-kilitli .ts-kayit').count(), 4);
    await page.locator('.ts-kayit').first().click(); await page.keyboard.type('xyz');
    assert.equal(await page.evaluate(() => JSON.stringify(TepkimeArenasi.state.predictionRecord)), record);
    assert.deepEqual((await table()).reasons, first.reasons);
    await aligned('Kilitli tahmin'); await dispatch('closeStageReview');

    // Tanecik sayfası: laboratuvar düğmesi yok, eski tercih yan yana görünümü geri getirmez.
    await page.locator('.masa[data-asama="acikla"] [data-action="openParticleInspection"]').click(); await page.waitForSelector('.masa[data-gorunum="tanecik"]');
    assert.equal(await page.locator('.pc-lab, .masa-sahne').count(), 0); assert.equal(await page.evaluate(() => document.body.dataset.particleLab), 'hidden');
    await aligned('Tanecik sayfası');
    // Beher boyu: Önce / Tepkime / Sonra, "Yalnız iyonlar" ve pencere ölçeği (telefon düzenleri dâhil) onu bozmaz.
    const beaker = () => page.locator('.pc-win').first().evaluate(e => { const r = e.getBoundingClientRect(); return [r.width, r.height]; });
    for (const [w, h] of [[1760, 860], [1173, 573], [1006, 491], [844, 390], [390, 844], [360, 640], [1760, 860]]) {
      await page.setViewportSize({ width: w, height: h }); await dispatch('openParticleInspection', 'before'); await page.waitForTimeout(200);
      const size = await beaker(); assert(size[1] >= 140 && size[0] >= 270, 'beher görünür ' + [w, h, size]);
      for (const step of ['before', 'reaction', 'after']) for (const water of ['0', '1']) {
        await dispatch('openParticleInspection', step); await page.locator('[data-particle-water="' + water + '"]').click(); await page.waitForTimeout(80);
        const now = await beaker(); assert(now.every((n, i) => Math.abs(n - size[i]) <= 2), 'beher boyu sabit ' + [w, h, step, water, now, size]);
      }
      // Oynatma çizgisi yalnızca Tepkime'de, beherin en çok 7 piksel altında; oynat / duraklat çalışır ve ekrandadır.
      assert.equal(await page.locator('.pp-timeline input').isVisible(), false);
      await dispatch('openParticleInspection', 'reaction'); await page.waitForTimeout(80);
      const gap = await page.evaluate(() => { const b = document.querySelector('.pc-win').getBoundingClientRect(), i = document.querySelector('.pp-timeline input').getBoundingClientRect(); return (i.top + i.bottom) / 2 - b.bottom; });
      assert(gap > 0 && gap <= 7, 'çizgi beherin hemen altında ' + [w, h, gap]);
      const pause = page.locator('[data-particle-pause]'), bar = await page.locator('.masa-eylem').boundingBox(), at = await pause.boundingBox();
      // Kısa masaüstü penceresinde beher küçülmez, sayfa aşağı uzar.
      if (h !== 573) assert(at.y + at.height <= bar.y + 1, 'oynat / duraklat kaydırmadan görünür ' + [w, h]);
      await pause.click(); await page.waitForFunction(() => LabScene.getParticleState().paused === true); assert.equal(await pause.getAttribute('aria-label'), 'Oynat');
      await dispatch('openParticleInspection', 'after'); await page.waitForFunction(() => LabScene.getParticleState().paused === false);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'yatay taşma yok ' + [w, h]);
    }
    await dispatch('closeParticleInspection');

    await dispatch('saveExplanation'); await dispatch('toModel');
    await page.evaluate(() => document.querySelector('.model-info-modal-overlay:not(.is-hidden) [data-action]')?.click());
    await enterStudentInputs(page, 'model'); await dispatch('saveModelAndToEquation');
    assert.equal(await page.locator('.masa [data-action="openParticleInspection"]').count(), 0, 'denklem adımında 3B düğmesi yok'); await aligned('Denklem');
    await dispatch('setModelSubView', 'relationships');
    assert.equal(await page.locator('.masa [data-action="openParticleInspection"]').count(), 0, 'model adımında 3B düğmesi yok');
    assert.equal((await page.locator('#modelStatus').textContent()).trim(), '', 'kayıttan sonra alt çubukta ileti yok'); await aligned('Model');
    assert.deepEqual(errors, []);
    console.log('verify-kontrol-formu-masa: OK');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
