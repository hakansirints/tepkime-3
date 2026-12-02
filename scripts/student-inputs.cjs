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
    const where = answers.colorWhere || []; delete answers.colorWhere;
    for (const [key, value] of Object.entries(answers)) {
      await page.locator('[data-observation-control="' + key + '-' + (key === 'temp' ? value : value ? 'yes' : 'no') + '"]').click();
    }
    // A seen colour change asks where it was seen (solution and/or coloured precipitate).
    for (const w of where) await page.locator('[data-observation-control="colorWhere-' + w + '"]').click();
    await page.locator('#observationNote').fill('Karışımın görünüşünü ve termometredeki son sıcaklığı gözlemledim.');
  } else if (stage === 'explanation') {
    await page.locator('[data-explanation-change][value="chemical"]').check();
    await page.locator('#explanationEditor').fill('Gözlemimi taneciklerin yeniden düzenlenmesiyle ilişkilendiriyorum; atom türleri korunur.');
  } else if (stage === 'model') {
    const species = await page.evaluate(() => window.MebiModel.data(window.TepkimeArenasi.state).species.map(p => ({key:p.key || p.kind, role:p.role})));
    for (const p of species) await assignModelRole(page, p.key, p.role);
  } else throw Error('Unknown student-input stage: ' + stage);
}
// The 5. Model relationship board: pick the particle, tap its zone, then (for products and, where
// offered, kept species) its kind. An empty role sends the particle back to its source row.
const ROLE_ZONE = {reactant:'reactant', solid:'product', gas:'product', water:'product', other:'product', spectator:'spectator', solvent:'solvent', catalyst:'kept', unchanged:'kept'};
async function assignModelRole(page, key, role, scope = '#modelCard') {
  // The role tips open by themselves shortly after the card appears; a student closes them first.
  const tips = page.locator('#modelHelpModal:not(.is-hidden) .model-info-modal-footer [data-action="closeModelHelpModal"]');
  if (await tips.count()) await tips.click();
  if (!role) { await page.locator(scope + ' [data-mra-unplace="' + key + '"]').click(); return; }
  await page.locator(scope + ' [data-mra-chip="' + key + '"]').click();
  await page.locator(scope + ' [data-mra-zone-target="' + ROLE_ZONE[role] + '"]').click();
  const sub = page.locator(scope + ' [data-mra-sub="' + key + '|' + role + '"]');
  if (await sub.count()) await sub.click();
}
module.exports = enterStudentInputs;
module.exports.assignModelRole = assignModelRole;
