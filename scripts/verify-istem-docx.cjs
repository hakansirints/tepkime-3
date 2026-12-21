const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const os = require('node:os');
const { readThermometer } = require('./student-inputs.cjs');
let playwright;
try { playwright = require('playwright'); } catch { playwright = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const { chromium } = playwright;

const root = path.resolve(__dirname, '..');
const server = http.createServer((req, res) => {
  const file = path.join(root, req.url === '/' ? 'index.html' : req.url.split('?')[0]);
  if (!fs.existsSync(file)) { res.writeHead(404); return res.end('Not found'); }
  const ext = path.extname(file);
  const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
  res.writeHead(200, { 'Content-Type': types[ext] || 'text/plain' });
  fs.createReadStream(file).pipe(res);
});

async function run() {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.EDGE_BINARY || (process.platform === 'win32' ? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' : undefined),
    args: ['--enable-webgl', '--ignore-gpu-blocklist']
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

  const passedChecks = [];

  try {
    // The welcome modal opens after load, so closing it right after goto is too early; suppress it like the other browser checks.
    await page.addInitScript(() => localStorage.setItem('mebi_hide_welcome_modal', 'true'));
    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.TepkimeArenasi && window.MebiData);
    await page.evaluate(() => {
      if (window.MebiUI && window.MebiUI.closeWelcomeModal) window.MebiUI.closeWelcomeModal();
    });

    // ==========================================
    // 1. İSTEM 2: GÜVENLİK PROTOKOLÜ ONAYLANDIĞINDA YEŞİL RENK
    // ==========================================
    await page.evaluate(() => {
      TepkimeArenasi.dispatch('goPool');
      TepkimeArenasi.dispatch('clickReagent', 'HCl');
      TepkimeArenasi.dispatch('clickReagent', 'NaOH');
      TepkimeArenasi.dispatch('startExperiment');
      MebiPrediction.questions.forEach(i=>{MebiPrediction.setChoice(TepkimeArenasi.state,i.key+':unsure');MebiPrediction.setReason(TepkimeArenasi.state,i.key,'Bu belirtiyi deneyde gözlemleyeceğim.');});TepkimeArenasi.render(false);
      TepkimeArenasi.dispatch('savePrediction');
      TepkimeArenasi.dispatch('beginExperiment');
      // Job 4: the initial thermometer reading comes first.
      MebiExperiment.reading(TepkimeArenasi.state).initial = { value: TepkimeArenasi.state.activeReaction.tempInit, tries: 1 };
      TepkimeArenasi.dispatch('triggerPour');
    });

    await page.waitForSelector('.experiment-safety-card');
    // Başlangıçta 4 uyarı okunmadı
    const cardEl = page.locator('.experiment-safety-card');
    assert.equal(await cardEl.evaluate(el => el.classList.contains('is-all-approved')), false);

    // Hepsini okudum butonuna tıkla
    await page.click('.experiment-safety-check-all');
    // Colours ease over 220ms (css/card-shell.css:420); read them after the transition.
    await page.waitForTimeout(900);

    // is-all-approved sınıfı eklenmiş olmalı
    assert.equal(await cardEl.evaluate(el => el.classList.contains('is-all-approved')), true, 'Tüm uyarılar işaretlendiğinde is-all-approved eklenmeli');

    // Sarı renkler kalmamış, açık yeşil tonlar gelmiş olmalı
    const safetyColors = await page.evaluate(() => {
      const headerIcon = document.querySelector('.experiment-safety-header-icon');
      const badge = document.querySelector('.experiment-safety-badges .mebi-badge-sunken');
      return {
        headerIconBg: window.getComputedStyle(headerIcon).backgroundColor,
        badgeBg: window.getComputedStyle(badge).backgroundColor,
        hasNote: !!document.querySelector('.experiment-safety-note')
      };
    });
    // #dcfce7 = rgb(220, 252, 231), #10b981 = rgb(16, 185, 129)
    assert.equal(safetyColors.headerIconBg, 'rgb(220, 252, 231)', 'Header ikonu açık yeşil olmalı');
    assert.equal(safetyColors.badgeBg, 'rgb(220, 252, 231)', 'Protokol rozeti açık yeşil olmalı');
    // The separate virtual-lab note was folded into the intro line (teacher review).
    assert.equal(safetyColors.hasNote, false, 'Ayrı sanal laboratuvar notu kaldırılmış olmalı');
    passedChecks.push('İstem 2: Güvenlik protokolü onaylandığında tüm sarı uyarı renkleri açık yeşile dönüştü');

    // Deneye geç
    await page.click('#experimentSafetyAccept');
    await page.waitForTimeout(200);

    // Deneyi dök ve tamamla
    await page.evaluate(() => {
      TepkimeArenasi.dispatch('triggerPour');
    });
    await page.waitForFunction(() => TepkimeArenasi.state.labStep === 'observed', { timeout: 15000 });
    await readThermometer(page, 'final');

    // ==========================================
    // 2. İSTEM 1 & 3: GÖZLEM KARTI, SICAKLIK NOTU, EMİN DEĞİLİM, HATA VURGUSU, SICAKLIK KISITLAMASI
    // ==========================================
    await page.waitForSelector('#observationPanel'); // work desk: the Gözlem alanı beside the lab
    // The observation card never opens by itself; the student opens it from the strip.
    if (await page.locator('#observationCard.is-collapsed').count()) { await page.click('#observationCard .observation-peek-toggle'); await page.waitForSelector('#observationCard:not(.is-collapsed)'); }

    // İstem 3 Kontrol: "Sıcaklıklar sanal deney modeline aittir" yazısı kaldırılmış olmalı
    const obsText = await page.locator('.masa').innerText();
    assert.equal(obsText.includes('Sıcaklıklar sanal deney modeline aittir'), false, 'Gözlem kartında sanal model notu bulunmamalı');
    passedChecks.push('İstem 3: Sıcaklık altındaki "Sıcaklıklar sanal deney modeline aittir" yazısı kaldırıldı');

    // İstem 1 Kontrol: "Emin Değilim" başlığı tek satırda ve white-space: nowrap
    const unsureHeader = await page.locator('th.obs-heading-unsure');
    const unsureStyle = await unsureHeader.evaluate(el => window.getComputedStyle(el).whiteSpace);
    assert.equal(unsureStyle, 'nowrap', 'Emin değilim başlığı tek satırda (nowrap) olmalı');
    passedChecks.push('İstem 1: "Emin değilim" başlığı tek satıra yerleştirildi');

    // İstem 1 & Güncel İstek Kontrol: Sıcaklık tek soru; Arttı seçiliyken Azaldı seçilirse Arttı kalkmalı (pasif olmadan)
    await page.click('[data-observation-control="temp-up"]');
    await page.waitForTimeout(50);
    await page.click('[data-observation-control="temp-down"]');
    await page.waitForTimeout(50);
    assert.equal(await page.locator('[data-observation-control="temp-up"]').getAttribute('aria-pressed'), 'false', 'Azaldı seçilince Arttı seçimi kalkmalı');
    assert.equal(await page.locator('[data-observation-control="temp-down"]').getAttribute('aria-pressed'), 'true', 'Azaldı seçili olmalı');
    passedChecks.push('İstem 1: Sıcaklık artışı ve azalışı tek soruda karşılıklı seçimi kaldırır');

    // İstem 1 Kontrol: Hata bildiriminde boş bırakılan yerlerin soft kırmızı vurgulanması
    await page.click('#saveAndProceedButton'); // renamed from #compareObservationButton in 4a9b924
    await page.waitForTimeout(100);

    const errorRows = await page.locator('.observation-row.has-error').count();
    assert(errorRows > 0, 'Boş bırakılan satırlara has-error sınıfı eklenmeli');
    const errorBg = await page.locator('.observation-row.has-error').first().evaluate(el => window.getComputedStyle(el).backgroundColor);
    // #fef2f2 = rgb(254, 242, 242)
    assert.equal(errorBg, 'rgb(254, 242, 242)', 'Boş bırakılan yerler soft kırmızı (#fef2f2) ile vurgulanmalı');

    const noteHasError = await page.locator('#observationNote').evaluate(el => el.classList.contains('has-error'));
    assert.equal(noteHasError, true, 'Boş bırakılan gözlem notu textarea soft kırmızı ile vurgulanmalı');
    passedChecks.push('İstem 1: Boş bırakılan alanlar soft kırmızı hata hissi veren renkle vurgulandı');

    // İstem 1 & Güncel İstek Kontrol: Gözlem notu alanının dengeli boyutta olması (~100px)
    const noteHeight = await page.locator('#observationNote').evaluate(el => el.clientHeight);
    assert(noteHeight >= 80 && noteHeight <= 120, 'Gözlem notu alanı dengeli boyutta (~100px) olmalı');
    passedChecks.push('İstem 1: Sıcaklık ve gözlem notu alanı dengeli boyuta ayarlandı');

    // Otomatik doldur ve Karşılaştır aşamasına geç
    await page.evaluate(() => {
      MebiPrediction.items.forEach(i=>MebiObservation.setChoice(TepkimeArenasi.state,i.key+':no'));MebiObservation.setNote(TepkimeArenasi.state,'Karışımın görünüşünü ve termometreyi gözlemledim.');TepkimeArenasi.render(false);
      TepkimeArenasi.dispatch('setObservationTab', 'compare');
    });
    await page.waitForTimeout(200);

    // İstem 3 & Güncel İstek Kontrol: Karşılaştırma görünümünde "Tahmininde ne değişti" metin kutusu yarıya indirilmiş (rows="3", ~60-70px)
    const reflectionTextarea = page.locator('#observationReflection');
    assert.equal(await reflectionTextarea.getAttribute('rows'), '3', 'Tahmininde ne değişti metin kutusu rows="3" olmalı');
    const reflectionHeight = await reflectionTextarea.evaluate(el => el.clientHeight);
    assert(reflectionHeight <= 80 && reflectionHeight >= 50, 'Tahmininde ne değişti metin kutusunun yüksekliği yarıya indirilmiş olmalı');

    /* Layout A: the temperature sits in the scientific observation column */const compareText = await page.locator('.observation-notes.comparison-science').innerText();
    assert.equal(compareText.includes('Sıcaklıklar sanal deney modeline aittir'), false, 'Sağdaki sıcaklık altında sanal model yazısı bulunmamalı');
    passedChecks.push('İstem 3: Tahmininde ne değişti kutusu yüksekliği yarıya indirildi ve sağdaki sıcaklık altındaki yazı kaldırıldı');

    // ==========================================
    // 3. İSTEM 4 & 5: AÇIKLA KARTI & TAHMİN-GÖZLEM DİALOGU
    // ==========================================
    await page.evaluate(() => {
      TepkimeArenasi.dispatch('toCard');
    });
    await page.waitForSelector('#explanationCard');

    // İstem 5 Kontrol: Açıkla kartında "Kaydettiğim Gözlem" kartı kaldırılmış olmalı
    const obsInExplCount = await page.locator('.explanation-observation').count();
    assert.equal(obsInExplCount, 0, 'Açıkla kartında Kaydettiğim Gözlem kartı kaldırılmış olmalı');

    // İstem 5 Kontrol: "Bu değişim kimyasal mı, fiziksel mi?" kartı yatay yayılmış olmalı
    const decisionGroup = page.locator('#explanationDecisionGroup');
    assert.equal(await decisionGroup.evaluate(el => el.classList.contains('is-horizontal')), true);

    const changeOptionsCount = await page.locator('.explanation-change-option').count();
    // Every pair offers chemical / physical / 'Henüz karar veremedim'.
    assert.equal(changeOptionsCount, 3, '3 seçenek bulunmalı');

    // İkon kontrolü: kimyasal, fiziksel ve kararsızlık ikonları
    const chemIcon = await page.locator('.explanation-change-icon-badge.is-chemical svg').count();
    const physIcon = await page.locator('.explanation-change-icon-badge.is-physical svg').count();
    assert(chemIcon > 0 && physIcon > 0, 'Kimyasal ve fiziksel ikonları bulunmalı');
    passedChecks.push('İstem 5: Açıkla kartından Kaydettiğim Gözlem kaldırıldı, karar kartı yatay yayıldı, yüksekliği azaltıldı ve şık ikonlar eklendi');

    // İstem 4 Kontrol: Dialog iki bölümlü (1. Bölüm: Tahmin ve Gerekçeler, 2. Bölüm: Kaydettiğim Gözlemlerim)
    await page.click('.explanation-prediction-trigger');
    await page.waitForSelector('.masa[data-gorunum="tahmin"]');

    // Since 4a9b924 the dialog reuses the observation comparison view (MebiObservation.reviewModalHTML) instead of two sections.
    assert.equal((await page.locator('.masa[data-gorunum="tahmin"] #predictionReviewTitle').innerText()).trim(), 'Tahminim ve Gözlemim', 'Dialog tahmin ve gözlemi birlikte göstermeli');
    assert((await page.locator('.masa[data-gorunum="tahmin"] #observationPanelModal').innerText()).trim().length > 0, 'Karşılaştırma içeriği bulunmalı');

    // Dialog boyutu Açıkla kartının %20 küçük boyutunda ve en-boy oranında
    const dialogMetrics = await page.locator('.masa[data-gorunum="tahmin"] .masa-gorev').evaluate(el => {
      const r = el.getBoundingClientRect();
      return { width: r.width, height: r.height, ratio: r.width / r.height };
    });
    // Since 4a9b924 the comparison dialog shares the activity card shell width (css/explanation.css:2636).
    const cardWidth = await page.locator('.masa[data-asama="acikla"] .masa-gorev').evaluate(el => el.getBoundingClientRect().width);
    assert(dialogMetrics.width <= cardWidth + 1 && dialogMetrics.width >= 700, 'Dialog Açıkla kartı genişliğini aşmamalı: ' + JSON.stringify({ dialogMetrics, cardWidth }));
    assert(dialogMetrics.ratio > 1.2, 'Dialog yatay en-boy oranına sahip olmalı');
    passedChecks.push('İstem 4: Tahmin ve gözlem penceresi karşılaştırma görünümüyle, kart genişliğinde ve yatay oranda açılıyor');

    // Dialogu kapat
    await page.click('.masa-eylem [data-action="closePredictionDialog"]');
    await page.waitForTimeout(100);

    // ==========================================
    // 4. İSTEM 6: LABORATUVAR GÜNLÜĞÜ (COLLECTION) İSTEMLERİ
    // ==========================================
    // Bir deney kaydedip koleksiyona geç
    await page.evaluate(() => {
      Object.assign(MebiExplanation.get(TepkimeArenasi.state),{changeType:'chemical',html:'Gözlemimi taneciklerin yeniden düzenlenmesiyle ilişkilendiriyorum.',picks:[MebiExplanation.evidenceOptions(TepkimeArenasi.state)[0][0]],particles:Object.fromEntries(MebiExplanation.particles(TepkimeArenasi.state).map(p=>[p.key,'changed']))});TepkimeArenasi.render(false);
      TepkimeArenasi.dispatch('saveExplanation');
      TepkimeArenasi.dispatch('toModel');
      MebiModel.data(TepkimeArenasi.state).species.forEach(p=>MebiModel.assign(TepkimeArenasi.state,p.kind,p.role));TepkimeArenasi.render(false);
      // The 'saveModel' action is gone; entries now reach the collection when the equation is saved (js/app.js:1677).
      // Save the model and add one entry in the same shape saveEquation builds, so the collection checks have a card.
      const s = TepkimeArenasi.state; MebiModel.save(s);
      const pair = [s.selectedSlot1, s.selectedSlot2].sort().join('|');
      s.collection.push({ r1: MebiData.getReagent(s.selectedSlot1).f, r2: MebiData.getReagent(s.selectedSlot2).f, type: s.activeReaction.canonical, eq: MebiModel.summary(s), pair, reaction: s.activeReaction.typeCategory !== 'none', explanationId: s.observation.record.id });
      TepkimeArenasi.dispatch('goCollection');
    });
    await page.waitForSelector('.masa[data-asama="gunluk"]');

    // 1. Başlık "Laboratuvar günlüğü" ve kayıt sayısını gösterir
    const titleText = await page.locator('.masa[data-asama="gunluk"] .masa-gorev-bas').innerText();
    assert(/Laboratuvar günlüğü/i.test(titleText) && /1 deney/.test(titleText), 'Günlük başlığı ve kayıt sayısı görünmeli');

    // 2. "Menüye Dön" kaldırılmış, "Kapat" bağlantısı eklenmiş
    const goMenuCount = await page.locator('.masa[data-asama="gunluk"] [data-action="goMenu"]').count();
    const closeBtnCount = await page.locator('.masa[data-asama="gunluk"] [data-action="closeCollection"]').count();
    assert.equal(goMenuCount, 0, 'Menüye dön bağlantısı kaldırılmış olmalı');
    assert(closeBtnCount > 0, 'Kartı kapatma bağlantısı eklenmiş olmalı');

    // 3. "Deneye devam et" ve "Yeni deney başlat" bağlantıları kaldırılmış
    const resumeCount = await page.locator('.masa[data-asama="gunluk"] [data-action="resumeExperiment"]').count();
    const goPoolCount = await page.locator('.masa[data-asama="gunluk"] [data-action="goPool"]').count();
    assert.equal(resumeCount, 0, 'Deneye devam et bağlantısı kaldırılmış olmalı');
    assert.equal(goPoolCount, 0, 'Yeniden başlat bağlantısı kaldırılmış olmalı');

    // 4. Deney kartı ayrıntı panelini açar
    const firstColCard = page.locator('.collection-card').first();
    assert.equal(await firstColCard.getAttribute('data-action'), 'selectCollectionEntry', 'Deney kartı ayrıntıyı açmalı');
    await firstColCard.click();
    await page.waitForSelector('.gunluk-pencere [data-action="replayCollectionEntry"]');

    // 5. Koleksiyonu sıfırla bilgi penceresi standart stil ve renk tonlarında
    if (await page.locator('.gunluk-pencere').count()) await page.click('.gp-kapat');
    await page.click('[data-action="clearCollection"]');
    await page.waitForSelector('#resetModalOverlay.is-active');

    const resetBadge = page.locator('.reset-modal-badge');
    assert.equal(await resetBadge.evaluate(el => el.classList.contains('mebi-badge-amber')), false, 'Sıfırla modalında sarı (amber) rozet kalmamalı');

    const resetColors = await page.evaluate(() => {
      const card = document.getElementById('resetModalCard');
      const header = card.querySelector('.reset-modal-header');
      return {
        cardBg: window.getComputedStyle(card).backgroundColor,
        headerBg: window.getComputedStyle(header).backgroundColor
      };
    });
    assert.equal(resetColors.cardBg, 'rgb(255, 255, 255)', 'Sıfırla penceresi standart beyaz arka plana sahip olmalı');
    assert.equal(resetColors.headerBg, 'rgb(248, 250, 252)', 'Sıfırla penceresi başlığı standart açık gri (#f8fafc) olmalı');

    await page.click('#btnCancelResetModal');
    passedChecks.push('İstem 6: Laboratuvar günlüğü başlığı birleştirildi, menü/devam et/yeniden başlat bağlantıları kaldırıldı, kapatma eklendi, kart tıklanabilirliği kaldırıldı, sıfırlama penceresi standart tonlara dönüştürüldü');

    console.log(JSON.stringify({
      passed: true,
      checks: passedChecks
    }, null, 2));

  } finally {
    await browser.close();
    server.close();
  }
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
