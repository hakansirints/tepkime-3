// Small landscape touch phones: text boxes use 16px (teacher review: at least 16px typed text), iOS gets
// maximum-scale=1 (no focus zoom) while other platforms keep pinch zoom untouched, buttons ignore
// double-tap zoom, and the Model card keeps a one-row header with its footer buttons on screen.
const enterStudentInputs = require('./student-inputs.cjs');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert/strict');
let pw; try { pw = require('playwright'); } catch { pw = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const root = path.resolve(__dirname, '..'), output = path.join(root, 'artifacts', 'mobile-text-model'); fs.mkdirSync(output, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };

(async () => {
  const server = require('node:http').createServer((req, res) => {
    const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, body) => { res.writeHead(err ? 404 : 200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(err ? 'not found' : body); });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + server.address().port + '/index.html';
  const browser = await pw.chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
  try {
    // Viewport meta: only iOS gets maximum-scale=1.
    for (const [platform, touch, expectLock] of [['Linux armv8l', 5, false], ['iPhone', 5, true], ['MacIntel', 5, true], ['MacIntel', 0, false], ['Win32', 0, false]]) {
      const ctx = await browser.newContext({ viewport: { width: 667, height: 375 }, isMobile: true, hasTouch: true });
      const page = await ctx.newPage();
      await page.addInitScript(([p, t]) => { Object.defineProperty(navigator, 'platform', { get: () => p }); Object.defineProperty(navigator, 'maxTouchPoints', { get: () => t }); localStorage.setItem('mebi_hide_welcome_modal', 'true'); }, [platform, touch]);
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      const content = await page.evaluate(() => document.querySelector('meta[name="viewport"]').content);
      assert.equal(/maximum-scale=1/.test(content), expectLock, platform + '/' + touch + ': ' + content);
      assert(!/user-scalable=no/.test(content), 'pinch zoom is never disabled');
      await ctx.close();
    }

    for (const [width, height] of [[667, 375], [844, 390], [568, 320]]) {
      const ctx = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
      const page = await ctx.newPage(), errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(() => localStorage.setItem('mebi_hide_welcome_modal', 'true'));
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.LabScene?.available);
      const dispatch = (a, g) => page.evaluate(({ a, g }) => TepkimeArenasi.dispatch(a, g), { a, g });
      const tag = width + 'x' + height;
      await dispatch('goPool');
      assert.equal(await page.locator('.gallery-search input').evaluate(e => getComputedStyle(e).fontSize), '16px', 'gallery search ' + tag);
      await dispatch('clickReagent', 'KI'); await dispatch('clickReagent', 'Pb(NO3)2');
      await page.evaluate(() => { TepkimeArenasi.state.safetyNoticeOpen = false; TepkimeArenasi.render(false); });
      await page.waitForFunction(() => !TepkimeArenasi.state.isFilling);
      await dispatch('startExperiment');
      const reasons = await page.locator('.prediction-reason').evaluateAll(els => els.map(e => getComputedStyle(e).fontSize));
      assert(reasons.length >= 4 && reasons.every(s => s === '16px'), 'prediction reasons ' + tag + ' ' + reasons);
      assert.equal(await page.locator(':is(.prediction-card, .masa[data-asama="tahmin"]) .mebi-btn-primary').first().evaluate(e => getComputedStyle(e).touchAction), 'manipulation', 'double-tap zoom off on buttons');
      await page.screenshot({ path: path.join(output, 'tahmin-' + tag + '.png') });
      await enterStudentInputs(page, 'prediction'); await dispatch('savePrediction'); await dispatch('beginExperiment');
      await page.evaluate(() => { const s = TepkimeArenasi.state; s.labStep = 'observed'; s.poured = true; s.experiment.transfer = 1; s.currentTemp = s.activeReaction.tempFinal; MebiObservation.reset(s); TepkimeArenasi.render(false); });
      await enterStudentInputs(page, 'observation'); await dispatch('saveObservation'); await dispatch('setObservationTab', 'compare'); await dispatch('toCard');
      await enterStudentInputs(page, 'explanation'); await dispatch('setExplanationStep', 2);
      assert.equal(await page.locator('#explanationEditor').evaluate(e => getComputedStyle(e).fontSize), '16px', 'explanation editor ' + tag);
      await dispatch('toModel');
      await page.evaluate(() => document.querySelector('.model-info-modal-overlay:not(.is-hidden) [data-action]')?.click());
      await page.waitForTimeout(400);
      const m = await page.evaluate(() => {
        /* Çalışma masası: kaydet düğmesi eylem çubuğunda, 3B düğmesi yan panelde; görev alanı kendi içinde kayar. */
        const card = document.querySelector('.masa[data-asama="model"]'), title = document.getElementById('modelTitle'), body = card.querySelector('.masa-gorev-ic'), btn = card.querySelector('.masa-eylem .mebi-btn-primary'), threeD = card.querySelector('.model-3d-btn');
        const r = e => e.getBoundingClientRect();
        return { title: r(title).toJSON(), titleText: title.textContent, body: [body.clientHeight, body.scrollHeight], btn: r(btn).toJSON(), card: r(card).toJSON(), threeD: threeD ? threeD.innerText.trim() : null, threeDRight: threeD ? r(threeD).right : 0, threeDInDrawer: !!(threeD && threeD.closest('.masa-yan') && document.documentElement.dataset.ekran !== 'masa') };
      });
      assert(m.title.height < 40 && m.title.width > 120, 'model title stays on one row ' + tag + ' ' + JSON.stringify(m.title));
      assert(m.btn.top >= 0 && m.btn.bottom <= height + 1, 'model save button on screen ' + tag + ' ' + JSON.stringify(m.btn));
      assert(m.body[0] >= 80, 'model body has room ' + tag + ' ' + m.body);
      assert(m.threeD === null || m.threeD === '' || /^üç boyutlu \(3b\)/i.test(m.threeD), '3D label (side panel / drawer) ' + tag + ' ' + m.threeD);
      assert(m.threeDInDrawer || m.threeDRight <= width + 1, '3D button on screen (or in the side drawer on phones) ' + tag);
      await page.screenshot({ path: path.join(output, 'model-' + tag + '.png') });
      assert.deepEqual(errors, [], tag);
      await ctx.close();
    }
    // Desktop keeps the full 3D label.
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    await page.addInitScript(() => localStorage.setItem('mebi_hide_welcome_modal', 'true'));
    await page.goto(url, { waitUntil: 'networkidle' });
    assert(!/maximum-scale/.test(await page.evaluate(() => document.querySelector('meta[name="viewport"]').content)), 'desktop viewport untouched');
    console.log(JSON.stringify({ passed: true, output }));
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
