/* Settings > "Basit laboratuvar": the switch reloads into the flat laboratory, stays on after a reload,
   asks first while an experiment is under way, brings that experiment back at the same step, and switches back to 3D. SIMPLE_SHOTS=<folder> keeps screenshots. */
const path = require('node:path'), os = require('node:os'), fs = require('node:fs'), assert = require('node:assert/strict');
let pw; try { pw = require('playwright'); } catch { pw = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const root = path.resolve(__dirname, '..'), shots = process.env.SIMPLE_SHOTS;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' };
(async () => {
  const server = require('node:http').createServer((req, res) => {
    const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname));
    fs.readFile(file, (err, body) => { res.writeHead(err ? 404 : 200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' }); res.end(body); });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); server.unref();
  const url = 'http://127.0.0.1:' + server.address().port + '/index.html';
  const browser = await pw.chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
  const sizes = [['masa', 1440, 810], ['dikey', 390, 780], ['yatay', 740, 360], ['tablet', 820, 1180]];
  const results = await Promise.allSettled(sizes.map(async ([name, w, h]) => {
    const phone = w < 1000, context = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: phone, isMobile: phone }), page = await context.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => localStorage.setItem('mebi_hide_welcome_modal', 'true'));
    const ready = async flat => { await page.waitForFunction(f => window.TepkimeArenasi && window.LabScene && window.LabScene.available && !!window.LabScene.flat === f, flat, { timeout: 25000 }); await page.waitForTimeout(500); };
    const go = (a, v) => page.evaluate(([a, v]) => { TepkimeArenasi.dispatch(a, v); }, [a, v]);
    const shot = async n => { if (!shots) return; fs.mkdirSync(shots, { recursive: true }); await page.screenshot({ path: path.join(shots, name + '-' + n + '.png') }); };
    const row = page.locator('#labSettingsPanel [data-action="toggleSimpleLab"]');
    // Phones and tablets keep the gear behind the "Menü" button.
    const openSettings = async () => { const menu = page.locator('[data-action="toggleStageHeader"]:visible').first(); if (await menu.count() && !await page.locator('.lab-settings-trigger:visible').count()) { const r = await menu.boundingBox(); await page.mouse.click(r.x + r.width - 24, r.y + r.height / 2); await page.waitForTimeout(300); } await page.locator('.lab-settings-trigger:visible').first().click(); await page.waitForTimeout(350); };
    const inside = async () => assert(await page.evaluate(() => { const p = document.getElementById('labSettingsPanel'), r = p.getBoundingClientRect(), last = p.querySelector('[data-action="openGuideDrawer"]'); last.scrollIntoView({ block: 'nearest' }); const q = last.getBoundingClientRect(); return r.width > 100 && r.left >= -1 && r.right <= innerWidth + 1 && q.bottom <= innerHeight + 1 && p.scrollWidth <= p.clientWidth + 1; }), name + ': ayar kartı ekrana sığmıyor');
    await page.goto(url); await ready(false);
    await go('goPool'); await page.waitForTimeout(300); await openSettings();
    assert.equal(await row.getAttribute('aria-checked'), 'false'); await inside(); await shot('1-ayar');
    // Nothing chosen yet: the change applies at once.
    await row.click(); await ready(true);
    await page.reload(); await ready(true);
    await go('goPool'); await go('clickReagent', 'KI'); await go('clickReagent', 'Pb(NO3)2'); await go('closeSafetyNotice');
    await page.waitForFunction(() => !TepkimeArenasi.state.isFilling); await go('startExperiment'); await page.waitForTimeout(400);
    await openSettings(); assert.equal(await row.getAttribute('aria-checked'), 'true');
    // An experiment is under way: ask, and let the student stay.
    await row.click(); await page.waitForTimeout(200); await inside(); await shot('2-soru');
    await page.locator('[data-action="cancelSimpleLab"]').click(); await page.waitForTimeout(150);
    assert.equal(await page.locator('.lab-settings-ask').count(), 0); assert.equal(await page.evaluate(() => TepkimeArenasi.state.screen + LabScene.flat), 'labtrue');
    if (name === 'masa') { await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark')); await row.click(); await page.waitForTimeout(250); await shot('3-koyu'); } else await row.click();
    await page.locator('[data-action="applySimpleLab"]').click(); await ready(false);
    assert.deepEqual(errors, []); await context.close();
  }));
  // Each step is left through the switch and must come back as it was; the journal stays.
  const steps = ['secim', 'tahmin', 'ilk', 'dokme', 'tepkime', 'son', 'gozlem', 'karsilastir', 'acikla', 'tekrar', 'tanecik', 'model', 'denklem', 'degisimYok', 'girişten'];
  const chunks = [0, 1, 2].map(n => steps.filter((_, i) => i % 3 === n));
  results.push(...await Promise.allSettled(chunks.map(async list => {
    const context = await browser.newContext({ viewport: { width: 1366, height: 768 } }), page = await context.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript({ path: path.join(__dirname, 'test-fill.js') });
    await page.addInitScript(() => localStorage.setItem('mebi_hide_welcome_modal', 'true'));
    const ready = async flat => { await page.waitForFunction(f => window.TepkimeArenasi && window.LabScene && window.LabScene.available && window.LabScene.flat === f && window.MebiExplanationModel, flat, { timeout: 40000 }); await page.waitForTimeout(400); };
    let flat = false; await page.goto(url); await ready(flat);
    await page.evaluate(() => { TepkimeArenasi.state.collection.push({ pair: 'deneme', formulas: 'deneme' }); localStorage.setItem('tepkime_arenasi_collection', JSON.stringify(TepkimeArenasi.state.collection)); });
    for (const step of list) {
      await page.evaluate(async step => {
        const A = TepkimeArenasi, d = (a, v) => A.dispatch(a, v), S = () => A.state, w = n => new Promise(r => setTimeout(r, n)), num = n => n.toFixed(1).replace('.', ',');
        const pair = step === 'degisimYok' ? ['KI', 'CaCl2'] : ['NH3', 'AgNO3'];
        d('goPool'); d('resetPool'); d('clickReagent', pair[0]); d('clickReagent', pair[1]); d('closeSafetyNotice'); while (S().isFilling) await w(40);
        const list = MebiData.reactionConditions(...pair); if (list) d('setSelectionCondition', list[1].id);
        if (step === 'secim') return;
        d('startExperiment'); MebiTestFill.fill(); if (step === 'tahmin') return;
        d('savePrediction'); d('beginExperiment'); await w(100); d('submitTemperatureReading', 'initial:' + num(S().activeReaction.tempInit)); if (step === 'ilk') return;
        if (step === 'dokme' || step === 'tepkime') { d('triggerPour'); d('toggleAllSafetyChecks'); d('acceptExperimentSafety'); const end = Date.now() + 25000; while (Date.now() < end && !(step === 'dokme' ? S().experiment.transfer > .1 : S().labStep === 'reacting')) await w(20); return; }
        const s = S(); s.labStep = 'observed'; s.poured = true; s.experiment.transfer = 1; s.currentTemp = s.activeReaction.tempFinal; MebiObservation.reset(s); A.render(false); await w(100); if (step === 'son') return;
        d('submitTemperatureReading', 'final:' + num(s.currentTemp)); MebiTestFill.fill(); if (step === 'gozlem') return;
        d('saveObservation'); d('setObservationTab', 'compare'); if (step === 'karsilastir') return;
        MebiTestFill.fill(); d('toCard'); await w(900); MebiTestFill.fill(); if (step === 'acikla') return;
        if (step === 'tekrar') { d('reviewExplanationExperiment'); await w(600); return; }
        if (step === 'tanecik') { d('openParticleInspection', 'after'); await w(400); return; }
        MebiExplanation.save(S()); d('toModel'); MebiTestFill.fill(); if (step === 'model' || step === 'degisimYok') return;
        if (step === 'girişten') { d('goHome'); return; }
        MebiModel.check(S()); MebiModel.setSubView(S(), 'equation'); MebiTestFill.fill();
      }, step);
      const look = () => page.evaluate(() => { const s = TepkimeArenasi.state, o = s.observation; return JSON.parse(JSON.stringify({ screen: s.screen, resume: s.resumeScreen, labStep: s.labStep, poured: s.poured, temp: s.currentTemp, slots: [s.selectedSlot1, s.selectedSlot2], condition: MebiData.reactionCondition(s.selectedSlot1, s.selectedSlot2),
        reaction: s.activeReaction, prediction: s.predictionAnswers, record: s.predictionRecord, reading: s.experiment.reading, transfer: s.experiment.transfer, answers: o.answers, note: o.note, observed: o.record, tab: o.tab, explanation: s.explanation, model: s.particleModel, plain: s.nonReaction, journal: s.collection.length })); });
      const before = await look(), again = step === 'dokme' || step === 'tepkime';
      if (again) Object.assign(before, { labStep: 'ready', poured: false, transfer: 0, temp: before.reaction.tempInit });
      if (step === 'tekrar' || step === 'tanecik') before.screen = 'card';
      await page.evaluate(() => { if (TepkimeArenasi.state.screen !== 'menu') TepkimeArenasi.dispatch('toggleSimpleLab'); });
      const ask = await page.evaluate(() => { const p = document.querySelector('.lab-settings-ask p'); return p ? p.textContent : ''; });
      if (step !== 'girişten') assert(again ? /yeniden dökeceksin/.test(ask) : /kaldığı yerden/.test(ask), step + ': uyarı yazısı "' + ask + '"');
      flat = !flat; await page.evaluate(() => { TepkimeArenasi.dispatch('applySimpleLab'); }); await ready(flat);
      assert.deepEqual(await look(), before, step + ': deney aynı dönmedi');
      if (shots) await page.screenshot({ path: path.join(shots, 'devam-' + step + '.png') });
      if (step === 'girişten') { await page.evaluate(() => TepkimeArenasi.dispatch('resumeExperiment')); assert.equal(await page.evaluate(() => TepkimeArenasi.state.screen), 'model'); }
      if (step === 'dokme') { await page.evaluate(() => TepkimeArenasi.dispatch('triggerPour')); await page.waitForFunction(() => TepkimeArenasi.state.labStep === 'observed', null, { timeout: 40000 }); }
      // The browser's own reload keeps the step too (user request); what was kept is used once.
      const shown = await look(); await page.reload(); await ready(flat); assert.deepEqual(await look(), shown, step + ': tarayıcı yenilemesinde deney aynı dönmedi');
      assert.equal(await page.evaluate(() => sessionStorage.getItem('mebi-simple-lab-resume')), null);
    }
    assert.deepEqual(errors, []); await context.close();
  })));
  chunks.forEach((c, i) => sizes.push(['devam ' + (i + 1)]));
  await browser.close(); server.close();
  const failed = results.map((r, i) => r.status === 'rejected' ? sizes[i][0] + ': ' + (r.reason.stack || r.reason).slice(0, 1500) : null).filter(Boolean);
  if (failed.length) { console.error(failed.join('\n')); console.error('verify-basit-laboratuvar: FAIL'); process.exit(1); }
  console.log('verify-basit-laboratuvar: PASS');
})().catch(e => { console.error(e); process.exit(1); });
