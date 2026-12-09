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
    // Job 4: tests that skip the pour have no thermometer readings yet; take them off the display.
    await page.evaluate(() => {
      const s = window.TepkimeArenasi.state, r = window.MebiExperiment.reading(s), at = new Date().toISOString();
      if (!r.initial) r.initial = { value: Math.round(s.activeReaction.tempInit * 10) / 10, display: s.activeReaction.tempInit, tries: 1, at };
      if (!r.final) r.final = { value: Math.round(s.currentTemp * 10) / 10, display: s.currentTemp, tries: 1, at };
      if (!document.getElementById('observationCard') && window.MebiObservation.get(s).labVisible) { window.MebiObservation.showLab(s, false); }
      window.TepkimeArenasi.render(false);
    });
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
    const where = answers.colorWhere || []; delete answers.colorWhere;
    for (const [key, value] of Object.entries(answers)) {
      await page.locator('[data-observation-control="' + key + '-' + (key === 'temp' ? value : value ? 'yes' : 'no') + '"]').click();
    }
    // A seen colour change asks where it was seen (solution and/or coloured precipitate).
    for (const w of where) await page.locator('[data-observation-control="colorWhere-' + w + '"]').click();
    await page.locator('#observationNote').fill('Karışımın görünüşünü ve termometredeki son sıcaklığı gözlemledim.');
  } else if (stage === 'explanation') {
    await page.locator('[data-explanation-change][value="chemical"]').check();
    await fillExplanationParts(page);
    await page.locator('#explanationEditor').fill('Gözlemimi taneciklerin yeniden düzenlenmesiyle ilişkilendiriyorum; atom türleri korunur.');
  } else if (stage === 'model') {
    const species = await page.evaluate(() => (m => m.species.map(p => ({key:p.key || p.kind, role:p.role, amount:p.role === 'reactant' && window.MebiModel.amountAsked(p, m) ? window.MebiModel.amountTruth(p) : ''})))(window.MebiModel.data(window.TepkimeArenasi.state)));
    for (const p of species) await assignModelRole(page, p.key, p.role, '#modelCard', p.amount);
  } else throw Error('Unknown student-input stage: ' + stage);
}
// The 5. Model relationship board: pick the particle, tap its zone, then (for products and, where
// offered, kept species) its kind. An empty role sends the particle back to its source row.
const ROLE_ZONE = {reactant:'reactant', solid:'product', gas:'product', water:'product', other:'product', spectator:'spectator', solvent:'solvent', catalyst:'kept', unchanged:'kept'};
// Job 7 · B: a reactant is also marked as used up ('used') or left over ('left').
async function assignModelRole(page, key, role, scope = '#modelCard', amount = '') {
  if (!role) { await page.locator(scope + ' [data-mra-unplace="' + key + '"]').click(); return; }
  await page.locator(scope + ' [data-mra-chip="' + key + '"]').click();
  await page.locator(scope + ' [data-mra-zone-target="' + ROLE_ZONE[role] + '"]').click();
  const sub = page.locator(scope + ' [data-mra-sub="' + key + '|' + role + '"]');
  if (await sub.count()) await sub.click();
  if (amount) await page.locator(scope + ' [data-mra-amount="' + key + '|' + amount + '"]').click();
}
// Job 4: the student reads the thermometer. 'initial' before pouring; 'final' once the change has
// stopped, then (by default) opens the observation card as the bench button does.
async function readThermometer(page, which, open = true) {
  await page.evaluate(([which, open]) => {
    const s = window.TepkimeArenasi.state, E = window.MebiExperiment, v = which === 'initial' ? s.activeReaction.tempInit : s.currentTemp;
    const r = E.reading(s);
    if (!r[which]) r[which] = { value: Math.round(v * 10) / 10, display: v, tries: 1, at: new Date().toISOString() };
    if (which === 'final' && open) window.TepkimeArenasi.dispatch('openObservationCard'); else window.TepkimeArenasi.render(false);
  }, [which, open]);
}
module.exports = enterStudentInputs;
module.exports.assignModelRole = assignModelRole;
module.exports.readThermometer = readThermometer;

// Job 5: Kanıt (first finding) and Tanecik (first particle changed, the rest kept) before the Gerekçe.
async function fillExplanationParts(page) {
  const pick = page.locator('[data-explanation-pick]').first();
  if (await pick.count() && (await pick.getAttribute('aria-pressed')) !== 'true') await pick.click();
  const rows = page.locator('.exp-particle');
  for (let i = 0; i < await rows.count(); i++) await rows.nth(i).locator('button').nth(i === 0 ? 0 : 1).click();
}
module.exports.fillExplanationParts = fillExplanationParts;
