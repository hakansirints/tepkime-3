// Regression: the "Deney Masası Düzeneği" card must not grow/shrink while pouring.
// Live values use fixed decimals and the row label never wraps on desktop.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http');
const enterStudentInputs = require('./student-inputs.cjs');
let pw; try { pw = require('playwright'); } catch { pw = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const root = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };

(async () => {
  const server = http.createServer((req, res) => {
    const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, body) => { res.writeHead(err ? 404 : 200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(err ? 'not found' : body); });
  });
  const port = await new Promise(r => server.listen(0, '127.0.0.1', () => r(server.address().port)));
  const browser = await pw.chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
  let failed = false;
  try {
    for (const [vw, vh] of [[1318, 673], [1600, 900]]) {
      const page = await browser.newPage({ viewport: { width: vw, height: vh } });
      await page.addInitScript(() => localStorage.setItem('mebi_hide_welcome_modal', 'true'));
      await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.TepkimeArenasi && window.TepkimeArenasi.state);
      const dispatch = (action, arg) => page.evaluate(({ action, arg }) => window.TepkimeArenasi.dispatch(action, arg), { action, arg });
      await dispatch('goPool');
      await dispatch('clickReagent', 'H2O2');
      await dispatch('clickReagent', 'CaCl2');
      await page.waitForFunction(() => !window.TepkimeArenasi.state.isFilling);
      await dispatch('startExperiment');
      await enterStudentInputs(page, 'prediction');
      await dispatch('savePrediction');
      await dispatch('beginExperiment');
      await page.waitForSelector('[data-experiment-value="transferredMl"]', { timeout: 8000 });
      // Sample the card height on every frame while the transfer runs from 0 to 1.
      const samples = await page.evaluate(async () => {
        const S = window.TepkimeArenasi.state, E = window.MebiExperiment, out = [];
        const card = () => document.querySelector('.experiment-live-data');
        for (let i = 0; i <= 120; i++) {
          S.experiment.transfer = i / 120;
          E.paint(S);
          await new Promise(r => requestAnimationFrame(r));
          const c = card(), v = document.querySelector('[data-experiment-value="transferredMl"]');
          out.push({ h: c ? c.offsetHeight : 0, text: v ? v.parentElement.textContent : '' });
        }
        return out;
      });
      const heights = [...new Set(samples.map(s => s.h))], texts = [...new Set(samples.map(s => s.text))];
      console.log(`${vw}x${vh}: heights=${JSON.stringify(heights)} values=${texts.length} (e.g. ${texts.slice(0, 3).join(' | ')} … ${texts[texts.length - 1]})`);
      if (texts.length < 3) { console.log('  live values did not update; the check is not meaningful'); failed = true; }
      if (heights.length > 1) failed = true;
      await page.close();
    }
  } finally { await browser.close(); server.close(); }
  if (failed) process.exit(1);
  console.log('verify-experiment-card-stable: OK');
})().catch(e => { console.error(e); process.exit(1); });
