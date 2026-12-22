/* Layout reference shots (development only; the site never loads this file).
   Walks one real experiment, Pb(NO₃)₂ + KI, through every stage at four sizes and saves a
   screenshot of each, so a layout change can be compared with the previous layout screen by screen.
   usage: node scripts/layout-shots.cjs <label>      → artifacts/duzen/<label>/<size>-<nn>-<stage>.png
   Also writes rects.json: overflow and the bounding boxes of the main regions per shot. */
const path = require('node:path'), os = require('node:os'), fs = require('node:fs'), http = require('node:http');
let pw; try { pw = require('playwright'); } catch { pw = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const enter = require('./student-inputs.cjs');
const root = path.resolve(__dirname, '..');
const label = process.argv[2] || 'referans';
const out = path.join(root, 'artifacts', 'duzen', label); fs.mkdirSync(out, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const SIZES = [
  ['masa', { viewport: { width: 1440, height: 900 } }],
  ['genis', { viewport: { width: 1920, height: 1080 } }],
  ['yatay', { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
  ['dikey', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
];
const only = (process.env.SIZES || '').split(',').filter(Boolean);

(async () => {
  const server = http.createServer((req, res) => { const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); } fs.readFile(file, (err, body) => { res.writeHead(err ? 404 : 200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(err ? '' : body); }); });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port + '/index.html';
  const browser = await pw.chromium.launch({ headless: true, executablePath: process.env.EDGE_BINARY || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
  const rects = {}, log = [];
  for (const [size, opts] of SIZES) {
    if (only.length && !only.includes(size)) continue;
    const ctx = await browser.newContext(opts), page = await ctx.newPage();
    await page.addInitScript({ path: require('node:path').join(__dirname, 'test-fill.js') });
    page.on('pageerror', e => log.push(size + ' pageerror ' + e.message));
    let n = 0;
    const shot = async (stage) => {
      await page.waitForTimeout(700);
      const name = size + '-' + String(++n).padStart(2, '0') + '-' + stage;
      await page.screenshot({ path: path.join(out, name + '.png') });
      rects[name] = await page.evaluate(() => {
        const r = (sel) => { const e = document.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return b.width ? [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)] : null; };
        return { scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight, w: innerWidth, h: innerHeight,
          header: r('.mebi-topbar, .topbar, header'), app: r('#app'), lab: r('#labWorld'), card: r('.mebi-card, .card-shell, .glass-card') };
      });
    };
    try {
      await page.addInitScript(() => { if (!sessionStorage.getItem('init')) { localStorage.clear(); sessionStorage.setItem('init', '1'); } localStorage.setItem('mebi_hide_welcome_modal', 'true'); });
      await page.goto(base, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.TepkimeArenasi && window.LabScene?.available && window.MebiTestFill, null, { timeout: 30000 });
      const d = (x, arg) => page.evaluate(([x, arg]) => TepkimeArenasi.dispatch(x, arg), [x, arg]);
      await shot('giris');
      await d('goPool'); await shot('secim-bos');
      await d('clickReagent', 'Pb(NO3)2'); await d('clickReagent', 'KI');
      await page.waitForFunction(() => !TepkimeArenasi.state.isFilling); await shot('guvenlik-notu');
      await d('closeSafetyNotice'); await shot('secim-secili');
      await d('startExperiment'); await shot('tahmin-bos');
      await enter(page, 'prediction'); await shot('tahmin-dolu');
      await d('savePrediction'); await d('beginExperiment'); await page.waitForTimeout(1200); await shot('deney-hazir');
      const t0 = await page.evaluate(() => TepkimeArenasi.state.currentTemp);
      await d('submitTemperatureReading', 'initial:' + Number(t0).toFixed(1).replace('.', ','));
      await page.evaluate(() => { const s = TepkimeArenasi.state; if (s.experiment) s.experiment.safetyChecks = (s.experiment.safetyChecks || []).map(() => true); });
      try { await d('toggleAllSafetyChecks'); } catch {}
      try { await d('acceptExperimentSafety'); } catch {}
      await d('triggerPour'); await page.waitForTimeout(300);
      try { await d('toggleAllSafetyChecks'); await d('acceptExperimentSafety'); await d('triggerPour'); } catch {}
      await page.waitForFunction(() => { const s = TepkimeArenasi.state; return s.poured && s.labStep !== 'pouring'; }, null, { timeout: 40000 });
      await page.waitForTimeout(8000); await shot('deney-dokuldu');
      await enter(page, 'observation'); await shot('gozlem');
      await d('saveObservation'); await page.waitForTimeout(400); await shot('gozlem-kaydedildi');
      await d('toCard'); await shot('acikla-bos');
      await enter(page, 'explanation'); await shot('acikla-dolu');
      await d('toModel'); await page.waitForFunction(() => TepkimeArenasi.state.screen === 'model'); await shot('model');
      await enter(page, 'model'); await shot('model-dolu');
      await page.click('#saveModelToEquationBtn'); await page.waitForFunction(() => TepkimeArenasi.state.particleModel.subView === 'equation');
      if (await page.locator('[data-action="closeModelHelpModal"]').count()) await d('closeModelHelpModal');
      await shot('denklem');
      await page.evaluate(() => MebiTestFill.fill()); await d('saveEquation'); await page.waitForTimeout(900); await shot('denklem-kaydedildi');
      try { await d('goCollection'); await shot('gunluk'); } catch (e) { log.push(size + ' gunluk: ' + e.message.split('\n')[0]); }
      log.push(size + ' ok, ' + n + ' shots');
    } catch (e) {
      log.push(size + ' FAIL after ' + n + ' shots: ' + e.message.split('\n')[0]);
      await page.screenshot({ path: path.join(out, size + '-hata.png') }).catch(() => {});
    }
    await ctx.close();
  }
  fs.writeFileSync(path.join(out, 'rects.json'), JSON.stringify(rects, null, 1));
  await browser.close(); server.close();
  console.log(log.join('\n'));
})();
