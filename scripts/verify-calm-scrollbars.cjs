// Calm capsule scrollbars (A) + edge fades (C):
// desktop rails rest at 35% and wake on scroll; text-box rails appear only while focused;
// long scrollers fade their edges where content continues; touch screens hide the 24px rail
// until the user scrolls and show a "↓ Devamı" chip before the first scroll.
const enterStudentInputs = require('./student-inputs.cjs');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert/strict');
let pw; try { pw = require('playwright'); } catch { pw = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const root = path.resolve(__dirname, '..'), output = path.join(root, 'artifacts', 'calm-scrollbars'); fs.mkdirSync(output, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };

// State of every capsule-railed element: its rail (if any), opacity, edge fades and chip.
const probe = () => Array.from(document.querySelectorAll('.mebi-capsule-scroller')).map(el => {
  const thumb = document.querySelector('.capsule-thumb[aria-controls="' + el.id + '"][aria-orientation="vertical"]'), rail = thumb && thumb.parentElement;
  const r = el.getBoundingClientRect();
  return { id: el.id, tag: el.tagName, field: !!rail && rail.hasAttribute('data-field'), shown: !!rail && !rail.hidden,
    opacity: rail && !rail.hidden ? +getComputedStyle(rail).opacity : null, pe: rail && !rail.hidden ? getComputedStyle(rail).pointerEvents : null,
    railWidth: rail && !rail.hidden ? rail.getBoundingClientRect().width : 0,
    edge: el.getAttribute('data-capsule-edge') || '', h: el.clientHeight, over: el.scrollHeight - el.clientHeight, top: el.scrollTop, visible: r.width > 0 && r.height > 0 };
});

(async () => {
  const server = require('node:http').createServer((req, res) => {
    const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, body) => { res.writeHead(err ? 404 : 200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(err ? 'not found' : body); });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + server.address().port + '/index.html';
  const browser = await pw.chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
  const toPrediction = async page => {
    const dispatch = (a, g) => page.evaluate(({ a, g }) => TepkimeArenasi.dispatch(a, g), { a, g });
    await dispatch('goPool');
    await dispatch('clickReagent', 'KI'); await dispatch('clickReagent', 'Pb(NO3)2');
    await page.evaluate(() => { TepkimeArenasi.state.safetyNoticeOpen = false; TepkimeArenasi.render(false); });
    await page.waitForFunction(() => !TepkimeArenasi.state.isFilling);
    await dispatch('startExperiment');
    await page.waitForTimeout(500);
  };
  try {
    // ---------- Desktop ----------
    {
      const page = await browser.newPage({ viewport: { width: 1100, height: 520 } }), errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(() => localStorage.setItem('mebi_hide_welcome_modal', 'true'));
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.LabScene?.available);
      await toPrediction(page);
      await page.mouse.move(2, 2);
      // Long text makes a reason box scroll; its rail must stay away until the box is focused.
      // Two-line reason boxes are too short for a rail anyway; give one the height of the explanation editor.
      await page.locator('.prediction-reason').first().evaluate(e => e.style.setProperty('height', '90px', 'important'));
      await page.locator('.prediction-reason').first().evaluate(e => e.style.setProperty('max-height', '90px', 'important'));
      await page.locator('.prediction-reason').first().fill('Uzun bir gerekçe satırı.\n'.repeat(12));
      await page.locator('.prediction-reason').first().blur(); await page.mouse.move(2, 2); await page.waitForTimeout(400);
      let s = await page.evaluate(probe);
      const fieldEntries = s.filter(e => e.tag === 'TEXTAREA' && e.over > 1);
      assert(fieldEntries.length >= 1, 'a reason box overflows ' + JSON.stringify(s));
      assert(fieldEntries.every(e => !e.shown), 'unfocused text-box rails are hidden');
      await page.locator('.prediction-reason').first().focus(); await page.waitForTimeout(300);
      s = await page.evaluate(probe);
      assert(s.some(e => e.tag === 'TEXTAREA' && e.shown && e.opacity === 1), 'focused text-box rail shows fully');
      await page.locator('.prediction-reason').first().blur(); await page.waitForTimeout(300);
      s = await page.evaluate(probe);
      assert(s.filter(e => e.tag === 'TEXTAREA').every(e => !e.shown), 'rail goes away on blur');

      // A card-level scroller: quiet at rest, awake while scrolling, fading where content continues.
      const card = s.filter(e => e.tag !== 'TEXTAREA' && e.shown && e.over > 12 && e.h >= 120)[0];
      assert(card, 'a long card scroller has a rail ' + JSON.stringify(s));
      assert(Math.abs(card.opacity - .35) < .02, 'rail rests at 35% ' + card.opacity);
      assert(card.railWidth === 14, 'desktop rail 14px');
      assert.equal(card.edge, 'bottom', 'only bottom fade at the top');
      await page.screenshot({ path: path.join(output, 'masaustu-sakin.png') });
      await page.evaluate(id => { document.getElementById(id).scrollTop = 8; }, card.id);
      await page.waitForTimeout(350);
      let c = (await page.evaluate(probe)).find(e => e.id === card.id);
      assert.equal(c.opacity, 1, 'rail wakes while scrolling'); assert.equal(c.edge, 'top bottom', 'both edges fade mid-way');
      await page.screenshot({ path: path.join(output, 'masaustu-kaydirirken.png') });
      await page.evaluate(id => { const el = document.getElementById(id); el.scrollTop = el.scrollHeight; }, card.id);
      await page.waitForTimeout(1700);
      c = (await page.evaluate(probe)).find(e => e.id === card.id);
      assert.equal(c.edge, 'top', 'only top fade at the end');
      assert(Math.abs(c.opacity - .35) < .02, 'rail calms down after 1.2 s ' + c.opacity);
      assert.equal(await page.locator('.capsule-more:not([hidden])').count(), 0, 'no "Devamı" chip on desktop');
      assert.deepEqual(errors, []);
      await page.close();
    }
    // ---------- Touch phone (landscape) ----------
    for (const [width, height] of [[667, 375], [568, 320]]) {
      const ctx = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
      const page = await ctx.newPage(), errors = [], tag = width + 'x' + height;
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(() => localStorage.setItem('mebi_hide_welcome_modal', 'true'));
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.LabScene?.available);
      await toPrediction(page);
      await page.waitForTimeout(400);
      let s = await page.evaluate(probe);
      const idle = s.filter(e => e.shown && !e.field);
      assert(idle.length >= 1, 'rails attached ' + tag);
      assert(idle.every(e => e.opacity === 0 && e.pe === 'none' && e.railWidth === 24), 'touch rails invisible and untouchable at rest ' + tag + JSON.stringify(idle));
      const chips = await page.evaluate(() => Array.from(document.querySelectorAll('.capsule-more:not([hidden])')).map(b => ({ text: b.textContent, r: b.getBoundingClientRect().toJSON() })));
      assert(chips.length >= 1 && chips.every(c => c.text === '↓ Devamı' && c.r.bottom <= height && c.r.top >= 0), '"Devamı" chip on a long card ' + tag + JSON.stringify(chips));
      await page.screenshot({ path: path.join(output, 'mobil-' + tag + '-dinlenme.png') });
      const target = idle.find(e => e.top <= 4 && e.over > 4 && e.h >= 160);
      await page.locator('.capsule-more:not([hidden])').first().tap();
      await page.waitForTimeout(250);
      s = await page.evaluate(probe);
      const moved = s.find(e => e.id === target.id);
      assert(moved.top > 4, 'chip scrolls the card ' + tag);
      assert(moved.opacity === 1 && moved.pe === 'auto', 'rail visible and draggable while scrolling ' + tag);
      assert(moved.edge.includes('top'), 'top edge fades after scrolling ' + tag);
      await page.screenshot({ path: path.join(output, 'mobil-' + tag + '-kaydirirken.png') });
      await page.waitForTimeout(1700);
      s = await page.evaluate(probe);
      assert.equal(s.find(e => e.id === target.id).opacity, 0, 'rail hides again ' + tag);
      assert.deepEqual(errors, [], tag);
      await ctx.close();
    }
    console.log(JSON.stringify({ passed: true, output }));
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
