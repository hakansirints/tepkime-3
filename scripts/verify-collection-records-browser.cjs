/* Teacher review (koleksiyon farklı koşulları kaybedebilir): a record's identity is pair + condition +
   pouring order + experiment id. Three real runs of Cu(NO₃)₂ + HCl (0,10 M, concentrated, concentrated
   again) must leave three cards; saving the same experiment again keeps one card with the earlier
   version in `revisions`; the discovery counter counts the pair once; two cards open side by side. */
const path = require('node:path'), os = require('node:os'), fs = require('node:fs'), http = require('node:http'), assert = require('node:assert/strict');
let pw; try { pw = require('playwright'); } catch { pw = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const enter = require('./student-inputs.cjs');
const root = path.resolve(__dirname, '..'), output = path.join(root, 'artifacts', 'koleksiyon-kayitlari'); fs.mkdirSync(output, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };

async function runExperiment(page, condition) {
  const d = (x, arg) => page.evaluate(([x, arg]) => TepkimeArenasi.dispatch(x, arg), [x, arg]);
  await d('goPool'); await d('clickReagent', 'Cu(NO3)2'); await d('clickReagent', 'HCl');
  if (await page.evaluate(() => !!TepkimeArenasi.state.pendingRepeatPair)) {
    assert.match(await page.locator('#repeatPairDescription').innerText(), /önceki kaydın silinmez/);
    await d('confirmRepeatPair');
  }
  await page.waitForFunction(() => !TepkimeArenasi.state.isFilling);
  await d('closeSafetyNotice');
  if (condition) await d('setSelectionCondition', condition);
  await d('startExperiment'); await enter(page, 'prediction'); await d('savePrediction'); await d('beginExperiment');
  await page.evaluate(() => { const s = TepkimeArenasi.state; s.labStep = 'observed'; s.poured = true; s.experiment.transfer = 1; s.currentTemp = s.activeReaction.tempFinal; MebiObservation.reset(s); const r = MebiExperiment.reading(s); r.initial = { value: s.activeReaction.tempInit, tries: 1 }; r.final = { value: Math.round(s.activeReaction.tempFinal * 10) / 10, tries: 1 }; MebiObservation.showLab(s, false); TepkimeArenasi.render(false); });
  await enter(page, 'observation'); await d('saveObservation'); await d('toCard'); await page.waitForTimeout(300);
  await enter(page, 'explanation'); await d('toModel'); await page.waitForFunction(() => TepkimeArenasi.state.screen === 'model'); await page.waitForTimeout(600);
  if (await page.evaluate(() => !!(window.MebiNonReaction && MebiNonReaction.scenario(TepkimeArenasi.state)))) {
    await page.evaluate(() => MebiTestFill.fill()); await page.waitForTimeout(300);
    await d('saveNonReaction'); await page.waitForTimeout(800);
    return;
  }
  await enter(page, 'model');
  await page.click('#saveModelToEquationBtn'); await page.waitForFunction(() => TepkimeArenasi.state.particleModel.subView === 'equation');
  if (await page.locator('[data-action="closeModelHelpModal"]').count()) await d('closeModelHelpModal');
  await page.evaluate(() => MebiTestFill.fill()); await page.waitForTimeout(300);
  await d('saveEquation'); await page.waitForTimeout(700);
}

(async () => {
  const server = http.createServer((req, res) => { const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); } fs.readFile(file, (err, body) => { res.writeHead(err ? 404 : 200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(err ? '' : body); }); });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port + '/index.html';
  const browser = await pw.chromium.launch({ headless: true, executablePath: process.env.EDGE_BINARY || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } }), errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript({ path: require('node:path').join(__dirname, 'test-fill.js') });
    await page.addInitScript(() => { if (!sessionStorage.getItem('init')) { localStorage.clear(); sessionStorage.setItem('init', '1'); } localStorage.setItem('mebi_hide_welcome_modal', 'true'); });
    await page.goto(base, { waitUntil: 'networkidle' }); await page.waitForFunction(() => window.TepkimeArenasi && window.LabScene?.available && window.MebiTestFill);
    const d = (x, arg) => page.evaluate(([x, arg]) => TepkimeArenasi.dispatch(x, arg), [x, arg]);
    const cards = () => page.evaluate(() => TepkimeArenasi.state.collection.map(c => ({ key: c.key, condition: c.condition || null, first: c.first, id: c.experimentId, revisions: (c.revisions || []).length })));

    await runExperiment(page, null);
    await runExperiment(page, 'concentrated');
    await runExperiment(page, 'concentrated');
    let list = await cards();
    assert.equal(list.length, 3, 'three runs, three cards: ' + JSON.stringify(list));
    assert.deepEqual(list.map(c => c.condition), ['dilute', 'concentrated', 'concentrated']);
    list.forEach(c => { assert.ok(c.id, 'experiment id saved'); assert.equal(c.first, 'Cu(NO3)2', 'pouring order saved'); assert.ok(c.key.includes(c.condition) && c.key.endsWith('Cu(NO3)2'), 'key = pair + condition + order: ' + c.key); });
    assert.equal(new Set(list.map(c => c.id)).size, 3, 'each run has its own experiment id');

    // The same experiment saved again: still three cards, the earlier version kept.
    await d('saveEquation'); await page.waitForTimeout(600);
    list = await cards();
    assert.equal(list.length, 3, 'a revision is not a new card');
    assert.equal(list[2].revisions, 1, 'earlier version kept in revisions');
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('tepkime_arenasi_collection')));
    assert.equal(stored.length, 3); assert.equal(stored[2].revisions.length, 1, 'revisions are stored');

    // One discovered reaction, however many cards the pair has.
    assert.match(await page.locator('.mebi-progress-count').first().innerText(), /^1 \/ 36/);

    await d('goCollection'); await page.waitForTimeout(500);
    const metas = await page.locator('.collection-card-meta').allInnerTexts();
    assert.deepEqual(metas.map(t => t.replace(/\s+/g, ' ')), ['0,10 M HCl', 'Derişik HCl', 'Derişik HCl · 2. deney · 1 önceki sürüm']);
    await d('selectCollectionEntry', '2'); await page.waitForTimeout(400);
    const setup = await page.locator('.gunluk-pencere .collection-setup').innerText();
    assert.match(setup, /Derişik HCl/); assert.match(setup, /HCl → Cu\(NO₃\)₂/); assert.match(setup, /1 önceki kayıt saklandı/);
    await page.screenshot({ path: path.join(output, 'ayrinti.png') });

    // Side by side: a card of the other condition opens next to this one.
    await d('selectCollectionEntry', '2'); await d('setCollectionTab', 'compare'); await page.waitForTimeout(500);
    const cols = await page.locator('.gp-iki .gp-sutun > h4:first-child').allInnerTexts();
    assert.equal(cols.length, 2, 'two columns');
    assert.match(cols[0], /#001/i); assert.match(cols[0], /0,10 M HCl/i); assert.match(cols[1], /#003/i);
    await page.screenshot({ path: path.join(output, 'karsilastir.png') });
    await d('setCollectionTab', 'summary');
    assert.equal(await page.locator('.gp-iki').count(), 0, 'comparison closes');

    // Changing the condition keeps the prediction, and the student can open it under the notice.
    await d('goPool'); await d('clickReagent', 'Cu(NO3)2'); await d('clickReagent', 'NH3'); await page.waitForFunction(() => !TepkimeArenasi.state.isFilling); await d('closeSafetyNotice');
    await d('startExperiment'); await enter(page, 'prediction'); await d('savePrediction'); await d('beginExperiment'); await d('changeCondition');
    assert.equal(await page.evaluate(() => LabScene.available ? LabScene.getTransferPose().probeLight : 0), 0, 'pale solution leaves the probe alone');
    const kept = page.locator('.gallery-kept-prediction');
    assert.equal(await kept.getAttribute('open'), null, 'closed at first'); await kept.locator('summary').click();
    const keptText = await kept.innerText(); assert.match(keptText, /Koşul: Sınırlı NH₃/); assert.match(keptText, /Kabarcık[\s\S]*Sıcaklık/);
    await d('setSelectionCondition', 'excess'); await d('startExperiment'); await enter(page, 'prediction'); await d('savePrediction'); await d('beginExperiment');
    assert.equal(await page.evaluate(() => TepkimeArenasi.state.keptPrediction), null, 'cleared with the new prediction');
    // The four temperature captions ("Belirgin değişmedi") do not run into each other.
    await page.evaluate(() => { const s = TepkimeArenasi.state; s.labStep = 'observed'; s.poured = true; s.experiment.transfer = 1; s.currentTemp = s.activeReaction.tempFinal; MebiObservation.reset(s); const r = MebiExperiment.reading(s); r.initial = { value: 22, tries: 1 }; r.final = { value: 23.1, tries: 1 }; MebiObservation.showLab(s, false); TepkimeArenasi.render(false); });
    // The probe stays readable in the dark blue solution; a pale one needs no help. Solid lumps are not round like bubbles.
    if (await page.evaluate(() => LabScene.available)) {
      await page.waitForFunction(() => LabScene.getTransferPose().probeLight > .25, null, { timeout: 15000 });
      const spread = await page.evaluate(async () => { const p = (await import(new URL('js/precipitate.js', location.href).href)).geometryFor('clump').attributes.position, r = []; for (let i = 0; i < p.count; i++) r.push(Math.hypot(p.getX(i), p.getY(i), p.getZ(i))); return Math.max(...r) / Math.min(...r); });
      assert(spread > 1.5, 'lumps look like round bubbles ' + spread);
    }
    for (const width of [1760, 1366, 1024, 390, 360]) {
      await page.setViewportSize({ width, height: 800 }); await page.waitForTimeout(500);
      const b = await page.$$eval('.sign-temp small', els => els.map(e => { const r = document.createRange(); r.selectNodeContents(e); const q = r.getBoundingClientRect(); return [e.textContent, q.left, q.right]; }));
      assert.equal(b.length, 4); assert.equal(b[2][0], 'Belirgin değişmedi'); assert(b.slice(1).every((x, i) => x[1] >= b[i][2]), width + ' px captions overlap ' + JSON.stringify(b));
    }

    // Phone report: nor do the captions of the comparison table, upright or sideways.
    await page.setViewportSize({ width: 390, height: 800 }); await enter(page, 'observation');
    await page.evaluate(() => { const r = JSON.parse(JSON.stringify(TepkimeArenasi.state.predictionRecord)); r.answers.temp.choice = 'flat'; TepkimeArenasi.state.predictionRecord = r; }); await d('setObservationChoice', 'temp:flat'); await d('saveObservationAndProceed');
    await page.waitForFunction(() => TepkimeArenasi.state.observation.tab === 'compare' && !TepkimeArenasi.state.saveTransition);
    for (const [width, height] of [[320, 568], [368, 700], [430, 932], [667, 375], [844, 390], [932, 430]]) {
      await page.setViewportSize({ width, height }); await page.waitForTimeout(500);
      const hits = await page.evaluate(() => [...document.querySelectorAll('.observation-comparison-row')].flatMap(tr => {
        const L = [...tr.querySelectorAll('.cmp-sign small, .cmp-where, .comparison-result')].map(e => { const r = document.createRange(); r.selectNodeContents(e); return [e.textContent, r.getBoundingClientRect()]; }).filter(x => x[1].width);
        return L.flatMap(([t, a], i) => L.slice(i + 1).filter(([, c]) => Math.min(a.right, c.right) - Math.max(a.left, c.left) > .5 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 1).map(c => t + ' x ' + c[0]));
      }));
      assert.deepEqual(hits, [], width + 'x' + height + ' comparison captions overlap');
    }
    assert((await page.locator('.cmp-sign small').allTextContents()).some(t => /Belirgin değişmedi/.test(t)), 'the long caption was on screen');

    assert.deepEqual(errors, [], 'page errors');
    console.log('verify-collection-records-browser: ok', JSON.stringify(list.map(c => c.key)));
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
