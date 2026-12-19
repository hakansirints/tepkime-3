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
  });

  const passedChecks = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    // The welcome modal opens after load, so closing it right after goto is too early; suppress it like the other browser checks.
    await page.addInitScript(() => localStorage.setItem('mebi_hide_welcome_modal', 'true'));
    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'networkidle' });

    // Close welcome modal
    await page.evaluate(() => {
      window.localStorage.setItem('tepkime_arenasi_welcomed', '1');
      const overlay = document.getElementById('welcomeModalOverlay');
      if (overlay) overlay.remove();
      TepkimeArenasi.dispatch('goPool');
      TepkimeArenasi.dispatch('clickReagent', 'HCl');
      TepkimeArenasi.dispatch('clickReagent', 'NaOH');
      TepkimeArenasi.dispatch('startExperiment');
    });
    await page.waitForTimeout(300);

    // ==========================================
    // 1. GÖRSEL 1 KONTROLLERİ (Tahmin Ekranı)
    // ==========================================
    // 1.1 Tahminini kaydet butonu kaldırılmış olmalı
    const savePredBtnCount = await page.locator('#savePredictionButton').count();
    assert.equal(savePredBtnCount, 0, 'Tahminini kaydet butonu kaldırılmış olmalı');

    // 1.2 "4 / 5 karar ve gerekçe tamamlandı" ve "Deneye geçmek için tahminini kaydet..." metinleri kaldırılmış olmalı
    const footerText = await page.locator(':is(.prediction-footer, .masa[data-asama="tahmin"] .masa-eylem)').first().innerText();
    assert.equal(footerText.includes('karar ve gerekçe tamamlandı'), false, 'Tamamlandı sayısı metni kaldırılmış olmalı');
    assert.equal(footerText.includes('Deneye geçmek için tahminini kaydet'), false, 'Yeniden kaydet yönlendirme metni kaldırılmış olmalı');

    // 1.3 Sıcaklık tek soru: dört yuvarlak seçenekte tek seçim (Artar / Azalır / Belirgin değişmez / Kararsızım), hata mesajı yok
    await page.locator('[data-prediction-control="temp-up"]').click();
    assert.equal(await page.locator('[data-prediction-control="temp-up"]').getAttribute('aria-pressed'), 'true');
    await page.locator('[data-prediction-control="temp-down"]').click();
    assert.equal(await page.locator('[data-prediction-control="temp-down"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('[data-prediction-control="temp-up"]').getAttribute('aria-pressed'), 'false', 'Azalır seçilince Artar yerini almalı');
    assert.equal(await page.locator('[data-prediction-control="tempRise-yes"]').count(), 0, 'Sıcaklık artışı/düşmesi ayrı satırları kaldırılmış olmalı');

    const predMsg = await page.locator('#predictionMessage').innerText();
    assert.equal(predMsg.includes('yüksek hem düşük olamaz'), false, 'Sıcaklık seçiminde hata mesajı verilmemeli');
    passedChecks.push('1. Görsel: Sıcaklık tek soruda dört seçenekle, tek seçim ve hata mesajı yok');

    // 1.4 Deney aşamasına geç butonuna basıldığında kart üzerinde mesaj görünmeli ve 2 sn sonra deney aşamasına geçmeli
    await page.evaluate(() => {
      MebiPrediction.questions.forEach(i=>{MebiPrediction.setChoice(TepkimeArenasi.state,i.key+':unsure');MebiPrediction.setReason(TepkimeArenasi.state,i.key,'Bu belirtiyi deneyde gözlemleyeceğim.');});TepkimeArenasi.render(false);
    });
    await page.waitForTimeout(200);

    const beginBtn = page.locator('#beginExperimentButton');
    assert.equal(await beginBtn.isEnabled(), true, 'Tüm kararlar verilince Deney aşamasına geç butonu aktif olmalı');

    await beginBtn.click();
    await page.waitForTimeout(100);

    // Since 4a9b924 every save-and-continue button shows the shared saving ring (js/app.js animateSave) instead of a status text.
    assert.equal(await page.locator(':is(.prediction-save-group, .masa[data-asama="tahmin"] .masa-eylem-dugmeler) .mebi-saving-indicator').count(), 1, 'Deney aşamasına geç tıklandığında kaydetme göstergesi görünmeli');
    assert.equal(await page.evaluate(() => TepkimeArenasi.state.labStep), 'predictionSaved', 'Tahmin tıklama anında kaydedilmeli');
    assert.equal(await beginBtn.isDisabled(), true, 'Geçiş süresince buton pasif olmalı');

    // Kısa geçişten sonra deney aşamasına geçmiş olmalı
    await page.waitForFunction(() => TepkimeArenasi.state.labStep === 'ready', { timeout: 4000 });
    passedChecks.push('1. Görsel: Deney aşamasına geç butonuna tıklandığında tahmin kaydedildi, kaydetme göstergesi göründü ve ardından deneye geçti');

    // ==========================================
    // 2. GÖRSEL 2 KONTROLLERİ (Gözlem Ekranı)
    // ==========================================
    // Deneyi dök ve güvenlik protokolünü onayla
    await page.evaluate(() => {
      // Job 4: the initial thermometer reading comes first.
      MebiExperiment.reading(TepkimeArenasi.state).initial = { value: TepkimeArenasi.state.activeReaction.tempInit, tries: 1 };
      TepkimeArenasi.dispatch('triggerPour');
    });
    await page.waitForSelector('.experiment-safety-card');
    await page.click('.experiment-safety-check-all');
    await page.click('#experimentSafetyAccept');

    await page.evaluate(() => {
      const s = TepkimeArenasi.state;
      s.labStep = 'observed';
      s.poured = true;
      s.experiment.transfer = 1;
      s.currentTemp = s.activeReaction.tempFinal;
      MebiExperiment.reading(s).final = { value: s.currentTemp, tries: 1 };
      TepkimeArenasi.render(false);
    });
    await page.waitForSelector('#observationPanel'); // work desk: the Gözlem alanı beside the lab
    // The observation card now opens as a collapsed strip; open it before measuring its fields.
    if (await page.locator('#observationCard.is-collapsed').count()) {
      await page.click('#observationCard .observation-peek-toggle');
      await page.waitForTimeout(450);
    }

    // 2.0 "5 / 5 belirti seçildi" ve "Emin Değilim geçerli bir yanıttır." ifadeleri kaldırılmış olmalı
    const obsFooterText = await page.locator('.masa-eylem').innerText();
    assert.equal(obsFooterText.includes('belirti seçildi'), false, '"5 / 5 belirti seçildi" yazısı kaldırılmış olmalı');
    assert.equal(obsFooterText.includes('Emin Değilim geçerli bir yanıttır'), false, '"Emin Değilim geçerli bir yanıttır." yazısı kaldırılmış olmalı');
    passedChecks.push('2. Görsel: "5 / 5 belirti seçildi" ve "Emin Değilim geçerli bir yanıttır." ifadeleri kaldırıldı');

    // 2.1 Sıcaklık barı başlık kenarından aşağıda olmalı (margin-top >= 12px)
    // Work desk: the readings stay in the Ölçüm alanı on the left; the Gözlem alanı does not repeat them.
    assert.equal(await page.locator('.masa-yan .observation-temperature').count(), 0, 'Okumalar Gözlem alanında tekrarlanmamalı');
    assert.equal(await page.locator('.masa-sol .experiment-read-cells').count(), 1, 'Okumalar Ölçüm alanında görünmeli');

    // 2.2 Gözlem notu metin kutusu yüksekliği biraz azaltılmış olmalı (yaklaşık 100-110px)
    const obsNoteHeight = await page.locator('#observationNote').evaluate(el => el.clientHeight);
    assert(obsNoteHeight <= 120 && obsNoteHeight >= 80, `Gözlem notu yüksekliği azaltılmış olmalı (~100px), mevcut: ${obsNoteHeight}px`);

    // 2.3 Boş bırakıldığında soft kırmızı uyarısı hem satırlara hem de gözlem notu metin kutusuna uygulanmalı
    await page.click('#saveAndProceedButton'); // renamed from #compareObservationButton in 4a9b924
    await page.waitForTimeout(100);

    const noteHasError = await page.locator('#observationNote').evaluate(el => el.classList.contains('has-error'));
    assert.equal(noteHasError, true, 'Boş bırakılan gözlem notuna has-error sınıfı gelmeli');
    const noteBg = await page.locator('#observationNote').evaluate(el => window.getComputedStyle(el).backgroundColor);
    assert.equal(noteBg, 'rgb(254, 242, 242)', 'Gözlem notu soft kırmızı (#fef2f2) arka plana sahip olmalı');

    // 2.4 Gözlemde sıcaklık, tahmindeki gibi tek soru: Arttı / Azaldı tek seçim, butonlar disabled değil
    assert.equal(await page.locator('[data-observation-control="tempRise-yes"]').count(), 0, 'Gözlemde ayrı sıcaklık satırları kalmamalı');
    await page.click('[data-observation-control="temp-up"]');
    assert.equal(await page.locator('[data-observation-control="temp-up"]').getAttribute('aria-pressed'), 'true');

    await page.click('[data-observation-control="temp-down"]');
    assert.equal(await page.locator('[data-observation-control="temp-down"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('[data-observation-control="temp-up"]').getAttribute('aria-pressed'), 'false', 'Gözlemde Azaldı seçilince Arttı seçimi kalkmalı');
    assert.deepEqual(await page.evaluate(() => { const a = TepkimeArenasi.state.observation.answers; return [a.tempRise, a.tempFall]; }), ['no', 'yes'], 'Tek yanıt artış/düşüş alanlarına türetilmeli');

    assert.equal(await page.locator('[data-observation-control="temp-up"]').isDisabled(), false, 'Sıcaklık düğmesi pasif/disabled olmamalı');
    assert.equal(await page.locator('[data-observation-control="temp-down"]').isDisabled(), false, 'Sıcaklık düğmesi pasif/disabled olmamalı');
    assert.equal(await page.locator('.observation-temp-row small').first().innerText(), await page.evaluate(() => MebiPrediction.questions.find(q => q.key === 'temp').detail), 'Gözlemdeki sıcaklık açıklaması tahmin kartıyla aynı olmalı');
    // 2.4b İpucu çipleri nota başlangıç ekler, kartı yeniden çizmeden imleç notta kalır
    await page.locator('#observationNote').fill('');
    await page.click('[data-observation-hint="Renk (başlangıç → son): "]');
    await page.click('[data-observation-hint="Kabarcık: "]');
    assert.equal(await page.locator('#observationNote').inputValue(), 'Renk (başlangıç → son): Kabarcık: ', 'İpucu çipleri nota eklenmeli');
    assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'observationNote', 'Çipten sonra imleç notta kalmalı');
    assert.equal(await page.evaluate(() => TepkimeArenasi.state.observation.note), 'Renk (başlangıç → son): Kabarcık: ');
    assert.equal(await page.locator('#observationNoteCount').innerText(), '34 / 400');
    passedChecks.push('2. Görsel: Gözlemde sıcaklık tek soru, seçimler birbirini kaldırıyor ve gözlem notuna soft kırmızı uygulanıyor');

    // 2.5 Since 4a9b924 the observation footer button is "save and proceed": it shows the shared saving ring and then
    //     moves on to the comparison view first (js/app.js saveObservationAndProceed); its footer then goes to the explanation card. Section 3 below
    //     inspects that comparison view.
    await page.evaluate(() => {
      MebiPrediction.items.forEach(i=>MebiObservation.setChoice(TepkimeArenasi.state,i.key+':no'));MebiObservation.setNote(TepkimeArenasi.state,'Karışımın görünüşünü ve termometreyi gözlemledim.');TepkimeArenasi.render(false);
    });
    await page.waitForTimeout(200);

    const proceedBtn = page.locator('#saveAndProceedButton');
    await proceedBtn.click();
    await page.waitForTimeout(100);
    assert.equal(await page.locator('#app .mebi-saving-indicator').count(), 1, 'Kaydet ve ilerle tıklandığında kaydetme göstergesi görünmeli');
    assert.equal(await proceedBtn.isDisabled(), true, 'Geçiş süresince buton pasif olmalı');
    assert(await page.evaluate(() => !!TepkimeArenasi.state.observation.record), 'Gözlem tıklama anında kaydedilmeli');
    await page.waitForFunction(() => TepkimeArenasi.state.screen === 'lab', null, { timeout: 4000 });
    await page.waitForFunction(() => TepkimeArenasi.state.observation.tab === 'compare', null, { timeout: 4000 });
    if (await page.locator('#observationCard.is-collapsed').count()) { await page.click('#observationCard .observation-peek-toggle'); await page.waitForTimeout(450); }
    passedChecks.push('2. Görsel: Kaydet ve ilerle butonu kaydetme göstergesiyle gözlemi kaydedip karşılaştırma ekranına geçti');
    // ==========================================
    // 3. GÖRSEL 3 KONTROLLERİ (Karşılaştırma Ekranı)
    // ==========================================
    // 3.1 Sıcaklık barı başlık kenarından aşağıda olmalı
    const compareTempMarginTop = await page.locator('.masa .observation-temperature').first().evaluate(el => {
      return parseInt(window.getComputedStyle(el).marginTop, 10);
    });
    assert(compareTempMarginTop >= 12, 'Karşılaştırma ekranında da sıcaklık barı aşağıda olmalı');

    // 3.2 "Tahmininde ne değişti" metin kutusunun yüksekliği yarıya inmiş olmalı (rows="3", ~60-75px)
    const reflectionTextarea = page.locator('#observationReflection');
    assert.equal(await reflectionTextarea.getAttribute('rows'), '3', 'Tahmininde ne değişti metin kutusu rows="3" olmalı');
    const reflectionHeight = await reflectionTextarea.evaluate(el => el.clientHeight);
    assert(reflectionHeight <= 80 && reflectionHeight >= 50, `Tahmininde ne değişti yüksekliği yarıya inmiş olmalı (~60-70px), mevcut: ${reflectionHeight}px`);

    // 3.3 "Gözlem kaydedildi." kırmızı/uyarı yazısı kaldırılmış olmalı
    const comparisonText = await page.locator('.masa').innerText();
    assert.equal(comparisonText.includes('Gözlem kaydedildi.'), false, '"Gözlem kaydedildi." yazısı kaldırılmış olmalı');
    const obsMsgText = await page.locator('#observationMessage').innerText();
    assert.equal(obsMsgText, '', 'Hata/mesaj alanında "Gözlem kaydedildi." yazısı olmamalı');

    // 3.4 Layout A: temperature readings sit with the scientific observation (right column); the saved note and
    //     the reflection sit under the table (left column), close together.
    const compGaps = await page.evaluate(() => {
      const temp = document.querySelector('.comparison-science .observation-temperature');
      const saved = document.querySelector('.comparison-own .observation-saved-note');
      const reflect = document.querySelector('.comparison-own .comparison-reflection');
      const table = document.querySelector('.comparison-table-wrap');
      return { temp: !!temp, gapSavedToReflect: reflect.getBoundingClientRect().top - saved.getBoundingClientRect().bottom,
        noteUnderTable: saved.getBoundingClientRect().top >= table.getBoundingClientRect().bottom - 1 };
    });
    assert(compGaps.temp, 'Sıcaklık bilgileri bilimsel gözlem sütununda olmalı');
    assert(compGaps.gapSavedToReflect <= 14, `Gözlem notu ile karşılaştırma notu arasındaki boşluk <= 14px olmalı, mevcut: ${compGaps.gapSavedToReflect}px`);
    assert(compGaps.noteUnderTable, 'Gözlem notu tablonun altında olmalı');
    passedChecks.push('3. Görsel: Sıcaklık barı ile kaydettiğim gözlem arasındaki boşluk yarıya indi ve kartlar yukarı taşındı');
    passedChecks.push('3. Görsel: Sıcaklık barı aşağıda, tahmininde ne değişti yüksekliği yarıya indi ve "Gözlem kaydedildi." yazısı kaldırıldı');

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
