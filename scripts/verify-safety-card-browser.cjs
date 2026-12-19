// Pair-specific safety card in the reagent pool: centred card on desktop, bottom sheet on phones.
// Opens once per pair, fits without scrolling, closes with "Anladım" / Escape, and the chip reopens it.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http'), assert = require('node:assert/strict');
let pw; try { pw = require('playwright'); } catch { pw = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const root = path.resolve(__dirname, '..'), output = path.join(root, 'artifacts', 'guvenlik-karti'); fs.mkdirSync(output, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };

(async () => {
  const server = http.createServer((req, res) => {
    const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, body) => { res.writeHead(err ? 404 : 200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(err ? 'not found' : body); });
  });
  const port = await new Promise(r => server.listen(0, '127.0.0.1', () => r(server.address().port)));
  const browser = await pw.chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
  const shots = [];
  try {
    for (const [name, width, height, pair, theme, mobile] of [
      ['masaustu-kursun', 1318, 673, ['KI', 'Pb(NO3)2'], 'light', false],
      ['masaustu-klor-koyu', 1318, 673, ['H2O2', 'HCl'], 'dark', false],
      // Touch devices open the pool only in landscape (portrait shows the rotate prompt).
      ['mobil-yatay-667x375-kursun', 667, 375, ['KI', 'Pb(NO3)2'], 'light', true],
      ['mobil-yatay-667x375-klor', 667, 375, ['H2O2', 'HCl'], 'light', true],
      ['mobil-yatay-568x320-kursun', 568, 320, ['KI', 'Pb(NO3)2'], 'light', true],
      ['mobil-yatay-844x390-kursun-koyu', 844, 390, ['KI', 'Pb(NO3)2'], 'dark', true],
    ]) {
      const page = await browser.newPage({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 });
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(t => { localStorage.setItem('mebi_hide_welcome_modal', 'true'); localStorage.setItem('mebi_theme', t); }, theme);
      await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'networkidle' });
      await page.evaluate(t => { document.documentElement.setAttribute('data-theme', t); TepkimeArenasi.dispatch('goPool'); }, theme);
      for (const id of pair) await page.click(`.reagent-gallery-card[data-arg="${id}"]`);
      const dialog = page.locator('#safetyNoticeDialog');
      await dialog.waitFor({ state: 'visible' });
      await page.waitForTimeout(350);
      const fit = await page.evaluate(() => {
        const d = document.getElementById('safetyNoticeDialog'), r = d.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, vh: innerHeight, vw: innerWidth, scroll: d.scrollHeight > d.clientHeight + 1, focus: document.activeElement.className, modal: d.matches(':modal') };
      });
      assert(fit.modal, name + ': opened as a modal');
      assert(!fit.scroll, name + ': card fits without scrolling');
      assert(fit.top >= 0 && fit.bottom <= fit.vh + 1 && fit.left >= -1 && fit.right <= fit.vw + 1, name + ': inside the viewport ' + JSON.stringify(fit));
      assert.equal(fit.focus, 'safety-sheet-ok', name + ': focus on "Anladım"');
      if (height <= 560) assert(Math.abs(fit.bottom - fit.vh) < 2, name + ': bottom sheet anchored to the bottom');
      await page.screenshot({ path: path.join(output, name + '.png') }); shots.push(name);
      // Focus stays inside, Escape closes, chip reopens, "Anladım" closes and the pair stays seen.
      await page.keyboard.press('Tab');
      assert(await page.evaluate(() => document.getElementById('safetyNoticeDialog').contains(document.activeElement)), name + ': focus trapped');
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'detached' });
      // Telefonda not kapanınca "Seçimin" paneli kendiliğinden açılır ve odak onun içine gider; masada çipe döner.
      if (await page.evaluate(() => document.documentElement.hasAttribute('data-cekmece'))) {
        assert(await page.evaluate(() => document.getElementById('masaYan').contains(document.activeElement)), name + ': focus moves into the opened Seçimin panel');
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.documentElement.hasAttribute('data-cekmece'));
      } else {
        assert.equal(await page.evaluate(() => document.activeElement.classList.contains('gallery-safety-chip')), true, name + ': focus returns to the chip');
      }
      await page.click('.gallery-safety-chip:visible');
      await dialog.waitFor({ state: 'visible' });
      await page.click('.safety-sheet-ok');
      await dialog.waitFor({ state: 'detached' });
      if (name === 'mobil-yatay-667x375-kursun' || name === 'masaustu-kursun') { await page.screenshot({ path: path.join(output, name + '-rozet.png') }); shots.push(name + '-rozet'); }
      await page.click(`.reagent-gallery-card[data-arg="${pair[1]}"]`); await page.click(`.reagent-gallery-card[data-arg="${pair[1]}"]`);
      assert.equal(await dialog.count(), 0, name + ': a seen pair does not reopen by itself');
      assert.deepEqual(errors, [], name + ': no page errors');
      await page.close();
    }
  } finally { await browser.close(); server.close(); }
  console.log(JSON.stringify({ passed: true, output, shots }));
})().catch(e => { console.error(e); process.exit(1); });
