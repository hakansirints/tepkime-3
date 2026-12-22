/* The laboratory without WebGL (js/flat-renderer.js): the same experiment, drawn from pictures.
   Four screens each carry one pair from the first temperature to the model, with 3D switched off.
   FLAT_SHOTS=<folder> keeps screenshots; FLAT_3D=1 runs the same steps with the 3D scene for comparison. */
const path = require('node:path'), os = require('node:os'), fs = require('node:fs'), assert = require('node:assert/strict');
let pw; try { pw = require('playwright'); } catch { pw = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const root = path.resolve(__dirname, '..'), shots = process.env.FLAT_SHOTS, real = process.env.FLAT_3D === '1';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' };
const runs = [
  { name: 'masa', w: 1440, h: 810, pair: ['HCl', 'NaHCO3'], gas: true },
  { name: 'dikey', w: 390, h: 780, pair: ['NaOH', 'Cu(NO3)2'], ppt: true },
  { name: 'yatay', w: 844, h: 390, pair: ['NH3', 'AgNO3'] },
  { name: 'tablet', w: 820, h: 1180, pair: ['KI', 'Pb(NO3)2'], ppt: true, dark: true }
];
(async () => {
  const server = require('node:http').createServer((req, res) => {
    const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname));
    fs.readFile(file, (err, body) => { res.writeHead(err ? 404 : 200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' }); res.end(body); });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); server.unref();
  const browser = await pw.chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', args: real ? ['--enable-webgl', '--ignore-gpu-blocklist'] : [] });
  const results = await Promise.allSettled(runs.map(async run => {
    const phone = run.w < 1000, context = await browser.newContext({ viewport: { width: run.w, height: run.h }, hasTouch: phone, isMobile: phone });
    const page = await context.newPage(), errors = [], missing = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (r.status() >= 400 && /lab-flat|flat-renderer/.test(r.url())) missing.push(r.url()); });
    await page.addInitScript({ path: path.join(__dirname, 'test-fill.js') });
    await page.addInitScript(([real, dark]) => {
      localStorage.setItem('mebi_hide_welcome_modal', 'true'); if (dark) localStorage.setItem('mebi_theme', 'dark');
      if (real) return;
      for (const C of [HTMLCanvasElement, window.OffscreenCanvas]) { if (!C) continue; const get = C.prototype.getContext; C.prototype.getContext = function (t) { return /webgl|webgpu/i.test(t) ? null : get.apply(this, arguments); }; }
    }, [real, !!run.dark]);
    await page.goto('http://127.0.0.1:' + server.address().port + '/index.html');
    await page.waitForFunction(() => window.TepkimeArenasi && window.LabScene && window.MebiTestFill && window.MebiExplanationModel, null, { timeout: 20000 });
    if (run.dark) await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    let n = 0;
    const shot = async (wait = 350) => { await page.waitForTimeout(wait); n++; if (shots) { fs.mkdirSync(shots, { recursive: true }); await page.screenshot({ path: path.join(shots, run.name + '-' + (real ? '3b' : 'duz') + '-' + String(n).padStart(2, '0') + '.png') }); } };
    const go = (action, value) => page.evaluate(([a, v]) => { TepkimeArenasi.dispatch(a, v); }, [action, value]);
    // Average colour just above the bottom of beaker 1, read from the scene's own canvas.
    const sample = () => page.evaluate(() => {
      const c = document.querySelector('#labWorld canvas'), b = LabScene.getCameraFraming().beakers[0], q = c.width / innerWidth;
      const d = c.getContext('2d').getImageData((b.left + (b.right - b.left) * .4) * q, (b.bottom - (b.bottom - b.top) * .3) * q, 8, 8).data, s = [0, 0, 0];
      for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) s[k] += d[i + k] / 64; return s.map(Math.round);
    });
    const frame = () => page.evaluate(() => { const s = document.querySelector('.masa[data-sahne="true"] .masa-sahne').getBoundingClientRect(), b = LabScene.getCameraFraming().beakers; return { s: { l: s.left, r: s.right, t: s.top, b: s.bottom }, b }; });
    const lcd = () => page.evaluate(() => [...document.querySelectorAll('.temp-read-lcd canvas')].every(c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some(x => x)));
    const read = async which => {
      assert(await lcd(), 'canlı gösterge boş: ' + which);
      const value = await page.evaluate(w => { const r = TepkimeArenasi.state.activeReaction; return (w === 'initial' ? r.tempInit : r.tempFinal).toFixed(1).replace('.', ','); }, which);
      const box = page.locator('#tempRead-' + which + ':visible, #tempRead-' + which + ' input:visible').first(); await box.fill(value); await box.press('Enter');
    };
    if (!real) assert(await page.evaluate(() => LabScene.flat === true && LabScene.available && document.body.classList.contains('lab-3d-active')), 'düz çizim devreye girmedi');
    await shot(600);
    await go('goPool'); await go('clickReagent', run.pair[0]); await go('clickReagent', run.pair[1]); await go('closeSafetyNotice');
    await page.waitForFunction(() => !TepkimeArenasi.state.isFilling); await go('startExperiment');
    await page.evaluate(() => { MebiTestFill.fill(); TepkimeArenasi.dispatch('savePrediction'); TepkimeArenasi.dispatch('beginExperiment'); });
    await shot(900);
    const f = await frame();
    for (const b of f.b) assert(b.left >= f.s.l - 2 && b.right <= f.s.r + 2 && b.top >= f.s.t - 2 && b.bottom <= f.s.b + 2, 'beher sahne dışında ' + JSON.stringify(f));
    assert.equal(await page.locator('.lab-2d-note:visible, #labCameraTools:visible').count(), real ? await page.locator('#labCameraTools:visible').count() : 0, 'eski yedek görünüm ya da kamera düğmeleri açık');
    await read('initial'); const before = real ? null : await sample();
    await page.waitForTimeout(900); await go('triggerPour'); await go('toggleAllSafetyChecks'); await go('acceptExperimentSafety');
    await shot(2400); await shot(900);
    await page.waitForFunction(() => TepkimeArenasi.state.labStep === 'observed', null, { timeout: 30000 });
    await shot(500);
    if (!real) {
      const after = await sample(), fx = await page.evaluate(() => LabScene.getTransferPose().effects);
      if (run.ppt) { assert(fx.snapshot.ppt.formed > 0, 'çökelti yok'); assert(Math.max(...after.map((x, i) => Math.abs(x - before[i]))) > 25, 'beherde renk değişmedi ' + before + ' → ' + after); }
      if (run.gas) assert(fx.gas.spawned > 5, 'kabarcık yok');
    }
    await read('final'); await shot(900);
    await page.evaluate(() => { MebiTestFill.fill(); TepkimeArenasi.dispatch('saveObservationAndProceed'); });
    await page.waitForFunction(() => MebiObservation.get(TepkimeArenasi.state).record, null, { timeout: 5000 }); await page.waitForTimeout(700);
    await page.evaluate(() => { MebiTestFill.fill(); TepkimeArenasi.dispatch('toCard'); });
    await page.waitForFunction(() => TepkimeArenasi.state.screen === 'card', null, { timeout: 5000 });
    await go('reviewExplanationExperiment'); await shot(3000);
    const replay = await page.evaluate(() => LabScene.getReplayState()); assert(replay && replay.elapsed > 1, 'yeniden izleme ilerlemiyor');
    await go('closeExplanationReview').catch(() => {});
    await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /Açıklamaya dön|Açıklamana dön/i.test(x.textContent) && x.getClientRects().length); if (b) b.click(); }); await page.waitForTimeout(500);
    await go('openParticleInspection', 'after'); await page.waitForTimeout(1500);
    assert(await page.evaluate(() => !!LabScene.getParticleState()), 'tanecik sayfası açılmadı'); await shot(600);
    await go('closeParticleInspection'); await page.waitForTimeout(400);
    await page.evaluate(() => { MebiTestFill.fill(); MebiExplanation.save(TepkimeArenasi.state); TepkimeArenasi.dispatch('toModel'); });
    assert.equal(await page.evaluate(() => TepkimeArenasi.state.screen), 'model'); await shot();
    assert.deepEqual(errors, []); assert.deepEqual(missing, []);
    await context.close(); return run.name;
  }));
  await browser.close(); server.close();
  const failed = results.map((r, i) => r.status === 'rejected' ? runs[i].name + ': ' + (r.reason.stack || r.reason).slice(0, 600) : null).filter(Boolean);
  if (failed.length) { console.error(failed.join('\n')); console.error('verify-duz-laboratuvar: FAIL'); process.exit(1); }
  console.log('verify-duz-laboratuvar: PASS');
})().catch(e => { console.error(e); process.exit(1); });
