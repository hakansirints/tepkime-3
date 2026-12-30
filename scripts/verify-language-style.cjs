// Teacher review "Dil ve akıcılık": what the student reads keeps Turkish chemistry conventions.
// For every reaction pair the prediction, observation, scientific observation and explanation
// screens are read as rendered text and checked for: state symbols (k)/(s)/(g)/(suda) (no (aq)/(l)),
// sub/superscripts in formulas (no "H2O"), decimal comma (no "0.10"), sentence case in substance
// names, "tepken" (not "giren"), "üç boyutlu (3B)" (not "3 Boyutlu"/bare "3B"), complex ions by
// formula (not "Diammin…"), and a colour row naming the start and the end appearance.
// The data titles (teacher page) are checked for sentence case and complex-ion names too.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http'), assert = require('node:assert/strict'), vm = require('node:vm');
let pw; try { pw = require('playwright'); } catch { pw = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const enter = require('./student-inputs.cjs');
const root = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.jpg': 'image/jpeg' };
const NAMES = '(?:Sodyum|Potasyum|Kalsiyum|Kurşun\\(II\\)|Gümüş|Bakır\\(II\\)|Hidrojen|Hidroklorik|Amonyak)';
const RULES = {
  'formülde düz rakam': /(?<![\w{:|#])(?:[A-Z][a-z]?[0-9]+|\)[0-9])(?![\w]*})/g,
  'ondalık nokta': /\d\.\d/g,
  'İngilizce hâl sembolü': /\((?:aq|l)\)/g,
  'büyük harfli madde adı': new RegExp(NAMES + ' (?:Hidrojen|Karbonat|Peroksit|İyodür|Nitrat|Klorür|Hidroksit|Asit|Çözeltisi|Oksit)', 'g'),
  '"giren" (tepken olmalı)': /[Tt]epkimeye giren|[Gg]iren madde/g,
  'kompleks iyon adı': /[Dd]iammin|[Tt]etraamin/g,
  // Teacher review, last wording examples: "Belirgin değişmez", "Aktarılıyor"; one name for the notebook.
  'eski ifade': /^Değişmez$|[Dd]ökülüyor|[Dd]ökmeye hazır|[Dd]ökme sırası|Katılanlar|[Aa]rttır|Tepkime Koleksiyon/gm,
  '3B açıklamasız': /3 [Bb]oyutlu|(?<!\()\b3B\b(?!\))/g
};

// ---------- Data titles (shown on the teacher page) ----------
const ctx = { window: {} }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'js/data.js'), 'utf8'), ctx);
const D = ctx.window.MebiData, titles = [];
Object.values(D.REACTION_PAIRS).forEach(r => titles.push(r.title));
Object.values(D.REACTION_VARIANTS).forEach(v => Object.values(v).forEach(r => r && r.title && titles.push(r.title)));
titles.forEach(t => {
  assert(!/[Dd]iammin|[Tt]etraamin/.test(t), 'complex ion by formula: ' + t);
  // After the first word, ordinary Turkish words start lower-case (formulas keep their capitals).
  const words = t.split(/[\s"–-]+/).filter(Boolean).slice(1).filter(w => /^[A-ZÇĞİÖŞÜ][a-zçğıöşü]+(?:\(|$|:|,)/.test(w) && !/[0-9₀-₉⁺⁻\[]/.test(w));
  assert.deepEqual(words, [], 'sentence case in title: ' + t);
});
// Teacher review: equations inside notes carry state symbols on every term, as the main equations do.
{
  const T = '(?:\\d+)?(?:\\[[^\\]]+\\][⁰¹²³⁴-⁹]*[⁺⁻]?|(?:[A-Z][a-z]?[₀-₉]*|\\((?:[A-Z][a-z]?[₀-₉]*)+\\)[₀-₉]*)+[⁰¹²³⁴-⁹]*[⁺⁻]?)(?:\\((?:suda|k|s|g)\\))?[↓↑]?', side = T + '(?:\\s\\+\\s' + T + ')*';
  const EQ = new RegExp(side + '\\s*[→⇌]\\s*' + side, 'g'), bare = []; let n = 0;
  for (const f of ['data', 'reasons', 'app']) fs.readFileSync(path.join(root, 'js', f + '.js'), 'utf8').split('\n').forEach((line, i) => {
    if (/^\s*(?:\/\/|\*|\/\*)/.test(line)) return;
    for (const m of line.matchAll(EQ)) {
      if (m[0][0] === '[' || /[(A-Z]/.test(line[m.index + m[0].length] || '')) continue; // catalyst over the arrow; [Cu(NH₃)₄](NO₃)₂, [Ag(NH₃)₂]NO₃
      n++; if (m[0].split(/→|⇌|\s\+\s/).some(t => !/\((?:suda|k|s|g)\)/.test(t))) bare.push(f + '.js:' + (i + 1) + ' ' + m[0]);
    }
  });
  assert(n > 60, 'equations read: ' + n); assert.deepEqual(bare, [], 'every term has its state');
}
// Every reagent has a start appearance; every colour reaction an end appearance.
D.REAGENTS.forEach(r => assert(r.look, 'start appearance for ' + r.id));
Object.entries(D.REACTION_PAIRS).forEach(([k, r]) => { if ((r.obs || []).includes('color')) assert(r.colorEnd, 'end appearance for ' + k); });

(async () => {
  const server = http.createServer((q, r) => { const f = path.resolve(root, '.' + decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(root + path.sep)) { r.writeHead(403); return r.end(); } fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(e ? '' : b); }); });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } }), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => localStorage.setItem('mebi_hide_welcome_modal', 'true'));
    await page.goto('http://127.0.0.1:' + server.address().port + '/index.html', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.LabScene?.available);
    const pairs = await page.evaluate(() => Object.keys(MebiData.REACTION_PAIRS));
    const d = (a, arg) => page.evaluate(({ a, arg }) => TepkimeArenasi.dispatch(a, arg), { a, arg });
    // <sub>2</sub> okunurken ₂ sayılır.
    const text = () => page.evaluate(() => { const alt = [...document.querySelectorAll('#app sub, dialog[open] sub')].map(e => [e, e.textContent]); alt.forEach(([e, t]) => { e.textContent = t.replace(/\d/g, n => '₀₁₂₃₄₅₆₇₈₉'[n]); }); const oku = [document.getElementById('app')?.innerText || ''].concat([...document.querySelectorAll('dialog[open]')].map(x => x.innerText)).join('\n'); alt.forEach(([e, t]) => { e.textContent = t; }); return oku; });
    const hits = [];
    const check = (pair, stage, t) => { for (const [rule, re] of Object.entries(RULES)) for (const m of t.matchAll(re)) hits.push(rule + ' · ' + pair + '@' + stage + ' · ' + t.slice(Math.max(0, m.index - 30), m.index + 40).replace(/\s+/g, ' ')); };
    for (const key of pairs) {
      const [a, b] = key.split('|');
      await page.evaluate(() => localStorage.removeItem('tepkime_arenasi_observations_v1'));
      await d('goPool'); await d('clickReagent', a); await d('clickReagent', b);
      await page.waitForFunction(() => !TepkimeArenasi.state.isFilling); await d('closeSafetyNotice');
      await d('startExperiment'); await page.waitForTimeout(100);
      check(key, 'tahmin', await text());
      await enter(page, 'prediction'); await d('savePrediction'); await d('beginExperiment');
      await page.evaluate(() => { const s = TepkimeArenasi.state; s.labStep = 'observed'; s.poured = true; s.experiment.transfer = 1; s.currentTemp = s.activeReaction.tempFinal; MebiObservation.reset(s); const r = MebiExperiment.reading(s); r.initial = { value: s.activeReaction.tempInit, tries: 1 }; r.final = { value: Math.round(s.activeReaction.tempFinal * 10) / 10, tries: 1 }; MebiObservation.showLab(s, false); TepkimeArenasi.render(false); });
      check(key, 'gozlem', await text());
      await enter(page, 'observation'); await d('saveObservation'); await d('setObservationTab', 'compare'); await d('openScienceKey'); await page.waitForTimeout(100);
      const key2 = await text(); check(key, 'bilimsel-gozlem', key2);
      assert(/Başlangıçta [^\n]+/.test(key2), 'colour row names the start appearance · ' + key);
      if (/\nRenk\n[^\n]*\bVar\b/.test(key2)) assert(/Başlangıçta [^\n]+; deney sonunda [^\n]+/.test(key2), 'colour change names start and end · ' + key);
      await d('toCard'); await page.waitForTimeout(150);
      check(key, 'acikla', await text());
    }
    assert.deepEqual(hits, [], 'language rules\n' + hits.slice(0, 20).join('\n'));
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ passed: true, pairs: pairs.length, titles: titles.length }));
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
