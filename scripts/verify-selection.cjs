/* Seçim ekranı ve bütün madde çiftleri (66 çift, iki sırayla): seçimden açıklamaya kadar durum geçişleri.
 * Gerçek tarayıcıda, 3B sahne olmadan ve testin ilerlettiği bir saatle çalışır; dökme beklenmez. */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert/strict'), crypto = require('node:crypto');
let pw; try { pw = require('playwright'); } catch { pw = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const root = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.webp': 'image/webp', '.svg': 'image/svg+xml' };

// Sayfa betiklerinden önce: elle ilerleyen saat ve boş 3B sahne.
function hazirla() {
  localStorage.clear(); localStorage.setItem('mebi_hide_welcome_modal', 'true');
  let now = 0, id = 0, timers = [], frames = [];
  window.performance.now = () => now;
  window.setTimeout = (fn, ms) => { timers.push({ id: ++id, fn, at: now + Math.max(1, ms || 0) }); return id; };
  window.setInterval = (fn, ms) => { timers.push({ id: ++id, fn, at: now + (ms || 1), every: ms || 1 }); return id; };
  window.clearTimeout = window.clearInterval = k => { timers = timers.filter(t => t.id !== k); };
  window.requestAnimationFrame = fn => { frames.push({ id: ++id, fn }); return id; };
  window.cancelAnimationFrame = k => { frames = frames.filter(f => f.id !== k); };
  window.__advance = ms => {
    const end = now + ms;
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      const t = timers[0]; if (!t || t.at > end) break;
      now = Math.max(now, t.at);
      if (t.every) t.at = now + t.every; else timers.shift();
      if (typeof t.fn === 'function') t.fn();
    }
    now = end;
    const q = frames; frames = []; q.forEach(f => f.fn(now));
  };
  window.LabScene = { available: true, sync() {}, setTemperature() {} };
}

function dene([parca, kac]) {
  const app = window.TepkimeArenasi, data = window.MebiData, prediction = window.MebiPrediction, el = document.getElementById('app');
  const advance = window.__advance, hata = [];
  let yer = '';
  const ok = (v, m) => { if (!v && hata.length < 40) hata.push(yer + m); };
  const eq = (a, b, m) => ok(a === b, m + ' (' + JSON.stringify(a) + ' ≠ ' + JSON.stringify(b) + ')');
  const d = (x, a) => app.dispatch(x, a), S = () => app.state, say = q => el.querySelectorAll(q).length, var_ = t => el.innerHTML.includes(t);
  const adim = i => {
    const a = [...el.querySelectorAll('.mebi-step-item')];
    eq(a.length, 5, 'beş aşama');
    eq(a.findIndex(x => x.getAttribute('aria-current') === 'step'), i, 'etkin aşama');
    a.forEach((x, k) => eq(x.classList.contains('is-done'), k < i, 'biten aşama ' + (k + 1)));
  };
  const kart = () => say('.reagent-gallery-card');
  const kapali = () => { const b = [...el.querySelectorAll('[data-action="startExperiment"]')]; ok(b.length, 'Tahmin düğmesi yok'); return b.every(x => x.disabled); };
  const guvenlik = () => !!document.getElementById('safetyNoticeDialog');

  eq(S().screen, 'menu', 'Giriş ekranı korunur');
  d('goPool'); adim(0);
  eq([...el.querySelectorAll('.mebi-step-label')].map(x => x.textContent.trim()).join(), 'Seç,Tahmin,Deney,Açıkla,Model', 'aşama adları');
  d('goCollection'); d('resumeExperiment'); adim(0);
  eq(kart(), 12, 'on iki madde'); ok(kapali(), 'seçim yokken ilerlenmez');
  [['powder', 3], ['blue', 1], ['clear', 8]].forEach(([ad, n]) => eq(say('.reagent-gallery-card img[src*="image/reagents/' + ad + '.webp"]'), n, ad + ' görünümü'));
  d('startExperiment'); eq(S().screen, 'pool', 'seçim yokken Tahmin açılmaz');
  d('clickReagent', 'NaHCO3'); advance(810); eq(S().selectedSlot1, 'NaHCO3', '1. madde'); ok(kapali(), 'tek maddeyle ilerlenmez');
  d('clickReagent', 'HCl'); advance(810); ok(!kapali(), 'iki maddeyle ilerlenir'); eq(S().screen, 'pool', 'kendiliğinden ilerlemez'); adim(0);
  eq(kart(), 12, 'bütün kartlar görünür kalır');
  eq([...el.querySelectorAll('.reagent-card-slot')].map(x => x.textContent).sort().join(), '1,2', 'beher numaraları');
  ok(var_('1. beher seçildi') && var_('2. beher seçildi'), 'ekran okuyucu beher bilgisi');
  ok(say('.reagent-chip.is-acid') && say('.reagent-chip.is-state'), 'madde etiketleri');
  d('clickReagent', 'HCl'); advance(810); eq(S().selectedSlot2, null, 'seçim geri alınır'); ok(kapali(), 'geri alınca ilerlenmez');
  d('clickReagent', 'KI'); advance(810); d('clickReagent', 'H2O2'); advance(810); eq(S().selectedSlot2, 'H2O2', 'üçüncü madde 2. beherin yerine geçer');
  d('resetPool'); advance(810); ok(S().selectedSlot1 === null && S().selectedSlot2 === null, 'Temizle');

  // Çifte özel güvenlik kartı: çift başına bir kez kendiliğinden açılır, düğmeden yeniden açılır.
  d('clickReagent', 'KI'); d('clickReagent', 'Pb(NO3)2'); ok(guvenlik() && var_('safety-sheet is-lead') && var_('Kurşun bileşiği: toksik'), 'kurşun güvenlik kartı');
  ok(say('.gallery-safety-chip.is-lead'), 'güvenlik notu düğmesi');
  d('closeSafetyNotice'); ok(!guvenlik(), 'güvenlik kartı kapanır');
  d('clickReagent', 'Pb(NO3)2'); d('clickReagent', 'Pb(NO3)2'); ok(!guvenlik(), 'görülen kart kendiliğinden açılmaz');
  d('openSafetyNotice'); ok(guvenlik(), 'düğme kartı yeniden açar'); d('closeSafetyNotice');
  d('resetPool'); d('clickReagent', 'KI'); d('clickReagent', 'CaCl2'); ok(!guvenlik() && !say('.gallery-safety-chip'), 'sade çiftte uyarı yok');
  d('resetPool'); d('clickReagent', 'HCl'); d('clickReagent', 'H2O2'); ok(guvenlik() && var_('safety-sheet is-chlorine'), 'klor güvenlik kartı'); d('closeSafetyNotice');
  d('resetPool'); advance(810);

  d('setFilter', 'acid'); eq(kart(), 2, 'asit süzgeci'); d('setFilter', 'all');
  [['bakır', 1], ['H2O2', 1], ['eşleşmeyen-madde', 0], ['', 12]].forEach(([q, n]) => {
    S().searchQuery = q; app.render(false); eq(kart(), n, 'arama: ' + q); if (!n) ok(var_('Bu aramada madde bulunamadı.'), 'boş arama yazısı'); });
  ok(!var_('randomReactivePairForTesting') && !var_('Test İçin Rastgele Seç'), 'rastgele test düğmesi yok');
  d('clickReagent', 'HCl'); d('setFilter', 'base'); d('clickReagent', 'NaOH'); advance(810); d('startExperiment');
  d('changeReactants'); eq(kart(), 12, 'dönünce bütün kartlar'); eq(S().categoryFilter, 'all', 'süzgeç sıfırlanır'); eq(S().searchQuery, '', 'arama sıfırlanır');

  let cift = 0, sira = 0; const R = data.REAGENTS;
  for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) for (const [a, b] of [[R[i], R[j]], [R[j], R[i]]]) {
    if (sira++ % kac !== parca) continue;
    yer = a.id + ' + ' + b.id + ': ';
    d('goPool'); d('clickReagent', a.id); d('clickReagent', b.id); advance(810); eq(S().screen, 'pool', 'kendiliğinden ilerlemez');
    if (guvenlik()) d('closeSafetyNotice');
    d('startExperiment'); eq(S().screen, 'lab', 'Tahmin ekranı'); eq(S().labStep, 'predict', 'tahmin adımı'); adim(1);
    eq(S().selectedSlot1, a.id, '1. madde'); eq(S().selectedSlot2, b.id, '2. madde');
    eq(S().activeReaction.canonical, data.getReaction(a.id, b.id).canonical, 'tepkime');
    eq(prediction.complete(S()), 0, 'tahmin boş başlar');
    d('savePrediction'); eq(S().labStep, 'predict', 'boş tahmin kaydedilmez'); d('beginExperiment'); eq(S().labStep, 'predict', 'boş tahminle deney başlamaz');
    const gercek = prediction.outcomes(S().activeReaction);
    prediction.questions.forEach(q => { d('setPredictionChoice', q.key + ':' + (q.key === 'temp' ? gercek.temp : gercek[q.key] ? 'yes' : 'no')); prediction.setReason(S(), q.key, 'Bu belirtiyi önceki bilgilerime göre değerlendiriyorum.'); });
    app.render(false);
    d('clickReagent', 'invalid'); eq(S().selectedSlot2, b.id, 'geçersiz madde yok sayılır');
    d('savePrediction'); eq(S().labStep, 'predictionSaved', 'tahmin kaydı'); adim(1); eq(S().poured, false, 'dökülmedi'); ok(prediction.matches(S()), 'kayıt eşleşir');
    const kayit = S().predictionRecord.id; d('redoPrediction'); d('savePrediction'); eq(S().predictionRecord.id, kayit, 'aynı kayıt güncellenir');
    d('beginExperiment'); adim(2); const kilit = JSON.stringify(S().predictionRecord);
    d('redoPrediction'); eq(S().labStep, 'ready', 'deney başlayınca tahmin kilitli'); d('setPredictionChoice', 'gas:no'); eq(JSON.stringify(S().predictionRecord), kilit, 'kayıt değişmez');
    d('triggerPour'); eq(S().experiment.safetyOpen, false, 'ilk sıcaklık yazılmadan dökülmez');
    window.MebiExperiment.reading(S()).initial = { value: S().activeReaction.tempInit, tries: 1 };
    d('triggerPour'); eq(S().labStep, 'ready', 'önce güvenlik'); eq(S().experiment.safetyOpen, true, 'güvenlik protokolü');
    d('toggleAllSafetyChecks'); d('acceptExperimentSafety'); eq(S().labStep, 'pouring', 'dökme'); advance(5100); adim(2); advance(4400);
    eq(S().labStep, 'observed', 'değişim durdu'); eq(S().currentTemp, S().activeReaction.tempFinal, 'son sıcaklık'); adim(2); eq(JSON.stringify(S().predictionRecord), kilit, 'kayıt deneyden sonra da aynı');
    ok(document.getElementById('tempRead-final'), 'son sıcaklık kutusu');
    window.MebiExperiment.reading(S()).final = { value: S().currentTemp, tries: 1 }; d('openObservationCard');
    ok(say('[data-action^="saveObservation"]'), 'gözlem kaydet düğmesi'); ok(!var_('observation-comparison-head'), 'karşılaştırma henüz kapalı');
    d('toCard'); adim(2);
    prediction.items.forEach(q => d('setObservationChoice', q.key + ':unsure')); d('setObservationChoice', 'solidEnd:unsure'); window.MebiObservation.setNote(S(), 'Bu denemede gözlediğim bulguları kaydettim.');
    d('saveObservation'); adim(2); ok(S().observation.record, 'gözlem kaydı'); d('setObservationTab', 'compare'); ok(say('[data-action="toCard"]'), 'Açıkla düğmesi');
    d('toCard'); adim(3); cift++;
  }
  yer = ''; d('changeReactants'); eq(S().screen, 'pool', 'Seç ekranına dönüş'); adim(0);
  return { hata, cift, kayit: JSON.parse(localStorage.getItem('tepkime_arenasi_predictions_v1')).filter(r => r.startedAt).length, ml: window.MebiExperiment.defaults.solutionMl };
}

(async () => {
  const server = require('node:http').createServer((req, res) => {
    const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, body) => { res.writeHead(err ? 404 : 200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(err ? '' : body); });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await pw.chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
  try {
    const errors = [], KAC = 3;
    const parcalar = await Promise.all([...Array(KAC).keys()].map(async i => {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      page.on('pageerror', e => errors.push(e.message));
      await page.route(/\/js\/lab-scene\.js/, r => r.fulfill({ contentType: 'text/javascript', body: '' }));
      await page.addInitScript(hazirla);
      await page.goto('http://127.0.0.1:' + server.address().port + '/index.html', { waitUntil: 'load' });
      return page.evaluate(dene, [i, KAC]);
    }));
    const s = { hata: parcalar.flatMap(p => p.hata), cift: parcalar.reduce((n, p) => n + p.cift, 0), kayit: parcalar.reduce((n, p) => n + p.kayit, 0), ml: parcalar[0].ml };
    assert.deepEqual(s.hata, []); assert.deepEqual(errors, []);
    assert.equal(s.cift, 132); assert.equal(s.kayit, 132);
    const manifest = JSON.parse(fs.readFileSync(path.join(root, 'image/reagents/manifest.json'), 'utf8'));
    assert.equal(manifest.solutionMl, s.ml, 'Gallery and experiment use the same starting solution volume');
    assert.equal(manifest.modelSha256, crypto.createHash('sha256').update(fs.readFileSync(path.join(root, 'js/beaker-model.js'), 'utf8').replace(/\r\n/g, '\n').replace(/\?v=[0-9a-f]+/g, '').replace('three.module.min.js', 'three.module.js')).digest('hex'), 'Preview images correspond to the shared laboratory model');
    for (const asset of manifest.assets) assert.equal(fs.statSync(path.join(root, 'image/reagents', asset.file)).size, asset.bytes);
    console.log('verify-selection: PASS · ' + s.cift + ' deney (66 çift, iki sıra)');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
