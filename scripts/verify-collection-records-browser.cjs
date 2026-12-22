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

    assert.deepEqual(errors, [], 'page errors');
    console.log('verify-collection-records-browser: ok', JSON.stringify(list.map(c => c.key)));
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
