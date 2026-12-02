// Particle roles against the selected net reaction, for every reacting pair and every condition:
//  - a species consumed by the net reaction is a reactant (never a spectator), even if part is left;
//  - spectator, catalyst and solvent roles stay distinct; a catalyst is never consumed;
//  - in water, a solvent-water card exists; reacting/produced water gets its own captioned card;
//  - card keys are unique; the role screen shows the same net equation as the particle view;
//  - "Diğer değişmeden kalan" is offered only when needed; the particle view never reveals roles
//    (no role tags under the mixture species): the student decides them in the model step;
//  - saved roles are kept per condition (changing the condition starts a fresh role draft).
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http');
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
  const browser = await pw.chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' });
  let result;
  try {
    const page = await browser.newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => localStorage.setItem('mebi_hide_welcome_modal', 'true'));
    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.MebiExplanationModel && window.MebiStoichiometry);
    result = await page.evaluate(() => {
      const problems = [], D = MebiData, ids = D.REAGENTS.map(r => r.id);
      let cases = 0, partial = 0, captioned = 0, limiting = 0;
      for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
        const a = ids[i], b = ids[j], rx = D.getReaction(a, b);
        if (!rx || rx.typeCategory === 'none') continue;
        const conditions = (D.reactionConditions(a, b) || [{ id: null }]).map(c => c.id);
        for (const c of conditions) {
          if (c) D.setReactionCondition(a, b, c);
          const state = { selectedSlot1: a, selectedSlot2: b };
          let m; try { m = MebiExplanationModel.build(state); } catch (e) { problems.push(a + '+' + b + ': build failed ' + e.message); continue; }
          const tag = a + '+' + b + (c ? ' [' + c + ']' : '');
          if (!m.model.recipe || !m.model.events.length) continue;
          cases++;
          const consumed = m.model.recipe.consume || {}, cat = m.model.recipe.catalyst;
          const keys = m.species.map(p => p.key);
          if (new Set(keys).size !== keys.length) problems.push(tag + ': duplicate card keys ' + keys.join(','));
          for (const p of m.species) {
            if (p.key === 'H2O_solvent') { if (p.role !== 'solvent') problems.push(tag + ': solvent card role ' + p.role); continue; }
            if (consumed[p.kind] && p.role !== 'reactant') problems.push(tag + ': consumed ' + p.kind + ' has role ' + p.role);
            if (p.role === 'spectator' && consumed[p.kind]) problems.push(tag + ': consumed ' + p.kind + ' marked spectator');
            if (p.role === 'catalyst' && (consumed[p.kind] || p.kind !== cat)) problems.push(tag + ': catalyst role wrong for ' + p.kind);
            if (p.role === 'solvent') problems.push(tag + ': non-solvent card ' + p.kind + ' has solvent role');
            if (p.partial) { partial++; if (p.role !== 'reactant') problems.push(tag + ': partial ' + p.kind + ' not reactant'); }
          }
          if (cat && consumed[cat]) problems.push(tag + ': catalyst consumed');
          if (cat && !m.species.some(p => p.kind === cat && p.role === 'catalyst')) problems.push(tag + ': catalyst card missing');
          const waters = m.species.filter(p => p.kind === 'H2O');
          if (m.model.wet) {
            if (!waters.some(p => p.key === 'H2O_solvent')) problems.push(tag + ': solvent water card missing');
            const reacting = waters.filter(p => p.key !== 'H2O_solvent');
            if (reacting.length > 1) problems.push(tag + ': more than one reacting water card');
            reacting.forEach(p => { captioned++; if (!/net tepkimede/.test(p.caption || '')) problems.push(tag + ': reacting water without caption'); if (!['reactant', 'water'].includes(p.role)) problems.push(tag + ': reacting water role ' + p.role); });
            if ((consumed.H2O || m.model.recipe.produce.some(([k]) => k === 'H2O')) && !reacting.length) problems.push(tag + ': water in the net reaction has no own card');
          } else if (waters.some(p => p.key === 'H2O_solvent')) problems.push(tag + ': solvent water card in a dry system');
          if (!m.equation || !m.equation.equation) problems.push(tag + ': no net equation');
          if (m.limiting) { limiting++; if (!m.limiting.reagent || !m.limiting.leftover.length) problems.push(tag + ': limiting info incomplete'); }
          if (c && D.reactionConditions(a, b).length > 1 && !m.conditionLabel) problems.push(tag + ': condition label missing');
        }
        if (conditions[0]) D.setReactionCondition(a, b, conditions[0]);
      }
      return { problems, cases, partial, captioned, limiting, errors: [] };
    });
    if (errors.length) result.problems.push('page errors: ' + errors.join(' | '));

    // Rendered role screen, mixture legend and per-condition storage on a real flow (NH₃ + Cu(NO₃)₂).
    const enterStudentInputs = require('./student-inputs.cjs');
    const dispatch = (action, arg) => page.evaluate(({ action, arg }) => TepkimeArenasi.dispatch(action, arg), { action, arg });
    await page.waitForFunction(() => window.LabScene?.available);
    await dispatch('goPool'); await dispatch('clickReagent', 'NH3'); await dispatch('clickReagent', 'Cu(NO3)2');
    await page.waitForFunction(() => !TepkimeArenasi.state.isFilling);
    await dispatch('startExperiment'); await enterStudentInputs(page, 'prediction'); await dispatch('savePrediction'); await dispatch('beginExperiment');
    await page.evaluate(() => { const s = TepkimeArenasi.state; s.labStep = 'observed'; s.poured = true; s.experiment.transfer = 1; s.currentTemp = s.activeReaction.tempFinal; MebiObservation.reset(s); TepkimeArenasi.render(false); });
    await enterStudentInputs(page, 'observation'); await dispatch('saveObservation'); await dispatch('setObservationTab', 'compare'); await dispatch('toCard');
    await enterStudentInputs(page, 'explanation'); await page.waitForTimeout(400);
    // The particle view must not give roles away: the student assigns them in the model step.
    await page.locator('[data-action="openParticleInspection"]').first().click();
    await dispatch('openParticleInspection', 'reaction'); await dispatch('seekParticleInspection', 16); await page.waitForTimeout(900);
    await page.waitForFunction(() => LabScene.getParticleState()?.step === 'after');
    const tags = await page.evaluate(() => [...document.querySelectorAll('.pc-card :is(.pc-chip.is-spectator,.pc-chip.is-catalyst,[data-role])')].map(k => k.textContent));
    const legendText = await page.locator('.pc-card').innerText();
    if (tags.length || /seyirci|artan|çözücü|katalizör|değişmeden kalan/.test(legendText)) result.problems.push('particle card reveals roles: ' + (tags.join(',') || legendText));

    result.tags = tags;
    await dispatch('closeParticleInspection'); await page.waitForTimeout(200); await dispatch('toModel'); await page.waitForTimeout(400);
    const ui = await page.evaluate(async () => {
      const out = {};
      const card = document.getElementById('modelCard');
      out.net = card?.querySelector('.model-net-reaction')?.textContent || '';
      out.equation = MebiExplanationModel.build(TepkimeArenasi.state).equation.equation;
      out.solventCard = !!card?.querySelector('[data-species-card="H2O_solvent"] .mra-chip small');
      out.options = [...(card?.querySelectorAll('[data-mra-zone], [data-mra-sub]') || [])].map(el => el.dataset.mraZone || el.dataset.mraSub.split('|')[1]);
      out.keptLabel = card?.querySelector('[data-mra-zone-target="kept"]')?.textContent || '';
      out.unchangedNeeded = MebiExplanationModel.build(TepkimeArenasi.state).species.some(p => p.role === 'unchanged');
      const draft = MebiModel && MebiModel.get ? MebiModel.get(TepkimeArenasi.state) : TepkimeArenasi.state.particleModel;
      out.condition = draft && draft.condition;
      return out;
    });
    if (!ui.net.includes(ui.equation)) result.problems.push('role screen net reaction "' + ui.net + '" ≠ "' + ui.equation + '"');
    if (!ui.solventCard) result.problems.push('role screen: solvent water card caption missing');
    if (!ui.unchangedNeeded && ui.options.includes('unchanged')) result.problems.push('role screen: "Diğer değişmeden kalan" offered without need');
    if (ui.unchangedNeeded !== /değişmeden kalan/.test(ui.keptLabel)) result.problems.push('role screen: kept zone label "' + ui.keptLabel + '" does not match need');
    if (!ui.condition) result.problems.push('role draft has no condition');
    // Per-condition storage: switching the condition starts a fresh draft.
    const keyed = await page.evaluate(() => {
      const s = TepkimeArenasi.state, list = MebiData.reactionConditions(s.selectedSlot1, s.selectedSlot2);
      s.particleModel.assignments.Cu = 'reactant';
      const before = s.particleModel.condition, other = list.find(c => c.id !== before).id;
      MebiData.setReactionCondition(s.selectedSlot1, s.selectedSlot2, other);
      const fresh = MebiModel.get ? MebiModel.get(s) : null;
      const res = { before, after: fresh && fresh.condition, cleared: fresh && !fresh.assignments.Cu };
      MebiData.setReactionCondition(s.selectedSlot1, s.selectedSlot2, before);
      return res;
    });
    if (keyed.after === keyed.before || !keyed.cleared) result.problems.push('roles not keyed by condition ' + JSON.stringify(keyed));
  } finally { await browser.close(); server.close(); }
  console.log(JSON.stringify({ cases: result.cases, partial: result.partial, captionedWater: result.captioned, limiting: result.limiting, tags: result.tags }));
  if (result.problems.length) { console.log(result.problems.join('\n')); process.exit(1); }
  console.log('verify-particle-roles: OK');
})().catch(e => { console.error(e); process.exit(1); });
