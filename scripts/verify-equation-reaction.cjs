// The equation check must judge the selected reaction, not only conservation (teacher review):
// for every reacting pair and condition —
//  - the net reaction of the selected condition is accepted;
//  - the reversed equation, doubled coefficients, "X → X", a catalyst written into the equation,
//    a spectator written into it and another pair's (conserved) equation are all rejected,
//    each with its own feedback;
// and in the live interface: a conserved but wrong draft never congratulates, never opens the
// success modal and never unlocks saving; the table's "Tepkime" row says whether it matches.
const enterStudentInputs = require('./student-inputs.cjs');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http');
let pw; try { pw = require('playwright'); } catch { pw = require(path.join(os.homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')); }
const root = path.resolve(__dirname, '..'), output = path.join(root, 'artifacts', 'equation-reaction-qa'); fs.mkdirSync(output, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml' };

(async () => {
  const server = http.createServer((req, res) => {
    const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, body) => { res.writeHead(err ? 404 : 200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); res.end(err ? 'not found' : body); });
  });
  const port = await new Promise(r => server.listen(0, '127.0.0.1', () => r(server.address().port)));
  const browser = await pw.chromium.launch({ headless: true, executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', args: ['--enable-webgl', '--ignore-gpu-blocklist'] });
  const problems = []; let summary;
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => localStorage.setItem('mebi_hide_welcome_modal', 'true'));
    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.LabScene?.available && window.MebiExplanationModel);
    const dispatch = (action, arg) => page.evaluate(({ action, arg }) => TepkimeArenasi.dispatch(action, arg), { action, arg });
    await dispatch('goPool'); await dispatch('clickReagent', 'NH3'); await dispatch('clickReagent', 'Cu(NO3)2');
    await page.waitForFunction(() => !TepkimeArenasi.state.isFilling);
    await dispatch('startExperiment'); await enterStudentInputs(page, 'prediction'); await dispatch('savePrediction'); await dispatch('beginExperiment');
    await page.evaluate(() => { const s = TepkimeArenasi.state; s.labStep = 'observed'; s.poured = true; s.experiment.transfer = 1; s.currentTemp = s.activeReaction.tempFinal; MebiObservation.reset(s); TepkimeArenasi.render(false); });
    await enterStudentInputs(page, 'observation'); await dispatch('saveObservation'); await dispatch('setObservationTab', 'compare'); await dispatch('toCard');
    await enterStudentInputs(page, 'explanation'); await dispatch('toModel'); await page.waitForTimeout(300);

    // 1. Every pair and condition, at function level.
    const audit = await page.evaluate(() => {
      const out = { problems: [], cases: 0, codes: {} }, D = MebiData, base = TepkimeArenasi.state, ids = D.REAGENTS.map(r => r.id);
      const recipes = [];
      const judge = (a, b, draft) => {
        const s = { ...base, selectedSlot1: a, selectedSlot2: b, observation: { record: { ...base.observation.record, id: 'qa-eq-' + a + '-' + b } }, explanation: null, particleModel: null };
        MebiModel.get(s).equationDraft = draft;
        return { v: MebiModel.equationVerdict(s), s };
      };
      const terms = list => list.map(([kind, coeff]) => ({ kind, coeff }));
      const runs = [];
      for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
        const a = ids[i], b = ids[j], rx = D.getReaction(a, b);
        if (!rx || rx.typeCategory === 'none') continue;
        for (const c of (D.reactionConditions(a, b) || [{ id: null }]).map(x => x.id)) {
          if (c) D.setReactionCondition(a, b, c);
          const m = MebiModel.data({ ...base, selectedSlot1: a, selectedSlot2: b });
          const recipe = m && m.model.recipe;
          if (recipe && m.model.events.length) runs.push({ a, b, c, recipe, species: m.species });
        }
        const list = D.reactionConditions(a, b); if (list) D.setReactionCondition(a, b, list[0].id);
      }
      for (const run of runs) {
        const { a, b, c, recipe } = run, tag = a + '+' + b + (c ? ' [' + c + ']' : '');
        if (c) D.setReactionCondition(a, b, c);
        const L = Object.entries(recipe.consume), R = recipe.produce.map(e => [e[0], e[1]]);
        const expect = (name, draft, codes) => {
          const { v, s } = judge(a, b, draft);
          out.codes[v.code] = (out.codes[v.code] || 0) + 1;
          if (!codes.includes(v.code)) out.problems.push(tag + ' ' + name + ': got ' + v.code + ' (' + v.message + ')');
          if (codes[0] !== 'ok' && v.ok) out.problems.push(tag + ' ' + name + ': accepted');
          if (codes[0] !== 'ok' && MebiModel.checkEquation(s)) out.problems.push(tag + ' ' + name + ': checkEquation passed');
          if (codes[0] !== 'ok' && MebiModel.get(s).showBalancedModal) out.problems.push(tag + ' ' + name + ': success modal');
          return v;
        };
        out.cases++;
        expect('correct', { reactants: terms(L), products: terms(R) }, ['ok']);
        expect('reversed', { reactants: terms(R), products: terms(L) }, ['reversed']);
        expect('doubled', { reactants: terms(L.map(([k, n]) => [k, n * 2])), products: terms(R.map(([k, n]) => [k, n * 2])) }, ['simplify']);
        expect('X → X', { reactants: terms([[L[0][0], 1]]), products: terms([[L[0][0], 1]]) }, ['twice']);
        if (recipe.catalyst) expect('catalyst', { reactants: terms([...L, [recipe.catalyst, 1]]), products: terms([...R, [recipe.catalyst, 1]]) }, ['catalyst']);
        const spectator = run.species.find(p => p.role === 'spectator');
        if (spectator) expect('spectator', { reactants: terms([...L, [spectator.kind, 1]]), products: terms([...R, [spectator.kind, 1]]) }, ['spectator']);
        const kinds = new Set([...L, ...R].map(e => e[0]));
        // Another pair's equation; a step this reaction itself accepts (carbonate: HCO₃⁻ + H₃O⁺) does not count.
        const sameStep = o => (recipe.accepted || []).some(s => JSON.stringify(s.consume) === JSON.stringify(o.recipe.consume) && JSON.stringify(s.produce) === JSON.stringify(o.recipe.produce));
        const other = runs.find(o => o !== run && !sameStep(o) && [...Object.keys(o.recipe.consume), ...o.recipe.produce.map(e => e[0])].some(k => !kinds.has(k)));
        if (other) expect('other reaction', { reactants: terms(Object.entries(other.recipe.consume)), products: terms(other.recipe.produce.map(e => [e[0], e[1]])) }, ['mismatch', 'spectator', 'catalyst', 'twice']);
        const list = D.reactionConditions(a, b); if (list) D.setReactionCondition(a, b, list[0].id);
      }
      // Teacher report (29.12.2026): Cu²⁺ + 4NH₃ ⇌ [Cu(NH₃)₄]²⁺ is accepted as written, counted from the
      // formula on screen (Cu 1, N 4, H 12, no O, charge +2), and adding 2H₂O on the left is refused.
      D.setReactionCondition('NH3', 'Cu(NO3)2', 'excess');
      for (const [a, b] of [['Cu(NO3)2', 'NH3'], ['NH3', 'Cu(NO3)2']]) {
        const short = judge(a, b, { reactants: terms([['Cu', 1], ['NH3', 4]]), products: terms([['CuNH3', 1]]) }).v;
        const rows = short.cons.atomRows.map(r => r.element + r.left + '|' + r.right).join(' ') + ' q' + short.cons.chargeRow.left + '|' + short.cons.chargeRow.right;
        if (!short.ok || rows !== 'Cu1|1 H12|12 N4|4 q2|2') out.problems.push('copper short equation ' + a + '>' + b + ': ' + short.code + ' ' + rows);
        const wet = judge(a, b, { reactants: terms([['Cu', 1], ['NH3', 4], ['H2O', 2]]), products: terms([['CuNH3', 1]]) }).v;
        if (wet.ok || wet.code !== 'atoms') out.problems.push('copper equation with 2H₂O ' + a + '>' + b + ': ' + wet.code);
        const m = MebiModel.data({ ...base, selectedSlot1: a, selectedSlot2: b });
        if (m.species.filter(p => p.kind === 'H2O').map(p => p.role).join() !== 'solvent') out.problems.push('copper: water card other than the solvent ' + a + '>' + b);
      }
      D.setReactionCondition('NH3', 'Cu(NO3)2', D.reactionConditions('NH3', 'Cu(NO3)2')[0].id);
      // The counter reads the written formula; the drawn particle must hold the same atoms.
      for (const kind of Object.keys(MebiExplanationModel.LABELS)) {
        const drawn = {}; MebiExplanationModel.template(kind).atoms.forEach(x => { drawn[x.element] = (drawn[x.element] || 0) + 1; });
        const counted = judge('NH3', 'Cu(NO3)2', { reactants: terms([[kind, 1]]), products: terms([[kind, 1]]) }).v.cons.atomRows.map(r => r.element + r.left).sort().join();
        if (counted !== Object.keys(drawn).map(e => e + drawn[e]).sort().join()) out.problems.push(kind + ': formula and drawing differ (' + counted + ')');
      }
      // HCl + Na₂CO₃ in both pouring orders: the dominant step follows the stoichiometry and every
      // proton-transfer step (CO₃²⁻ → HCO₃⁻, HCO₃⁻ → CO₂, both together) is a valid equation.
      out.carbonate = {};
      for (const [a, b] of [['HCl', 'Na2CO3'], ['Na2CO3', 'HCl']]) {
        const m = MebiModel.data({ ...base, selectedSlot1: a, selectedSlot2: b }), r = m.model.recipe, kinds = m.model.products.map(p => p.kind);
        out.carbonate[a + '>' + b] = { step: r.step, hco3: kinds.filter(k => k === 'HCO3').length, co2: kinds.filter(k => k === 'CO2').length, note: m.equation.stepNote };
        for (const step of r.accepted || []) {
          const v = judge(a, b, { reactants: terms(Object.entries(step.consume)), products: terms(step.produce.map(e => [e[0], e[1]])) }).v;
          if (!v.ok) out.problems.push('carbonate ' + a + '>' + b + ' step rejected: ' + v.code);
        }
      }
      return out;
    });
    problems.push(...audit.problems.slice(0, 30));
    if (!audit.codes.mismatch) problems.push('no "seçilen tepkime gösterilmiyor" case was produced');
    if (audit.cases < 30) problems.push('too few reacting cases: ' + audit.cases);
    const into = audit.carbonate['HCl>Na2CO3'], onto = audit.carbonate['Na2CO3>HCl'];
    if (into.step !== 'net' || !(into.co2 > 0) || into.hco3 !== 0) problems.push('powder into acid should give CO₂ only: ' + JSON.stringify(into));
    if (onto.step !== 'toHCO3' || !(onto.hco3 > onto.co2 && onto.co2 > 0)) problems.push('acid onto powder should give mostly HCO₃⁻: ' + JSON.stringify(onto));
    if (!/HCO₃⁻/.test(onto.note) || !/basamakta yürür/.test(into.note)) problems.push('carbonate step notes missing ' + JSON.stringify([into.note, onto.note]));

    // 2. Live interface on NH₃ + Cu(NO₃)₂.
    await enterStudentInputs(page, 'model');
    await dispatch('setModelSubView', 'equation'); await page.waitForTimeout(300);
    const live = async (label, build) => {
      await page.evaluate(build);
      await page.evaluate(() => TepkimeArenasi.render(false));
      // No check button on the page any more (it checks live); the action still runs the verdict.
      await page.evaluate(() => TepkimeArenasi.dispatch('checkEquation'));
      await page.waitForTimeout(250);
      const r = await page.evaluate(() => ({
        feedback: MebiModel.get(TepkimeArenasi.state).equationFeedback,
        row: document.querySelector('.is-reaction-row')?.dataset.reactionMatch,
        modal: !!MebiModel.get(TepkimeArenasi.state).showBalancedModal,
        saveReady: !!document.querySelector('[data-action="saveEquation"]'),
        page: document.querySelector('.equation-conservation-col')?.textContent || ''
      }));
      await page.screenshot({ path: path.join(output, label + '.png') });
      return r;
    };
    const setDraft = (reactants, products) => page.evaluate(({ reactants, products }) => {
      const d = MebiModel.get(TepkimeArenasi.state); d.equationDraft = { reactants, products }; d.equationFeedback = { message: '', error: false };
    }, { reactants, products });
    const recipe = await page.evaluate(() => { const r = MebiModel.data(TepkimeArenasi.state).model.recipe; return { L: Object.entries(r.consume).map(([kind, coeff]) => ({ kind, coeff })), R: r.produce.map(([kind, coeff]) => ({ kind, coeff })) }; });
    await setDraft([{ kind: 'NH3', coeff: 1 }], [{ kind: 'NH3', coeff: 1 }]);
    const xx = await live('live-x-to-x', () => {});
    if (!xx.feedback.error || xx.modal || xx.saveReady || xx.row !== 'unequal' || !/iki tarafta/.test(xx.feedback.message)) problems.push('live X → X accepted or wrong feedback ' + JSON.stringify(xx));
    await setDraft(recipe.R, recipe.L);
    const rev = await live('live-reversed', () => {});
    if (!rev.feedback.error || rev.modal || rev.saveReady || rev.row !== 'unequal' || !/yer değiştirmiş/.test(rev.feedback.message)) problems.push('live reversed accepted ' + JSON.stringify(rev));
    await setDraft(recipe.L.map(t => ({ ...t, coeff: t.coeff * 2 })), recipe.R.map(t => ({ ...t, coeff: t.coeff * 2 })));
    const dbl = await live('live-doubled', () => {});
    if (!dbl.feedback.error || dbl.modal || dbl.saveReady || !/sadeleştir/.test(dbl.feedback.message)) problems.push('live doubled accepted ' + JSON.stringify(dbl));
    // Live typing feedback (no check click): a conserved wrong draft is never congratulated.
    const typed = await page.evaluate(() => { const s = TepkimeArenasi.state; MebiModel.clearEquation(s); MebiModel.addTerm(s, 'reactants', 'NH3'); MebiModel.addTerm(s, 'products', 'NH3'); return MebiModel.get(s).equationFeedback; });
    if (!typed.error || /Tebrikler/.test(typed.message)) problems.push('live typing congratulated X → X ' + JSON.stringify(typed));
    await setDraft(recipe.L, recipe.R);
    const ok = await live('live-correct', () => {});
    if (ok.feedback.error || ok.modal || !ok.saveReady || ok.row !== 'equal' || !/seçilen tepkimeyi gösteriyor/.test(ok.feedback.message)) problems.push('live correct equation not accepted ' + JSON.stringify(ok));
    if (errors.length) problems.push('page errors: ' + errors.join(' | '));
    summary = { cases: audit.cases, codes: audit.codes };
  } finally { await browser.close(); server.close(); }
  console.log(JSON.stringify(summary));
  if (problems.length) { console.log(problems.join('\n')); process.exit(1); }
  console.log('verify-equation-reaction: OK → ' + output);
})().catch(e => { console.error(e); process.exit(1); });
