/* Job 6 · A: after saving the three-part explanation the student sees their answer, the scientific
   explanation and a feedback sentence per criterion. Kanıt and Tanecik are compared from the choices;
   the written Gerekçe is never judged; no score or total appears. */
const path = require('node:path'), os = require('node:os'), fs = require('node:fs'), http = require('node:http'), assert = require('node:assert/strict');
let pw; try { pw = require('playwright'); } catch { pw = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const enter = require('./student-inputs.cjs');
const root = path.resolve(__dirname, '..'), output = path.join(root, 'artifacts', 'aciklama-donut'); fs.mkdirSync(output, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };
(async () => {
  const server = http.createServer((req, res) => { const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); } fs.readFile(file, (err, body) => { res.writeHead(err ? 404 : 200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(err ? '' : body); }); });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port + '/index.html';
  const browser = await pw.chromium.launch({ headless: true, executablePath: process.env.EDGE_BINARY || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
  try {
    for (const [name, a, b, vp, theme, mistake] of [
      ['agi-masaustu', 'AgNO3', 'KI', { width: 1366, height: 768 }, 'light', true],
      ['caco3-dogru', 'CaCO3', 'HCl', { width: 1440, height: 900 }, 'light', false],
      ['agi-koyu', 'AgNO3', 'KI', { width: 1440, height: 900 }, 'dark', true],
      ['agi-telefon', 'AgNO3', 'KI', { width: 844, height: 390 }, 'light', true]]) {
      const page = await browser.newPage({ viewport: vp }), errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(t => { localStorage.clear(); localStorage.setItem('mebi_hide_welcome_modal', 'true'); localStorage.setItem('mebi-theme', t); }, theme);
      await page.goto(base, { waitUntil: 'networkidle' }); await page.waitForFunction(() => window.TepkimeArenasi && window.LabScene && window.MebiExplanationFeedback);
      const d = (x, arg) => page.evaluate(([x, arg]) => TepkimeArenasi.dispatch(x, arg), [x, arg]);
      await d('goPool'); await d('clickReagent', a); await d('clickReagent', b);
      await page.waitForFunction(() => !TepkimeArenasi.state.isFilling); await d('startExperiment');
      await enter(page, 'prediction'); await d('savePrediction'); await d('beginExperiment');
      await page.evaluate(() => { const s = TepkimeArenasi.state; s.labStep = 'observed'; s.poured = true; s.experiment.transfer = 1; s.currentTemp = s.activeReaction.tempFinal; MebiObservation.reset(s); const r = MebiExperiment.reading(s); r.initial = { value: s.activeReaction.tempInit, tries: 1 }; r.final = { value: Math.round(s.activeReaction.tempFinal * 10) / 10, tries: 1 }; MebiObservation.showLab(s, false); TepkimeArenasi.render(false); });
      await enter(page, 'observation');
      // The record follows the scientific key, except that the colour is left out.
      await page.evaluate(() => { const s = TepkimeArenasi.state; MebiObservation.scienceKeyRows(s, { answers: {}, temperature: { initial: s.activeReaction.tempInit, final: s.currentTemp } }).forEach(r => TepkimeArenasi.dispatch('setObservationChoice', r.key + ':' + (r.key === 'color' ? 'no' : r.value))); });
      await d('saveObservation'); await d('setObservationTab', 'compare'); await d('toCard'); await page.waitForTimeout(600);
      await page.locator('[data-explanation-change][value="chemical"]').check();
      for (const p of await page.locator('[data-explanation-pick]').all()) if ((await p.getAttribute('data-explanation-pick')) !== 'none') await p.click();
      const truth = await page.evaluate(() => Object.fromEntries(MebiExplanation.particles(TepkimeArenasi.state).map(p => [p.key, p.role === 'reactant' ? 0 : 1])));
      for (const row of await page.locator('.exp-particle').all()) {
        const key = (await row.locator('button').first().getAttribute('data-explanation-particle')).split('|')[0];
        const flip = mistake && /^I/.test(await row.locator('.exp-particle-name').innerText());
        await row.locator('button').nth(flip ? 1 - truth[key] : truth[key]).click();
      }
      await page.locator('#explanationEditor').fill(a === 'AgNO3' ? 'Sarı çökelti oluşması yeni bir madde oluştuğunu gösteriyor, çünkü Ag⁺ iyonları değişti.' : 'Kabarcıklar CO₂ gazının oluştuğunu gösteriyor, çünkü CaCO₃ ve H₃O⁺ tepkimeye girdi.');
      await page.waitForTimeout(200);
      assert.equal(await page.locator('.exp-hint.is-ok').count(), 0, name + ': no ✓ chips judge the written text');
      assert.equal(await page.getAttribute('#toModelButton', 'data-action'), 'saveExplanationAndShowFeedback', name + ': save shows the feedback');
      await page.click('#toModelButton'); await page.waitForSelector('.exp-fb', { timeout: 8000 }); await page.waitForTimeout(300);
      const info = await page.evaluate(() => ({ levels: [...document.querySelectorAll('[data-fb-level]')].map(e => e.dataset.fbLevel), focus: document.activeElement.id, text: document.querySelector('.exp-fb').innerText, box: document.querySelector('.exp-fb').getBoundingClientRect().toJSON(), saved: TepkimeArenasi.state.explanation.revisions.slice(-1)[0].feedback }));
      assert.deepEqual(info.levels, mistake ? ['same', 'partial', 'teacher'] : ['same', 'same', 'teacher'], name + ': levels');
      assert.deepEqual(info.saved, mistake ? { evidence: 'same', particles: 'partial' } : { evidence: 'same', particles: 'same' }, name + ': levels saved for the teacher report');
      assert.equal(info.focus, 'expFbTitle', name + ': focus moves into the card');
      assert(!/\d+\s*\/\s*\d+|puanın|Tam\b|Kısmi\b|Yetersiz/.test(info.text), name + ': no score, total or level word');
      assert(/Öğretmenin değerlendirir/.test(info.text), name + ': the written part is left to the teacher');
      // Teacher review: one valid sign is enough; the unrecorded colour is offered for another look, never demanded.
      if (mistake) assert(/doğru gözledin/.test(info.text) && /ilişkilendirilebilir/.test(info.text) && /Renk gözlemini yeniden inceleyebilirsin/.test(info.text), name + ': a valid sign is linked to the particles');
      assert(!/bu deneyin kanıtı; gözlem kaydında/.test(info.text), name + ': no missing sign is asked for as evidence');
      if (mistake) assert(/I⁻ iyonuna yeniden bak/.test(info.text), name + ': the differing particle is named');
      assert(info.box.right <= vp.width + 1 && info.box.left >= -1, name + ': the feedback page fits the width (it scrolls with the task area)');
      await page.screenshot({ path: path.join(output, name + '.png') });
      // The card lies over the dimmed, inactive Açıkla page: not a new stage.
      const card = await page.evaluate(() => { const q = s => document.querySelector(s), r = q('.acikla-kart-kutu').getBoundingClientRect(); return { copies: document.querySelectorAll('.exp-fb').length, page: !!q('.masa-gorev #explanationCard'), inert: q('.masa-gorev').hasAttribute('inert'), fits: r.left >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, band: Math.abs(q('.acikla-kart').getBoundingClientRect().top - q('.masa').getBoundingClientRect().top) < 1, stage: TepkimeArenasi.state.screen }; });
      assert.deepEqual(card, { copies: 1, page: true, inert: true, fits: true, band: true, stage: 'card' }, name + ': card over the explanation page');
      if (name === 'agi-masaustu') {
        await page.click('.acikla-kart-alt [data-action="closeExplanationFeedback"]'); await page.waitForTimeout(200);
        assert.equal(await page.locator('.exp-fb').count(), 0, 'Açıklamamı Düzenle closes the feedback page');
        assert.equal(await page.evaluate(() => document.activeElement.id), 'toModelButton', 'focus returns to the save button');
        for (const close of [() => page.click('.acikla-kart-kapat'), () => page.keyboard.press('Escape'), () => page.locator('.acikla-kart').click({ position: { x: 4, y: 4 } })]) {
          for (const open of ['#toModelButton', '.explanation-prediction-trigger']) {
            await page.click(open); await page.waitForSelector('.acikla-kart-kutu'); await close(); await page.waitForTimeout(150);
            assert.equal(await page.locator('.acikla-kart').count(), 0, 'Kapat, Esc and the area around the card close it');
            assert.equal(await page.locator('.masa-gorev[inert]').count(), 0, 'the explanation page is active again');
          }
        }
        await page.click('#toModelButton'); await page.waitForSelector('.exp-fb');
        await page.click('.acikla-kart-alt [data-action="feedbackToReasons"]'); await page.waitForSelector('.acikla-kart-kutu');
        await d('closePredictionDialog'); await page.waitForTimeout(700);
        await page.click('#toModelButton'); await page.waitForSelector('.exp-fb');
        await page.click('.acikla-kart-alt [data-action="toModel"]'); await page.waitForFunction(() => TepkimeArenasi.state.screen === 'model', null, { timeout: 8000 });
      }
      assert.deepEqual(errors, [], name + ': page errors');
      await page.close();
    }
    console.log('verify-explanation-feedback-browser: ok');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
