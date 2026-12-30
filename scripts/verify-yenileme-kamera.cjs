// Phones: the camera stays put while a temperature is read and typed, and a tap on the thermometer zooms in and back.
// Reloads outside an experiment step: the reagent page and the notebook come back too, a new tab starts at the entrance.
// (The reload at every step of an experiment is checked in verify-basit-laboratuvar.cjs.)
const path = require('node:path'), os = require('node:os'), fs = require('node:fs'), assert = require('node:assert/strict');
let pw; try { pw = require('playwright'); } catch { pw = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const root = path.resolve(__dirname, '..'), enter = require('./student-inputs.cjs');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' };
(async () => {
  const server = require('node:http').createServer((req, res) => {
    const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname));
    fs.readFile(file, (err, body) => { res.writeHead(err ? 404 : 200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' }); res.end(body); });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); server.unref();
  const url = 'http://127.0.0.1:' + server.address().port + '/index.html';
  const browser = await pw.chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
  const open = async (context, errors) => {
    const page = await context.newPage(); page.setDefaultTimeout(90000); page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => localStorage.setItem('mebi_hide_welcome_modal', 'true')); await page.goto(url); await ready(page); return page;
  };
  const ready = page => page.waitForFunction(() => window.TepkimeArenasi && window.LabScene && window.LabScene.available, null, { timeout: 90000 });
  const go = (page, a, v) => page.evaluate(([a, v]) => { TepkimeArenasi.dispatch(a, v); }, [a, v]);
  const camera = async (name, width, height, keyboard) => {
    const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true }), errors = [], page = await open(context, errors);
    const see = () => page.evaluate(() => { const b = LabScene.getCameraFraming().beakers[0]; const o = document.documentElement.dataset.klavye === 'acik' ? visualViewport.offsetTop : 0; return [b.left, b.top - o, b.right - b.left].map(Math.round); });
    // Waits until the picture has come to rest (a busy computer draws the camera move late).
    const look = async () => { await page.waitForTimeout(1300); let last = await see(); for (let i = 0, still = 0; i < 20 && still < 2; i++) { await page.waitForTimeout(250); const now = await see(); still = now.join() === last.join() ? still + 1 : 0; last = now; } return last; };
    const same = (a, b, what) => assert(a.every((v, i) => Math.abs(v - b[i]) <= 2), name + ': ' + what + ' ' + JSON.stringify([a, b]));
    await go(page, 'goPool'); await go(page, 'clickReagent', 'HCl'); await go(page, 'clickReagent', 'NaOH'); await page.waitForFunction(() => !TepkimeArenasi.state.isFilling);
    await go(page, 'closeSafetyNotice'); await go(page, 'startExperiment'); await enter(page, 'prediction'); await go(page, 'savePrediction'); await go(page, 'beginExperiment');
    const read = async which => {
      const box = page.locator(`#tempRead-${which}:visible, #tempRead-${which} input:visible`).first(), start = await look();
      await box.click(); same(await look(), start, which + ' box focused');
      await page.evaluate(k => { Object.defineProperty(visualViewport, 'height', { configurable: true, get: () => innerHeight - k }); visualViewport.dispatchEvent(new Event('resize')); }, keyboard);
      const typing = await look(); assert.equal(await page.evaluate(() => document.documentElement.dataset.klavye), 'acik', name + ': keyboard layout'); same(typing, start, which + ' keyboard open');
      // Safari: the page itself gets shorter and the visible area is moved down; on the screen nothing may move.
      await page.evaluate(() => { const lab = document.getElementById('labWorld'); lab.style.bottom = 'auto'; lab.style.height = (innerHeight - 60) + 'px'; Object.defineProperty(visualViewport, 'offsetTop', { configurable: true, get: () => 30 }); window.dispatchEvent(new Event('resize')); visualViewport.dispatchEvent(new Event('scroll')); });
      same(await look(), start, which + ' Safari keyboard');
      await box.fill(await page.evaluate(() => TepkimeArenasi.state.currentTemp.toFixed(1).replace('.', ','))); await box.press('Enter');
      await page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); delete visualViewport.height; delete visualViewport.offsetTop; const lab = document.getElementById('labWorld'); lab.style.bottom = lab.style.height = ''; window.dispatchEvent(new Event('resize')); visualViewport.dispatchEvent(new Event('resize')); });
      if (which === 'initial') same(await look(), start, 'after saving ' + which);
      return start;
    };
    const first = await look(), tap = async () => { await page.touchscreen.tap(...await page.evaluate(() => { const b = LabScene.getCameraFraming().beakers[0], w = b.right - b.left; return [b.left - w * .5, b.bottom - w * .4]; })); return look(); };
    const near = await tap(); assert(near[2] > first[2] * 1.4, name + ': the tap zooms in ' + near); same(await tap(), first, 'the second tap goes back');
    // The centre button beside + and - also leaves the close view, also after zooming with them.
    const press = async which => { await page.locator('[data-lab-camera="' + which + '"]').tap(); return look(); };
    assert((await tap())[2] > first[2] * 1.4); same(await press('center'), first, 'the centre button goes back');
    await tap(); await press('in'); await press('out'); await press('out'); same(await press('center'), first, 'the centre button goes back after + and -');
    assert((await tap())[2] > first[2] * 1.4, name + ': a tap zooms in again'); same(await tap(), first, 'and back');
    await read('initial'); await look();
    await go(page, 'triggerPour'); await go(page, 'toggleAllSafetyChecks'); await go(page, 'acceptExperimentSafety');
    await page.waitForFunction(() => TepkimeArenasi.state.labStep === 'observed', null, { timeout: 90000 });
    const due = await read('final'); same(due, first, 'same frame before and after the pour');
    assert.deepEqual(errors, []); await context.close();
  };
  const reload = async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true }), errors = [], page = await open(context, errors);
    const state = () => page.evaluate(() => [TepkimeArenasi.state.screen, TepkimeArenasi.state.selectedSlot1, TepkimeArenasi.state.selectedSlot2]);
    const again = async () => { await page.reload(); await ready(page); await page.waitForTimeout(300); return state(); };
    assert.equal((await again())[0], 'menu', 'nothing begun: the entrance');
    await go(page, 'goCollection'); assert.equal((await again())[0], 'collection', 'the notebook');
    await go(page, 'goPool'); await go(page, 'clickReagent', 'HCl'); await page.waitForFunction(() => !TepkimeArenasi.state.isFilling);
    const pool = await state(); assert.equal(pool[0], 'pool'); assert.deepEqual(await again(), pool, 'the reagent page'); assert.deepEqual(await again(), pool, 'a second reload in a row');
    const other = await open(context, errors); assert.equal(await other.evaluate(() => TepkimeArenasi.state.screen), 'menu', 'a new tab starts at the entrance');
    assert.deepEqual(errors, []); await context.close();
  };
  // First visit upright: turning the phone, even in the middle of an experiment, does not open the guide.
  const turn = async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true }), errors = [], page = await context.newPage(); page.setDefaultTimeout(90000); page.on('pageerror', e => errors.push(e.message));
    await page.goto(url); await ready(page); await page.waitForTimeout(700); await go(page, 'goPool');
    const guide = () => page.evaluate(() => { const g = document.getElementById('welcomeModalTitle'); return !!g && !!g.closest('.is-active'); });
    for (const [width, height] of [[780, 390], [390, 780], [780, 390]]) { await page.setViewportSize({ width, height }); await page.evaluate(() => window.dispatchEvent(new Event('orientationchange'))); await page.waitForTimeout(800); assert.equal(await guide(), false, 'the guide opened at ' + width + 'x' + height); }
    await go(page, 'openGuideDrawer'); await page.waitForTimeout(400); assert.equal(await guide(), true, 'the guide still opens from its button');
    assert.deepEqual(errors, []); await context.close();
  };
  const results = await Promise.allSettled([turn(), camera('dikey', 390, 720, 290), camera('yatay', 844, 390, 200), reload()]);
  await browser.close(); server.close();
  const failed = results.filter(r => r.status === 'rejected').map(r => String(r.reason.stack || r.reason).slice(0, 900));
  if (failed.length) { console.error(failed.join('\n')); process.exit(1); }
  console.log('verify-yenileme-kamera: PASS');
})().catch(e => { console.error(e); process.exit(1); });
