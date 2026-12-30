// Job 3 · option A (teacher review): per-symptom "Neden?" reasons in the scientific observation.
// Locked in the comparison until the explanation is saved; "Kaydet ve Gerekçeleri Gör" saves it and opens the
// reasons (rows that differ or were unsure open, rows that agree behind a button); then on to the model stage.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http'), assert = require('node:assert/strict');
let pw; try { pw = require('playwright'); } catch { pw = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const root = path.resolve(__dirname, '..'), output = path.join(root, 'artifacts', 'gerekceler'); fs.mkdirSync(output, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };

(async () => {
  const server = http.createServer((req, res) => {
    const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, body) => { res.writeHead(err ? 404 : 200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(err ? 'not found' : body); });
  });
  const port = await new Promise(r => server.listen(0, '127.0.0.1', () => r(server.address().port)));
  const browser = await pw.chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
  try {
    for (const [name, width, height, theme, mobile, pair] of [
      ['masaustu', 1366, 768, 'light', false, ['AgNO3', 'KI']],
      ['masaustu-koyu', 1366, 768, 'dark', false, ['AgNO3', 'KI']],
      ['mobil-yatay-844x390', 844, 390, 'light', true, ['AgNO3', 'KI']],
      ['tepkimesiz', 1366, 768, 'light', false, ['NaHCO3', 'KI']],
    ]) {
      const page = await browser.newPage({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 });
      await page.addInitScript({ path: require('node:path').join(__dirname, 'test-fill.js') });
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(t => { localStorage.clear(); localStorage.setItem('mebi_hide_welcome_modal', 'true'); localStorage.setItem('mebi_theme', t); }, theme);
      await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.TepkimeArenasi && window.MebiReasons);
      await page.evaluate(t => document.documentElement.setAttribute('data-theme', t), theme);
      const d = (a, arg) => page.evaluate(([a, arg]) => TepkimeArenasi.dispatch(a, arg), [a, arg]);
      await d('goPool', 'fromMenu'); for (const id of pair) await d('clickReagent', id);
      await page.waitForFunction(() => !TepkimeArenasi.state.isFilling); await d('startExperiment');
      await page.evaluate(() => { MebiTestFill.fill(); TepkimeArenasi.dispatch('savePrediction'); }); await page.waitForTimeout(300); await d('beginExperiment');
      await page.evaluate(() => { const s = TepkimeArenasi.state; s.labStep = 'observed'; s.poured = true; s.experiment.transfer = 1; s.currentTemp = s.activeReaction.tempFinal; MebiObservation.reset(s); TepkimeArenasi.render(false); });
      await page.waitForTimeout(300);
      // The student's record: gas "yes" (differs for AgNO₃ + KI), colour "unsure"; the rest as filled.
      await page.evaluate(() => { MebiTestFill.fill(); TepkimeArenasi.dispatch('setObservationChoice', 'gas:yes'); TepkimeArenasi.dispatch('setObservationChoice', 'color:unsure'); });
      await d('saveObservationAndProceed');
      await page.waitForFunction(() => TepkimeArenasi.state.observation.tab === 'compare' && !TepkimeArenasi.state.saveTransition);
      await d('openScienceKey'); await page.waitForTimeout(400);

      // 1 · comparison: every row locked, no reason text yet
      const keyRows = await page.locator('.key-panel li[data-key]').count();
      assert.equal(await page.locator('.key-panel .key-why-lock').count(), keyRows, name + ': every row is locked');
      assert.equal(await page.locator('.key-panel :is(.key-why, .key-why-btn)').count(), 0, name + ': no reason before the explanation');
      await page.screenshot({ path: path.join(output, name + '-1-kilitli.png') });

      // 2 · explanation: the button unlocks the reasons
      await d('toCard'); await page.waitForTimeout(800);
      assert.equal(await page.getAttribute('#toModelButton', 'data-action'), 'saveExplanationAndShowReasons', name + ': save button opens the reasons');
      assert.match(await page.textContent('#toModelButton'), /Kaydet ve Gerekçeleri Gör/, name + ': button label');
      // Empty explanation: nothing unlocks.
      await page.click('#toModelButton'); await page.waitForTimeout(500);
      assert(!(await page.evaluate(() => !!document.querySelector('.acikla-kart-kutu'))), name + ': an empty explanation opens nothing');
      assert(!(await page.evaluate(() => MebiObservation.reasonsOpen(TepkimeArenasi.state))), name + ': still locked');
      await page.evaluate(() => { const r = document.querySelector('[data-explanation-change][value="chemical"]') || document.querySelector('[data-explanation-change]'); r.click(); });
      const editor = page.locator('#explanationEditor');
      await require('./student-inputs.cjs').fillExplanationParts(page);
      if (await editor.count()) { await editor.click(); await page.keyboard.type('Değişimi gözledim; bunun tanecikler arasındaki etkileşimle ilişkili olduğunu düşünüyorum.'); }
      // Job 6 · A: with the three parts filled the save shows the feedback card first; its middle button opens the reasons.
      // A pair without a reaction keeps the job 3 path (no three parts, no feedback card).
      const reacting = !(await page.evaluate(() => !!(window.MebiNonReaction && MebiNonReaction.scenario(TepkimeArenasi.state))));
      assert.equal(await page.getAttribute('#toModelButton', 'data-action'), reacting ? 'saveExplanationAndShowFeedback' : 'saveExplanationAndShowReasons', name + ': the save button');
      await page.click('#toModelButton');
      if (reacting) {
        await page.waitForSelector('.exp-fb', { timeout: 8000 });
        assert.equal(await page.locator('.exp-fb [data-fb-level]').count(), 3, name + ': three criteria');
        assert(await page.evaluate(() => MebiObservation.reasonsOpen(TepkimeArenasi.state)), name + ': the save unlocks the reasons');
        await page.click('.acikla-kart-alt [data-action="feedbackToReasons"]');
      }
      await page.waitForSelector('.acikla-kart-kutu', { timeout: 8000 });
      await page.waitForTimeout(700);

      // 3 · reasons dialog: rows that differ or were unsure open, others behind "Neden?"
      assert.match(await page.textContent('#predictionReviewTitle'), /Gözlemlerin nedenleri/, name + ': dialog title');
      const rel = await page.$$eval('.acikla-kart-kutu .key-panel li[data-key]', lis => lis.map(li => ({ key: li.dataset.key, rel: li.dataset.relation, open: !!li.querySelector('.key-why'), btn: !!li.querySelector('.key-why-btn'), text: (li.querySelector('.key-why') || {}).textContent || '' })));
      // One reason open at a time: the first row that differs (or was unsure) opens as the example.
      const firstDiff = rel.find(r => r.rel !== 'same');
      assert.equal(rel.filter(r => r.open).length, firstDiff ? 1 : 0, name + ': at most one reason open');
      if (firstDiff) assert(rel.find(r => r.key === firstDiff.key).open, name + ': first differing row open');
      for (const r of rel) {
        assert(r.btn, name + ': ' + r.key + ' has a Neden? button');
        if (r.open) assert(r.text.length > 30 && !/undefined|NaN/.test(r.text), name + ': ' + r.key + ' reason text');
      }
      if (pair[0] === 'AgNO3') assert(rel.some(r => r.key === 'gas' && r.rel === 'air' && r.open), name + ': the air-bubble row is open but not marked as different');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'scienceKeyTitle', name + ': focus moves to the reasons');
      const fit = await page.evaluate(() => { const r = document.querySelector('.acikla-kart-kutu').getBoundingClientRect(); return r.top >= -1 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1; });
      assert(fit, name + ': dialog fits the viewport');
      await page.screenshot({ path: path.join(output, name + '-2-gerekceler.png') });

      // 4 · a matching row opens on request and takes focus
      const same = rel.find(r => r.rel === 'same');
      if (same) {
        await page.evaluate(() => { window.__card = document.querySelector('.acikla-kart-kutu'); window.__panel = document.querySelector('.key-panel'); });
        await page.click(`.acikla-kart-kutu .key-why-btn[data-arg="${same.key}"]`); await page.waitForTimeout(300);
        assert.equal(await page.evaluate(() => document.activeElement.id), 'keyWhy-' + same.key, name + ': opened reason gets focus');
        assert.equal(await page.locator('.acikla-kart-kutu .key-why').count(), 1, name + ': opening one closes the other');
        assert.equal(await page.getAttribute(`.acikla-kart-kutu .key-why-btn[data-arg="${same.key}"]`, 'aria-expanded'), 'true', name + ': button says open');
        assert(await page.evaluate(() => window.__card === document.querySelector('.acikla-kart-kutu') && window.__panel === document.querySelector('.key-panel')), name + ': the card is not drawn again');
        if (firstDiff) assert.equal(await page.locator(`.acikla-kart-kutu .key-why-btn.is-read[data-arg="${firstDiff.key}"]`).count(), 1, name + ': read row keeps its mark');
        await page.screenshot({ path: path.join(output, name + '-3-istege-bagli.png') });
        // pressing it again closes it; the button keeps focus
        await page.click(`.acikla-kart-kutu .key-why-btn[data-arg="${same.key}"]`); await page.waitForTimeout(300);
        assert.equal(await page.locator('.acikla-kart-kutu .key-why').count(), 0, name + ': second press closes');
        assert.equal(await page.evaluate(() => document.activeElement.dataset.arg), same.key, name + ': focus stays on the button');
      }

      // 5 · "Açıklamamı Düzenle" goes back; the button now goes straight to the model, the dialog is the normal review
      await page.click('.acikla-kart-alt [data-action="closePredictionDialog"]'); await page.waitForTimeout(800);
      assert.equal(await page.getAttribute('#toModelButton', 'data-action'), reacting ? 'saveExplanationAndShowFeedback' : 'toModel', name + ': after unlocking');
      await d('openPredictionDialog'); await page.waitForTimeout(500);
      assert.match(await page.textContent('#predictionReviewTitle'), /Tahminim ve Gözlemim/, name + ': review page back to normal');
      assert.equal(await page.locator('.acikla-kart-kutu .key-why-lock').count(), 0, name + ': reasons stay unlocked');
      assert(await page.locator('.acikla-kart-kutu .key-why').count() <= 1, name + ': still at most one reason open');
      assert.equal(await page.locator('.acikla-kart-kutu .key-why-btn').count(), rel.length, name + ': reasons stay unlocked with buttons');
      await d('closePredictionDialog'); await page.waitForTimeout(700);

      // 6 · from the reasons dialog, "Model Aşamasına Geç" reaches the model stage
      await page.evaluate(() => { TepkimeArenasi.state.reasonsReview = true; TepkimeArenasi.render(false); });
      await d('openPredictionDialog'); await page.waitForTimeout(500);
      await page.click('.acikla-kart-kutu [data-action="toModel"]');
      await page.waitForFunction(() => TepkimeArenasi.state.screen === 'model', null, { timeout: 8000 });
      assert(!(await page.evaluate(() => !!document.querySelector('dialog[open]'))), name + ': no dialog left open on the model stage');

      assert.deepEqual(errors, [], name + ': no page errors');
      await page.close();
    }
    // Teacher's-eye review: what each "Neden?" says must fit the result of the chosen condition and pouring order.
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    await page.addInitScript({ path: require('node:path').join(__dirname, 'test-fill.js') });
    await page.addInitScript(() => { localStorage.clear(); localStorage.setItem('mebi_hide_welcome_modal', 'true'); });
    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.TepkimeArenasi && window.MebiReasons);
    const R = await page.evaluate(() => {
      const out = {}, ids = MebiData.REAGENTS.map(r => r.id);
      for (const a of ids) for (const b of ids) if (a !== b) for (const c of (MebiData.reactionConditions(a, b) || [{ id: null }])) {
        if (c.id) MebiData.setReactionCondition(a, b, c.id);
        const rx = MebiReasons.forPair(a, b); if (!rx) continue;
        out[a + '>' + b + (c.id ? '|' + c.id : '')] = Object.fromEntries(Object.entries(rx.rows).map(([k, v]) => [k, v.text]));
        if (c.id) MebiData.setReactionCondition(a, b, null);
      }
      return out;
    });
    for (const [k, r] of Object.entries(R)) for (const [row, text] of Object.entries(r)) assert(text.length > 20 && !/undefined|NaN|null/.test(text), k + ' ' + row + ': ' + text);
    for (const k of ['Cu(NO3)2>NH3|excess', 'NH3>Cu(NO3)2|excess']) { assert.match(R[k].color, /\[Cu\(NH₃\)₄\]²⁺.*koyu mavi/, k); assert.match(R[k].temp, /Kompleks oluşumu/, k); }
    for (const k of ['Cu(NO3)2>NH3|excess', 'AgNO3>NH3|excess']) assert.match(R[k].precipitate, /yeniden çözünür/, k);
    assert.match(R['AgNO3>NH3|excess'].color, /Ag₂O kahverengidir/);
    assert.match(R['Cu(NO3)2>NH3|limited'].color, /Cu\(OH\)₂ katısının rengidir/);
    assert.match(R['Cu(NO3)2>HCl|concentrated'].color, /\[CuCl₄\]²⁻/); assert.doesNotMatch(R['Cu(NO3)2>HCl|concentrated'].temp, /Tepkime olmaz/);
    for (const k of ['HCl>NaHCO3', 'NaHCO3>HCl']) assert.doesNotMatch(R[k].gas, /katı/, k);
    assert.match(R['KI>Cu(NO3)2'].color, /yükseltger\./); assert.match(R['KI>Cu(NO3)2'].precipitate, /Cu⁺/);
    assert.doesNotMatch(R['NaHCO3>Na2CO3'].precipitate, /suda çözünür/);
    assert.doesNotMatch(R['Cu(NO3)2>CaCO3'].temp, /açığa çıktıkça/);
    // The reasons follow the condition when the same pair is done again in one visit.
    const d = (a, arg) => page.evaluate(([a, arg]) => TepkimeArenasi.dispatch(a, arg), [a, arg]);
    for (const [cond, delta] of [['excess', '+1,1'], ['limited', '+0,3']]) {
      await d('goPool'); await d('clickReagent', 'Cu(NO3)2'); await d('clickReagent', 'NH3');
      await page.waitForFunction(() => !TepkimeArenasi.state.isFilling); await d('closeSafetyNotice'); await d('setSelectionCondition', cond); await d('startExperiment');
      await page.evaluate(() => { MebiTestFill.fill(); TepkimeArenasi.dispatch('savePrediction'); }); await page.waitForTimeout(300); await d('beginExperiment');
      await page.evaluate(() => { const s = TepkimeArenasi.state; s.labStep = 'observed'; s.poured = true; s.experiment.transfer = 1; s.currentTemp = s.activeReaction.tempFinal; MebiObservation.reset(s); TepkimeArenasi.render(false); });
      await page.waitForTimeout(300); await page.evaluate(() => MebiTestFill.fill()); await d('saveObservationAndProceed');
      await page.waitForFunction(() => TepkimeArenasi.state.observation.tab === 'compare' && !TepkimeArenasi.state.saveTransition);
      await d('toCard'); await page.waitForTimeout(500); await page.evaluate(() => MebiTestFill.fill()); await page.click('#toModelButton');
      await page.waitForSelector('.exp-fb', { timeout: 8000 }); await d('feedbackToReasons');
      await page.waitForSelector('.key-why-btn[data-arg="temp"]'); await page.waitForTimeout(500);
      if (!(await page.locator('#keyWhy-temp').count())) await page.click('.key-why-btn[data-arg="temp"]');
      await page.waitForTimeout(300); assert((await page.textContent('#keyWhy-temp')).includes(delta), cond + ': the reason belongs to this condition');
    }
    await page.close();
    console.log('verify-reasons-browser: ok');
  } finally {
    await browser.close(); server.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
