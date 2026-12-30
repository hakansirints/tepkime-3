/* Job 8: printable teacher report. Three experiments go through the whole flow (one of them an
   equilibrium pair, where "tükendi / arttı" is not asked); the lab notebook's "Öğretmen raporu"
   picker (G-A) and one experiment's "Bu deneyin raporunu yazdır" (G-B) open the report in a new tab:
   one A4 page per experiment with the site's feedback, empty 0 · 1 · 2 boxes and the rubric. */
const path = require('node:path'), os = require('node:os'), fs = require('node:fs'), http = require('node:http'), assert = require('node:assert/strict');
let pw; try { pw = require('playwright'); } catch { pw = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const enter = require('./student-inputs.cjs');
const root = path.resolve(__dirname, '..'), output = path.join(root, 'artifacts', 'ogretmen-raporu'); fs.mkdirSync(output, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.jpg': 'image/jpeg' };

async function runExperiment(page, a, b, condition) {
  const d = (x, arg) => page.evaluate(([x, arg]) => TepkimeArenasi.dispatch(x, arg), [x, arg]);
  await d('goPool'); await d('clickReagent', a); await d('clickReagent', b);
  await page.waitForFunction(() => !TepkimeArenasi.state.isFilling); if (condition) await d('setSelectionCondition', condition); await d('startExperiment');
  await enter(page, 'prediction'); await d('savePrediction'); await d('beginExperiment');
  await page.evaluate(() => { const s = TepkimeArenasi.state; s.labStep = 'observed'; s.poured = true; s.experiment.transfer = 1; s.currentTemp = s.activeReaction.tempFinal; MebiObservation.reset(s); const r = MebiExperiment.reading(s); r.initial = { value: s.activeReaction.tempInit, tries: 1 }; r.final = { value: Math.round(s.activeReaction.tempFinal * 10) / 10, tries: 1 }; MebiObservation.showLab(s, false); TepkimeArenasi.render(false); });
  await enter(page, 'observation'); await d('saveObservation'); await d('toCard'); await page.waitForTimeout(300);
  await enter(page, 'explanation'); await d('toModel'); await page.waitForFunction(() => TepkimeArenasi.state.screen === 'model'); await page.waitForTimeout(700);
  await enter(page, 'model');
  const amountChoices = await page.locator('#modelCard [data-mra-amount]').count();
  await page.click('#saveModelToEquationBtn'); await page.waitForFunction(() => TepkimeArenasi.state.particleModel.subView === 'equation');
  if (await page.locator('[data-action="closeModelHelpModal"]').count()) await d('closeModelHelpModal');
  await page.evaluate(() => MebiTestFill.fill()); await page.waitForTimeout(300);
  await d('saveEquation'); await page.waitForTimeout(500);
  if (await page.locator('[data-action="closeCompletionModal"]').count()) await d('closeCompletionModal');
  return amountChoices;
}

(async () => {
  const server = http.createServer((req, res) => { const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); } fs.readFile(file, (err, body) => { res.writeHead(err ? 404 : 200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(err ? '' : body); }); });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port + '/index.html';
  const browser = await pw.chromium.launch({ headless: true, executablePath: process.env.EDGE_BINARY || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
  try {
    const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    const page = await context.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript({ path: require('node:path').join(__dirname, 'test-fill.js') });
    await page.addInitScript(() => { if (!sessionStorage.getItem('init')) { localStorage.clear(); sessionStorage.setItem('init', '1'); } localStorage.setItem('mebi_hide_welcome_modal', 'true'); });
    await page.goto(base, { waitUntil: 'networkidle' }); await page.waitForFunction(() => window.TepkimeArenasi && window.LabScene && window.MebiTeacherReport);

    // An equilibrium pair (every reactant partly left over): the amount question is not asked.
    const eqPair = await page.evaluate(() => {
      const o = TepkimeArenasi.state;
      for (const a of MebiData.REAGENTS) for (const b of MebiData.REAGENTS) {
        if (a.id >= b.id) continue;
        const rx = MebiData.getReaction(a.id, b.id, null);
        if (!rx || rx.typeCategory === 'none') continue;
        const m = MebiModel.data({ ...o, selectedSlot1: a.id, selectedSlot2: b.id, activeReaction: rx, particleModel: null });
        const r = m.species.filter(p => p.role === 'reactant' && p.kind !== 'H2O' && p.coefficient > 0);
        if (r.length > 1 && r.every(p => p.partial)) return [a.id, b.id];
      }
      return null;
    });
    assert(eqPair, 'an equilibrium pair exists');
    const asked = {};
    for (const [a, b] of [['CaCO3', 'HCl'], ['AgNO3', 'KI'], eqPair]) asked[a + '+' + b] = await runExperiment(page, a, b);
    assert(asked['CaCO3+HCl'] > 0, 'CaCO₃ + HCl asks tükendi / arttı');
    assert.equal(asked[eqPair.join('+')], 0, eqPair.join('+') + ': equilibrium pair does not ask tükendi / arttı');
    assert.equal(await page.evaluate(() => TepkimeArenasi.state.collection.length), 3, 'three experiments in the notebook');

    // G-A: the footer button opens the picker; the report opens in a new tab.
    await page.evaluate(() => TepkimeArenasi.dispatch('goCollection')); await page.waitForTimeout(700);
    await page.click('[data-action="toggleReportPicker"]');
    assert.equal(await page.locator('[data-report-pop] input[data-report-pick]:checked').count(), 3, 'all saved experiments ticked');
    await page.fill('#reportStudentName', 'Deneme Öğrenci');
    await page.screenshot({ path: path.join(output, 'G-A-secim.png') });
    const [report] = await Promise.all([context.waitForEvent('page'), page.click('[data-action="openTeacherReport"]')]);
    await report.waitForLoadState(); await report.waitForTimeout(400);
    assert.equal(await page.locator('[data-report-pop]').count(), 0, 'picker closes after opening the report');
    const info = await report.evaluate(() => ({
      sheets: document.querySelectorAll('.sheet').length, text: document.body.textContent,
      first: document.querySelectorAll('.sheet')[0].textContent, third: document.querySelectorAll('.sheet')[2].textContent,
      boxes: document.querySelectorAll('.sheet')[0].querySelectorAll('.sc').length, rubricRows: document.querySelectorAll('.sheet')[0].querySelectorAll('.rub tr').length
    }));
    assert.equal(info.sheets, 3, 'one page per experiment');
    assert(!/undefined|NaN|\bnull\b|\(\(/.test(info.text), 'clean report text');
    for (const t of ['Deney Raporu', 'Deney 1 / 3', 'Deneme Öğrenci', 'Tahmin, gözlem ve karşılaştırma', 'Bilimsel gözlemden farklı', 'Açıklama ve sitenin dönütü', 'Sitenin dönütü', 'Kanıt', 'Tanecik', 'Gerekçe', '___ / 8', 'Tanecik modeli ve denklem', 'Değerlendirme (0 · 1 · 2)', 'Gözlem', 'Kanıtla açıklama', 'Modeli geliştirme', 'Öğrencinin öz değerlendirmesi', 'uzunluğuna bakılarak doğru kabul edilmez', 'Öğretmen notu'])
      assert(info.first.includes(t), 'first page has ' + t);
    assert(/Sınırlayıcı tepken[\s\S]*H₃O⁺/.test(info.first) && /Fazla olan tepken/.test(info.first) && /CaCO₃/.test(info.first), 'CaCO₃ + HCl: used up and left over reactants');
    assert(/Denklem:.*CaCO₃\(k\)/.test(info.first), 'equation without double parentheses');
    assert.equal(info.boxes, 4, 'four 0 · 1 · 2 boxes (one per criterion)');
    assert.equal(info.rubricRows, 6, 'rubric: header, four criteria and the total');
    assert(/dengede; sınırlayıcı sorulmaz/.test(info.third), 'equilibrium page explains the missing question');
    await report.setViewportSize({ width: 900, height: 1200 });
    await report.locator('.sheet').first().screenshot({ path: path.join(output, 'rapor-sayfa-1.png') });
    await report.locator('.sheet').nth(2).screenshot({ path: path.join(output, 'rapor-sayfa-3-denge.png') });
    const pdf = await report.pdf({ format: 'A4', printBackground: true });
    fs.writeFileSync(path.join(output, 'rapor.pdf'), pdf);
    const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
    assert.equal(pages, 3, 'printed: one A4 page per experiment (got ' + pages + ')');
    await report.close();

    // G-B: one experiment's page; the name is remembered.
    await page.evaluate(() => TepkimeArenasi.dispatch('selectCollectionEntry', '1')); await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(output, 'G-B-ayrinti.png') });
    const [single] = await Promise.all([context.waitForEvent('page'), page.click('[data-action="printCollectionEntry"]')]);
    await single.waitForLoadState();
    const one = await single.evaluate(() => ({ sheets: document.querySelectorAll('.sheet').length, text: document.body.textContent }));
    assert.equal(one.sheets, 1, 'single experiment report');
    assert(/Deney 1 \/ 1/.test(one.text) && /AgNO₃/.test(one.text) && /Deneme Öğrenci/.test(one.text), 'G-B: AgNO₃ + KI page with the remembered name');
    await single.close();

    // Dark theme and a landscape phone: the picker stays inside the screen.
    for (const [name, vp, theme] of [['koyu', { width: 1440, height: 900 }, 'dark'], ['telefon', { width: 844, height: 390 }, 'light']]) {
      await page.evaluate(t => { localStorage.setItem('mebi-theme', t); document.documentElement.setAttribute('data-theme', t); }, theme);
      await page.setViewportSize(vp);
      await page.evaluate(() => TepkimeArenasi.dispatch('selectCollectionEntry', '')); await page.waitForTimeout(300);
      await page.click('[data-action="toggleReportPicker"]'); await page.waitForTimeout(200);
      const box = await page.locator('[data-report-pop]').boundingBox();
      assert(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= vp.width && box.y + box.height <= vp.height, name + ': picker inside the screen ' + JSON.stringify(box));
      await page.screenshot({ path: path.join(output, 'G-A-' + name + '.png') });
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('[data-report-pop]').count(), 0, name + ': Escape closes the picker');
    }
    // On a later visit (a new tab; a reload would bring the experiment back) no condition is chosen: the report still uses the one the experiment was done in.
    const later = await browser.newContext({ viewport: { width: 1366, height: 768 } }), visit = async () => { const p = await later.newPage(); p.on('pageerror', e => errors.push(e.message)); return p; }; let again = await visit();
    await again.addInitScript({ path: path.join(__dirname, 'test-fill.js') });
    await again.addInitScript(() => localStorage.setItem('mebi_hide_welcome_modal', 'true'));
    const ready = () => again.waitForFunction(() => window.TepkimeArenasi && window.LabScene && window.MebiTeacherReport);
    await again.goto(base, { waitUntil: 'load' }); await ready();
    await runExperiment(again, 'Cu(NO3)2', 'NH3', 'excess');
    await again.close(); again = await visit(); await again.addInitScript(() => localStorage.setItem('mebi_hide_welcome_modal', 'true')); await again.goto(base, { waitUntil: 'load' }); await ready();
    const kept = await again.evaluate(() => { const D = MebiData, before = D.reactionCondition('Cu(NO3)2', 'NH3'), html = MebiTeacherReport.build([0], ''); return { before, after: D.reactionCondition('Cu(NO3)2', 'NH3'), text: new DOMParser().parseFromString(html, 'text/html').body.textContent }; });
    assert(/NH₃ \(50 mL · 0,50 M\)/.test(kept.text), 'excess NH₃ keeps its 0,50 M on a later visit');
    assert(kept.text.includes('[Cu(NH₃)₄]²⁺') && !/CuNH3/.test(kept.text), 'product shown as a formula, not a code name');
    assert(kept.before !== 'excess' && kept.after === kept.before, 'the report leaves the chosen condition as it was');
    await later.close();
    assert.deepEqual(errors, [], 'page errors');
    console.log('verify-teacher-report-browser: ok', JSON.stringify({ eqPair, asked }));
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
