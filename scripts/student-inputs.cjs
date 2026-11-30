/* Browser-test fixtures only. Exercise the same input events as a student;
   this file is never loaded by the site. */
async function enterStudentInputs(page, stage) {
  if (stage === 'prediction') {
    for (const key of ['gas', 'precipitate', 'color']) {
      await page.locator('[data-prediction-control="' + key + '-unsure"]').click();
      await page.locator('[data-reason-key="' + key + '"]').fill('Bu belirtiyi deneyde gözlemleyerek değerlendireceğim.');
    }
    // Temperature is one question with four round choices (Artar / Azalır / Belirgin değişmez / Kararsızım).
    await page.locator('[data-prediction-control="temp-unsure"]').click();
    await page.locator('[data-reason-key="temp"]').fill('Bu belirtiyi deneyde gözlemleyerek değerlendireceğim.');
  } else if (stage === 'observation') {
    // The observation card never opens by itself; the student opens it from the strip.
    const strip = page.locator('#observationCard.is-collapsed .observation-peek-toggle');
    if (await strip.count()) { await strip.click(); await page.waitForSelector('#observationCard:not(.is-collapsed)'); }
    const answers = await page.evaluate(() => {
      const s = window.TepkimeArenasi.state;
      const observed = window.MebiPrediction.outcomes(s.activeReaction);
      delete observed.tempRise; delete observed.tempFall;
      // Temperature is one question, read from the thermometer as the student sees it.
      observed.temp = s.currentTemp > s.activeReaction.tempInit ? 'up' : s.currentTemp < s.activeReaction.tempInit ? 'down' : 'flat';
      return observed;
    });
    for (const [key, value] of Object.entries(answers)) {
      await page.locator('[data-observation-control="' + key + '-' + (key === 'temp' ? value : value ? 'yes' : 'no') + '"]').click();
    }
    await page.locator('#observationNote').fill('Karışımın görünüşünü ve termometredeki son sıcaklığı gözlemledim.');
  } else if (stage === 'explanation') {
    await page.locator('[data-explanation-change][value="chemical"]').check();
    await page.locator('#explanationEditor').fill('Gözlemimi taneciklerin yeniden düzenlenmesiyle ilişkilendiriyorum; atom türleri korunur.');
  } else if (stage === 'model') {
    const species = await page.evaluate(() => window.MebiModel.data(window.TepkimeArenasi.state).species.map(p => ({key:p.key || p.kind, role:p.role})));
    for (const p of species) await page.locator('select[data-model-species="' + p.key + '"]').selectOption(p.role);
  } else throw Error('Unknown student-input stage: ' + stage);
}
module.exports = enterStudentInputs;
