// Laboratory log (collection): card grid + detail panel on desktop, detail page with "← Günlük" on phones,
// "Modelimi gör" shows the saved model and "Deneyi tekrar aç" restarts the same pair.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const os = require('node:os');
let playwright;
try { playwright = require('playwright'); } catch { playwright = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const { chromium } = playwright;

const root = path.resolve(__dirname, '..');
const server = http.createServer((req, res) => {
  const file = path.join(root, req.url === '/' ? 'index.html' : decodeURIComponent(req.url.split('?')[0]));
  if (!fs.existsSync(file)) { res.writeHead(404); return res.end('Not found'); }
  const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'text/plain' });
  fs.createReadStream(file).pipe(res);
});

async function openLog(browser, port, viewport, mobile) {
  const page = await browser.newPage({ viewport, isMobile: mobile, hasTouch: mobile });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem('mebi_hide_welcome_modal', 'true'));
  await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.TepkimeArenasi && window.MebiData && window.MebiModel);
  const ids = await page.evaluate(() => {
    const S = TepkimeArenasi.state, R = MebiData.REAGENTS;
    // Pick a pair that reacts with a net ionic equation and one that does not react.
    let react = null, none = null;
    for (let i = 0; i < R.length && !(react && none); i++) for (let j = i + 1; j < R.length; j++) {
      let rx = null; try { rx = MebiData.getReaction(R[i].id, R[j].id, null); } catch (e) {}
      if (!rx) continue;
      if (!react && rx.typeCategory !== 'none' && rx.netIonic) react = [R[i], R[j]];
      else if (!none && rx.typeCategory === 'none') none = [R[i], R[j]];
      if (react && none) break;
    }
    const entry = (p, model) => ({ r1: p[0].f, r2: p[1].f, pair: [p[0].id, p[1].id].sort().join('|'), first: p[1].id, type: 'x', eq: 'Katyon: A⁺ · Anyon: B⁻', reaction: true, model });
    S.collection = [
      entry(react, { type: 'particle-relationships', equationText: 'A⁺ + B⁻ → AB', savedAt: '2026-11-30T10:00:00Z' }),
      // An older entry without equationText: the readable equation is rebuilt from the stored terms.
      entry(none, { type: 'particle-relationships', equation: { reactants: [{ kind: 'Na+', coeff: 2 }], products: [{ kind: 'Cl-', coeff: 1 }] } })
    ];
    TepkimeArenasi.dispatch('goCollection');
    return { react: [react[1].id, react[0].id] };
  });
  await page.waitForSelector('.collection-shell.is-log');
  return { page, errors, ids };
}

const visible = (page, sel) => page.evaluate(s => { const el = document.querySelector(s); if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; }, sel);

async function run() {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.EDGE_BINARY || (process.platform === 'win32' ? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' : undefined) });
  try {
    // Desktop: grid + side panel.
    const d = await openLog(browser, port, { width: 1320, height: 746 }, false);
    assert.equal(await d.page.locator('.collection-card').count(), 2, 'both entries listed');
    assert.ok(await visible(d.page, '.collection-detail-empty'), 'empty detail prompt before a selection');
    await d.page.locator('.collection-card').first().click();
    assert.ok(await visible(d.page, '.collection-list'), 'desktop keeps the grid beside the detail');
    assert.ok(await visible(d.page, '.collection-detail-formula'), 'detail panel shows the formula');
    assert.equal(await visible(d.page, '.collection-back'), false, 'no back button on desktop');
    assert.match(await d.page.locator('.collection-detail-body').innerText(), /Net iyon denklemi/, 'summary shows the net ionic equation');
    assert.equal(await d.page.locator('.collection-card.is-selected').count(), 1, 'selected card marked');
    await d.page.click('.collection-detail [data-action="toggleCollectionModel"]');
    const model = await d.page.locator('.collection-model-col.is-mine').innerText();
    // Job 5 · A: a wide card a little narrower than the log card, summary beside the model.
    const widths = await d.page.evaluate(() => [document.querySelector('.collection-model-dialog').getBoundingClientRect().width, document.querySelector('.collection-shell').getBoundingClientRect().width]);
    assert(widths[0] > widths[1] * 0.8 && widths[0] < widths[1], 'wide card is close to the log width: ' + widths);
    assert.match(await d.page.locator('.collection-model-col').first().innerText(), /Net iyon denklemi/, 'summary beside the model');
    assert.match(model, /Katyon/, 'model view lists the saved roles');
    assert.match(model, /A⁺ \+ B⁻ → AB/, 'model view shows the saved equation');
    await d.page.keyboard.press('Escape'); assert.equal(await d.page.locator('.collection-model-dialog').count(), 0, 'Escape closes the wide card');
    // Older entry: equation rebuilt from terms.
    await d.page.locator('.collection-card').nth(1).click();
    await d.page.click('.collection-detail [data-action="toggleCollectionModel"]');
    assert.match(await d.page.locator('.collection-model-eq').innerText(), /→/, 'older entries get a readable equation'); await d.page.click('.collection-model-foot [data-action="toggleCollectionModel"]');
    // Replay the first experiment.
    await d.page.locator('.collection-card').first().click();
    await d.page.click('.collection-detail [data-action="replayCollectionEntry"]');
    const after = await d.page.evaluate(() => ({ screen: TepkimeArenasi.state.screen, s1: TepkimeArenasi.state.selectedSlot1, s2: TepkimeArenasi.state.selectedSlot2 }));
    assert.notEqual(after.screen, 'collection', 'replay leaves the log');
    assert.deepEqual([after.s1, after.s2], d.ids.react, 'replay restores the pair in the order it was poured');
    assert.deepEqual(d.errors, [], 'no page errors on desktop');
    await d.page.close();

    // Phone landscape: the detail replaces the grid; "← Günlük" goes back.
    const m = await openLog(browser, port, { width: 667, height: 375 }, true);
    assert.ok(await visible(m.page, '.collection-list'), 'phone shows the grid first');
    assert.equal(await visible(m.page, '.collection-detail'), false, 'phone hides the detail until a card is chosen');
    await m.page.locator('.collection-card').first().click();
    assert.equal(await visible(m.page, '.collection-list'), false, 'phone hides the grid on the detail page');
    assert.ok(await visible(m.page, '.collection-back'), 'phone shows "← Günlük"');
    assert.ok(await visible(m.page, '.collection-detail [data-action="replayCollectionEntry"]'), 'actions visible on the phone');
    await m.page.click('.collection-back');
    assert.ok(await visible(m.page, '.collection-list'), 'back returns to the grid');
    assert.equal(await m.page.evaluate(() => TepkimeArenasi.state.collectionSelected), null);
    assert.deepEqual(m.errors, [], 'no page errors on the phone');
    await m.page.close();
    console.log('verify-collection-log: OK');
  } finally {
    await browser.close();
    server.close();
  }
}
run().catch(e => { console.error(e); process.exitCode = 1; server.close(); });
