/* Job 7 · B and K: in the 5. Model board each placed reactant is marked "tükendi" or "arttı",
   judged against stoichiometry.js (the starting amounts stand under the box); a differing choice
   gets a hint with the amounts, never "yanlış". In the equation step a difference is said with the
   numbers, in amber, and a left-over reactant gets a note. */
const path = require('node:path'), os = require('node:os'), fs = require('node:fs'), http = require('node:http'), assert = require('node:assert/strict');
let pw; try { pw = require('playwright'); } catch { pw = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const enter = require('./student-inputs.cjs');
const { assignModelRole } = enter;
const root = path.resolve(__dirname, '..'), output = path.join(root, 'artifacts', 'model-artan-tepken'); fs.mkdirSync(output, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.jpg': 'image/jpeg' };

async function toModel(page, a, b) {
  const d = (x, arg) => page.evaluate(([x, arg]) => TepkimeArenasi.dispatch(x, arg), [x, arg]);
  await d('goPool'); await d('clickReagent', a); await d('clickReagent', b);
  await page.waitForFunction(() => !TepkimeArenasi.state.isFilling); await d('startExperiment');
  await enter(page, 'prediction'); await d('savePrediction'); await d('beginExperiment');
  await page.evaluate(() => { const s = TepkimeArenasi.state; s.labStep = 'observed'; s.poured = true; s.experiment.transfer = 1; s.currentTemp = s.activeReaction.tempFinal; MebiObservation.reset(s); const r = MebiExperiment.reading(s); r.initial = { value: s.activeReaction.tempInit, tries: 1 }; r.final = { value: Math.round(s.activeReaction.tempFinal * 10) / 10, tries: 1 }; MebiObservation.showLab(s, false); TepkimeArenasi.render(false); });
  await enter(page, 'observation'); await d('saveObservation'); await d('toCard'); await page.waitForTimeout(300);
  await enter(page, 'explanation'); await d('toModel'); await page.waitForFunction(() => TepkimeArenasi.state.screen === 'model'); await page.waitForTimeout(800);
  return d;
}

(async () => {
  const server = http.createServer((req, res) => { const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); } fs.readFile(file, (err, body) => { res.writeHead(err ? 404 : 200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(err ? '' : body); }); });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port + '/index.html';
  const browser = await pw.chromium.launch({ headless: true, executablePath: process.env.EDGE_BINARY || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
  try {
    for (const [name, vp, theme] of [['masaustu', { width: 1366, height: 768 }, 'light'], ['koyu', { width: 1440, height: 900 }, 'dark'], ['telefon', { width: 844, height: 390 }, 'light']]) {
      const page = await browser.newPage({ viewport: vp }), errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(t => { localStorage.clear(); localStorage.setItem('mebi_hide_welcome_modal', 'true'); localStorage.setItem('mebi-theme', t); }, theme);
      await page.goto(base, { waitUntil: 'networkidle' }); await page.waitForFunction(() => window.TepkimeArenasi && window.LabScene && window.MebiModel);
      const d = await toModel(page, 'CaCO3', 'HCl');

      if (name === 'masaustu') {
        // Every reacting pair: amounts and hints read cleanly from stoichiometry.js.
        const all = await page.evaluate(() => {
          const o = TepkimeArenasi.state, bad = []; let n = 0, eq = 0;
          for (const a of MebiData.REAGENTS) for (const b of MebiData.REAGENTS) {
            if (a.id >= b.id) continue;
            const rx = MebiData.getReaction(a.id, b.id, null);
            if (!rx || rx.typeCategory === 'none') continue;
            const s = { ...o, selectedSlot1: a.id, selectedSlot2: b.id, activeReaction: rx, particleModel: null };
            const m = MebiModel.data(s), asked = m.species.filter(p => p.role === 'reactant' && MebiModel.amountAsked(p, m));
            // Equilibrium pairs (every reactant partly left over) are not asked (job 8 decision).
            const reacting = m.species.filter(p => p.role === 'reactant' && p.kind !== 'H2O' && p.coefficient > 0);
            if (reacting.length && reacting.every(p => p.partial)) { eq++; if (asked.length) bad.push(a.id + '+' + b.id + ' equilibrium pair still asks'); continue; }
            if (!asked.length) continue;
            n++;
            const info = MebiModel.amountInfo(s);
            if (!info || info.some(i => !(i.mmol > 0) || !i.ratio)) bad.push(a.id + '+' + b.id + ' amounts');
            // Outside equilibrium pairs the amounts and the net-reaction ratio give the same answer as the model.
            if (info && !info.every(i => i.partial)) { const t = Math.min(...info.map(i => i.mmol / i.ratio)); info.forEach(i => { if ((Math.abs(i.mmol / i.ratio - t) > 1e-6) !== i.partial) bad.push(a.id + '+' + b.id + ' ' + i.label + ' amounts disagree with the model'); }); }
            m.species.forEach(p => MebiModel.assign(s, p.key || p.kind, p.role));
            asked.forEach(p => MebiModel.setAmount(s, p.key || p.kind, MebiModel.amountTruth(p) === 'used' ? 'left' : 'used'));
            MebiModel.check(s);
            const msg = MebiModel.get(s).message;
            if (!msg || /undefined|NaN|null|yanlış/i.test(msg) || !MebiModel.get(s).error) bad.push(a.id + '+' + b.id + ': ' + msg);
            asked.forEach(p => MebiModel.setAmount(s, p.key || p.kind, MebiModel.amountTruth(p)));
            if (!MebiModel.check(s)) bad.push(a.id + '+' + b.id + ' truth not accepted: ' + MebiModel.get(s).message);
          }
          return { n, eq, bad };
        });
        assert.deepEqual(all.bad, [], 'all pairs');
        assert(all.n >= 24, 'pairs with reactants checked: ' + all.n);
        assert(all.eq >= 4, 'equilibrium pairs without the question: ' + all.eq);
        console.log('amount pairs', all.n, 'equilibrium pairs', all.eq);
      }

      // Roles without the amount choice: the choice appears under CaCO₃ and H₃O⁺ only.
      const species = await page.evaluate(() => MebiModel.data(TepkimeArenasi.state).species.map(p => ({ key: p.key || p.kind, role: p.role })));
      for (const p of species) await assignModelRole(page, p.key, p.role);
      assert.deepEqual(await page.$$eval('[data-mra-amount$="|used"]', b => b.map(x => x.dataset.mraAmount.split('|')[0]).sort()), ['CaCO3', 'H3O'], name + ': asked for the two reactants, not water');
      assert.equal(await page.locator('#modelCard .is-correct, #modelCard .is-incorrect').count(), 0, name + ': placing alone shows no mark');
      assert.deepEqual(await page.$$eval('#modelCard .mra-zone', z => z.filter(x => [...x.querySelectorAll('*')].some(e => e.getBoundingClientRect().right > x.getBoundingClientRect().right + 1)).map(x => x.dataset.mraZone)), [], name + ': choices stay inside their box');
      const strip = await page.textContent('[data-mra-amounts]');
      assert.match(strip, /CaCO₃ 10,0 mmol/, name + ': CaCO₃ amount'); assert.match(strip, /H₃O⁺ 5,0 mmol/, name + ': H₃O⁺ amount'); assert.match(strip, /0,1 M HCl/, name + ': from HCl'); assert.match(strip, /1 CaCO₃ : 2 H₃O⁺/, name + ': ratio');
      await page.click('#saveModelToEquationBtn'); await page.waitForTimeout(400);
      assert.equal(await page.evaluate(() => TepkimeArenasi.state.particleModel.subView), 'relationships', name + ': no save without the amounts');
      assert.match(await page.textContent('#modelStatus'), /sınırlayıcı mı, fazla olan mı/, name + ': asks for the amounts');

      assert.equal(await page.locator('[data-species-card="CaCO3"].is-correct').count(), 0, name + ': no green mark while the amount is open');
      // A differing choice: CaCO₃ "tükendi" → a hint with the numbers, not "yanlış".
      await page.click('[data-mra-amount="CaCO3|used"]'); await page.click('[data-mra-amount="H3O|used"]');
      await page.click('#saveModelToEquationBtn'); await page.waitForTimeout(400);
      const hint = await page.textContent('#modelStatus');
      assert.match(hint, /5,0 mmol H₃O⁺ ile en çok 2,5 mmol CaCO₃/, name + ': hint with the amounts');
      assert(!/yanlış/i.test(hint), name + ': no "yanlış"');
      await page.screenshot({ path: path.join(output, name + '-1-farkli.png') });

      await page.click('[data-mra-amount="CaCO3|left"]');
      assert.equal(await page.getAttribute('[data-mra-amount="CaCO3|left"]', 'aria-pressed'), 'true', name + ': choice pressed');
      await page.evaluate(() => TepkimeArenasi.dispatch('checkModel')); await page.waitForTimeout(200);
      assert.match(await page.textContent('#modelStatus'), /Tam dönüşüm varsayılırsa sınırlayıcı: H₃O⁺; fazla olan: CaCO₃/, name + ': summary');
      await page.screenshot({ path: path.join(output, name + '-2-uyumlu.png') });
      await page.click('#saveModelToEquationBtn'); await page.waitForFunction(() => TepkimeArenasi.state.particleModel.subView === 'equation', null, { timeout: 8000 });
      assert.deepEqual(await page.evaluate(() => TepkimeArenasi.state.particleModel.revisions.slice(-1)[0].amounts), { CaCO3: 'left', H3O: 'used' }, name + ': amounts saved with the model');
      // Teacher review: the first model is kept and the corrected card is named for the notebook and the report.
      const dev = await page.evaluate(() => MebiModel.development(TepkimeArenasi.state));
      assert.deepEqual(dev.changes, ['CaCO₃: Tepken, sınırlayıcı → Tepken, fazla olan'], name + ': the corrected choice is recorded');
      if (await page.locator('[data-action="closeModelHelpModal"]').count()) { await d('closeModelHelpModal'); await page.waitForTimeout(300); }

      // K: unbalanced draft → numbers in the tip, amber pills, the excess note.
      await page.evaluate(() => { const s = TepkimeArenasi.state, m = MebiModel.data(s); m.species.forEach(p => { if (p.role === 'reactant') MebiModel.addTerm(s, 'reactants', p.kind); else if (['solid', 'gas', 'water', 'other'].includes(p.role)) MebiModel.addTerm(s, 'products', p.kind); }); TepkimeArenasi.render(false); });
      await page.waitForTimeout(300);
      const tip = await page.textContent('.equation-status-text');
      assert.match(tip, /H: solda 3, sağda 2/, name + ': H counts'); assert.match(tip, /Yük: solda \+1, sağda \+2/, name + ': charge');
      assert.match(await page.textContent('.eqa-excess-note'), /Fazla olan CaCO₃ denkleme ayrıca yazılmaz/, name + ': excess note');
      const pill = await page.evaluate(() => getComputedStyle(document.querySelector('.eqa-pill.is-unequal')).color);
      assert(!/rgb\(190, 18, 60\)/.test(pill), name + ': not the old red');
      await page.screenshot({ path: path.join(output, name + '-3-denklem.png') });
      assert.deepEqual(errors, [], name + ': page errors');
      await page.close();
    }
    console.log('verify-model-amounts-browser: ok');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
