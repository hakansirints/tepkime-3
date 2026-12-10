// Header + card as one unit. Desktop: the full header is always open (no collect button) and is the top band of
// the main card (same width, no gap). Phones: the strip (the same five steps, smaller) is always the band, and
// "Menü" opens the full header as a panel over the card with a scrim; nothing below moves. Side panels in the
// experiment step stay free-standing below the band.
const enterStudentInputs = require('./student-inputs.cjs');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert/strict');
let pw; try { pw = require('playwright'); } catch { pw = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const root = path.resolve(__dirname, '..'), output = path.join(root, 'artifacts', 'header-band'); fs.mkdirSync(output, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };

const probe = () => {
  const R = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, b: r.bottom, r: r.right }; };
  const shell = document.getElementById('mebiStageHeader'), strip = document.getElementById('mebiHeaderRecall'), card = document.querySelector('.is-header-attached');
  const open = shell && !shell.hidden, overlay = document.body.dataset.headerOverlay === 'true';
  return { attached: document.body.dataset.headerAttached === 'true', open, overlay, stripShown: !!strip && !strip.hidden,
    scrim: !!document.getElementById('mebiHeaderScrim'), collectButton: !!document.querySelector('#mebiStageHeader .mebi-stage-toggle'),
    // The open header's outline is the shell, except on phones where the shell is 0px and the stepper is the box.
    band: overlay ? R(strip) : open ? R(shell.getBoundingClientRect().height ? shell : shell.querySelector('.mebi-stepper')) : strip && !strip.hidden ? R(strip) : null,
    stripText: strip ? strip.getAttribute('aria-label') : '', stripSteps: strip ? strip.querySelectorAll('.mebi-strip-step').length : 0, card: card ? R(card) : null,
    cardRadius: card ? getComputedStyle(card).borderTopLeftRadius : null,
    chips: Array.from(document.querySelectorAll('.is-header-attached .learning-card-header .prediction-material')).map(R) };
};
const close = (a, b, msg) => assert(Math.abs(a - b) <= 1.5, msg + ' ' + a + ' vs ' + b);

(async () => {
  const server = require('node:http').createServer((req, res) => {
    const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, body) => { res.writeHead(err ? 404 : 200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(err ? 'not found' : body); });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const url = 'http://127.0.0.1:' + server.address().port + '/index.html';
  const browser = await pw.chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
  try {
    for (const [width, height, mobile] of [[1320, 746, false], [1024, 768, false], [667, 375, true], [568, 320, true]]) {
      const ctx = await browser.newContext({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 });
      const page = await ctx.newPage(), errors = [], tag = width + 'x' + height;
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(() => localStorage.setItem('mebi_hide_welcome_modal', 'true'));
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.LabScene?.available);
      const dispatch = (a, g) => page.evaluate(({ a, g }) => TepkimeArenasi.dispatch(a, g), { a, g });
      const settle = async () => { await page.waitForTimeout(450); return page.evaluate(probe); };
      const unit = (s, what) => {
        assert(s.attached && s.band && s.card, what + ': card attached ' + tag + ' ' + JSON.stringify(s));
        close(s.card.t, s.band.b, what + ': no gap between band and card ' + tag);
        close(s.card.l, s.band.l, what + ': same left edge ' + tag); close(s.card.w, s.band.w, what + ': same width ' + tag);
        assert.equal(s.cardRadius, '0px', what + ': square top corners ' + tag);
      };

      await dispatch('goPool');
      let s = await settle();
      assert.equal(s.open, !mobile, 'header open on desktop, collected on phones ' + tag);
      unit(s, 'pool');
      if (!mobile) assert.equal(s.collectButton, false, 'no collect button on desktop ' + tag);
      if (mobile) assert(/Adım 1\/5, Seç/.test(s.stripText) && s.stripSteps === 5 && s.band.b - s.band.t <= 38, 'strip shows the five steps ' + s.stripText);
      await dispatch('clickReagent', 'KI'); await dispatch('clickReagent', 'Pb(NO3)2');
      await page.evaluate(() => { TepkimeArenasi.state.safetyNoticeOpen = false; TepkimeArenasi.render(false); });
      await page.waitForFunction(() => !TepkimeArenasi.state.isFilling);
      await dispatch('startExperiment');
      s = await settle(); unit(s, 'predict');
      assert(s.chips.every(c => c.r <= s.card.r + .5), 'material chips stay inside the card ' + tag + JSON.stringify(s.chips));
      await page.screenshot({ path: path.join(output, tag + '-tahmin.png') });
      // Desktop: the toggle does nothing. Phone: Menü opens the panel over the card; the card does not move.
      const before = s.card;
      await dispatch('toggleStageHeader');
      s = await settle(); assert(s.open, 'header open after toggle ' + tag);
      assert.equal(s.overlay, mobile, 'panel only on phones ' + tag); assert.equal(s.scrim, mobile, 'scrim only with the panel ' + tag);
      unit(s, 'predict toggled'); close(s.card.t, before.t, 'card stays put ' + tag);
      if (mobile) {
        assert(s.stripShown && /Adım 2\/5, Tahmin/.test(s.stripText), 'strip stays under the panel ' + s.stripText);
        await page.screenshot({ path: path.join(output, tag + '-menu-acik.png') });
        await page.locator('#mebiHeaderScrim').click({ position: { x: 20, y: height - 20 } });
        s = await settle(); assert(!s.open && !s.scrim, 'scrim tap closes the panel ' + tag);
        await dispatch('toggleStageHeader'); await page.keyboard.press('Escape');
        s = await settle(); assert(!s.open, 'Esc closes the panel ' + tag);
      }

      await enterStudentInputs(page, 'prediction'); await dispatch('savePrediction'); await dispatch('beginExperiment');
      s = await settle();
      assert(!s.attached && s.band && s.open === !mobile && s.stripShown === mobile, 'experiment: header (desktop) or strip (phone), no attached card ' + tag);
      if (mobile) assert(/Adım 3\/5, Deney/.test(s.stripText), 'experiment strip text ' + s.stripText);
      const panels = await page.evaluate(() => Array.from(document.querySelectorAll('#app .bench-dock, #app .lab-experiment-heading, #app .lab-reagent-panel')).filter(e => e.getClientRects().length).map(e => e.getBoundingClientRect().top));
      assert(panels.length && panels.every(t => t >= s.band.b + 4), 'side panels sit below the strip ' + tag + ' ' + panels);
      await page.screenshot({ path: path.join(output, tag + '-deney.png') });

      await page.evaluate(() => { const st = TepkimeArenasi.state; st.labStep = 'observed'; st.poured = true; st.experiment.transfer = 1; st.currentTemp = st.activeReaction.tempFinal; MebiObservation.reset(st); TepkimeArenasi.render(false); });
      await enterStudentInputs(page, 'observation'); await dispatch('saveObservation'); await dispatch('setObservationTab', 'compare'); await dispatch('toCard');
      s = await settle(); unit(s, 'explanation');
      // Hidden-lab particle card is the full-width card under the band.
      await page.locator('[data-action="openParticleInspection"]').first().click();
      await page.waitForFunction(() => LabScene.getParticleState()?.renderer === '2d');
      // The card slides in (Web Animations); the band attaches it when the motion ends.
      await page.waitForTimeout(700); s = await settle();
      if (await page.evaluate(() => document.body.dataset.particleLab === 'hidden')) unit(s, 'particle card');
      await page.screenshot({ path: path.join(output, tag + '-tanecik.png') });
      assert.deepEqual(errors, [], tag);
      await ctx.close();
    }
    console.log(JSON.stringify({ passed: true, output }));
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
