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
  await page.waitForSelector('.masa[data-asama=\"gunluk\"]');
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
    assert.equal(await d.page.locator('.gunluk-pencere').count(), 0, 'no detail window before a selection');
    await d.page.locator('.collection-card').first().click();
    assert.ok(await visible(d.page, '.collection-list'), 'desktop keeps the grid beside the detail');
    assert.ok(await visible(d.page, '.collection-detail-formula'), 'detail panel shows the formula');
    assert.equal(await visible(d.page, '.collection-back'), false, 'no back button on desktop');
    assert.match(await d.page.locator('.collection-detail-body').innerText(), /Net iyon denklemi/, 'summary shows the net ionic equation');
    assert.equal(await d.page.locator('.collection-card.is-selected').count(), 1, 'selected card marked');
    await d.page.click('.gunluk-pencere [data-action="setCollectionTab"][data-arg="model"]');
    const model = await d.page.locator('.gp-ana').innerText();
    // Job 5 · A: a wide card a little narrower than the log card, summary beside the model.
    // The wide card opens over the whole desk, under the header bar.
    const widths = await d.page.evaluate(() => [document.querySelector('.gunluk-pencere-kutu').getBoundingClientRect().width, innerWidth]);
    assert(widths[0] > 700 && widths[0] <= 1080, 'wide card: ' + widths);
    assert.equal(await d.page.locator('.gp-sekme').count(), 2, 'Özet and Modelim tabs (no sibling: no Karşılaştır)');
    assert.match(model, /Katyon/, 'model view lists the saved roles');
    assert.match(model, /A⁺ \+ B⁻ → AB/, 'model view shows the saved equation');
    await d.page.keyboard.press('Escape'); assert.equal(await d.page.locator('.gunluk-pencere').count(), 0, 'Escape closes the detail window');
    // Older entry: equation rebuilt from terms.
    await d.page.locator('.collection-card').nth(1).click();
    await d.page.click('.gunluk-pencere [data-action="setCollectionTab"][data-arg="model"]');
    assert.match(await d.page.locator('.collection-model-eq').innerText(), /→/, 'older entries get a readable equation'); await d.page.click('.gp-kapat');
    // Replay the first experiment.
    await d.page.locator('.collection-card').first().click();
    await d.page.click('.gunluk-pencere [data-action="replayCollectionEntry"]');
    const after = await d.page.evaluate(() => ({ screen: TepkimeArenasi.state.screen, s1: TepkimeArenasi.state.selectedSlot1, s2: TepkimeArenasi.state.selectedSlot2 }));
    assert.notEqual(after.screen, 'collection', 'replay leaves the log');
    assert.deepEqual([after.s1, after.s2], d.ids.react, 'replay restores the pair in the order it was poured');
    // Title line: one line, opens on click, closes on an outside click and by itself after the reading time.
    const g = await openLog(browser, port, { width: 1760, height: 860 }, false), info = g.page.locator('.gunluk-bilgi');
    const open = () => info.getAttribute('aria-expanded'), high = async () => (await info.boundingBox()).height;
    assert.match(await info.innerText(), /^2 deney · Sınıflandırma ölçütü/); assert.equal(await g.page.locator('.collection-info').count(), 0);
    const line = await high(); assert(line <= 34, 'one line ' + line);
    const cardsAt = async () => (await g.page.locator('.collection-card').first().boundingBox()).y, y0 = await cardsAt();
    await info.click(); assert.equal(await open(), 'true'); assert(await high() > line * 2, 'opens downwards'); assert.equal(await cardsAt(), y0, 'cards do not move');
    await g.page.locator('h1.masa-baslik').click(); assert.equal(await open(), 'false', 'outside click closes');
    await g.page.clock.install(); await info.click(); await g.page.mouse.move(900, 700); await g.page.clock.runFor(10000); assert.equal(await open(), 'true', 'time to read');
    await g.page.clock.runFor(40000); assert.equal(await open(), 'false', 'closes by itself');
    // The pair name takes the colour of the reaction type, on the card and in the window, readable in both themes.
    await g.page.evaluate(() => {
      const S = TepkimeArenasi.state, R = MebiData.REAGENTS, seen = {};
      for (const a of R) for (const b of R) { if (a === b) continue; const rx = MebiData.getReaction(a.id, b.id, null); if (!rx) continue; const k = (rx.typeCategories && rx.typeCategories[0]) || rx.typeCategory; if (!seen[k]) seen[k] = { r1: a.f, r2: b.f, pair: [a.id, b.id].sort().join('|'), first: a.id, typeCategory: k, eq: 'x', reaction: true }; }
      const id = f => R.find(r => r.id === f); seen.complex = { r1: id('NH3').f, r2: id('Cu(NO3)2').f, pair: 'Cu(NO3)2|NH3', first: 'NH3', condition: 'excess', typeCategory: 'complex', eq: 'x', reaction: true };
      S.collection = Object.values(seen); S.collectionSelected = null; TepkimeArenasi.render(false);
    });
    const kinds = await g.page.locator('.collection-card').evaluateAll(els => els.map(e => e.dataset.tur)); assert.deepEqual([...kinds].sort(), ['acidbase', 'complex', 'none', 'ppt', 'redox']);
    const look = sel => g.page.locator(sel).first().evaluate(el => {
      const rgb = c => c.match(/[\d.]+/g).map(Number), lum = c => { const [r, g, b] = c.slice(0, 3).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
      const color = getComputedStyle(el).color; let p = el, bg = [255, 255, 255];
      while (p) { const c = rgb(getComputedStyle(p).backgroundColor); if (c.length === 3 || c[3] === 1) { bg = c; break; } p = p.parentElement; }
      const a = lum(rgb(color)), b = lum(bg); return { color, contrast: (Math.max(a, b) + .05) / (Math.min(a, b) + .05) };
    });
    for (const theme of ['light', 'dark']) {
      await g.page.evaluate(t => MebiUI.applyTheme(t), theme); const colours = new Set();
      for (let i = 0; i < kinds.length; i++) {
        const card = await look('.collection-card[data-tur="' + kinds[i] + '"] .collection-card-formula');
        await g.page.evaluate(n => TepkimeArenasi.dispatch('selectCollectionEntry', String(n)), i);
        const win = await look('.gp-kimlik .collection-detail-formula'); assert.equal(win.color, card.color, 'same colour in the window ' + kinds[i]);
        for (const x of [card, win]) assert(x.contrast >= 4.5, theme + ' ' + kinds[i] + ' ' + x.contrast);
        colours.add(card.color);
        const [n, h] = await Promise.all(['.gp-kimlik .collection-detail-num', '.gp-kimlik .collection-detail-formula'].map(q => g.page.locator(q).boundingBox()));
        assert(Math.abs(n.y + n.height / 2 - h.y - h.height / 2) < 4, 'number and pair on one line');
        assert.equal((await g.page.locator('.gp-kapat').innerText()).trim(), 'Kapat');
        await g.page.evaluate(() => TepkimeArenasi.dispatch('selectCollectionEntry', ''));
      }
      assert.equal(colours.size, 5, 'five types, five colours');
    }
    assert.deepEqual(g.errors, [], 'no page errors'); await g.page.close();
    assert.deepEqual(d.errors, [], 'no page errors on desktop');
    await d.page.close();

    // Phone landscape: the detail replaces the grid; "← Günlük" goes back.
    const m = await openLog(browser, port, { width: 667, height: 375 }, true);
    assert.ok(await visible(m.page, '.collection-list'), 'phone shows the grid first');
    const pencere = () => m.page.locator('.gunluk-pencere').count();
    assert.equal(await pencere(), 0, 'phone keeps the detail window closed until a card is chosen');
    await m.page.locator('.collection-card').first().click();
    assert.equal(await pencere(), 1, 'choosing a card opens the detail window');
    assert.ok(await visible(m.page, '.gp-kapat'), 'phone shows the close button');
    assert.ok(await visible(m.page, '.gunluk-pencere [data-action="replayCollectionEntry"]'), 'actions visible on the phone');
    await m.page.click('.gp-kapat');
    assert.equal(await pencere(), 0, 'close button closes the window');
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
