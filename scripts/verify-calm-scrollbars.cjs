// Rail capsule scrollbars (Model 2) + edge shades:
// the rail sits in a strip reserved beside the content (padding-right ≥ rail width), so it never
// covers the content; it is always visible (desktop 14px, touch 16px) and wakes wider on scroll;
// text-box rails appear only while focused; the "↓ Devamı" chip sits in the card's footer bar.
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
    pad: parseFloat(getComputedStyle(el).paddingRight), active: !!rail && rail.hasAttribute('data-active'), bottom: r.bottom,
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

      // A card-level scroller: visible at rest, in its own strip, awake while scrolling, shaded where content continues.
      const card = s.filter(e => e.tag !== 'TEXTAREA' && e.shown && e.over > 12 && e.h >= 120)[0];
      assert(card, 'a long card scroller has a rail ' + JSON.stringify(s));
      assert.equal(card.opacity, 1, 'rail visible at rest'); assert(!card.active, 'rail at rest');
      assert(card.pad >= 14, 'a 14px strip is reserved for the rail ' + card.pad);
      assert(card.railWidth === 14, 'desktop rail 14px');
      assert.equal(card.edge, 'bottom', 'only bottom fade at the top');
      await page.screenshot({ path: path.join(output, 'masaustu-sakin.png') });
      await page.evaluate(id => { document.getElementById(id).scrollTop = 8; }, card.id);
      await page.waitForTimeout(350);
      let c = (await page.evaluate(probe)).find(e => e.id === card.id);
      assert(c.active, 'rail wakes while scrolling'); assert.equal(c.edge, 'top bottom', 'both edges fade mid-way');
      await page.screenshot({ path: path.join(output, 'masaustu-kaydirirken.png') });
      await page.evaluate(id => { const el = document.getElementById(id); el.scrollTop = el.scrollHeight; }, card.id);
      await page.waitForTimeout(1700);
      c = (await page.evaluate(probe)).find(e => e.id === card.id);
      assert.equal(c.edge, 'top', 'only top fade at the end');
      assert(!c.active && c.opacity === 1, 'rail calms down after 1.2 s but stays visible');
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
      assert(idle.every(e => e.opacity === 1 && e.pe === 'auto' && e.railWidth === 16 && e.pad >= 16), 'touch rails visible at rest, in a 16px strip ' + tag + JSON.stringify(idle));
      const chips = await page.evaluate(() => Array.from(document.querySelectorAll('.capsule-more:not([hidden])')).map(b => ({ text: b.textContent, r: b.getBoundingClientRect().toJSON() })));
      const scrollerBottom = Math.min(...idle.filter(e => e.h >= 60).map(e => e.bottom));
      // Work desk (B system): the action bar carries the progress, so the chip only shows where it has free room.
      const desk = await page.evaluate(() => !!document.querySelector('#app > .masa'));
      assert((desk || chips.length >= 1) && chips.every(c => c.text === '↓ Devamı' && c.r.bottom <= height && c.r.top >= scrollerBottom), '"Devamı" chip in the footer, below the content ' + tag + JSON.stringify(chips));
      await page.screenshot({ path: path.join(output, 'mobil-' + tag + '-dinlenme.png') });
      const target = idle.find(e => e.top <= 4 && e.over > 24 && e.h >= 60);
      if (chips.length) await page.locator('.capsule-more:not([hidden])').first().tap();
      else await page.evaluate(() => { const el = document.querySelector('#app > .masa .masa-gorev-ic'); el.scrollBy(0, 120); });
      await page.waitForTimeout(250);
      s = await page.evaluate(probe);
      const moved = s.find(e => e.id === target.id);
      assert(moved.top > 4, 'the card scrolls ' + tag);
      assert(moved.active && moved.pe === 'auto', 'rail awake and draggable while scrolling ' + tag);
      if (moved.h >= 120) assert(moved.edge.includes('top'), 'top edge fades after scrolling ' + tag);
      await page.screenshot({ path: path.join(output, 'mobil-' + tag + '-kaydirirken.png') });
      await page.waitForTimeout(1700);
      s = await page.evaluate(probe);
      assert(!s.find(e => e.id === target.id).active && s.find(e => e.id === target.id).opacity === 1, 'rail calms down but stays visible ' + tag);
      assert.deepEqual(errors, [], tag);
      await ctx.close();
    }
    console.log(JSON.stringify({ passed: true, output }));
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
