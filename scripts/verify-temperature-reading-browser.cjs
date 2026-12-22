// Job 4 (teacher review): the student reads the thermometer. The initial value is typed before pouring
// (pour closed until a reading within ±0,5 °C is saved), the final value at the bench once the change has
// stopped (observation card closed until then). A reading may differ from the display by at most 0,1 °C; the card and the record use the student's readings.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http'), assert = require('node:assert/strict');
let pw; try { pw = require('playwright'); } catch { pw = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const root = path.resolve(__dirname, '..'), output = path.join(root, 'artifacts', 'sicaklik-okuma'); fs.mkdirSync(output, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };
const num = v => v.toFixed(1).replace('.', ',');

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
      ['masaustu-koyu', 1366, 768, 'dark', false, ['NaHCO3', 'KI']],
      ['mobil-yatay-844x390', 844, 390, 'light', true, ['AgNO3', 'KI']],
      ['mobil-dikey-390x844', 390, 844, 'light', true, ['AgNO3', 'KI']],
    ]) {
      const page = await browser.newPage({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 });
      await page.addInitScript({ path: require('node:path').join(__dirname, 'test-fill.js') });
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(() => { localStorage.clear(); localStorage.setItem('mebi_hide_welcome_modal', 'true'); });
      await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'networkidle' });
      await page.evaluate(t => document.documentElement.setAttribute('data-theme', t), theme);
      await page.waitForFunction(() => window.TepkimeArenasi && window.LabScene);
      const d = (a, arg) => page.evaluate(([a, arg]) => TepkimeArenasi.dispatch(a, arg), [a, arg]);
      await d('goPool', 'fromMenu'); for (const id of pair) await d('clickReagent', id);
      await page.waitForFunction(() => !TepkimeArenasi.state.isFilling); await d('startExperiment');
      await page.evaluate(() => { MebiTestFill.fill(); TepkimeArenasi.dispatch('savePrediction'); }); await page.waitForTimeout(300);
      await d('beginExperiment'); await page.waitForTimeout(900);
      const t0 = await page.evaluate(() => Math.round(TepkimeArenasi.state.activeReaction.tempInit * 10) / 10);

      // 1 · before pouring: the bench panel shows no value, the pour is closed, even when called directly
      const bench = await page.textContent('.experiment-temperature');
      assert(!bench.includes(num(t0) + ' °C'), name + ': the bench panel does not print the thermometer value');
      assert(await page.locator('.masa-eylem [data-action="triggerPour"]').isDisabled(), name + ': pour closed before the reading');
      await d('triggerPour'); await page.waitForTimeout(200);
      assert.equal(await page.evaluate(() => TepkimeArenasi.state.labStep), 'ready', name + ': triggerPour does nothing before the reading');
      assert.equal(await page.evaluate(() => MebiExperiment.startManual(TepkimeArenasi.state)), false, name + ': dragging cannot start either');
      await page.screenshot({ path: path.join(output, name + '-1-ilk.png') });

      // 2 · a reading off by more than 0,5 °C is refused without giving the value; text is refused too
      await page.fill('#tempRead-initial', num(t0 + 0.8)); await page.click('.experiment-temperature .temp-read-save'); await page.waitForTimeout(200);
      const msg = await page.textContent('#tempRead-initial-msg');
      assert.match(msg, /yeniden bak/, name + ': wrong reading asks to look again');
      assert(!msg.includes(num(t0)), name + ': the right value is not given away');
      assert.equal(await page.getAttribute('#tempRead-initial', 'aria-invalid'), 'true', name + ': field marked invalid');
      await page.fill('#tempRead-initial', 'yirmi'); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
      assert.match(await page.textContent('#tempRead-initial-msg'), /sayı olarak/, name + ': text is not a reading');
      for (let i = 0; i < 2; i++) { await page.fill('#tempRead-initial', num(t0 - 2)); await page.keyboard.press('Enter'); await page.waitForTimeout(150); }
      assert.match(await page.textContent('#tempRead-initial-msg'), /İpucu/, name + ': after three misses a hint (not the value)');
      await page.screenshot({ path: path.join(output, name + '-2-hata.png') });

      // 3 · 0,2 °C off is refused (reading tolerance 0,1 °C); within 0,1 °C it is kept as typed and the pour opens
      await page.fill('#tempRead-initial', num(t0 + 0.2)); await page.keyboard.press('Enter'); await page.waitForTimeout(150);
      assert(await page.locator('.masa-eylem [data-action="triggerPour"]').isDisabled(), name + ': 0,2 °C off is not a reading');
      await page.fill('#tempRead-initial', num(t0 - 0.1)); await page.keyboard.press('Enter'); await page.waitForTimeout(250);
      assert(!(await page.locator('.masa-eylem [data-action="triggerPour"]').isDisabled()), name + ': pour opens');
      assert.match(await page.textContent('.experiment-temperature'), new RegExp(num(t0 - 0.1)), name + ': bench panel shows the student reading');
      await page.screenshot({ path: path.join(output, name + '-3-kaydedildi.png') });

      // 4 · pour (with the safety check), change stops: the bench stays, the card waits for the final reading
      await page.click('.masa-eylem [data-action="triggerPour"]');
      const all = page.locator('[data-action="toggleAllSafetyChecks"]');
      await all.waitFor({ timeout: 5000 }); await all.click(); await page.click('#experimentSafetyAccept');
      await page.waitForFunction(() => TepkimeArenasi.state.labStep === 'observed', null, { timeout: 30000 }); await page.waitForTimeout(800);
      assert(await page.locator('#tempRead-final').isVisible(), name + ': final reading step at the bench');
      assert.equal(await page.locator('#saveAndProceedButton, .observation-matrix, #observationNote').count(), 0, name + ': the observation form stays closed until the final reading');
      assert.equal(await page.locator('.masa-yan .deney-son-okuma').count(), 1, name + ': the panel says where to write the final reading');
      assert.match(await page.textContent('[data-experiment-status]'), /Son okuma bekleniyor/, name + ': the bench is not called finished yet');
      await page.locator('.masa-eylem .mebi-btn-primary').click(); assert.equal(await page.evaluate(() => document.activeElement.id), 'tempRead-final', name + ': the main button leads to the reading field');
      await page.screenshot({ path: path.join(output, name + '-4-son.png') });
      const t1 = await page.evaluate(() => Math.round(TepkimeArenasi.state.currentTemp * 10) / 10);
      await page.fill('#tempRead-final', num(t1 + 0.1)); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
      assert(!(await page.locator('#saveAndProceedButton').isDisabled()), name + ': saving opens after the final reading');
      assert(await page.locator('.observation-matrix').isVisible(), name + ': the observation form opens after the final reading'); assert.equal(await page.locator('.deney-son-okuma').count(), 0);

      // 5 · the card and the record use the student's readings
      // Work desk: the readings stay in the Ölçüm alanı beside the Gözlem alanı.
      const card = await page.textContent('.masa-sol .experiment-read-cells');
      const dT = Math.round(((t1 + 0.1) - (t0 - 0.1)) * 10) / 10;
      assert(card.includes(num(t0 - 0.1)) && card.includes(num(t1 + 0.1)), name + ': card shows both readings');
      assert(card.includes((dT > 0 ? '+' : dT < 0 ? '−' : '') + num(Math.abs(dT))), name + ': ΔT from the readings');
      await page.screenshot({ path: path.join(output, name + '-5-kart.png') });
      await page.evaluate(() => MebiTestFill.fill()); await d('saveObservationAndProceed');
      await page.waitForFunction(() => TepkimeArenasi.state.observation.tab === 'compare' && !TepkimeArenasi.state.saveTransition);
      const rec = await page.evaluate(() => TepkimeArenasi.state.observation.record.temperature);
      assert.equal(rec.read.initial, Math.round((t0 - 0.1) * 10) / 10, name + ': record keeps the initial reading');
      assert.equal(rec.read.final, Math.round((t1 + 0.1) * 10) / 10, name + ': record keeps the final reading');
      assert.equal(rec.read.tries.initial, 6, name + ': record counts the attempts');
      assert(Math.abs(rec.final - t1) < 0.05 && Math.abs(rec.initial - t0) < 0.05, name + ': the simulation values stay for the scientific observation');

      // 6 · restart clears the readings
      await d('restartExperiment'); await page.waitForTimeout(400);
      assert(await page.locator('.masa-eylem [data-action="triggerPour"]').isDisabled(), name + ': restart asks for a new reading');
      assert.deepEqual(errors, [], name + ': no page errors');
      await page.close();
    }
    console.log('verify-temperature-reading-browser: ok');
  } finally {
    await browser.close(); server.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
